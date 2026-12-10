# Store contact details and store colors in Settings

**STATUS:** COMPLETE — all four steps on production; **S4 PROMOTED 2026-12-10 (PR #207, merge `b21a790`), SQL applied on both environments, served bytes verified, Rick reports the smoke green** (the optional clearing of `comicstore`'s stored green, SQL STEP 2, is not recorded as run) *(read "IN PROGRESS" until then)*. S1 DONE on both environments (staging 2026-11-10 `330af30`; production 2026-11-10, PR #185, merge `cd264bd`); production data fill NOT confirmed (a 2026-12-08 production read was refused by the session's permission check); **S2 MERGED INTO `staging` 2026-12-09 (PR #198, rebased onto the F184 merge, PR #195) and ON `main` the same day (promotion PR #205), as SOURCE ONLY, and then DEPLOYED to staging and production the same day (2026-12-09, `verify_jwt` unchanged, artifacts hash-equal to `main`, first real send on production pending)**; **S3 PROMOTED TO PRODUCTION 2026-12-09 (PR #205; staging `64cded6`), served bytes verified byte-identical to `main` on both hostnames, the write-smoke and a look at one production footer and print reported done by Rick 2026-12-09 (his word, no details; not observed here)**; **S4 MERGED INTO `staging` 2026-12-09 (PR #206; staging `147d319`), full suite on the deployed bytes 171 passed, 1 skipped, 0 failed, S4 browser checks 77/77; ~~NOT promoted, and its SQL is applied on staging only~~ promoted the next day, see the start of this line (record in § 3 S4)** *(read "S4 BUILT ... as draft PR #206, NOT merged, NOT deployed" until the merge later that day, and "S4 NOT STARTED" before that)* · staging=2026-11-10 (S1), 2026-12-08 (S3), 2026-12-09 (S2 source only; S4) · prod=2026-11-10 (S1), 2026-12-09 (S3 web; S2 source only), 2026-12-10 (S4) · PR=#185 (S1), #198 (S2), #205 (S3 promotion), #206 (S4), #207 (S4 promotion) · findings=— (no ID consumed by S1, S2 or S3; CLAUDE.md holds the next free ID). *(Read "S2 BUILT as draft PR #198, NOT merged" until 2026-12-09; before that "... S2, S3, S4 NOT STARTED" until S3 reached staging, and "NOT STARTED ... next is S0" until the S1 promotion.)*

Replaces the Settings rail's **Email Templates "Soon"** entry. Since F72 G-F (2026-11-07) every
email already uses each shop's own name, so there is no template left to unblock. What is missing
is the shop's own **contact details** (and, asked for 2026-11-10, its **color**), which today are
either hardcoded to Ray & Judy's or settable only by the operator in SQL.

Owner records: `docs/f72-multi-tenant-branding.md` (§ 0.1 tier table, Q2 website), 
`docs/f72-g-f-mail-and-signup-gate.md` (Q13 catalog-email address, **Q14 paid footer literal**),
`docs/admin-settings-catalog-visibility.md` (the Settings page), `docs/technical-reference.md` § 4.1.

---

## 1. What exists today (measured 2026-11-10 unless noted)

### 1.1 Contact details are hardcoded for the paid tier

- **Emails:** all six mail functions carry `PAID_CONTACT_HTML = '40 W Main St. Rockaway, NJ 07866
  &middot; (973) 586-9182'` (`approve-customer:29`, `invite-customer:17`, `notify-customers:14`,
  `reset-password:16`, `send-my-list:14`) or the same text inline (`register-customer:311`, `:315`).
  Used for any `plan = 'pro'` shop. This was decision **Q14** ("keep the literal ... a second paid
  tenant then needs the database-driven footer in all six functions plus the `rjbookstop` data fill;
  record that in the onboarding runbook"). **The runbook note was never written** (added with this
  plan, `tenant-onboarding-runbook.md` Step 3).
- **Web and print:** about 20 places across 8 pages, all paid-only, all Ray & Judy's:
  - footer `· Rockaway, NJ` on the seven nav pages (`catalog.html:293`, `mylist.html:721`,
    `arrivals.html:609`, `subscriptions.html:346`, `admin.html:663`, `analytics.html:596`,
    `settings.html:642`);
  - phone in the pending / paused banners (`catalog.html:352`, `:380`; `mylist.html:862`, `:870`;
    `subscriptions.html:457`, `:465`), the pickup notice (`mylist.html:589`), the arrivals poster
    (`arrivals.html:563`, `:596`) and the print headers (`arrivals.html:1005`, `mylist.html:1507`,
    `admin.html:4996`);
  - `rjbookstop.com` on the prints (`admin.html:4996`, `:6423`, `:6707`; Q2, no field exists).
- **So a second paid shop would show and email Ray & Judy's address, phone and website.** Correct
  today only because Ray & Judy's is the only `pro` shop.

### 1.2 The columns half exist, and nothing in the app writes them

`tenants.contact_phone` and `tenants.location` exist (§ 4.1). Only `register-tenant` sets them, at
creation. Measured 2026-09-01 (not re-read): production `rjbookstop` has both **NULL**; staging
`raysandjudys` has `973-586-9182` / `Rockaway, NJ`; production `comicstore` `555-555-5555` /
`New Jersey`. There is no street-address or website column.

`notify-customers` (the catalog email) needs a postal address on both tiers (Q13): a free shop with
no `location` gets **422, nothing sent**, and no screen lets the shop fix it.

### 1.3 Colors

- One per-shop color exists: `tenants.branding.primary_color` (`#RRGGBB`). `Branding.apply()`
  (`app.js:241-260`) copies it into `--accent` and `--accent-dim`, and sets `--accent-hover` to the
  **same** value (so hover shows no change for a custom color). Every other color (backgrounds,
  text, Lunar blue, PRH purple, success, warning, error red) is fixed in `style.css:14-36`.
- **Set only by SQL.** No screen writes it.
- **Not tier-gated, contrary to the F72 tier table** (§ 0.1: free = "`primary_color`/`logo_url` are
  **never** applied") and the pricing copy (`index.html:261`: the paid plan gets "your logo and
  colors"). **Seen live 2026-11-10, production, signed out:** `comicstore.pulllist.app` (free)
  renders `--accent: #00FF00`. White button text on `#00FF00` is about 1.4:1.
- **The anon front door never knows the plan** (`resolve_tenant_by_slug` returns `id, slug,
  display_name, branding`; `plan` is kept off the anon path on purpose). So `[data-paid-only]` hides
  the logo for every shop there. **Seen live 2026-11-10: `rjbookstop.pulllist.app` signed out has
  its logo wrapper at `display: none`**, i.e. the paying shop's own sign-in page shows no logo. The
  code comment calls this the fail-closed direction; it is a cost, not a defect.
- **Readability, computed (WCAG contrast):** white text on the platform red `#e8321c` is **4.28:1**;
  `#e8321c` on the card background `#181818` is **4.15:1**. Amber `#f59e0b` on white 2.15, green
  `#22c55e` 2.28, yellow `#facc15` 1.53; dark blue `#1d4ed8` on `#181818` 2.65. A shop-picked color
  needs a floor, and 4.5:1 would reject the platform's own red.
- **Hardcoded reds** (`rgba(232,50,28,…)`, `#e8321c`): about 20. Some are **decoration** that
  should follow the accent (`style.css:372-373`, `:406`, `:601`, `:1282`; `mylist.html:59`, `:99-100`,
  `:131-132`; `settings.html:119`; `index.html:327`). Others mean **danger / risk / error** and must
  stay red whatever the accent (`admin.html:2290-2291`, `:3132`, `:3636`; `analytics.html:170`,
  `:207`, `:211`, `:217`; `style.css:1976` `.alert-error`). Emails keep platform colors on both
  tiers (F72 § 0.1). `app.js:95` is the PULLLIST mark, stays.

### 1.4 Settings page defects folded into S1

- **The page still opens with "Preview — these filters are not applied yet … Nothing you do here
  changes what anyone sees today"** (`settings.html:267`), served by production today. True at S2
  (2026-09-23), false since PR #159 (2026-09-29).
- **Page count assumes 46 rows per printed page** (`settings.html:330`, `:664`); the real print
  runs 44.0-44.3 (`admin-settings-catalog-visibility.md` § 5.2), so October predicts 49 pages for a
  50-page print.

---

## 2. Decisions

**All four ANSWERED 2026-11-10: Rick said "defaults", so each takes the recommended column.**

| # | Question | Recommended (default if Rick says "defaults") |
|---|---|---|
| **D1** | Is the color picker part of this work, and how many colors? | **Yes, one accent color.** Everything else stays platform-fixed |
| **D2** | Can a free shop pick a color? | **No, paid only** (pricing copy and F72 § 0.1). Consequence: `comicstore` (demo only) goes back to platform red |
| **D3** | Phone format | **One value, shown everywhere exactly as typed.** Ray & Judy's print sheets change from `973-586-9182` to `(973) 586-9182` (the emails already use the latter) |
| **D4** | Show a paid shop's logo and color on its signed-out sign-in page? | **Yes**, by having `resolve_tenant_by_slug` strip `primary_color` and `logo_url` for non-paid shops server-side (no `plan` exposed). Brings back Ray & Judy's logo there |

Defaults taken without asking (design rules):

- **Where it lives: `tenants` columns, written through admin RPCs.** The page already reads
  `tenants` on every load (`app.js:145`), so the footer and banners cost no extra request (an
  `app_settings` key would add one per page). The mail functions already read `tenants`.
  Writes go through narrow `SECURITY DEFINER` RPCs that touch only their own fields of the
  caller's own shop, never `plan` or `slug`, whatever the `tenants` UPDATE policy allows
  (the promo-banner plan avoided whole-row `tenants` writes for the same reason).
- **Fields:** phone (`contact_phone`), street address as printed on emails and sheets (new
  `postal_address`), town for the page footer (`location`, e.g. "Rockaway, NJ"), website (new
  `website`). **This supersedes Q2's `branding.website`** (a column the RPC writes and the
  functions can select; nothing on the anon path needs it).
- **Tier rules are unchanged:** paid shows phone, address, town, website; free shows the name, and
  the catalog email alone shows the address. A free shop may still enter all four (the catalog
  email needs the address); the panel says which ones its plan shows.
- **An empty field omits its line. Never fall back to Ray & Judy's text.**
- **No editor for email wording.** The sign-in and reset emails carry one-time links; shop-edited
  HTML is an injection and spam-filter risk for little gain.
- **Color readability floor: 3:1 against white (button text) AND against `#181818`** (cards).
  The platform red passes (4.28 / 4.15). Below the floor, Save is disabled with the reason shown.

---

## 3. Steps

Each step is its own staging build and its own `/promote-prod`. **Until S2 and S3 are on
production, do not set `plan = 'pro'` on any shop but Ray & Judy's** (runbook warning, Step 3).

### S0 — Read-only baseline (Rick-run, both projects, SQL Editor)

```sql
-- Q1: contact fields and branding keys per shop (public shop info, no secrets)
SELECT slug, plan, contact_phone, location,
       (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(COALESCE(branding, '{}'::jsonb)) AS k) AS branding_keys,
       branding->>'primary_color' AS primary_color
FROM public.tenants ORDER BY slug;

-- Q2: the names this plan adds are free (expect 0 rows each)
SELECT column_name FROM information_schema.columns
 WHERE table_schema = 'public' AND table_name = 'tenants' AND column_name IN ('postal_address', 'website');
SELECT proname FROM pg_proc
 WHERE pronamespace = 'public'::regnamespace AND proname IN ('admin_set_store_contact', 'admin_set_brand_color');

-- Q3: the live anon lookup body, so S4 edits what is actually deployed
SELECT pg_get_functiondef('public.resolve_tenant_by_slug(text)'::regprocedure);
```

Stop if Q2 returns any row.

**S0 results.** *Staging, 2026-11-10 (Rick-run; Q1 and Q2 as one combined query):* names free (0 / 0 on
every row). `raysandjudys` `pro`, phone `973-586-9182`, town `Rockaway, NJ`, branding keys
`promo_banner`, no color. `demoshop` `free`, `555-0100`, `Springfield, IL`, no branding.
`riverside-comics` and the four `pw-*` fixtures `free`; **`pw-2d3c4d60` and `pw-fc2e3fc7` carry
`primary_color` `#123456`** (Playwright fixtures; **at S4, check whether the local branding spec asserts
a FREE fixture's color applies, since D2 makes that false**; `#123456` also fails the 3:1 card floor).
Q3 body: `SELECT t.id, t.slug, t.display_name, t.branding FROM public.tenants t WHERE t.slug = p_slug`
(matches § 6.9). An unlabelled paste of the same Q3 output arrived too; it may be production's.
*Production, 2026-11-10 (Rick-run, the Q1+Q2 combined query):* `comicstore` `free`, `555-555-5555`,
`New Jersey`, branding keys `display_name`, `primary_color` (`#00FF00`); `rjbookstop` `pro`, phone and
town both **null**, branding keys `promo_banner`, no color. **The names check did NOT run before the S1
file:** it read `names_taken_cols` 2 and `names_taken_funcs` 1, so the S1 SQL had already been applied
on production when it ran. Run down, not assumed: an anonymous probe found `admin_set_store_contact` with
its four-argument signature refused by the grant (`permission denied for function`, 401) and no
`admin_set_brand_color`, and the S1 verdict query then read OK. So a pre-existing production object
using these names was never ruled out by the check itself; it is ruled out because the one function
present carries the S1 body marker and staging, which had the same history, read 0 / 0.

### S1 — Columns, the contact RPC, the Store contact panel, data fill (staging, then production)

**SQL** (file `docs/sql/<date>-store-contact.sql` at build time, STATUS line per F105; staging first):

```sql
BEGIN;
ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS postal_address text,
  ADD COLUMN IF NOT EXISTS website        text;

CREATE OR REPLACE FUNCTION public.admin_set_store_contact(
  p_phone text, p_postal_address text, p_town text, p_website text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp
AS $$
DECLARE v_tenant uuid := public.current_tenant_id();
BEGIN
  IF v_tenant IS NULL OR NOT public.current_user_is_admin() THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;
  IF length(coalesce(p_phone, '')) > 40 OR length(coalesce(p_postal_address, '')) > 200
     OR length(coalesce(p_town, '')) > 80 OR length(coalesce(p_website, '')) > 120 THEN
    RAISE EXCEPTION 'value too long' USING ERRCODE = '22001';
  END IF;
  UPDATE public.tenants SET
    contact_phone  = NULLIF(btrim(p_phone), ''),
    postal_address = NULLIF(btrim(p_postal_address), ''),
    location       = NULLIF(btrim(p_town), ''),
    website        = NULLIF(btrim(p_website), ''),
    updated_at     = now()
  WHERE id = v_tenant;
END $$;

REVOKE ALL ON FUNCTION public.admin_set_store_contact(text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_store_contact(text, text, text, text) TO authenticated;
COMMIT;
```

The SQL file adds a verdict query (one definition, `SECURITY DEFINER`, `search_path` pinned, both
columns present) that prints FAIL when the function or a column is missing, not a return signature.

**Client (`settings.html`, `app.js`):**
1. Rail: "Email Templates · Soon" becomes **Store contact** (live link). Branding keeps the page
   banner and catalog banner (and gains the accent color in S4).
2. Panel: four fields, Save / Discard like the banner panels, "last saved" from `tenants.updated_at`,
   per-field note of where it appears on this shop's plan, and a read-only preview of the page footer
   and the email footer as they will read. All rendering via `textContent` / `escapeHtml`.
   Client-side: phone accepts digits, spaces and `()+-.` only; website is stored without `https://`.
3. ~~`TenantContext`'s select (`app.js:145`) gains `contact_phone, location, postal_address, website`.~~
   **MOVED TO S3 (decided while building, 2026-11-10).** The panel reads the four columns itself, so
   S1 does not touch `app.js` at all. Widening `TenantContext` in S1 would have made EVERY signed-in
   page's tenant read fail on any environment where the S1 SQL had not yet run (a missing column is
   a 400), whereas the panel alone fails closed: it shows "could not be read" and disables Save.
4. **Separate commit:** remove the stale preview warning and its comment (`settings.html:264-272`) and fix
   the page estimate. ~~`ROWS_PER_PAGE = 44`~~ **44.5, not 44:** `ceil(rows / 44)` still gets four of the
   six measured prints wrong; any value from 44.31 to 44.95 matches all six, and the old 46 matched none.
   Label: "pages · about 44 rows each".

**Built 2026-11-10 on `feature/store-contact-s1`** (`6e1ab7c` the warning and estimate, `d1c64ac` the
panel and the SQL file). Local harness `playwright/store-contact-verify.mjs` (local-only): pre-SQL mode
11/11 on the working tree; negative control `emptyonfail` red on its three checks. ~~The full V1/V2 run
waits for the SQL on staging.~~

**S1 ON STAGING 2026-11-10 (merged `--ff-only`, staging tip `330af30`; NOT promoted).** The SQL was
applied by Rick (verdict OK; file STATUS `staging=APPLIED`). V1 + V2: harness **45/45 on the working tree
and 45/45 on the deployed bytes** (served `settings.html` equal to the committed blob on 3 consecutive
polls first): anon refused 401, signed-in non-admin refused 403 / 42501, admin write read back, plan /
slug / name untouched, the other shop's row untouched, over-cap refused 22001, blank stores NULL,
invalid phone / website block Save, Discard, hostile text shown as text, reload persists, the free-plan
view at 390 px with no horizontal scroll, both shops' fields and `updated_at` restored exactly, users
gone. **Negative controls, each red on its own gate:** `emptyonfail` (3), `innerhtml` (the injected
image was actually requested), `ignoreproblems` (2), `noclean` (red because an unclean
`https://…/` website then fails validation, so Save stays off and the run stopped early; teardown
re-read clean). A screenshot showed the "How it will read" heading at body size (the label rule
matched only `<label>`); fixed in `330af30`. **Full suite on the deployed bytes: 169 passed, 1 skipped,
0 failed, 28.4 min, `EXIT=0`** (the log's own summary line). ~~**Not yet done:** Rick's staging data fill
through the panel; production SQL and promotion.~~ **Staging data fill DONE 2026-11-10 (Rick, through the
panel), read back through the service role:** phone `973-586-9182` (**the dashed form, not D3's
`(973) 586-9182`**, which matters for S2's byte-identical footer gate V3), town `Rockaway, NJ`, street
address `40 W Main St. Rockaway, NJ 07866`, website `rjbookstop.com`, `updated_at` 2026-11-10T17:58:39Z.

**S1 ON PRODUCTION 2026-11-10 (PR #185, merge `cd264bd`, merged 22:13:50Z by Rick; promotion branch
parents `427df64` main + `5edc04b` staging tip).** Rick's `/promote-prod`. SQL applied on production
FIRST (verdict OK, see S0 production above; file STATUS `prod=APPLIED`). **Gates:** step 0 empty after
the STATUS update; merge result `settings.html` == staging's copy, `app.js` and every other page
identical on both branches, `config.js` == `origin/main` (prod ref x1, staging ref x0),
`supabase/migrations/` 2 files; PR file list read on GitHub: 7 files (`settings.html` plus docs),
MERGEABLE. **Verified post-deploy:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`,
`settings.html` (`2a733af7093cf612`, the same bytes staging served when the harness ran 45/45), `app.js`,
`config.js`, `catalog`, `mylist`, `admin`, `analytics` and `style.css` byte-identical to `origin/main`;
markers `admin_set_store_contact` x3, `id="contact-panel"` x1, `href="#store-contact"` x1,
`sc-rollout-note` x1, `ROWS_PER_PAGE = 44.5` x1, `preview-banner` x0; the one remaining
"Email Templates" is the panel's own code comment (the rail entry is gone). **Write-smoke skipped:**
admin-only Settings page, the diff never touches `Preorders` or the reserve path. **Not verified:** the
panel has not been used on production (no save there yet), Chromium only. **Still owed: the production
data fill** (Rick, through the panel), then a service-role read-back; Rick's phone-format choice for it
(D3's `(973) 586-9182` keeps S2's emails byte-identical to today's; the dashed form is what staging holds).

**Observed during S1, staging only, NOT changed (Rick's call pending):** the prints' "View Online"
reads `raysandjudys.pulllist.app` on staging, which does not resolve. `Tier.publicUrl()` is
`<slug>.pulllist.app`; production's slug is `rjbookstop`, which resolves (HTTP 200), and the print code
is identical on both branches, so production prints the right address. Pre-existing since F72 S3
(2026-09-04); F72 S0 had said "decide at S3 whether staging gets a provisioned hostname or is an
explicit exception", and no decision was recorded.

**Data fill, before anything reads the fields:** Rick enters Ray & Judy's values through the new
panel on each environment (this is also the panel's real test): phone `(973) 586-9182`, street
address `40 W Main St. Rockaway, NJ 07866`, town `Rockaway, NJ`, website `rjbookstop.com`. Read
back through the service role.

**Production order:** SQL → promote client → Rick fills the panel → read back.

### S2 — The six mail functions read the fields (staging, then production)

- `fetchTenantIdentity()` selects `display_name,plan,location,contact_phone,postal_address`
  (`register-customer:260` adds the same). Delete every `PAID_CONTACT_HTML` and the inline copy in
  `register-customer`.
- Paid footer = the escaped non-empty parts of `[postal_address, contact_phone]` joined with
  `' &middot; '`, so Ray & Judy's footer is **byte-identical** to today's literal after the data
  fill. `register-customer`'s "Questions? Call us at …" line appears only when a phone exists.
- `notify-customers`: postal address = `postal_address`, else `location` (today's behaviour), else
  422, for **both** tiers.
- Deploy one function at a time, `verify_jwt` read live first and preserved (F93); download each
  deployed artifact and hash it against the committed source.
- **Production order:** only after S1's data fill is read back on production.

**S2 BUILT ON BRANCH `agent/t12-s2` 2026-12-03, draft PR, stacked on the F184 PR (`agent/f184`,
`9877b99`), NOT deployed anywhere.** No SQL, no data change, no web page.

- **Eight functions, not six.** `convert-paper-customer` and `notify-arrivals` were added after this
  plan and carry the same literal, so they are in: approve-customer, convert-paper-customer,
  invite-customer, notify-arrivals, notify-customers, reset-password, send-my-list (the seven copies of
  the shared tenant-identity block, still byte-identical) and register-customer (its own lookup). No
  `Rockaway`, `586-9182`, `40 W Main` or `07866` remains in any function, code or comment.
- **Staging read before building (read-only, service role, 2026-12-03):** the S1 columns exist.
  `raysandjudys` (pro): `postal_address` `40 W Main St. Rockaway, NJ 07866`, `contact_phone`
  **`973-586-9182`**, `location` `Rockaway, NJ`. `demoshop` (free): `Springfield, IL` / `555-0100` /
  no postal address. The other six tenants (`riverside-comics` and five `pw-*`): all three NULL.
  **So until the phone is re-entered as `(973) 586-9182`, staging's emails would print
  `973-586-9182`** (D3: shown as typed).
- **Decisions made in the build (Rick to overrule):**
  1. One helper in the shared block, `paidContactHtml(t, address = t.postalAddress)`: the non-empty
     parts of `[address, contact_phone]`, escaped, joined with `' &middot; '`. It also escapes both
     quotes (contact text only; the shop name keeps the old escaping so Ray & Judy's apostrophe stays
     byte-identical). `fetchTenantIdentity()` returns `contactPhone` and `postalAddress` (trimmed,
     `''` when NULL); `PAID_CONTACT_HTML` is gone.
  2. **Empty fields:** a paid shop with neither field gets **no contact paragraph at all** (the same
     as a free shop), never an empty line or a stray `&middot;`. A paid shop with **no phone** gets
     the lead-in "Questions? Stop by the shop." (the wording the free catalog email already uses)
     instead of "Stop by or give us a call."; with a phone the lead-in is unchanged.
  3. `register-customer`: the "Questions? Call us at …" bullet only with a phone; its contact
     paragraph is built by the same rule and left out when both are empty.
  4. `notify-customers` (the catalog email): address = `postal_address`, else `location`, else 422,
     both tiers. **A paid shop with only `location`** prints "name · town · phone" (lead-in "Stop
     by the shop." without a phone). A free shop that enters a street address now shows it instead
     of the town (as this plan says). The 422 message now names both columns (nothing matches on it).
  5. `notify-arrivals`: **picks only when the email can print a postal address, `postal_address`
     else `location`, on both tiers** (before: paid always, free only with a town). The paid footer
     is `[postal_address, phone]`; the town takes the address slot only when the email carries
     picks and no street address is on file. A paid shop with neither now gets this email without
     picks. The `freeLocation` option is renamed `picksAddress`.
- **Verified (local, no network):** `node --test "test/*.test.mjs"` **51/51** (29 new in
  `test/store-contact-mail.test.mjs`, sharing `test/mail-function-harness.mjs`; the F184 and shelf
  suites unchanged). Every one of the eight runs from its real source down its whole request path to
  the Resend call, behind a fake Deno, Supabase, Turnstile and Resend. Gate V3's items are all
  asserted, Ray & Judy's eight footers as literal strings. **Regression anchor (scratch, not
  committed):** the pre-change sources (`agent/f184`) and the new ones in the same fake worlds, 4 shop
  shapes (Ray & Judy's filled; free with town and phone; free with nothing; free with an apostrophe
  and `&`) × with and without `EMAIL_PREFS_SECRET` × 8 functions = 64 runs: **every email payload
  (from, to, subject, html, headers) byte-identical**; the only difference anywhere is the
  `notify-customers` 422 message text (2 runs). **Negative controls, 10, each red:** the helper
  dropping the phone, falling back to the old literal, not escaping; `fetchTenantIdentity` not
  selecting the columns; one block copy drifting; `notify-customers` losing the town fallback;
  `notify-arrivals` back to "paid always gets picks"; the call line without a phone check; a paid
  paragraph kept when empty; and all eight functions swapped for the pre-change sources.
- **Not verified:** a Deno type check (no Deno here; Node only strips the types); any deploy, real
  send or real mail client; the F184 PR it stacks on is not merged. **Production `rjbookstop` has no
  contact data yet** (S1's fill is not done), so deploying S2 there first would DROP the contact
  paragraph from Ray & Judy's emails (it would not print wrong text). Keep the production order above.

### S3 — Web pages and prints read the fields (staging, then production)

- `TenantContext`'s select (`app.js:145`) gains `contact_phone, location, postal_address, website`
  (moved here from S1). Only after the S1 SQL is applied on that environment: a missing column makes
  every signed-in page's tenant read fail. `app.js` carries `merge=ours`, so assert its merge RESULT
  at promotion.
- Remove the Store contact panel's "Saved now, used soon" notice (`#sc-rollout-note`) in the same
  change, or it becomes the next stale claim.
- Footers: the `· Rockaway, NJ` span becomes a `[data-tenant-town]` hook filled by
  `Branding.apply()` (hidden when empty), keeping today's text as the default markup like
  `[data-tenant-name]`. **Change all seven footers in one commit and run the seven-page footer
  hash check.**
- Banners, pickup notice, poster, print headers: phone, address and website from
  `TenantContext.current()`; an empty value drops its line or clause.
- `rjbookstop.com` literals on the prints become `website`.

**S3 ON STAGING 2026-12-08 (`64cded6`, merged `--ff-only`; NOT promoted, production untouched).** Rick: "T12/S3
start". **What changed:** `TenantContext`'s tenant read selects the four columns; a new `StoreContact` helper
(`app.js`) returns each value for a **paid** shop only (`''` for a free shop, an unresolved tenant or the anon
path), plus `telHref()`, `phoneHtml()` (escaped, spaces kept together) and `cssString()` (for the print `@page`
footers). `Branding.apply()` fills `[data-tenant-phone|town|website]` and hides the element, and any
`[data-contact-requires="phone|town|website"]` wrapper holding its separator, when the value is empty; it never
keeps the Ray & Judy's default markup for a shop whose value is empty. Surfaces: the footer town on **all eight**
nav pages (the plan said seven; `account.html` joined the set 2026-11-17; all eight footers still hash equal), the
pending and paused banners on Catalog, My List and Subscriptions, the My List pickup notice and its `tel:` link, the
This Week poster (header and "ask a staff member" line), the My List and This Week print headers, and admin's
bagging card header, Print Catalog footer, Signup Sheet and Reserved Report footer. **Also fixed, found on the
way (no ID; same leak class):** the paid branch of the three pending banners and the welcome modal hardcoded "Ray
& Judy's Book Stop" as the shop name, and four prints fell back to that name when `display_name` was empty; all now
use the shop's own name, HTML-escaped (the free branch interpolated it unescaped before). `policy.html` is
untouched (it is Ray & Judy's own policy, linked only for that shop, Q16).

**Deviation from this plan: the `#sc-rollout-note` was narrowed, not removed.** S2 (the emails, draft PR #198) is not
merged, so "emails switch to these details" would have become false on removal. It now reads "Pages and printed
sheets use these details. Your emails switch to them in the next update..." for a paid shop, and "Saved now, used
in the next update." for a free shop (whose pages show none of the fields). **Remove it when S2 reaches the
environment** (the HTML comment above it says so).

**Verified (gate V4).** Local harness `playwright/store-contact-s3-verify.mjs` (local-only): four shops (Ray &
Judy's, read only; throwaway paid shop Z with all four fields and a hostile display name `Zed's Comic Vault & <Co>`;
throwaway paid shop B with every field blank; throwaway FREE shop D with all four fields set), each with an active,
a pending, a paused and an admin user and one reserved catalog row on sale this week. **130/130 on the unpushed
working tree and 130/130 on the deployed staging bytes** (served files equal to the commit on 3 consecutive reads
first); FK-ordered teardown re-read 0 tenants, profiles, catalog rows, preorders and auth users every run; Ray &
Judy's contact fields unchanged. **Red on the old bytes** (`SRC=git:origin/staging`, the pre-S3 tip `2e48b63`): 77
of 130 failed (Z 34, B 31, RJ 11); **D passed on both**, because free shops were already hidden correctly before
S3 (F72 S1a/S3), so D guards against a regression rather than proving the change. **Four negative controls, each
red on its own gate:** `nohide` (B shows the Ray & Judy's default markup, 10 red), `nogate` (the free shop's phone
and website reach banners and prints, 10 red), `noescape` (the hostile name becomes an element in the catalog
banner, 2 red), `nocss` (the CSS-string escaper, 1 red). The S1 Settings harness (`store-contact-verify.mjs`) is
still 45/45 on the working tree; its screenshots show the narrowed note for both plans. Unit 16/16. **Full
Playwright suite on the deployed bytes: 170 passed, 1 skipped, 0 failed, 27.9 min, `EXIT=0`** (the log's own
summary line; no flaky test; teardown restored `catalog_filters` and deleted its synthetic shop; the only test
user left is one intended `pw-pending` Decline survivor, F64 item 5).

**Ray & Judy's text, old against new (V4's "identical except the D3 phone format"):** every captured surface is
identical except (1) the phone on the prints, poster and pickup notice, which was the literal `973-586-9182` and is
now the stored value. **Staging now holds `(973) 586-9182`** (this plan recorded the dashed form on 2026-11-10; it
has been re-saved since, by whom is not recorded), so staging's prints change to the parenthesised form, which is
what the banners and emails already used (D3); and (2) the three pending banners' name, which was the literal
`Ray & Judy’s` with a curly apostrophe and is now `display_name` with a straight one.

**Not verified:** WebKit or a real phone; an actual paper print (the print headers were read from the DOM and the
`window.open` HTML, not printed); production. **Observed, not filed (Rick's call):** on My List, pressing Print
before the list has loaded throws `Cannot access 'currentMonth' before initialization` and nothing prints
(pre-existing; the harness first hit it on the founding shop's slower load and now waits for the list).

**Promotion (Rick's `/promote-prod`), in this order:** (1) **the production data fill through Settings ▸ Store
contact must be done and read back first.** With the fields NULL, S3 would DROP Ray & Judy's phone, town and
website from every production page and print (by design: an empty value hides its line), so promoting S3
before the fill removes contact details customers see today. (2) `app.js` carries `merge=ours`: assert its merge
RESULT. (3) A write-smoke is warranted (`catalog.html` and `mylist.html` are on the reserve path). S3 does not
depend on S2 (PR #198); they can promote in either order once the fill is done.

### S4 — Accent color (after D1-D4; staging, then production)

- **RPC `admin_set_brand_color(p_hex text)`**: admin-only, own shop, `^#[0-9a-fA-F]{6}$` or NULL
  (NULL clears to platform red), touches only `branding.primary_color` via `jsonb_set` /
  `branding - 'primary_color'`. With D2 = paid only, it refuses when `plan <> 'pro'`.
- **D4:** `resolve_tenant_by_slug` returns `branding - 'primary_color' - 'logo_url'` for a non-paid
  shop (edit the body read in S0 Q3, keep its grants). `Branding.apply()` then applies color and
  logo on the anon path as received, and on the signed-in path only when `Tier.isPaid()`.
  `[data-paid-only]` on the front-door logo wrapper is replaced by that rule.
- `--accent-hover` derived (lighter) instead of equal to the accent.
- Picker in Branding: color input plus hex field, live preview (a primary button, a link, the page
  header card), the 3:1 floor, "Use the platform color" to clear. Free shops see it locked with the
  same note style as the page-banner custom image.
- Decorative hardcoded reds (§ 1.3) become `--accent` mixes inside `@supports (color: color-mix(…))`
  with the red as fallback (the `var()` trap recorded at PR #167); danger reds stay red.
- **Data:** clear `comicstore`'s `#00FF00` (D2), or keep it if D2 changes.

**S4 BUILT ON BRANCH `agent/t12-s4` 2026-12-09 (draft PR #206; NOT merged, NOT deployed).**

- **SQL** `docs/sql/2026-12-09-store-contact-s4-brand-color.sql`: applied on **staging** by Rick after his STEP 0
  read matched the S0 Q3 body (verdict OK; 3 free shops had something to strip). **Production PENDING.** STEP 2
  (clearing `comicstore`'s `#00FF00`) is separate, commented out, and not run.
- **Client:** `BrandColor` (floor, hover shade, CSS variables) and the new color / logo rule in
  `Branding.apply()` (`app.js`); the Store color panel in Settings ▸ Branding; the § 1.3 decorative reds as
  `--accent` mixes inside `@supports` (`style.css`, `mylist.html`, `settings.html`; the invite box's tint moved
  from `index.html`'s inline style to `style.css`); the stale `#sc-rollout-note` removed (its own commit).
  The § 1.3 line numbers were re-resolved against the plan-date files; all eight spots matched.
- **The logo, a detail the plan did not cover:** `rjbookstop` stores **no** `logo_url`; its logo is the image built
  into the sign-in page. So that image shows for the founding shop only (matched on `FOUNDING_TENANT.slug`),
  and any other shop shows a logo only if one is stored. No data change needed.
- **Verified.** `node --test "test/*.test.mjs"` 61/61, the 10 new ones in `test/brand-color.test.mjs` all failing
  against the old `app.js`. Local harness `playwright/store-color-s4-verify.mjs` (local-only; throwaway paid and
  free shops, deleted and re-read each run) **66/66 on the working tree and on the branch preview**; on the old
  code 17 fail (no picker, stale notice present, a free shop's color applied signed in, tints stay red, no
  founding logo). Layout shift, old → new: Settings 0.0032 → 0.0032; free shop sign-in (phone) 0.0934 → 0.0934;
  founding sign-in lower (phone 0.108 → 0.055 locally, 0.028 on the preview) because its logo no longer
  appears and then vanishes. **Full Playwright suite, 2026-12-09: 170 passed, 1 skipped, 0 failed, 30.9 min**,
  against deployed staging (the OLD pages with the NEW SQL), except spec 12, which serves the local tree
  and so ran this branch's sign-in page.
- **Playwright fixtures (the S0 note's question): yes, one test asserts a FREE shop's color applies.**
  `09-promo-banner` "renders correctly with a custom tenant accent color" writes `#123456` to the run's
  synthetic shop, which `createTestTenant` creates with no plan (so `free`), and expects a signed-in customer
  to see it. ~~**It will fail once S4 is on staging. Not edited.** Proposed: set that shop to `pro` for that one
  test (restore in `finally`) and add the converse, that `free` shows platform red.~~ **CHANGED 2026-12-09
  (Rick: "Yes, do both"), local suite only:** that test now makes the shop `pro` for its own run, and a new
  test asserts a free shop shows platform red. Spec 09 is 6/6 on the branch preview. On staging before the
  merge the new free-shop test fails (the old pages ignore the plan), 5 others pass. `08-branding-unit` is
  unaffected (it passes no plan, the signed-out path). `pw-2d3c4d60` / `pw-fc2e3fc7` are leftover shops no
  spec reads.
- **Danger and error styles pinned red, 2026-12-09 (`91cc770`, Rick: "Yes, do both").** ~~Observed, not
  changed, not filed:~~ some were drawn with the accent, so a shop's color repainted them. They now use
  `--danger` / `--danger-dim` (`style.css`), which a shop's color never changes: `.btn-danger`,
  `.toast.error`, `.mode-dot.dot-alert`, the two shipment-upload error styles (`arrivals.html`), the three
  error messages in `admin.html`, and the "invite link has expired" line (`index.html`). Brand styling,
  including the order-window-closed notices, still follows the accent. Harness section G: 10 new checks, all
  failing on the commit before; **77/77 on the working tree and on the branch preview**. Layout shift is
  unaffected (the free shop's phone sign-in page reads 0.074 to 0.120 run to run on both old and new code).
- **Not verified:** WebKit or a real phone; a real DNS `<slug>.pulllist.app` page with a custom color (the
  harness answers that hostname itself, F145); production.

---

## 4. Gates

| Gate | Step | Pass means |
|---|---|---|
| V1 | S1 | SQL verdict OK on the environment; anon call to the RPC refused (42501), a signed-in non-admin refused, an admin allowed (behavioural, like F173) |
| V2 | S1 | Harness: admin saves through the panel, a service-role read equals what was typed; blank clears to NULL; too long refused with a message; another shop's row unchanged; hostile text escaped in the preview; the stale warning gone; 44-row count |
| V3 | S2 | Template harness (the F72 V6 pattern): Ray & Judy's six footers byte-identical to the pre-change output after the data fill; a second paid fixture shows its own details and **no** Ray & Judy's text; paid with empty fields shows no contact line; free unchanged; `notify-customers` 422 rule |
| V4 | S3 | Ray & Judy's pages: rendered text identical before and after except the D3 phone format; a paid fixture shop shows its own details and zero Ray & Judy's strings (reuse `f72-demo-leak-audit.mjs`); seven footer hashes equal |
| V5 | S4 | Contrast floor blocks a failing color; free shop locked and RPC refuses; anon lookup strips free shops' color and logo; paid shop's color on the sign-in page and signed in; danger reds unchanged; layout shift unchanged |
| V6 | each | Full suite once on the deployed staging bytes before each promotion; write-smoke only where the reserve path is touched (S3 edits `catalog.html` / `mylist.html`) |

Each new assertion is seen red against the old bytes first.

## 5. Rollback

S1: the columns and RPC are additive (drop the function; leave the columns). S2: redeploy the
previous artifact (saved before each deploy). S3 / S4: revert the commit. S4's RPC change: re-run
the S0 Q3 body.

## 6. Out of scope

Editing email wording; colors other than the accent; a logo upload (logo stays operator-set);
moving Order Deadline / Maintenance Mode onto Settings; the 641-760 px nav overflow (F178).

## 7. Not verified when written

The 2026-09-01 contact values (re-read in S0); whether `tenants`' current UPDATE policy allows an
admin write (the RPCs do not depend on it); the logo and accent findings in § 1.3 were seen on
production signed out only, Chromium only.
