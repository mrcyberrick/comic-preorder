-- STATUS: staging=APPLIED 2026-12-12 | prod=APPLIED 2026-12-13
-- (F105) This line is the applied-state record. A gate that lives only in prose gets missed: update it the moment you
-- run this file. It is kept on ONE line so /promote-prod step 0 reads both tokens. Production stays PENDING until
-- session S5 of docs/self-service-shipment-upload.md; /promote-prod step 0 will then block on it, on purpose: the SQL
-- must reach production BEFORE any client or function that calls it.
-- 2026-12-13: Rick ran it on production (S5); VERDICT OK (1 overload, SECURITY DEFINER, search_path=public, anon and
-- authenticated cannot execute, service_role can, 0 public grants, tenants comicstore,rjbookstop). Checked from outside
-- the same day: an anonymous call to the production RPC is refused 401 / 42501 (the function exists).
-- =====================================================================
-- apply_weekly_shipment(): the one-transaction write behind the Import shipment dialog
-- Plan: docs/self-service-shipment-upload.md § 3.3 and § 5 S3 (F131, first slice). Prepared 2026-12-12.
-- Operator: Rick (Supabase SQL Editor, runs as postgres). STAGING first. Production is S5, not this session.
--
-- WHAT IT DOES. Writes one week's shipment rows for ONE shop, atomically:
--   * PRH rows (Format A, delivery invoice): INSERT ... ON CONFLICT (tenant_id, distributor, upc, on_sale_date)
--     DO UPDATE, setting the columns the CLI's PostgREST `merge-duplicates` upsert sets on a conflict (everything
--     except the key columns, id and created_at). A quantity is REPLACED, not added to: loading a file twice is safe.
--   * Lunar rows (Format B, code invoice): DELETE the shop's `distributor = 'Lunar'` rows for each on-sale date that
--     appears in p_lunar_rows, then INSERT the new ones. This is the CLI's behaviour (import.js upsertShipment), which
--     does the delete and the insert as two separate requests; here they are one transaction, so a failed insert
--     can no longer leave a date with its Lunar rows deleted and nothing put back.
--   * Returns { prh_upserted, lunar_deleted, lunar_inserted, dates }.
--
-- WHO MAY CALL IT. service_role ONLY. The import-shipment Edge Function calls it after it has checked the caller is
-- an admin and has taken the shop from the caller's own profile. Supabase gives every new function in `public` EXECUTE
-- for anon and authenticated, and `REVOKE ... FROM PUBLIC` does not remove those two (F124), so both are named.
-- p_tenant_id is trusted because only the service role can pass it; a "tenant_id" inside a JSON row is IGNORED.
--
-- WHAT IT REFUSES (each raises, so nothing is written): a NULL tenant; either argument not a JSON array; a row
-- whose title, quantity or on-sale date is missing (the table's NOT NULL columns); two rows for the same key in one
-- call (the builders in the function collapse those first).
--
-- ONE APPLY AT A TIME PER SHOP: a transaction-scoped advisory lock keyed on the tenant, so two clicks or two admins
-- cannot interleave a Lunar delete with another call's insert.
--
-- ROLLBACK (needs no deploy; the function then answers "could not save" and nothing is written):
--   DROP FUNCTION public.apply_weekly_shipment(uuid, jsonb, jsonb);
--
-- ORDER OF OPERATIONS. Run each block as its OWN run (the SQL Editor shows only the LAST statement's result):
--   1. PRE-CHECK  2. THE CHANGE  3. VERDICT.
-- =====================================================================


-- ── 1. PRE-CHECK (read-only) ───────────────────────────────────────────────
SELECT
  to_regclass('public.weekly_shipment') IS NOT NULL                        AS table_exists,
  (SELECT count(*) FROM pg_proc
    WHERE proname = 'apply_weekly_shipment' AND pronamespace = 'public'::regnamespace)  AS function_already_exists,
  (SELECT count(*) FROM pg_indexes
    WHERE schemaname = 'public' AND tablename = 'weekly_shipment'
      AND indexname = 'weekly_shipment_tenant_unique'
      AND indexdef ILIKE '%UNIQUE%(tenant_id, distributor, upc, on_sale_date)%')        AS unique_index_found,
  (SELECT count(*) FROM pg_trigger
    WHERE tgrelid = to_regclass('public.weekly_shipment') AND NOT tgisinternal)         AS user_triggers_on_table,
  (SELECT string_agg(slug, ',' ORDER BY slug) FROM public.tenants WHERE slug NOT LIKE 'pw-%') AS tenants_here;
-- Expected: table_exists = true, function_already_exists = 0, unique_index_found = 1, user_triggers_on_table = 0,
-- tenants_here: staging = demoshop,raysandjudys,riverside-comics ; production = comicstore,rjbookstop.
-- STOP and say so if unique_index_found is 0 (the ON CONFLICT below would not resolve) or user_triggers_on_table is
-- not 0 (a trigger would run on every row this function writes; read it first).


-- ── 2. THE CHANGE (run as one block) ───────────────────────────────────────
BEGIN;

CREATE OR REPLACE FUNCTION public.apply_weekly_shipment(
  p_tenant_id uuid,
  p_prh_rows  jsonb,
  p_lunar_rows jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_prh_upserted   integer := 0;
  v_lunar_deleted  integer := 0;
  v_lunar_inserted integer := 0;
  v_lunar_dates    date[];
  v_dates          date[];
BEGIN
  IF p_tenant_id IS NULL THEN
    RAISE EXCEPTION 'apply_weekly_shipment: tenant required' USING ERRCODE = '22023';
  END IF;
  IF p_prh_rows IS NULL OR jsonb_typeof(p_prh_rows) <> 'array'
     OR p_lunar_rows IS NULL OR jsonb_typeof(p_lunar_rows) <> 'array' THEN
    RAISE EXCEPTION 'apply_weekly_shipment: rows must be JSON arrays' USING ERRCODE = '22023';
  END IF;

  -- One apply per shop at a time; released at the end of the transaction.
  PERFORM pg_advisory_xact_lock(hashtext('apply_weekly_shipment:' || p_tenant_id::text));

  -- ── PRH (Format A): upsert on the unique index, as the CLI's merge-duplicates does ──
  WITH incoming AS (
    SELECT * FROM jsonb_to_recordset(p_prh_rows) AS r(
      distributor text, item_code text, upc text, catalog_id uuid, title text,
      price_usd numeric, quantity integer, cover_url text, on_sale_date date)
  ), written AS (
    INSERT INTO public.weekly_shipment
      (tenant_id, distributor, item_code, upc, catalog_id, title, price_usd, quantity, cover_url, on_sale_date)
    SELECT p_tenant_id, distributor, item_code, upc, catalog_id, title, price_usd, quantity, cover_url, on_sale_date
      FROM incoming
    ON CONFLICT (tenant_id, distributor, upc, on_sale_date) DO UPDATE SET
      item_code  = EXCLUDED.item_code,
      catalog_id = EXCLUDED.catalog_id,
      title      = EXCLUDED.title,
      price_usd  = EXCLUDED.price_usd,
      quantity   = EXCLUDED.quantity,
      cover_url  = EXCLUDED.cover_url
    RETURNING 1
  )
  SELECT count(*) INTO v_prh_upserted FROM written;

  -- ── Lunar (Format B): replace the shop's Lunar rows for each date in this upload ──
  SELECT array_agg(DISTINCT r.on_sale_date) INTO v_lunar_dates
    FROM jsonb_to_recordset(p_lunar_rows) AS r(on_sale_date date);

  IF v_lunar_dates IS NOT NULL THEN
    DELETE FROM public.weekly_shipment
     WHERE tenant_id = p_tenant_id
       AND distributor = 'Lunar'
       AND on_sale_date = ANY (v_lunar_dates);
    GET DIAGNOSTICS v_lunar_deleted = ROW_COUNT;

    INSERT INTO public.weekly_shipment
      (tenant_id, distributor, item_code, upc, catalog_id, title, price_usd, quantity, cover_url, on_sale_date)
    SELECT p_tenant_id, distributor, item_code, upc, catalog_id, title, price_usd, quantity, cover_url, on_sale_date
      FROM jsonb_to_recordset(p_lunar_rows) AS r(
        distributor text, item_code text, upc text, catalog_id uuid, title text,
        price_usd numeric, quantity integer, cover_url text, on_sale_date date);
    GET DIAGNOSTICS v_lunar_inserted = ROW_COUNT;
  END IF;

  SELECT array_agg(DISTINCT d ORDER BY d) INTO v_dates FROM (
    SELECT r.on_sale_date AS d FROM jsonb_to_recordset(p_prh_rows)   AS r(on_sale_date date)
    UNION
    SELECT r.on_sale_date     FROM jsonb_to_recordset(p_lunar_rows) AS r(on_sale_date date)
  ) x;

  RETURN jsonb_build_object(
    'prh_upserted',   v_prh_upserted,
    'lunar_deleted',  v_lunar_deleted,
    'lunar_inserted', v_lunar_inserted,
    'dates',          to_jsonb(COALESCE(v_dates, ARRAY[]::date[]))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.apply_weekly_shipment(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_weekly_shipment(uuid, jsonb, jsonb) TO service_role;

COMMIT;


-- ── 3. VERDICT (run on its own, after the block) ───────────────────────────
-- Reads the real grants, not the SQL above, so a block that did not land, or landed with the default grants, cannot
-- read as a pass. Before the block runs it returns function_exists = false and verdict = 'NOT APPLIED'.
WITH f AS (
  SELECT p.oid, p.prosecdef, p.proconfig
    FROM pg_proc p
   WHERE p.proname = 'apply_weekly_shipment' AND p.pronamespace = 'public'::regnamespace
)
SELECT
  EXISTS (SELECT 1 FROM f)                                                                AS function_exists,
  (SELECT count(*) FROM f)                                                               AS overloads,
  (SELECT prosecdef FROM f LIMIT 1)                                                      AS security_definer,
  (SELECT proconfig::text FROM f LIMIT 1)                                                AS config,
  (SELECT has_function_privilege('anon', oid, 'EXECUTE') FROM f LIMIT 1)                 AS anon_can_execute,
  (SELECT has_function_privilege('authenticated', oid, 'EXECUTE') FROM f LIMIT 1)        AS authenticated_can_execute,
  (SELECT has_function_privilege('service_role', oid, 'EXECUTE') FROM f LIMIT 1)         AS service_role_can_execute,
  (SELECT count(*) FROM f, aclexplode(COALESCE((SELECT proacl FROM pg_proc WHERE oid = f.oid),
                                               acldefault('f', (SELECT proowner FROM pg_proc WHERE oid = f.oid)))) a
    WHERE a.grantee = 0)                                                                 AS public_grants,
  (SELECT string_agg(slug, ',' ORDER BY slug) FROM public.tenants WHERE slug NOT LIKE 'pw-%') AS tenants_here,
  CASE
    WHEN NOT EXISTS (SELECT 1 FROM f) THEN 'NOT APPLIED'
    WHEN (SELECT count(*) FROM f) <> 1 THEN 'FAIL: more than one overload'
    WHEN NOT (SELECT prosecdef FROM f LIMIT 1) THEN 'FAIL: not SECURITY DEFINER'
    WHEN (SELECT has_function_privilege('anon', oid, 'EXECUTE') FROM f LIMIT 1) THEN 'FAIL: anon can execute'
    WHEN (SELECT has_function_privilege('authenticated', oid, 'EXECUTE') FROM f LIMIT 1) THEN 'FAIL: authenticated can execute'
    WHEN NOT (SELECT has_function_privilege('service_role', oid, 'EXECUTE') FROM f LIMIT 1) THEN 'FAIL: service_role cannot execute'
    WHEN (SELECT count(*) FROM f, aclexplode(COALESCE((SELECT proacl FROM pg_proc WHERE oid = f.oid),
                                                      acldefault('f', (SELECT proowner FROM pg_proc WHERE oid = f.oid)))) a
           WHERE a.grantee = 0) > 0 THEN 'FAIL: PUBLIC can execute'
    ELSE 'OK'
  END                                                                                    AS verdict;
-- Expected after the block: function_exists = true, overloads = 1, security_definer = true,
-- config = {search_path=public}, anon_can_execute = false, authenticated_can_execute = false,
-- service_role_can_execute = true, public_grants = 0, tenants_here = the project you meant, verdict = 'OK'.
-- Then update the STATUS line at the top of this file, and tell the session so it can confirm by behaviour
-- (an anon call to rpc/apply_weekly_shipment must be refused, 401 / 42501).
