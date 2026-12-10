-- STATUS: staging=APPLIED 2026-12-09 | prod=APPLIED 2026-12-10
--         PRODUCTION: run by Rick; recorded 2026-12-10. His report: the STEP 1 verdict started
--         'OK' (the row was not pasted). Checked from outside the same day with the public key:
--         admin_set_brand_color exists and refuses a signed-out caller (401, 42501), and the
--         signed-out lookup serves comicstore no color. STEP 2 not recorded as run.
--         STAGING: applied by Rick 2026-12-09. STEP 0 first showed the recorded body, anon and
--         authenticated grants, no admin_set_brand_color. STEP 1 verdict as pasted: 'OK - color
--         function ready (signed-in only), lookup strips color and logo from free shops';
--         free_shops_with_something_to_strip = 3 (the header below predicted 2); shops_here:
--         demoshop, five pw-* test shops, raysandjudys, riverside-comics. STEP 2 not run.
-- (F105) This line is the applied-state record. Update it the moment you run this file, with the REAL
-- state and no qualifier the regex cannot see: /promote-prod step 0 matches prod=(APPLIED|N/A).
-- ============================================================================
-- Store accent color: admin_set_brand_color(p_hex) -> void, and
-- resolve_tenant_by_slug(p_slug) no longer serves a free shop's color or logo.
--
-- Plan: docs/store-contact-and-colors.md, step S4 (decisions D2 and D4).
-- Prepared 2026-12-09. Operator: Rick (Supabase SQL Editor).
--
-- Order: STAGING FIRST. Production BEFORE the S4 client reaches it.
-- Safe with the code that is live today: no page calls the new function yet, and
-- the only change the current client can see is that a FREE shop's sign-in page
-- loses its custom color (it already hides the logo).
--
-- HOW TO RUN. Select one step's lines and press Run.
--   STEP 0  read only: confirm what the live lookup looks like before replacing it
--   STEP 1  the change, ending in ONE verdict row
--   STEP 2  PRODUCTION ONLY, LATER: clear the demo shop's stored green
--           (commented out, so running the whole file never runs it)
-- ============================================================================


-- ── STEP 0 — READ ONLY. Run first, on each environment. ─────────────────────
-- EXPECTED: exactly ONE row, resolve_tenant_by_slug (no admin_set_brand_color), with
--   returns          = TABLE(id uuid, slug text, display_name text, branding jsonb)
--   security_definer = true
--   settings         = {"search_path=public, pg_temp"}
--   grants           = includes anon=X and authenticated=X
--   body             = SELECT t.id, t.slug, t.display_name, t.branding
--                      FROM public.tenants t WHERE t.slug = p_slug;
-- If the body or the return list differs, STOP and send the row back:
-- STEP 1 would overwrite whatever is there.
SELECT p.proname                       AS function,
       pg_get_function_result(p.oid)   AS returns,
       p.prosecdef                     AS security_definer,
       p.proconfig                     AS settings,
       p.proacl::text                  AS grants,
       btrim(p.prosrc, E' \n\r\t')     AS body
FROM pg_proc p
WHERE p.pronamespace = 'public'::regnamespace
  AND p.proname IN ('resolve_tenant_by_slug', 'admin_set_brand_color')
ORDER BY p.proname;


-- ── STEP 1 — THE CHANGE. Select from BEGIN through the verdict query. ───────

BEGIN;

-- (a) The one write path for a shop's color. The shop is derived from
-- current_tenant_id() inside the function, never from a parameter.
-- Accepts '#RRGGBB', or NULL to clear (the shop goes back to platform red).
-- Refuses: not a signed-in admin (42501); a shop that is not on the paid plan
-- (42501); any other text (22023). Touches branding.primary_color and nothing
-- else: no other branding key, no other column.
CREATE OR REPLACE FUNCTION public.admin_set_brand_color(p_hex text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_tenant uuid := public.current_tenant_id();
BEGIN
  -- store-contact S4 (docs/store-contact-and-colors.md)
  IF v_tenant IS NULL OR NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'Only a signed-in admin can change the store color' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenants t WHERE t.id = v_tenant AND t.plan = 'pro') THEN
    RAISE EXCEPTION 'A store color is part of the Branded plan' USING ERRCODE = '42501';
  END IF;
  IF p_hex IS NOT NULL AND p_hex !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'The color must look like #RRGGBB' USING ERRCODE = '22023';
  END IF;

  UPDATE public.tenants SET
    branding = CASE
      WHEN p_hex IS NULL THEN branding - 'primary_color'
      ELSE jsonb_set(COALESCE(branding, '{}'::jsonb), '{primary_color}', to_jsonb(p_hex), true)
    END
  WHERE id = v_tenant;
END
$$;

