-- STATUS: staging=APPLIED 2026-12-28 | prod=APPLIED 2026-12-28
-- (F105) This line is the applied-state record. Update it the moment you run this file. Keep it on ONE line.
-- EVIDENCE (staging, 2026-12-28, pasted by Rick from the SQL Editor): pre-check false / 0 / date; probe before the change
-- "DATE MOVES NOT APPLIED"; verdict true / 1 / authenticated:SELECT / trg_catalog_record_date_move:O; shops
-- demoshop,raysandjudys,riverside-comics; probe after the change "DATE MOVES PASS: checks 1 2 3 4 5 6 7 8".
-- EVIDENCE (PRODUCTION, 2026-12-28): Rick pasted the probe before ("DATE MOVES NOT APPLIED") and after ("DATE MOVES PASS:
-- checks 1 2 3 4 5 6 7 8"). The pre-check and verdict were not pasted. Checked from outside with the public key: production
-- answers 42501 permission denied for this table and PGRST205 not found for a made-up name, so the table is there and
-- signed-out visitors are refused.
-- =====================================================================
-- catalog_date_moves: remember a title's previous in-store date
-- Plan: docs/plans/import-automation.md, section A (PR 2). Operator: Rick (Supabase SQL Editor).
--
-- WHY. When a distributor moves a book, the bagging list filters on the new date and the title silently leaves the
-- old week. Nothing stores the old date. This table does, and a trigger fills it, so every route is caught: the
-- date step, the import, or a fix typed by hand. PR 3 reads it on the bagging list. Until then nothing reads it.
--
-- WHAT IT DOES NOT DO. No backfill: history starts when this is applied. It changes no existing row or column.
--
-- ORDER, on staging first, then on production. Each numbered block is its OWN run (the SQL Editor shows only the
-- last statement's result).
-- If the editor asks about row level security, choose to run WITHOUT its help: the script sets it itself.
--   1. PRE-CHECK    2. PROBE (must fail)    3. THE CHANGE    4. VERDICT    5. PROBE again (must pass)
-- =====================================================================


-- ── 1. PRE-CHECK (read-only) ─────────────────────────────────────────
SELECT
  to_regclass('public.catalog_date_moves') IS NOT NULL                       AS table_already_exists,
  (SELECT count(*) FROM pg_trigger
    WHERE tgrelid = 'public.catalog'::regclass AND NOT tgisinternal)         AS triggers_on_catalog,
  (SELECT data_type FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'catalog'
      AND column_name = 'on_sale_date')                                      AS on_sale_date_type,
  (SELECT string_agg(slug, ',' ORDER BY slug) FROM public.tenants
    WHERE slug NOT LIKE 'pw-%')                                              AS tenants_here;
-- Expected: false, 0, date, and the project you meant:
--   staging = demoshop,raysandjudys,riverside-comics ; production = comicstore,rjbookstop (newer shops may appear)
-- STOP if the table exists, catalog already has a trigger, or the shops are not the ones you expect.


-- ── 2 and 5. THE PROBE (writes nothing) ──────────────────────────────
-- It always ends in a red error, and that error undoes everything it did. READ THE TEXT:
--   before the change:  DATE MOVES NOT APPLIED
--   after the change:   DATE MOVES PASS: checks 1 2 3 4 5 6 7 8
-- Any other text, or a missing number, is a fail. A missing 6 or 7 means this project has no second shop admin or
-- no ordinary customer to test with: say so, do not call that check passed.
DO $$
DECLARE
  v_cat uuid; v_home uuid; v_old date; v_new date;
  v_admin uuid; v_customer uuid; v_other_admin uuid;
  v_n int; v_ran text := '';
BEGIN
  IF to_regclass('public.catalog_date_moves') IS NULL THEN
    RAISE EXCEPTION 'DATE MOVES NOT APPLIED: the table does not exist';
  END IF;

  -- Values are set with := on purpose. The Supabase editor reads "SELECT ... INTO name" as creating a table and
  -- adds its own lines in the middle of the block, which breaks it (seen on staging, 2026-12-28).
  v_admin := (SELECT u.id FROM user_profiles u
    WHERE u.is_admin AND EXISTS (SELECT 1 FROM catalog c WHERE c.tenant_id = u.tenant_id AND c.on_sale_date IS NOT NULL)
    ORDER BY (SELECT count(*) FROM catalog c WHERE c.tenant_id = u.tenant_id) DESC, u.id LIMIT 1);
  v_home        := (SELECT tenant_id FROM user_profiles WHERE id = v_admin);
  v_customer    := (SELECT id FROM user_profiles WHERE tenant_id =  v_home AND NOT COALESCE(is_admin, false) ORDER BY id LIMIT 1);
  v_other_admin := (SELECT id FROM user_profiles WHERE tenant_id <> v_home AND is_admin ORDER BY id LIMIT 1);
  v_cat := (SELECT id FROM catalog WHERE tenant_id = v_home AND on_sale_date IS NOT NULL ORDER BY id LIMIT 1);
  v_old := (SELECT on_sale_date FROM catalog WHERE id = v_cat);
  IF v_cat IS NULL THEN RAISE EXCEPTION 'DATE MOVES PROBE CANNOT RUN: no shop has both an admin and a dated title'; END IF;
  v_new := v_old + 7;

  -- 1. A changed date is recorded once, with the right old date, new date and shop.
  UPDATE catalog SET on_sale_date = v_new WHERE id = v_cat;
  v_n := (SELECT count(*) FROM catalog_date_moves
   WHERE catalog_id = v_cat AND tenant_id = v_home AND old_date = v_old AND new_date = v_new AND moved_at = now());
  IF v_n <> 1 THEN RAISE EXCEPTION 'DATE MOVES FAIL 1: expected 1 row for the move, found %', v_n; END IF;
  v_ran := v_ran || ' 1';

  -- 2. Changing something else records nothing.
  UPDATE catalog SET title = title || ' (probe)' WHERE id = v_cat;
  -- 3. Writing the same date again records nothing.
  UPDATE catalog SET on_sale_date = v_new WHERE id = v_cat;
  v_n := (SELECT count(*) FROM catalog_date_moves WHERE catalog_id = v_cat AND moved_at = now());
  IF v_n <> 1 THEN RAISE EXCEPTION 'DATE MOVES FAIL 2/3: an unchanged date was recorded (% rows)', v_n; END IF;
  v_ran := v_ran || ' 2 3';

  -- 4. A date being cleared, or filled in for the first time, is not a move.
  UPDATE catalog SET on_sale_date = NULL  WHERE id = v_cat;
  UPDATE catalog SET on_sale_date = v_new WHERE id = v_cat;
  v_n := (SELECT count(*) FROM catalog_date_moves WHERE catalog_id = v_cat AND moved_at = now());
  IF v_n <> 1 THEN RAISE EXCEPTION 'DATE MOVES FAIL 4: a blank date was recorded as a move (% rows)', v_n; END IF;
  v_ran := v_ran || ' 4';

  -- 5. The shop's own admin can read it.
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  v_n := (SELECT count(*) FROM catalog_date_moves WHERE catalog_id = v_cat);
  EXECUTE 'RESET ROLE';
  IF v_n < 1 THEN RAISE EXCEPTION 'DATE MOVES FAIL 5: the shop''s own admin cannot read the move'; END IF;
  v_ran := v_ran || ' 5';

  -- 6. Another shop's admin cannot.
  IF v_other_admin IS NOT NULL THEN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_other_admin, 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    v_n := (SELECT count(*) FROM catalog_date_moves WHERE catalog_id = v_cat);
    EXECUTE 'RESET ROLE';
    IF v_n <> 0 THEN RAISE EXCEPTION 'DATE MOVES FAIL 6: another shop''s admin can read the move'; END IF;
    v_ran := v_ran || ' 6';
  END IF;

  -- 7. An ordinary customer cannot.
  IF v_customer IS NOT NULL THEN
    PERFORM set_config('request.jwt.claims', json_build_object('sub', v_customer, 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    v_n := (SELECT count(*) FROM catalog_date_moves);
    EXECUTE 'RESET ROLE';
    IF v_n <> 0 THEN RAISE EXCEPTION 'DATE MOVES FAIL 7: a customer can read moves'; END IF;
    v_ran := v_ran || ' 7';
  END IF;

  -- 8. Nobody writes it from the app, and a signed-out visitor has no access at all.
  IF has_table_privilege('authenticated', 'public.catalog_date_moves', 'INSERT, UPDATE, DELETE, TRUNCATE')
     OR has_table_privilege('anon', 'public.catalog_date_moves', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE') THEN
    RAISE EXCEPTION 'DATE MOVES FAIL 8: the app or a signed-out visitor holds a privilege it should not';
  END IF;
  v_ran := v_ran || ' 8';

  RAISE EXCEPTION 'DATE MOVES PASS: checks% (nothing was written: this error undoes the probe)', v_ran;
END $$;


-- ── 3. THE CHANGE (run as one block) ─────────────────────────────────
BEGIN;

CREATE TABLE public.catalog_date_moves (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid        NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  catalog_id  uuid        NOT NULL REFERENCES public.catalog(id) ON DELETE CASCADE,
  old_date    date        NOT NULL,
  new_date    date        NOT NULL,
  moved_at    timestamptz NOT NULL DEFAULT now()
);
-- "What left this week?" and "where did this title come from?" (the bagging list's two questions).
CREATE INDEX idx_catalog_date_moves_tenant_old ON public.catalog_date_moves (tenant_id, old_date);
CREATE INDEX idx_catalog_date_moves_catalog    ON public.catalog_date_moves (catalog_id, moved_at DESC);

ALTER TABLE public.catalog_date_moves ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read tenant date moves" ON public.catalog_date_moves
  FOR SELECT TO authenticated
  USING (current_user_is_admin() AND tenant_id = current_tenant_id());

REVOKE ALL ON public.catalog_date_moves FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.catalog_date_moves TO authenticated;
GRANT ALL    ON public.catalog_date_moves TO service_role;

CREATE FUNCTION public.record_catalog_date_move()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- SECURITY DEFINER: the row is recorded whoever changed the date; no role needs INSERT on the table.
  INSERT INTO catalog_date_moves (tenant_id, catalog_id, old_date, new_date)
  VALUES (NEW.tenant_id, NEW.id, OLD.on_sale_date, NEW.on_sale_date);
  RETURN NULL;   -- AFTER trigger: the return value is ignored
END;
$function$;

-- F124: only the trigger calls it. REVOKE FROM PUBLIC alone does not strip Supabase's defaults.
REVOKE ALL ON FUNCTION public.record_catalog_date_move() FROM PUBLIC, anon, authenticated;

-- The comparison is false when either date is blank, so clearing a date or filling one in is not a move.
CREATE TRIGGER trg_catalog_record_date_move
  AFTER UPDATE OF on_sale_date ON public.catalog
  FOR EACH ROW
  WHEN (OLD.on_sale_date <> NEW.on_sale_date)
  EXECUTE FUNCTION public.record_catalog_date_move();

COMMIT;


-- ── 4. VERDICT (read-only) ───────────────────────────────────────────
SELECT
  (SELECT relrowsecurity FROM pg_class
    WHERE oid = to_regclass('public.catalog_date_moves'))                    AS rls_enabled,
  (SELECT count(*) FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'catalog_date_moves')        AS policies,
  (SELECT string_agg(grantee || ':' || privilege_type, ',' ORDER BY grantee, privilege_type)
     FROM information_schema.role_table_grants
    WHERE table_schema = 'public' AND table_name = 'catalog_date_moves'
      AND grantee IN ('anon', 'authenticated', 'PUBLIC'))                    AS app_grants,
  (SELECT string_agg(tgname || ':' || tgenabled::text, ',') FROM pg_trigger
    WHERE tgrelid = 'public.catalog'::regclass AND NOT tgisinternal)         AS catalog_triggers,
  (SELECT string_agg(slug, ',' ORDER BY slug) FROM public.tenants
    WHERE slug NOT LIKE 'pw-%')                                              AS tenants_here;
-- Expected: true, 1, authenticated:SELECT, trg_catalog_record_date_move:O, and the project you meant.
-- Before the change this returns NULL, 0, NULL, NULL, so a run that did not land cannot read as a pass.


-- ── ROLLBACK ─────────────────────────────────────────────────────────
-- Dropping only the trigger stops recording and keeps the history:
--   DROP TRIGGER trg_catalog_record_date_move ON public.catalog;
-- Removing everything LOSES the recorded history:
--   BEGIN;
--   DROP TRIGGER IF EXISTS trg_catalog_record_date_move ON public.catalog;
--   DROP FUNCTION IF EXISTS public.record_catalog_date_move();
--   DROP TABLE IF EXISTS public.catalog_date_moves;
--   COMMIT;