REVOKE ALL ON FUNCTION public.admin_set_brand_color(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_brand_color(text) TO authenticated;

-- (b) The signed-out lookup (D4). Same signature, same attributes, same grants
-- (CREATE OR REPLACE keeps them); only the branding expression changes. `plan`
-- is still never returned.
CREATE OR REPLACE FUNCTION public.resolve_tenant_by_slug(p_slug text)
  RETURNS TABLE (id uuid, slug text, display_name text, branding jsonb)
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    -- store-contact S4: only a paid shop serves its own color and logo.
    SELECT t.id, t.slug, t.display_name,
           CASE WHEN t.plan = 'pro' THEN t.branding
                ELSE t.branding - 'primary_color' - 'logo_url'
           END
    FROM public.tenants t
    WHERE t.slug = p_slug;
  $$;

COMMIT;

-- VERDICT (the one result to paste back). It reads the lookup's real output for
-- every shop, so it says FAIL if either half did not land.
--
-- EXPECTED: verdict starts 'OK'.
--   free_shops_with_something_to_strip: staging 2 (two old test shops),
--   production 1 (comicstore, until STEP 2). If it reads 0, the "free shop is
--   stripped" check had nothing to test.
WITH f AS (
  SELECT to_regprocedure('public.admin_set_brand_color(text)')  AS color_fn,
         to_regprocedure('public.resolve_tenant_by_slug(text)') AS lookup_fn
), lk AS (
  SELECT t.plan, t.branding AS stored, r.branding AS served
  FROM public.tenants t
  CROSS JOIN LATERAL public.resolve_tenant_by_slug(t.slug) r
), n AS (
  SELECT
    count(*) FILTER (WHERE plan <> 'pro' AND (served ? 'primary_color' OR served ? 'logo_url')) AS free_still_served,
    count(*) FILTER (WHERE plan <> 'pro' AND (stored ? 'primary_color' OR stored ? 'logo_url')) AS free_to_strip,
    count(*) FILTER (WHERE plan =  'pro' AND served IS DISTINCT FROM stored)                    AS paid_changed,
    count(*) FILTER (WHERE plan <> 'pro' AND served IS DISTINCT FROM (stored - 'primary_color' - 'logo_url')) AS free_other_changed
  FROM lk
)
SELECT
  CASE
    WHEN f.color_fn IS NULL THEN 'FAIL - admin_set_brand_color was not created'
    WHEN NOT (SELECT p.prosecdef FROM pg_proc p WHERE p.oid = f.color_fn)
      THEN 'FAIL - admin_set_brand_color is not SECURITY DEFINER'
    WHEN has_function_privilege('anon', f.color_fn, 'EXECUTE')
      THEN 'FAIL - anon can execute admin_set_brand_color'
    WHEN NOT has_function_privilege('authenticated', f.color_fn, 'EXECUTE')
      THEN 'FAIL - a signed-in user cannot execute admin_set_brand_color'
    WHEN (SELECT p.prosrc FROM pg_proc p WHERE p.oid = f.lookup_fn) NOT LIKE '%store-contact S4%'
      THEN 'FAIL - the signed-out lookup still has the old body'
    WHEN NOT has_function_privilege('anon', f.lookup_fn, 'EXECUTE')
      OR NOT has_function_privilege('authenticated', f.lookup_fn, 'EXECUTE')
      THEN 'FAIL - the signed-out lookup lost a grant'
    WHEN n.free_still_served > 0 THEN 'FAIL - a free shop color or logo is still served'
    WHEN n.paid_changed > 0 THEN 'FAIL - a paid shop is served something different from what is stored'
    WHEN n.free_other_changed > 0 THEN 'FAIL - the lookup changed more than color and logo'
    ELSE 'OK - color function ready (signed-in only), lookup strips color and logo from free shops'
  END AS verdict,
  n.free_to_strip AS free_shops_with_something_to_strip,
  (SELECT string_agg(slug, ', ' ORDER BY slug) FROM public.tenants) AS shops_here
FROM f, n;


-- ── STEP 2 — PRODUCTION ONLY, LATER (D2). NOT part of the staging run. ──────
-- Removes comicstore's stored #00FF00 so the demo shop is back on platform red.
-- (After STEP 1 its sign-in page already ignores it, and the S4 client ignores
-- it when signed in; this clears the stored value.)
-- Remove the leading dashes from the four lines and run them alone.
-- EXPECTED: 1 row, comicstore | free | color_after NULL.
--
-- UPDATE public.tenants
--    SET branding = branding - 'primary_color'
--  WHERE slug = 'comicstore' AND plan = 'free' AND branding->>'primary_color' = '#00FF00'
--  RETURNING slug, plan, branding->>'primary_color' AS color_after;


-- ── SMOKE ───────────────────────────────────────────────────────────────────
-- admin_set_brand_color cannot be exercised here: the Editor runs as postgres,
-- auth.uid() is NULL, so it refuses. It is checked as real signed-in users
-- outside the Editor (paid admin allowed; free admin, non-admin and anon
-- refused; bad text refused; only branding.primary_color changes).


-- ── ROLLBACK ────────────────────────────────────────────────────────────────
-- The lookup, back to the body recorded in S0 Q3:
-- CREATE OR REPLACE FUNCTION public.resolve_tenant_by_slug(p_slug text)
--   RETURNS TABLE (id uuid, slug text, display_name text, branding jsonb)
--   LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp
--   AS $$ SELECT t.id, t.slug, t.display_name, t.branding FROM public.tenants t WHERE t.slug = p_slug; $$;
-- The color function (only after the S4 client is reverted):
-- DROP FUNCTION IF EXISTS public.admin_set_brand_color(text);
-- STEP 2, if ever wanted back:
-- UPDATE public.tenants SET branding = jsonb_set(COALESCE(branding, '{}'::jsonb), '{primary_color}', '"#00FF00"') WHERE slug = 'comicstore';
