# CLAUDE.md — Project Instructions for PULLLIST

This file provides persistent context for Claude when working on the PULLLIST
comic pre-order system. **Read this file in full at the start of every session.**

---

## 🚨 Current Migration Phase

**Active phase:** none. Phase 5 closed 2026-07-15 (all sub-deploys 5.0–5.5 complete; see
`docs/phase-5-second-tenant-onboarding.md`). Phase 6 — open self-service tenant signup — is a
**stub only** (`docs/phase-6-self-service-signup.md`), not started, gated on a wildcard-DNS/TLS
spike. **Readiness assessed 2026-10-04: Phase 6 is NOT ready to open** (S0 never run, F145
confirms no wildcard record exists; F72's email half and F165 still open; Rick's 2026-08-29 "Shape D,
small features" decision still stands). Gate list in `docs/phase-6-self-service-signup.md` § Readiness.
**Re-checked 2026-10-06: unchanged. Gate-closure sessions planned in `docs/pre-phase-6-gate-closure.md`**
(G-A tenant/settings hygiene: F150 sweep + fix, `tenants_plan_check`, F151 row cleanup; runbook ready, not
started). Note: F151's fix also needs `register-tenant` to stop minting the secret (G-B). *(Both sessions ran
the same day; see the two DONE paragraphs just below. Phase 6 is still NOT READY.)*
**✅ SESSION G-A DONE 2026-10-06 (SQL only, Rick-run, both environments; no code, no deploy). Phase 6 is still
NOT READY.** (1) **G6 CLOSED:** `tenants_plan_check` (`plan IN ('free','pro')`) is applied on staging and
production, `convalidated` true; staging then passed the targeted tenant specs 07/08/09/20 (21/21) and the
real-writer check `f72-s0-plan-allowlist.mjs` (7/7). (2) **F151's existing rows are clean on both** (every
`tenants.settings` is `{}` on all 9 tenants, re-read through the service role, key names only), **but the
finding stays OPEN: `register-tenant` still generates, stores and returns the secret (`index.ts` 177 / 196 /
347), so a new tenant re-adds it; that is G-B.** (3) **F150's sweep ran and the finding is WIDER than filed:
production anon holds all seven table privileges on all 11 `public` tables (staging: none on 9, full on
`order_submissions` and `settings`); RLS is on everywhere and no policy reaches `anon` or `public` on either
project (28 each), so no active exposure. The runbook's own rule applied (other tables differ), so the
`app_settings` REVOKE was NOT run: Rick deferred F150 on 2026-10-06, scope widened, no new ID. Production anon
`GET /rest/v1/app_settings` still returns 200.** Record: `docs/pre-phase-6-gate-closure.md` § 2a,
`docs/sql/2026-10-06-pre-phase-6-tenant-hygiene.sql` (both `APPLIED`), § 13 F150 / F151. **Not verified:** a
hand-typed `plan = 'Pro'` being refused was not run; no anon write probe was run; only staging was exercised.
**✅ SESSION G-B DONE 2026-10-06, later the same day (code + two production Edge Function deploys, PR #171). Phase 6
is still NOT READY.** `register-tenant` no longer generates, stores or returns the dead webhook secret, so **F151
is RESOLVED on BOTH environments**, and production now runs the reviewed `register-tenant` (v11, F153 admin
invite) and `register-customer` (v34, F72 S2a tenant-aware email), both smoke-tested live and torn down. **G7a
and G3's engine half are closed. Still open in G3: the five other mail functions (session G-F) and the CLIENT
signup gate (`index.html:573`: "Create one" shows only on the founding hostname). G7b (F150) is unchanged.**
Full entry just below; record: `docs/pre-phase-6-gate-closure.md` § 2c.
**✅ SESSION G-D DONE 2026-10-06, later the same day (read-only trace + one staging-only test; no code, no schema,
no deploy, no production write). Phase 6 is still NOT READY.** **F164 is RAISED from Low to MEDIUM and stays OPEN;
gate G8 stays open.** (1) **Reachable:** with its own JWT a founding-tenant customer cannot see or fetch any
`demoshop` catalog row, **yet `POST preorders` with that row's id and the founding `tenant_id` returned 201, and a
`PATCH catalog_id` on its own row returned 200** (a foreign `tenant_id` is refused; negative control 201;
torn down, fresh read 0). The policies on **both** environments (Rick-run, identical) check only
`tenant_id = current_tenant_id()` (profile-derived) and the only `preorders` trigger is F109's `BEFORE DELETE`, so
nothing relates `catalog_id` to `tenant_id`. (2) **The two staging rows were written by the IMPORT SCRIPT, not a
customer:** a 77-row `weekly_shipment` import landed one second after the second preorder, and
`autoReserveSubscriptions()` reads every tenant's subscriptions and catalog rows with **no `tenant_id` filter**
(`import-staging.js` 981 / 1004; **production's `import.js` 983 / 1005 is identical**). Strong inference, not proof.
**Production is latent, not zero:** the sweep reads 0 cross-tenant rows, all 63 subscriptions are `rjbookstop`'s and
`comicstore` has no catalog rows for 2026-09 onward, so it cannot misfire today; it will the first time another
tenant has either. (3) **Done, Rick: "defaults":** the two stale staging rows deleted by exact id (fresh read 0,
staging `preorders` 82 to 80, cross-tenant 0); the import defect folded into F164 as a second creation path (no new
ID, **F171 stays next free**). (4) **The guard is DESIGNED, not built: session G-I** (`docs/pre-phase-6-gate-closure.md`
§ 2e): fix the import's two reads FIRST (else a trigger makes a whole auto-reserve batch fail silently), then a
`BEFORE INSERT OR UPDATE OF catalog_id, tenant_id` trigger with no service-role exemption (a composite FK is the
untested alternative, with a PostgREST embed risk). **Interim rule, no code: before ANY import (the November
production import first) read `subscriptions` and `catalog` grouped by tenant and stop if a second tenant appears**
(both queries are in § 2e). **Not verified:** production was never written; no admin JWT test; the cross-tenant
FK-blocking effect on another tenant's catalog deletes is inferred, not tested; four argument-taking RPCs were not
read. Record: `docs/pre-phase-6-gate-closure.md` § 2e, `docs/technical-reference.md` § 13 F164.
**✅ SESSION G-C DONE 2026-10-07 (desk research, read-only probes and one Rick-supplied zone export; no live experiment, no code, no schema, no deploy, and no zone, Pages, Worker or Supabase change). Phase 6 is still NOT READY and gate G1 stays OPEN.** (1) **Cloudflare Pages cannot take a wildcard custom domain** (its own known-issues page), so the stub's model (a) as written does not exist: DNS and TLS are available and free (a proxied wildcard record on any plan; Universal SSL already presents `*.pulllist.app`, measured), but **serving needs a Worker layer** (or a move to Workers static assets), documented only in parts and unproven. (2) **Cost for D1: about $0 per tenant.** Ceilings: Workers Free 100,000 script requests a day across all tenants, then $5/month; 100 Pages custom domains per project on Free; Cloudflare for SaaS 100 free hostnames then $0.10 each (vanity domains only). (3) **Measured:** a hostname with no record gets HTTP 530 / error 1016 at the edge with a valid `*.pulllist.app` certificate; the three production hostnames each present their **own** single-name certificate, not the wildcard; `pulllist.pages.dev` serves the same `app.js` as `origin/main`; the zone did not change between 10-06 and 10-07. (4) **Rick: "skip" the live experiment, "no Workers connected", "file it".** So G1 stays open with two questions unanswered: **Q2** (does a wildcard route fronting Pages serve a name Pages has not registered, and with what) and **Q3** (does a broad Worker route collide with the Pages custom domains, which Cloudflare says may refuse to coexist with a routed Worker). (5) **F171 FILED** (an unknown `<slug>.pulllist.app` renders as the founding tenant; latent, a 6.0 precondition; **F172 is next free**). (6) Provisional D4, not decided: live-check a Worker-fronted wildcard first, per-tenant Pages custom domains (what `rjbookstop` and `comicstore` already are) as the fallback, Cloudflare for SaaS later as a paid vanity opt-in; low confidence until Q2 and Q3 run live. **Not verified:** the Pages Custom domains list, the zone's Rules and plan were not read; the Pages custom-domain API and the Advanced Certificate Manager price were not found; the quoted Cloudflare phrases came through a summarising fetch tool; the per-page request count is a static estimate. **Observed, not filed:** `www.pulllist.app` is NXDOMAIN although `NON_TENANT_HOSTS` lists it, and the runbook's Step 1 name list omitted the Brevo newsletter records under `rjbookstop` (now in the baseline). Record: `docs/phase-6.0-serving-model-spike.md`, `docs/pre-phase-6-gate-closure.md` § 2f, `docs/technical-reference.md` § 13 F171.
**Next in that plan (2026-10-07, fourth readiness pass): G-K, the F171 fix** (runbook `docs/pre-phase-6-gate-closure.md` § 2g; Rick chose it). **D1 decided: keep Shape D, revisit after the November import.** Verdict still NOT READY. *(The rest of this line is the post-G-C pointer, kept:)* **Next in that plan (2026-10-07, after G-C):** G-I's scripts half waits for the November import; G-E (F165 soak) is time-gated; **G-J** (F150 platform-wide) needs Rick's go; the client signup gate is part of G-F; **F171's fix is a new 6.0 precondition**, not yet scheduled. Nothing remaining needs no Phase 6 decision except those. *(Superseded the same day: the paragraph below read "Next in that plan: G-C ..." until G-C ran, and its "Latent, unfiled" fallback line is now F171.)*
**Next in that plan: G-C, the S0 serving-model spike** (runbook `docs/pre-phase-6-gate-closure.md` § 2f, written in a
third readiness pass 2026-10-06; verdict unchanged, nothing re-measured had moved). It needs no Phase 6 decision and is
the cost input D1 lacks. G-I's scripts half waits for the November import; G-E (F165 soak) is time-gated; **G-J** (F150
platform-wide, new) needs Rick's go; the client signup gate is now part of G-F. **Latent, unfiled (Rick's call): an
unknown `<slug>.pulllist.app` falls back to the FOUNDING tenant (`app.js:142-145`), reachable once a wildcard exists.**
*(Before the third pass this line read "Next in that plan: nothing remaining needs no Phase 6 decision except G-I's
scripts half, which waits for the November import; G-E (F165 soak) is time-gated.", which missed G-C.)* *(This line read "Next in that plan: G-D (F164 trace) needs no Phase 6
decision." until G-D ran, and before that "G-B (engine to production) and G-D (F164 trace) need no Phase 6 decision.")*
**Active sub-deploy:** none.
**✅ PROMOTED TO PRODUCTION 2026-12-30 (merged 19:49:08Z) -- customer wording on the printed bagging cards (PR #212, merge `bc3ec76`, parents `a225c76` main + `26125e6`; staging code `352f879` + `e7ca53d`).** Rick: "promote the bagging card change when the full tests pass". **What shipped:** the printed card says `In-store dates as of Dec 30` (the last date check; nothing when none is saved) in place of the staff line, and no longer prints "(found ...)" or "Could not check for moved titles". The Bagging page is unchanged, amber warning included. Code: `admin.html`, `bagging-moves.js`, `style.css`; no SQL, `app.js` or `config.js`. **Verified post-deploy:** on both `pulllist.app` and `rjbookstop.pulllist.app`, 12 files byte-identical to `origin/main` (`admin.html` `2bf5b02f6d88c272`, `bagging-moves.js` `82abc07ee7c11235`), markers present, `config.js` prod ref x1 / staging x0. **Staging evidence:** full suite 171 passed, 1 skipped, 0 failed (26.7 min) on the deployed bytes; card harness 28/28, five deliberate breakages red; 75/75 unit. **Write-smoke skipped:** the diff never touches `Preorders` or the reserve path. **Not verified:** a signed-in look or a real print from production, any browser but Chromium. **No finding ID consumed (feature build, not a defect). F189 remains the next free finding ID.**
**✅ FIRST PRODUCTION RUN OF THE NEW IMPORT SCRIPTS 2026-12-30 (V7; Rick ran `node weekly.js`, scripts `main` `93171dd`; read from the console output they pasted): CLEAN. F187 and F188 RESOLVED.** A same-month refresh of 2027-01 before printing the paper catalog: 11 of 11 reserved and 90 of 90 unreserved date corrections applied and re-read; 2,165 titles refreshed, 0 new, no date changed by the import; 0 reservations closed; no email. Record and what was not verified: `docs/weekly-catalog-step.md` § 8 "V7". **PR 5 (automatic withdrawal marks) still waits:** the PRH status report held one postponed title and no cancelled one, so read the run on PRH's files of Fri 2027-01-01. **This supersedes "never run on production" and "the first real run is expected Fri 2027-01-01 or Sat" in the entry below.** **Finding-ID disposition, in words: closes F187 and F188; no new ID consumed. F189 remains the next free finding ID.**
**✅ PROMOTED TO PRODUCTION 2026-12-28 (merged 2026-12-29T02:54:34Z) -- the bagging list shows moved titles and when the dates were last checked (PR #211, merge `a225c76`, parents `30e81c9` main + `e7cfc3c`; staging code `da978b6`, web PRs #209 and #210; plan `docs/plans/import-automation.md` sections A and B).** Rick: "promote the bagging list to the live site". **What shipped:** a title whose in-store date moved is listed under "Moved from this week" in its old week (outside the counts and totals) and noted "Moved from week of ..." in its new one; the page and each printed card show `Dates checked ... · Import ...`, amber after 7 days. New `bagging-moves.js` (pure date rules, unit tested) plus `admin.html`, `style.css`, `_headers`; no `app.js`, `config.js` or customer page. Table `catalog_date_moves` and its trigger were applied on both environments 2026-12-28, before the merge; history starts there. **Verified post-deploy:** on both `pulllist.app` and `rjbookstop.pulllist.app`, 12 files byte-identical to `origin/main` (`admin.html` `a5e080d012485cef`, `bagging-moves.js` `337b34295c713a8c`), markers present, `config.js` prod ref x1 / staging x0; the page's nested query, sent signed out, is refused for permission (42501) while a made-up table gives PGRST200, so production knows the link. **Write-smoke skipped:** the diff never touches `Preorders` or the reserve path. **Staging evidence:** 21/21 browser checks on the deployed bytes, nine deliberate breakages red, 71/71 unit; **the full suite was NOT fully green: 169 passed, 2 failed, 1 skipped.** Both failures (spec 19 approve / decline) are the "no console error" check meeting a cover image from `media.lunardistribution.com`, which resets connections from this machine; the pre-change page fails the same way. **Rerun 2026-12-30, once that server answered again: 2 passed.** The other 169 were not rerun. **Not verified:** a signed-in look at the live bagging list (the run-dates line appears only after the first real script run). **Import scripts, same day (scripts PRs #1 to #3, `main` `93171dd`): the PRH live-month rule, saved run dates, `weekly.js`'s file list and PRH's weekly files; never run on production.** The first real run is expected Fri 2027-01-01 or Sat; PR 5 (automatic withdrawal marks) waits for its PRH STATUS CHANGES report. **No finding ID consumed (feature build, not a defect). F189 remains the next free finding ID.**
**✅ SHIPMENT UPLOAD S5, THE CUTOVER, DONE 2026-12-13 -- THE WRITE PATH IS LIVE ON PRODUCTION; V11, THE FIRST REAL UPLOAD, IS STILL AHEAD (`docs/self-service-shipment-upload.md` § 5 S5, § 10 "S5"; PR #208, merge `30e81c9`, merged 16:31:57Z by Rick; promotion commit `fa13573`, parents `b21a790` main + `a489494` staging tip; function `import-shipment` production version 2).** Rick: "Keep the stricter behavior; start S5". **What shipped:** a store admin can preview and load a week's Lunar and PRH invoices from **This Week > Import shipment** on production; after the write the function runs Step 9 for the shop (arrival check with F180's keep rule, then close) and answers with counts only; if the arrival check cannot finish, the reservations are NOT closed (the one deliberate difference from the script, Rick's call). **Order, as the plan required:** (1) Rick ran `docs/sql/2026-12-12-apply-weekly-shipment.sql` on production first, VERDICT `OK` (one overload, `SECURITY DEFINER`, `search_path=public`, anon and authenticated cannot execute, service role can, 0 public grants, tenants `comicstore,rjbookstop`); checked from outside, an anonymous call is refused 401 / `42501`; STATUS line `prod=APPLIED` (`a489494`). (2) The promotion: **nine files, two of them code (`arrivals.html` and the function), no `app.js`, `config.js`, `style.css` or migration**; per-file merge result asserted equal to staging, `config.js` == `origin/main`, `supabase/migrations/` 2 files, PR file list re-read on GitHub, MERGEABLE, Cloudflare check passed. (3) After the merge: on `pulllist.app` and `rjbookstop.pulllist.app` `arrivals.html` (`fb4e207957cfe40a`, **the bytes the staging suite ran on**) and ten other files are byte-identical to `origin/main`; markers `apply_available` x3, `Yes, load` x2, `step9` x3; `config.js` production ref x1. (4) The function deployed to production from `git archive origin/main supabase` (source `a51ccbdd9e6ede0f` == `origin/main` == staging), `--no-verify-jwt`: **version 1 to 2**, `verify_jwt` read OFF by behaviour before and after (own `Unauthorized` for no auth and a bad token, the ON control `approve-customer` giving the gateway's message), GET 405, OPTIONS 200, **downloaded artifact `a51ccbdd9e6ede0f` equal to the source**. **Rollback:** redeploy the source at `b21a790` (`07e55d5019712cc0`, equal to the copy downloaded before the deploy) with `--no-verify-jwt`; or `DROP FUNCTION public.apply_weekly_shipment(uuid, jsonb, jsonb);` and the function answers "could not save". **Write-smoke deliberately skipped:** the code diff has no line touching `Preorders.`, `toggleReserve` or a `preorders` insert or delete (read from the diff). **Docs done:** `docs/import-sop.md` Run B rewritten (the upload first, then the script with the two catalog files only; the script's shipment arguments and the "Late file" recipe are the fallback; a "First upload" box), `technical-reference.md` § 6.12 and an F131 bullet. **A slip of mine, stated plainly:** after the merge I fast-forwarded local `staging` to `origin/main`, which brought the two prod-only `supabase/migrations/` files and production's `config.js` onto it; I saw it in the output, confirmed no commit existed that was on neither `origin/main` nor `origin/staging` and no uncommitted work, and reset local `staging` to `origin/staging` (`a489494`); nothing was pushed. **Never fast-forward local `staging` to `main`; a promotion flows into `main` only.** Also: Rick's first "PR merged" arrived before he had merged it (GitHub showed it OPEN); nothing was deployed until `main` carried the merge. **Not verified:** **production has never run the apply or Step 9 through the function; V11 is Rick's first real upload (the next Friday's files, 2026-12-18, or a midweek PRH delivery), read as: rows read back on This Week, and the same files dropped into the dialog again preview as "already loaded, unchanged" (the script's dry run only prints counts and does not compare with the database).** The agent has no production account, so the production dialog's new Load button has not been seen by the agent; the function's failure paths on a real database; WebKit or a real phone. **Step 9 acts on every open past-on-sale reservation of the shop, so the first production apply also marks and closes reservations, as Friday's script run does.** The weekly script run continues with the two catalog files only (plan D4, `docs/weekly-catalog-step.md`). **Reminder set for V11: Fri 2026-12-18, 8:00 AM Eastern (routine `trig_01VXxFxfDEtz6w5MCuwD6svP`, calendar event `cquurcn79kdvs91hd95obiap5o`).** **When V11 is recorded: set this plan's STATUS to COMPLETE and put D1 (the Shape D revisit, `docs/pre-phase-6-gate-closure.md` § 3) to Rick.** **Finding-ID disposition, in words: no finding ID consumed (feature build, not a defect); F131 advances and stays open; F189 remains the next free finding ID.**
**✅ SHIPMENT UPLOAD S4, STEP 9 ON APPLY, BUILT AND VERIFIED ON STAGING 2026-12-12 -- ~~NOT promoted, production untouched~~ **PROMOTED TO PRODUCTION 2026-12-13, S5 (PR #208, merge `30e81c9`; see the S5 entry above)** (`docs/self-service-shipment-upload.md` § 3.5, § 10 "S4"; staging code `11e2c8e`, branch `feature/shipment-upload-s4` merged `--ff-only`).** After an apply writes the week, `import-shipment` now runs the import script's Step 9 **for the caller's shop**: the arrival pre-flight (F115, with F180's keep rule and its filtered write) and then `auto_fulfill_past_on_sale`, and answers with `step9`, **counts only** (no title, code or person). The dialog's result says how many reservations were closed, how many past-on-sale reservations have no shipment record (with "check them on Order Follow-Up"), and when Step 9 could not finish; an older function's answer with no `step9` shows nothing, so the page stays safe against production's version 1 until S5. **No SQL, `app.js`, nav, `config.js` or import-script change; the function is deployed to staging only** (`--no-verify-jwt`, read OFF by behaviour before and after, artifact `a51ccbdd9e6ede0f` equal to the commit). **One deliberate difference from the CLI, mine, for Rick to confirm: if the arrival check cannot finish, the function does NOT close the reservations** (closing is what makes an unmarked title look as if it arrived; the CLI closes them anyway); cheap to reverse. **An exposure found first: Step 9 acts on every open past-on-sale reservation of the shop, and staging's founding shop held 34 (30 unmarked, 4 `unknown`), so any test apply as that shop's admin changes real staging reservations; the two S3 harnesses now snapshot both shops' reservations (80 rows) before their first apply and put back `arrival_outcome`, `fulfilled` and `fulfilled_at` exactly (`playwright/s4-guard.mjs`, local only), and read "Step 9 changed 34" then "back exactly as found" each time.** **Evidence (local harnesses in the scripts `playwright/`, never committed):** `tsc` strict over the whole function file, clean (a deliberate type error seen red); **logic harness 37/37 (38 with `--real`)**: the function's Step 9 source against the import script's own functions on 20,000 random states and an in-memory database (paging, batches of 100, the F180 filter, a mark landing between read and write, a failed read or write leaves the reservations NOT closed, no data in the answer or logs), **13 broken copies each seen red**, and on staging's real 34 reservations the plan equals the CLI's; **V8 live 32/32**: two identical throwaway shops, the CLI's own Step 9 (cut out as written) on one and the deployed apply on the other, every reservation, every count and a second run equal, F180 marks kept even where the invoice now covers the book, F155's 14-day deferral respected, the control (shop A nudged) seen red, teardown re-read 0, the founding shop unchanged; S1 parity 85/85, S3 gates 74/74, S2 dialog 50/50, unit 541/541; **dialog 80/80 on the deployed page** (a real apply's result view equals the real counts; every step9 shape; 1350 / 390 / 320 px, screenshots read); F166 layout shift 0.001 / 0.018 unchanged; **full Playwright suite on the deployed bytes: **171 passed, 1 skipped, 0 failed, 27.1 min**, read from its own summary line (the launcher's "completed, exit 0" notice arrived seconds after the start and is not the evidence), run directly with `npx playwright test --reporter=line` with the working tree on `staging`, after the served `arrivals.html` (`fb4e207957cfe40a`) matched the commit on three consecutive reads of the plain URL. No flaky test; the same count as the last full run (S3, 171 passed, 1 skipped), as expected: S4 changed no page the suite loads except `arrivals.html`. Afterwards: no `pw-shipup*` / `pw-shipui*` user, no `zzs4*` shop, 0 rows in the 2020 and 2099 sandbox years and in this week, 0 `shipment_imported` events, the founding shop's `catalog_filters` row present, no harness state file. The five `pw-*` tenants are the ones that predate this session (F130's); none is from these harnesses** **Faults of mine, stated plainly:** a V8 fixture that made only the PRH kinds decisive (found by reading the counts, fixed), a logging control that could not go red (fixed), and the F166 check run through the wrong entry point (its wrapper seeds the week's shipment). **Not verified:** the function's failure paths on a real database (proven against its own source with a fake one; the schema cannot be made to refuse them without DDL), production, a real Friday's data, titles in the dialog (the CLI lists them; a product call), WebKit or a real phone. **The scripts' own header comments do not yet point at the new second copy of Step 9** (scripts repo, not touched). **Next (S5, now done 2026-12-13: see the entry above; V11 is still ahead): S5, the cutover and the only step that touches production (SQL on production first, then `/promote-prod`, then the function redeployed, `docs/import-sop.md` Run B rewritten, V11); `technical-reference.md` § 6 has no `apply_weekly_shipment` entry yet, add it with S5.** **Finding-ID disposition, in words: no finding ID consumed (a feature build Rick asked for; the exposure was found and closed inside the build before anything shipped); F131 advances and stays open; F189 remains the next free finding ID.**
**✅ SHIPMENT UPLOAD S3, THE WRITE PATH, BUILT AND VERIFIED ON STAGING 2026-12-12 -- ~~NOT promoted, production untouched~~ **PROMOTED TO PRODUCTION 2026-12-13, S5 (PR #208, merge `30e81c9`; see the S5 entry above)** (`docs/self-service-shipment-upload.md` § 5 S3, § 10 "S3"; staging tip `d6d7d17`, branch `feature/shipment-upload-s3` merged `--ff-only`).** F131's first slice now has a write path on staging: a store admin previews a week's Lunar and PRH files in the dialog and, if the function says it can apply, loads them from the dialog. **What exists:** `docs/sql/2026-12-12-apply-weekly-shipment.sql` is `staging=APPLIED 2026-12-12 | prod=PENDING` (deliberately, so `/promote-prod` step 0 blocks until S5): `apply_weekly_shipment()`, one transaction, `SECURITY DEFINER`, an advisory lock per shop, `service_role` only (Rick ran it; VERDICT `OK`; an anonymous call is refused 401 / `42501`, checked by behaviour). `import-shipment` gains `mode: "apply"` (needs the preview's `plan_hash`; the plan is rebuilt from the same files and the database as it is now, a different hash is **409**, a refused file **422**, the shop is the caller's and a body `tenant_id` is ignored), a per-file `already_loaded`, and a `shipment_imported` usage event (counts, dates and invoice numbers only). `arrivals.html` gets the Apply button (only when the answer says `apply_available` and `can_apply`), a confirm step, a result view, Escape and Close blocked while saving, and the week behind the dialog reloading; plus the two V12 additions (an all-already-loaded file says so on its own row and the headline counts only books that add or change something; a load after that week's Tuesday 15:00 UTC email says "Customers will not get an arrivals email for these books this week."). **No `app.js`, nav, import-script, `config.js` or parser change** (the two-copies rule was not triggered). **Deployed to staging only**, `--no-verify-jwt`, read OFF by behaviour before and after, downloaded artifact equal to the commit (`5054e9b699c49c45`); **production's `import-shipment` is still version 1, preview only, and has no SQL function behind it.** **Rick's call during the session: a line whose title cleans to nothing (`&nbsp;`, `<br>`) passes the parser's raw-title test, then fails the NOT NULL `title` column and rolls the whole apply back with no way to see which line (the CLI's batch of 100 fails the same way); the preview now refuses the file, "Line N: the title is empty once formatting codes are removed." (code `empty_title`, line number only, only a line that would be loaded counts). Measured first: 0 of 317 lines in 25 real and fixture files.** **Evidence (local harnesses in the scripts `playwright/`, never committed):** V5 apply parity with the CLI's own `upsertShipment` (cut out of `import-staging.js` and run as written) over five fixture weeks, 199 rows, identical tables, red when the function path skips the apply; V6 a forced failure leaves the table exactly as before (ids included) and only the service role can call the SQL function; V7 a change after the preview gives 409 and nothing written, a replay is 409, auth (401 / 403, another shop's admin writes only to its own shop), one event for the apply that landed and none for refusals; with the title refusal (red on the old function) **73 of 73**; the dialog **56 of 56 on the deployed page, V12 seen RED on the S2 bytes first**; S1 parity 85/85 and S2 dialog 50/50 as regressions (their "preview only / mode" expectations updated to the S3 contract); F166 layout shift unchanged (0.001 / 0.018); unit 541/541; **full Playwright suite 171 passed, 1 skipped, 0 failed, 28.5 min on the deployed bytes, from its own summary line.** **Two defects of mine found by looking at screenshots, not by the overflow checks, fixed before the push:** Back and "Yes, load" split across two lines at 390 px, and the no-email sentence in the result view hidden behind the footer at 320 px. **A fault in my own harness, stated plainly:** a route race crashed the dialog harness and skipped its teardown (one throwaway admin left; removed, re-read 0; handlers now guarded). **Not verified:** PGlite (Postgres in WebAssembly) is not Supabase's Postgres, so the SQL's proof on staging is the VERDICT, the anon refusal and V5-V7; no type check of the function (no Deno or `tsc` here); Chromium only; never run on production; not run on a real Friday's invoices (the fixtures are real invoices with dates moved); only the title is guarded at preview, so a quantity beyond 2,147,483,647 would still fail the apply whole with "Could not save the shipment. Nothing was changed." (not in any real file; not filed); Analytics' staff toggle hiding `shipment_imported` is read from the code, not observed. **Seen, not mine, left alone:** five `pw-*` tenants on staging (four from August, F130's, one from 2026-12-03). ~~**Next: S4, Step 9 on apply (arrival pre-flight with F180's keep rule, then auto-fulfil), V8;**~~ *(S4 done the same day, see the entry above.)* **S5 is the cutover and the only step that touches production (SQL on production first, then `/promote-prod`, then the function redeployed, `docs/import-sop.md` Run B rewritten, V11).** `technical-reference.md` § 6 has no entry for `apply_weekly_shipment` yet; add it with S5. **Finding-ID disposition, in words: no finding ID consumed (a feature build Rick asked for; the title gap was found and closed inside it before anything shipped); F131 advances and stays open; F189 remains the next free finding ID.**
**✅ F188 S2 / F187 DONE 2026-12-11 -- one writer of dates, and the placeholder (scripts repo `main` `28862de`, pushed, `origin/main` confirmed; `docs/weekly-catalog-step.md` § 8 has the record). F187 and F188 stay OPEN until V7, Rick's next real Run B then Run C. Scripts repo only: no SQL, no web page, no Edge Function, no production write.** The import (`import.js` and `import-staging.js`, identical outside the 33 environment lines) no longer writes `on_sale_date` or `foc_date` on a catalog row that already exists: `planCatalogUpsert()` splits the month against the keys already in the database (a paged read ordered on `id`; a failed read stops the run before any write), existing rows are posted without the two date columns, new rows with them, and a **new** Lunar listing whose in-store date is before 2000 (the 1/1/1901 "cancelled" placeholder) is listed under `⛔ ... NOT loaded (F187)` and not inserted. `check-dates.js` is now the only writer of dates on existing rows and gained **unreserved PRH corrections** (live, non-frozen months only, each row compared with its own month's file) under the same second prompt as the unreserved Lunar ones (`Apply N UNRESERVED date correction(s) (X Lunar, Y PRH)`), with the before-state log and the F159 hand-fix guard. **Evidence:** suite **541/541** (502 + 39), twelve single-rule mutations each seen red; **staging round trip on 2026-10, every step read back:** a title change landed and a differing in-store date stayed, the date step proposed and applied the date (2/2, independently re-read), and a second import from the OLD file left the corrected date in place (the old import would have reverted it); the new row inserted with its dates, the placeholder row not inserted; teardown read back **every real row equal to its before-state on every column, 0 synthetic rows, staging preorders identical**; a frozen 2026-07 file was refused in the real flow. **D7 (read-only production count, GET only, the permission check allowed it): exactly the three known rows `1226AC0580`-`0582` (2026-12 Lunar), none reserved, 0 reservations on any pre-2000-dated row, 0 rows with no in-store date;** they stay as they are (Rick, "defaults"). **Two things for Rick:** (1) **D5 was narrowed to the IN-STORE date only**, not "in-store or FOC" as § 3.2 said: the real files carry a placeholder FOC beside a real in-store date on live titles (1 in August's monthly files, 10 in September's, 2,419 in the all-months export), and refusing those would have kept orderable titles out of the catalog (§ 3.2 carries the correction beside the original wording); (2) **his next real Run B (weekly import) and then Run C (date re-check) are S2's first production exercise (V7):** Run B should move no date on an existing title and print `🗂️ N new row(s) (dates written), M existing row(s) (dates left to the date step)`; Run C may list unreserved PRH corrections the import used to make. `docs/import-sop.md` is updated (Run A Step 3 no longer corrects dates and its hand-correction warning is retired, Run A Step 6's report lines, Run B Step 3, Run C). **Not verified:** production; the whole `import-staging.js` was **not** run for real on staging, deliberately, because Steps 8 and 9 are not optional and the `--no-write` preview showed they would purge 359 staging usage events and write arrival outcomes on 34 reservations (the whole script ran `--no-write`; the real writes came from the real `refreshCatalog()` driven exactly as `main()` calls it); a stored NULL in-store date is never filled by either writer now (production holds 0, no monthly file has a blank date cell). **S3 (`weekly.js`, one command and one folder) follows once S2 has run on production for a week.** **Finding-ID disposition, in words: no finding ID consumed (S2 of F188's fix and F187's fix); F187 and F188 stay OPEN until V7; F189 remains the next free finding ID.**
**✅ F188 S1 DONE 2026-12-11 -- which file wins in the weekly date re-check (scripts repo `main` `e054d3a`, pushed; `docs/weekly-catalog-step.md` § 8 has the record). F188 stays OPEN until S2. Scripts repo only: no SQL, no web page, no Edge Function, no production write.** `check-dates.js` now reads every file first and `chooseIncomingRecords()` (pure, exported) decides: a file more than **6 days** older than the newest file in the folder is listed under `STALE FILE(S), NOT USED` and read for nothing (no dates, and none of its codes count as present, so a stale PRH month reads as "catalog not pulled"); a Lunar code the all-months export lists takes the **export's** record over a monthly Lunar file whatever the file order (the monthly file supplies only codes the export lacks); same kind and month, the newer file wins, and a same-age disagreement uses neither and is reported. No override: the fix for a stale file is to download it again. **Evidence:** suite **502/502** (was 477, +25); the old last-wins merge fails **15 of 25** of the new tests, and five single-rule mutations of the fix are each seen red; a `--staging --no-write` smoke on a copy of the real incident folder names both stale files and wrote only staging files (production's state file hash unchanged); an **offline old-versus-new run on the real incident files** reproduces the six wrong dates under the old merge (2/24, 2/17, 2/10, 2/10, 2/17, 2/17) and gives 3/17, 3/17, 2/17 and no PRH record under the new one. **Not verified:** a production run, which is **Rick's next real Run C (V7)**. **Two things for Rick:** (1) the real `..\recheck\` folder **still holds the two stale December files** (PRH 2026-12 from 11-24, `Lunar_Product_Data_1226.csv` from 11-25), so his next Run C will now REFUSE them and print the stale section; download December's two files again (the interim swap is now optional for safety, still needed for December PRH dates to be checked). (2) `docs/import-sop.md` Run C Step 1 explains the new section. **D3-D7 were ANSWERED later the same day (Rick: "defaults", quoted in `docs/weekly-catalog-step.md` § 4): only the date step writes dates on existing rows, the date step also corrects unreserved PRH dates, a new placeholder-dated Lunar listing is listed and not inserted, one `weekly.js` command and one folder for S3, and the existing placeholder rows are left with a read-only count first. So S2 is READY for a CLI session (not started); S3 follows once S2 has run on production for a week.** *(Superseded the same day: S2 was built and merged, see the entry directly above.)* **Slip, recorded:** the scripts commit message says the old merge fails "14"; it was 14 of 24 before a 25th test was added, 15 of 25 is right; the commit was already pushed, so it was not rewritten. **Observed, not filed:** the freeze tracker labels both Lunar files `Lunar all-months` (pre-existing, harmless; plan § 8). **Finding-ID disposition, in words: no finding ID consumed (S1 of F188's own fix); F188 stays OPEN; F189 remains the next free finding ID.**
**🗂️ PLANNED 2026-12-11 (Rick: "I agree with the approach. Make the plan ready for a new CLI agent session") -- two tracks, each ready for a CLI session, independent of each other.** *(2026-12-11, later: catalog-step S1 and S2 are DONE, see the two entries directly above; the rest of this entry still stands.)* (1) **Shipment upload S3, the write path** (`docs/self-service-shipment-upload.md` § 5 S3): scope widened the same day by two dialog additions (an all-already-loaded file says so on its own row; a load after that week's arrivals email says no email goes) and gate V12. (2) **New plan `docs/weekly-catalog-step.md`** (scripts repo): S1 fixes F188 (the re-check's file choice: Lunar's all-months export beats a monthly file, a stale file is listed and not used); S2 makes the date step the only writer of dates on existing rows, adds unreserved PRH corrections and fixes F187 (Rick answered D3-D7 on 2026-12-11: "defaults"); S3 merges the weekly import and the re-check into one command and one folder. **Recommended order: catalog-step S1 first** (small, and it should land before Rick's next Run C); shipment S3 any time. **Interim, no code, before the next Run C:** replace the two December files in `..\recheck\` with the 12-11 copies. **F188 filed; F189 is the next free finding ID.**
**✅ SHIPMENT UPLOAD SOAK (V10) COMPLETE, GREEN 2026-12-11 -- F131's first slice (`docs/self-service-shipment-upload.md` § 10 "V10 Friday 2").** Friday 2: Rick previewed the week's files in the production dialog BEFORE Run B, then ran it, and pasted both. **They agree on every fact both report:** Lunar shipment 924328, 60 lines, 4 promos; PRH delivery 0076484239, 56 lines; 116 books (56 PRH, 60 Lunar), all matched, on sale 2026-12-16. The preview's 330 copies equal the import script's own parser on the same files (139 Lunar + 191 PRH); **a read of the stored rows was refused by the permission check and not worked around**, so the database's copies are inferred from the upsert line. With Friday 1 (green 12-04 / 12-06), V10 is green and the S2 box is ticked. **Next: S3, the write path, on staging (not started).** **Seen in the same paste, not fixed, FILED AS F187 the same day (Rick: "file the placeholder"; § 13 F187):** `import.js` writes Lunar's "cancelled" placeholder date (In-Store 1/1/1901) into the catalog: three unreserved Archie's Spring Spectacular variants (`1226AC0580`-`0582`, "Cancelled by publisher") moved to 1901-01-01. `check-dates.js` has ignored pre-2000 dates since `8e2dae9`; the import has no such guard. Harmless for unreserved rows; a reserved one would be closed by Step 9 in the same run. Also: `n` was answered to the catalog email, so `notify-customers`' first live send since F184's deploy is still ahead. **Finding-ID disposition, in words: the soak consumed no ID; F187 was then filed for the placeholder date. F188 is the next free finding ID.**
**✅ PROMOTED TO PRODUCTION 2026-12-10 -- store contact S4, the shop accent color (PR #207, merge `b21a790`, merged 14:43:06Z by Rick; parents `9c3f421` main + `37b60a1` the promotion commit; staging tip `4906ebd`, code `0c4dbfb` the feature and `91cc770` danger styles stay red).** Rick's `/promote-prod`; he confirmed he had looked at it on staging. **What shipped:** a paid shop picks its accent color in Settings ▸ Branding ▸ Store color; a free shop sees it locked and the signed-out lookup no longer serves its color or logo; Ray & Judy's logo shows again signed out; danger and error styles stay red; the stale Store contact notice is gone. No Edge Function or `config.js` change. **SQL `docs/sql/2026-12-09-store-contact-s4-brand-color.sql` STEP 1 was applied on production before the merge** (Rick: the verdict started "OK", row not pasted; checked from outside: `admin_set_brand_color` exists and refuses anon, 42501). STEP 2 (clear `comicstore`'s stored green) is not recorded as run. **Gates:** step 0's only real pending file was that one (the other two it lists carry `prod=APPLIED` on a continuation line). **The `merge=ours` driver discarded `app.js` again**, and six other files conflicted because PR #205 had been rebase-merged; all taken from staging after checking `main` differed from the last promoted tree only by `config.js` and the two prod-only migrations. Committed branch: `app.js` == staging, `config.js` == `main`, `supabase/migrations/` 2 files, 14 files on GitHub; unit 61/61; no code changed after the full staging suite (171 passed, 1 skipped, 0 failed). **Merged with a merge commit this time** (GitHub had "Rebase and merge" preselected and said it could not rebase). **Verified post-deploy:** on `pulllist.app` and `rjbookstop.pulllist.app`, `app.js` (`18772cf0bb823df6`), `style.css`, `config.js`, `settings`, `admin`, `arrivals`, `mylist` and `catalog` byte-identical to `origin/main`; `index.html` differs only by Cloudflare's email rewrite (both differing lines read); `color-panel` x1, `sc-rollout-note` x0, `--danger:` x1, prod ref x1, staging ref x0. Signed-out real browser with screenshots read: `rjbookstop` shows its logo in platform red; `comicstore` shows no logo and platform red; the apex loads; 0 page errors, 0 failed requests. **Rick: "Smoke is green"** (his report; he did not say what he tried, and no production database read was made). The diff has no line naming `Preorders` or `toggleReserve`. **Not verified:** saving a color on production, Safari or a real phone. **No finding ID consumed (feature build, not a defect). F187 remains the next free finding ID.**

**✅ STORE CONTACT S4 (SHOP ACCENT COLOR) ON STAGING 2026-12-09 (PR #206, merged fast-forward; `0c4dbfb` the feature, `91cc770` danger styles stay red; tip `147d319`). ~~NOT promoted, production untouched.~~ PROMOTED TO PRODUCTION 2026-12-10, PR #207 (see the entry above).** A paid shop picks its accent color in Settings ▸ Branding ▸ Store color (3:1 floor); a free shop sees it locked and the signed-out lookup strips its color and logo; Ray & Judy's logo shows again signed out; danger and error styles use a fixed `--danger` and never follow a shop's color; the stale Store contact notice is gone. **Verified on the deployed staging bytes: full suite 171 passed, 1 skipped, 0 failed (30.5 min); local harness `store-color-s4-verify.mjs` 77/77.** Spec 09 (local suite) now makes its shop `pro` for the color test and adds a free-shop check. ~~Before `/promote-prod`: run STEP 0 then STEP 1 of `docs/sql/2026-12-09-store-contact-s4-brand-color.sql` on production and set its STATUS to `prod=APPLIED`; assert `app.js`'s merge RESULT (`merge=ours`).~~ *(Done 2026-12-10.)* STEP 2 (clear `comicstore`'s green) any time after. **Not verified:** Safari or a real phone, a real `<shop>.pulllist.app` page with a custom color, production. **No finding ID consumed; F187 remains the next free finding ID.** Record: `docs/store-contact-and-colors.md` § 3 S4.
**✅ PRODUCTION CHECKS REPORTED DONE 2026-12-09 (Rick: "#1 & #2 done"; his report, NOT an observation made here).** Two checks were asked of him after PR #205 and the function deploy: **#1 a real reset email to himself on production** (the first real send through any of the eight deployed functions on production: `reset-password`, version 34; the footer should read "Questions? Stop by or give us a call." then "Ray & Judy's Book Stop · 40 W Main St. Rockaway, NJ 07866 · (973) 586-9182"), and **#2 the write-smoke for PR #205** (reserve, then cancel, one title on production, plus a look at one footer and print). **What his words do not say:** what the footer read, whether `dkim` / `spf` / `dmarc` passed (no headers were pasted), which title or account the smoke used, or what the print showed. **Not observed here:** the session's production read was refused earlier, so no `reserve` / `cancel` event or row was read. **This supersedes** the "write-smoke ... Rick has not reported it" and "any real send through any of the eight on PRODUCTION" lines in the two entries directly below (the production `reset-password` send is now reported; no other function has sent on production yet). **Still ahead, the first live runs:** `notify-arrivals` on Tue 2026-12-15 15:00 UTC (read `net._http_response`, rows expire) and `notify-customers` on the next catalog email (Fri 12-11's import, if its Run B sends one; about 22 sent, `skipped_no_email` 0, `failed` 0). ~~**No reminder is scheduled for either**~~ **A reminder for the Tuesday 2026-12-15 read IS now set (2026-12-13): one-time routine `trig_01WZAVJ8n23a65qx7EJPmSuU` at 17:00 UTC (noon Eastern, two hours after the 15:00 UTC run) and Google Calendar event `9r1k22npsh94v4j6j83f8ohl60`; none is set for the next catalog email (`notify-customers`), which is not time-limited** (the Tuesday read is time-limited because the log rows expire). **Finding-ID disposition, in words: no finding ID consumed (verification of a promotion and a deployment, not a defect). F187 remains the next free finding ID.**

**✅ EIGHT EDGE FUNCTIONS DEPLOYED TO STAGING, THEN PRODUCTION, 2026-12-09 (Rick: "Deploy the nine Edge Functions - walk me through", a miscount: eight; then "Yes, deploy to staging now" and "Deploy all eight now" for production). Source: `origin/main` `9c3f421` exactly (PR #205); no code, schema or SQL change.** `approve-customer`, `convert-paper-customer`, `invite-customer`, `notify-arrivals`, `notify-customers` (carries F184 and S2), `register-customer`, `reset-password`, `send-my-list`. **Versions after, staging / production:** approve 35 / 34, convert-paper 5 / 5, invite 39 / 57, notify-arrivals 8 / 6, notify-customers 38 / 47, register 43 / 41, reset-password 31 / 34, send-my-list 31 / 35. **How, and the order that mattered:** (1) live `verify_jwt` read BY BEHAVIOUR on both projects first (an unauthenticated empty POST: the function's own error body = OFF, the gateway's `UNAUTHORIZED_NO_AUTH_HEADER` = ON): `approve-customer` and `send-my-list` ON, the other six OFF, identical on both projects and equal to the records, so those two were deployed WITHOUT the flag and the six with `--no-verify-jwt`; (2) rollback copies of all 16 deployments downloaded first (`supabase functions download --use-api`) and each shown byte-equal to the source at old main `4950c13` (the two projects were running identical old code); (3) the deploy source was `git archive origin/main supabase`, exported to a scratch folder (not the working tree, and not a worktree, whose records this repo cannot prune), shown equal to `main` and to the staging tip we tested; (4) the CLI has no Docker here, so every deploy and download used `--use-api`; (5) one function at a time, staging first, with a script that halted on any anomaly: before-probe equal to the recorded state, deploy, after-probe unchanged, the deployed artifact downloaded and hashed equal to source (CR-stripped sha256/16: approve `d89a9328c9702ee1`, convert-paper `3001261cac728b0f`, invite `dba5c8b678f8e94e`, notify-arrivals `a5ad4a007ba1258c`, notify-customers `4f8e4ed61f47ba2c`, register `55ca1c3f29989f08`, reset-password `a0da5714d770ebfa`, send-my-list `b9b0710d8cf695cf`). **A final consolidated read of all 16 deployments from the live systems (re-probed and re-downloaded, not the per-step output): every `verify_jwt` as recorded, every artifact == `main`.** **Rick's reports (not observed here):** staging Settings > Store contact filled (he pasted the panel's preview, which reads exactly the strings the S2 tests expect: email footer `Ray & Judy's Book Stop · 40 W Main St. Rockaway, NJ 07866 · (973) 586-9182`, page footer `... · Rockaway, NJ`), and "Password reset worked" on staging; the production Store contact is filled and read back (his gate answer). **Not verified:** the delivered email's footer and `dkim`/`spf`/`dmarc` (he did not paste headers), any real send through any of the eight on PRODUCTION since the deploy, `notify-customers`' by-id reads at volume or under GoTrue's rate limits, a Deno type check (none here), and the session's staging database read-back was not attempted after the earlier production read was refused. **First live exercises:** the Tue 2026-12-15 15:00 UTC arrivals run is `notify-arrivals`' first with the new code (read `net._http_response` as in `docs/sql/2026-11-17-f183-pg-net-arrivals-cron-fix.sql`; expect no 422 and picks only where an address exists); the next catalog email (Fri 12-11's import, if its Run B sends one) is `notify-customers`' first, expect about 22 sent against the 12-04 baseline, `skipped_no_email` 0, `skipped_paper` as before, `failed` 0. **Rollback:** redeploy the old source for that function from git (`git show 4950c13:supabase/functions/<name>/index.ts`, which equals what both projects ran before; the downloaded copies were scratchpad-only) with its recorded flag. **Finding-ID disposition, in words: no new finding ID consumed (a deployment, not a defect).** **F184 is now DEPLOYED on both environments (fixed, artifact-verified, first real send pending); the `import.js` Step 7 `skipped_no_email` print is a scripts-repo follow-up after the 12-11 soak.** Store contact S2 is deployed on both. **F187 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-12-09 -- store contact S3, F178, F161, F185, the `isStandardCoverType()` migration and the privacy-date fix; F184 and store contact S2 reach `main` as SOURCE ONLY (PR #205, merged 18:07:55Z by Rick; `main` tip `9c3f421`; staging tip `ccbbe8a`, S3 code `64cded6`).** Rick's `/promote-prod`. He answered the hard gate with "Yes, filled and read back" (production Settings > Store contact) and "I checked staging, it's fine": **both are his reports, not observations made here.** *(This entry supersedes "NOT promoted" in the T12-S3 entry, the #199 / #201 / #202 close-out and the F185 entry directly below.)* **What shipped on merge (web):** the pages and prints read each shop's own phone, town and website from `tenants` (S3); the nav fits 641-810 px (F178); My List no longer shifts for a 1-3 row list on desktop (F161); a dead `?pick=` link leaves a notice that stays (F185); five inline standard-cover checks call `isStandardCoverType()`; `privacy.html` carries the day it went live. **NOT deployed by the merge:** the Edge Functions (`notify-customers` with F184, and the eight mail functions with S2) are git source only; production keeps running the old ones until each is deployed from a worktree of `origin/main` with its live `verify_jwt` read first (F93). **Code: 11 web files and 11 function / test files; the PR is 39 files and the rest are docs. No SQL, schema, RLS, `config.js` or `_headers` change.**

**Gates.** Step 0 listed two files whose `prod=APPLIED` sits on a continuation line (the same pair as earlier promotions); no SQL added. Merge result asserted per file, not tips: every changed web file, the eight function sources and the three test files == staging's copy (the `merge=ours` driver discarded nothing); `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; merge parents exactly `4950c13` (main) and `ccbbe8a` (staging); PR file list re-read on GitHub: 39 files, equal to the local diff, no `config.js`, nothing under `supabase/migrations/` or `docs/sql/`, MERGEABLE / CLEAN. **Staging evidence:** full Playwright suite 170 passed, 1 skipped, 0 failed on the deployed S3 bytes (`64cded6`), and a diff shows **no web byte changed after it** (only the function sources, tests and two docs); `store-contact-s3-verify.mjs` 130/130; `node --test` 51/51 on the promotion branch.

**⚠️ GitHub merged it with "Rebase and merge", not a merge commit** (earlier promotions made merge commits): `main`'s tip `9c3f421` has ONE parent and staging's 38 commits were replayed onto `main` with new SHAs. The `main` tree is identical to the verified branch tree (compared by tree id), a dry run of the next `git merge origin/staging` into `main` is clean, and the only content difference left between the branches is `config.js`, as expected. Cost is cosmetic: staging's 38 commits still read as "not on main" and the merge-base stays at `1ab45db`. **Next time choose "Create a merge commit"** so the "parents are exactly main and the staging tip" assertion holds again.

**Verified post-deploy, and how.** Found on the first poll. On BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `app.js` (`5c5edf4ebe5b8819`), `config.js` (`a1484dd7f798fd24`), `style.css`, `catalog`, `mylist`, `arrivals`, `admin`, `settings`, `subscriptions`, `analytics` and `account` are byte-identical to `origin/main` (CR-stripped sha256), and `app.js`, `style.css`, `mylist`, `catalog` and `admin` equal the bytes staging served when the suite ran. Markers, same counts on both hosts as in `main`: `StoreContact` x6, the widened tenant select x1 and `isStandardCoverType` x2 in `app.js`; `F178` x2 in `style.css`; `F161` x4 in `mylist.html`; `F185` x2 and `pick-notice` x6 in `catalog.html`; `data-contact-requires` on 8 pages; `config.js` prod ref x1, staging ref x0. Negatives: the hard-coded `586-9182` went from x2 to x0 in `catalog`, `subscriptions` and `admin` (x4 to x1 in `mylist`, x3 to x2 in `arrivals`: what remains is pre-fill text inside `data-tenant-phone` spans, replaced from the tenant row, plus one comment in `app.js`). **Anon probe with the public key:** the four columns S3 now selects answer `42501` (they exist) while a fake column answers `42703`, so the widened `tenants` select cannot 400 every signed-in page. **Real-browser signed-out load** of the apex, `rjbookstop` and `catalog.html` (which redirects to sign-in): 0 page errors, 0 failed requests; one REST 401 on `app_settings?key=eq.page_banner`, which is pre-existing (no line mentioning it changed in this promotion; anonymous `app_settings` reads have been 401 since the F150 revoke on 2026-10-22) and fails open.

**NOT verified, stated plainly.** (1) **The write-smoke** (reserve then cancel a title on Catalog and My List, on production): Rick has not reported it, and it is warranted. (2) **The production contact fill is Rick's report only**: a GET-only service-role read of `tenants` and of post-merge `usage_events` was **refused by the session's permission classifier and not worked around**, so no production row was read. (3) The S3 text on a real signed-in production page or print. (4) Production Lighthouse and layout shift for F161 and F178 (the probe refuses production). (5) WebKit, a real phone, a paper print. **Finding-ID disposition, in words: no new finding ID consumed.** F185, F178 and F161 are defect fixes, now on production (served bytes verified); **F184's fix is on `main` as source only, so F184 stays OPEN on production until `notify-customers` is deployed**; store contact S2 / S3 and the standard-cover helper are feature builds or a refactor, not defects. **F187 remains the next free finding ID.** Next: Rick's write-smoke and a look at one production footer and print; the function deploys one at a time.

**✅ T12-S3 (STORE CONTACT S3) ON STAGING 2026-12-08 (`64cded6`; ~~NOT promoted, production untouched~~ PROMOTED TO PRODUCTION 2026-12-09, PR #205, see the entry above).** Rick: "T12/S3 start". Pages and prints now read each shop's own phone, town and website from `tenants` (Settings ▸ Store contact) instead of Ray & Judy's literals: the footer town on all eight nav pages (hashes still equal), the pending and paused banners (Catalog, My List, Subscriptions), the My List pickup notice, the This Week poster, the My List and This Week print headers, and admin's bagging card, Print Catalog footer, Signup Sheet and Reserved Report footer. Paid shops only; an empty value drops its line, never Ray & Judy's text. **Also fixed on the way (no ID, same leak class):** the paid pending banners and the welcome modal hardcoded "Ray & Judy's Book Stop" as the shop's name. `TenantContext`'s select gains the four columns; new `StoreContact` helper and `Branding.apply()` hooks in `app.js`. **Deviation:** Settings' "Saved now, used soon" note was narrowed, not removed, because S2 (emails, draft #198) is not merged *(2026-12-09: #198 and #195 are now merged into `staging`, source only; the eight mail functions are not deployed anywhere, so the note still holds: nothing sends from the stored fields yet)*. **Verified:** local harness `store-contact-s3-verify.mjs` 130/130 on the working tree and on the deployed bytes (Ray & Judy's plus three throwaway shops: paid filled, paid blank, free filled; teardown re-read 0), red on the old bytes (77 of 130), four negative controls each red; Settings harness 45/45; **full suite 170 passed, 1 skipped, 0 failed, 27.9 min**. Ray & Judy's staging text is unchanged except the phone, which now prints as stored, `(973) 586-9182` (it was the literal `973-586-9182` on prints), and the pending banners' apostrophe. **⚠️ Promotion precondition: the production data fill (Settings ▸ Store contact) must be done and read back FIRST, or S3 drops Ray & Judy's phone, town and website from every production page and print.** It is not confirmed: a production read was refused by the session's permission check. Then Rick's `/promote-prod` (`app.js` `merge=ours`: assert the merge RESULT; write-smoke, since Catalog and My List are on the reserve path). **Not verified:** WebKit, a real phone, a paper print. **Observed, not filed:** My List's Print pressed before the list loads throws a `currentMonth` ReferenceError (pre-existing). **Finding-ID disposition, in words: no finding ID consumed (feature build; the name literals were fixed inside it). F187 remains the next free finding ID.** Record: `docs/store-contact-and-colors.md` § 3 S3.
**✅ CLOSE-OUT 2026-12-08: #199 (F178), #201 (F161) AND #202 (the `isStandardCoverType()` migration) MERGED INTO `staging`, one at a time (rebase, as #196-#203 were), each followed by the full Playwright suite on the deployed bytes. NOT promoted; production untouched. Staging tip `0697cb4`.** Before each run the served files were hash-equal to the commit on 3 consecutive reads (#199 `style.css`; #201 `mylist.html` on both the `.html` and plain paths; #202 `app.js`, `catalog.html`, `admin.html`, `subscriptions.html`). **Results, read from each run's own summary line: after #199 170 passed, 1 skipped, 0 failed (29.2 min); after #201 170 / 1 / 0 (27.9 min); after #202 170 / 1 / 0 (29.1 min); no flaky test in any; `catalog_filters` restored each time.** Unit 16/16 after each merge, `node --check app.js` clean. The three runs left only three `pw-pending` Decline survivors (intended, F64 item 5). **Not done:** a human look at the nav at about 700 px and at My List with a 1-row list (PLAN.md step 4); WebKit; promotion (Rick's `/promote-prod`: #202 touches `app.js`, which carries `merge=ours`, so assert its merge RESULT; #201 and #202 are on the reserve path, so a write-smoke). **#204's CLAUDE.md and PLAN.md status lines were corrected for these three merges on #204's own branch on 2026-12-09.** *(Read "still say these three wait on the full Playwright suite; correct them when #204 merges" until 2026-12-09.)* **PW-ISO (F130) DONE in the local suite (not in git; backups in `playwright/_pwiso-backup-2026-12-08/`):** the 207 `pw-iso` users were historical (207 on 08-30 and 207 again on 12-03, so spec 07 added none in three months of runs; none after the three runs above); the one live leak path seen (2026-10-16, `read ECONNRESET` inside spec 07's `afterAll` `deleteUser`) is closed: `deleteUser` retries a thrown request (every step is an idempotent DELETE; a 404 on the auth delete after a dropped attempt counts as deleted) and spec 07's `afterAll` attempts every cleanup step before throwing. Probe: the pre-fix `deleteUser` leaked a user on one injected dropped connection (control red), the fixed one did not, a lost-response auth delete reads as deleted, a persistent failure still throws; spec 07 6/6, specs 10 + 11 16/16, 0 `pw-iso` and 0 probe users left. Record: § 13 F130. **P9-SAVE CLOSED, nothing committed (Rick: "P9 should respect the rule"):** the P9 and PW-ISO suite changes stay in the local Playwright folder only; checked the same day that the scripts repo's allowlist `.gitignore` ignores `fixtures/auth.ts`, specs 07/10/11 and `p9-orphan-cleanup.mjs`, that no file under `playwright/` is tracked, that the scripts repo is clean, and that the P9 fixtures (`withProvisionedUser`, `makeUser`) are intact; the folder's only copy beyond this machine is OneDrive sync. **Not done from the same list:** ~~T12-S3 (store contact S3, `docs/store-contact-and-colors.md` § 3; unblocked now #199 is merged, not started)~~ (done the same day, see the entry above), F90-BUILD (after the Fri 2026-12-11 soak), and Rick's own: #195, #198, PRIV, reading #204. **Finding-ID disposition, in words: no finding ID consumed (F178 and F161 already own their fixes; PW-ISO is F130's). F187 remains the next free finding ID.**
**✅ F185 FIXED ON STAGING 2026-12-03 (`3db6434`; `catalog.html` only; ~~NOT promoted, production untouched~~ PROMOTED TO PRODUCTION 2026-12-09, PR #205).** Rick: "Proceed with recommendation". A Top Pick email link that cannot open its title now leaves a notice under the page header until closed (missing title, another shop's title, malformed link), and a failed lookup says it could not load the title. No SQL, `app.js`, `style.css` or email change; the same-series suggestion was not built. **Verified:** local harness `f185-pick-notice-verify.mjs` (9 red on the old page, 14/14 on the deployed bytes), `top-picks-email-link-verify.mjs` 10/10, full suite 170 passed, 1 skipped, 0 failed (34.0 min). **Not verified:** WebKit or a real phone; `top-picks-s2-verify.mjs` (updated, not run). **Seen, not filed:** `get_top_picks()` returns nothing on staging today although 46 October rows still have a future FOC (cause not traced), so the rail and that harness have nothing to work with there. **Finding-ID disposition, in words: closes F185 on staging; no new ID consumed. F186 remains the next free finding ID.** Record: `docs/technical-reference.md` § 13 F185.
**🗂️ AGENT BATCH 2026-12-03: NINE ITEMS BUILT AS DRAFT PRs AGAINST `staging`. 2026-12-07: FOUR MERGED INTO `staging` (#196, #197, #203, #200, rebase-merged on Rick's word); 2026-12-08: #199, #201, #202 MERGED INTO `staging` (close-out above); TWO OPEN (#195, #198), NOTHING DEPLOYED, PRODUCTION UNTOUCHED.** *(Read "NONE MERGED, NOTHING DEPLOYED, PRODUCTION UNTOUCHED" until 2026-12-07, and "FIVE OPEN (#195, #198, #199, #201, #202)" until 2026-12-08.)* **2026-12-07: #199, #201 and #202 merge cleanly together onto staging `2417c7a`, `node --test` 16/16 on the combined tree, `node --check` clean, Cloudflare Pages preview builds green; each then waited on the full Playwright suite on Rick's machine; all three merged 2026-12-08 with the suite green after each (close-out above).** Plan and Rick's steps: `PLAN.md` (this branch, `agent/plan`). Each PR describes its own verification. **#195 F184** (`notify-customers` reads each recipient by id, batched 8; `skipped_no_email` + `skipped_paper` in the response; test `test/notify-customers-recipients.test.mjs`; the pre-change source drops the customers past the first 1,000 users). **#198 store contact S2** (stacked on #195: all eight mail functions build the paid footer from `tenants.postal_address` / `contact_phone`; no Ray & Judy's literal left; footers byte-identical once the data is filled; **production order: fill production's Store contact first, or Ray & Judy's catalog email returns 422 and arrivals drop Top Picks** **(production's Store contact FILLED 2026-12-07 by Rick through the panel: phone `(973) 586-9182`, street address `40 W Main St. Rockaway, NJ 07866`, town `Rockaway, NJ`, website `rjbookstop.com`; seen in his production screenshot, not read back through the service role)**; Rick 2026-12-04: its notify-arrivals picks rule is accepted as built). **#199 F178** (`style.css`: nav fits 641-810 px; the real band was to 808 px, not 760; **lowered 2026-12-04 (Rick: "Lower it"): the tight row is for everyone at 641-720 px and for admins only at 721-810 px, so a customer keeps "Welcome," above 720**, CSS only, re-measured locally and on the branch preview). **#201 F161** (`mylist.html`: footer not painted while the initial placeholder is up; desktop CLS 0.2-0.55 to about 0.03 for short lists; mostly a score fix, the visible 73 px nudge is unchanged). **#202** `isStandardCoverType()` migration (5 of the 7 copies; the other 2 are PostgREST `.or()` filters). **#200 F90** proposal only (monthly rollup inside the purge; decisions D1-D9). **#196** stale STATUS lines (page banner, F99). **#197** privacy date to November 21. **P9 (F170 + F130), local suite only (untracked, no PR):** `withProvisionedUser()` and `makeUser` fixtures in `playwright/fixtures/auth.ts`, specs 10 and 11 use `makeUser`; originals in `playwright/_p9-backup-2026-12-03/`; F130's filed mechanism was wrong (§ 13); cleanup script `playwright/p9-orphan-cleanup.mjs` **RUN 2026-12-04 (Rick: "Yes run script"): 827 test users deleted, staging 1,006 to 179 auth users, re-read 0 left, 153 intended `pw-pending` users kept** (§ 13 F130). **Full suite on the new fixtures: 170 passed, 1 skipped, 0 failed (29.1 min); the only user left from that run is one intended `pw-pending` Decline survivor.** **Not run:** the full suite on any of these branches (it loads deployed staging, so it is the gate after each merge). **Finding-ID disposition, in words: the batch itself consumed no finding ID. F186 was filed afterwards (2026-12-04, Rick: "Yes file F186"), from an observation in the #200 proposal: the 90-day `usage_events` purge covers only the shop in the scripts `.env`. F187 is the next free finding ID.**
**🧭 PHASE 6 DECISION, Rick 2026-12-03: SHAPE D STAYS IN EFFECT.** The revisit (D1) was dependent on shipping the self-service items, so it is **not due and not overdue**. Read here as the self-service weekly shipment upload, F131's first slice (`docs/self-service-shipment-upload.md`; S3-S5 not shipped); put D1 to Rick once S5 is done. **Supersedes "revisit after the November import" (2026-10-07) wherever it appears below.** G-G (F169/F157) stays parked with D1. Record: `docs/pre-phase-6-gate-closure.md` § 3 D1.
**✅ PROMOTED TO PRODUCTION 2026-12-01 -- the Import shipment preview, F131's first slice, S1 + S2 (PR #194, merge `4950c13`, merged 19:39:46Z by Rick; promotion commit `cf0c874`, parents `cca911e` main + `1ab45db` staging tip; staging code `f0282b1` the function, `0a32268` the dialog; plan `docs/self-service-shipment-upload.md`).** Rick's `/promote-prod`, then "deploy the function". **What shipped:** on a store admin's own This Week view, an **Import shipment** button and dialog that previews a week's Lunar and PRH shipment files against the shop's catalog and loaded shipment rows (per-file report, refusals, books to load, quantity changes, Lunar rows that would be replaced, unmatched titles, free promos, the Tuesday email time). **It has no Apply button and writes nothing**, and the new Edge Function `import-shipment` (preview only) only reads. **Code: `arrivals.html` +423 / -0 and the new function source; the PR is 10 files and the rest are docs. No SQL, `app.js`, `config.js`, `style.css` or nav change.**

**Gates.** Step 0 listed two files whose `prod=APPLIED` sits on a continuation line (the same two as earlier promotions); this promotion adds no SQL. Merge result: `arrivals.html` and the function source == staging's copy; `app.js` and the other pages identical on both branches (`merge=ours` had nothing to discard); `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; branch diff 10 files; PR file list re-read on GitHub: 10 files, no `config.js`, MERGEABLE. **Staging evidence:** dialog harness 50/50 on the deployed bytes (red on the old bytes first; it caught a hidden-button bug, fixed); F166 layout shift unchanged (0.001 desktop, 0.018 mobile); **full suite 170 passed, 1 skipped, 0 failed, 29.1 min**; the function's own parity harness 83/0. Rick's own look at staging was not reported before the PR opened.

**Function deployed to production 2026-12-01 19:40:46Z (version 1), from a worktree of `origin/main`, `--no-verify-jwt`.** It did not exist there before (a 404), so there was no live `verify_jwt` to preserve. **Verified post-deploy, and how:** unauthenticated and garbage-bearer POSTs return the function's own `{"error":"Unauthorized"}` (401), while a control (`approve-customer`, ON) returns the gateway's own messages, so `verify_jwt` is OFF, read by behaviour; GET 405, OPTIONS 200; the downloaded artifact hashes `07e55d5019712cc0`, equal to `origin/main` and to staging's. **Served bytes, on BOTH `pulllist.app` and `rjbookstop.pulllist.app`:** `arrivals.html` (`d32efcbdb38c8b4d`, the bytes staging ran on) equals `origin/main`, stable 3 of 3; `app.js`, `config.js`, `style.css`, `admin.html` and `mylist.html` equal `origin/main`; markers `function setupShipmentImport` x1 and `btn-import-shipment` x1 on `pulllist.app`, no `ship-apply`; `config.js` prod ref x1, staging ref x0. **Write-smoke deliberately skipped:** the dialog never touches `Preorders` or the reserve path and the function writes nothing, confirmed from the diff. **Not verified:** a signed-in preview on production (the agent has no production session, so Rick's first Friday is that check), Safari or iOS, the OS file picker. **Soak (V10) scheduled:** reminders for Fri 2026-12-04 and Fri 2026-12-11 at 8:00 AM ET, each a one-time routine with no connectors (`trig_01DDdMpkTDt6i7ZYZh5NK2tg`, `trig_01F9Uqury3r6kxt6GjpnTfWx`) plus a calendar event. **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** F131 advances and stays open. **F186 remains the next free finding ID.**

**🔧 IN PROGRESS 2026-12-01 -- self-service weekly shipment upload, F131's first slice (`docs/self-service-shipment-upload.md`). S1 and S2 DONE the same day (the preview-only Edge Function, then the read-only dialog on `arrivals.html`) and PROMOTED TO PRODUCTION (PR #194, see the entry above); S3-S5 not started; the two-Friday soak (V10) is ~~running~~ COMPLETE, GREEN 2026-12-11 (see the entry at the top of this list).** *(Until the promotion this read "DONE ON STAGING ... S2 waits for Rick's `/promote-prod`".)* *(This heading read "PLANNED 2026-12-01, NOT STARTED" until S1 ran.)* **S1:** `supabase/functions/import-shipment` (`f0282b1`; reads only, no write and no stored procedure call; admin check in the body, shop from the caller's profile) deployed to staging `--no-verify-jwt` (OFF read by behaviour, downloaded artifact hash-equal); scripts `main` `1e7a5aa` exports `normalizeShipment` and `buildCatalogIdMap` from both import scripts (suite 477/477). **Two-copies rule: any change to shipment parsing, matching or row building is made in the import scripts AND the function in the same session, and the harness is run.** Local-only harness `playwright/shipment-upload-parity.mjs`: V1-V4 83/0; V1 seen red both on an altered response and on 9 of 9 broken copies of the parser; teardown re-read 0. **All of this plan's D1-D8 are answered, every one at the recommended default** (D6-D8 in the S1 session: JWT off with own check, two parsers plus parity, fixtures local only; D1-D5 later the same day, Rick: "defaults": dialog on `arrivals.html`'s Store Manager view, any shop admin, apply also runs Step 9, the weekly CLI run continues with the catalog files, a Lunar invoice still replaces its date's Lunar rows). **Consequence of D4:** the weekly catalog re-upsert, and so its risk of undoing a Run C date correction, stays until a follow-up plan. Three CLI parser quirks recorded in the plan § 10 only, at Rick's choice. **S2** (`arrivals.html` `0a32268`, +423 lines, no `app.js`, `style.css`, SQL or nav change): the **Import shipment** button and dialog exist only on the store admin's own view and have no Apply button; the dialog harness is 50/50 on the deployed bytes (it caught and fixed a "Start over" button that showed when hidden), layout shift is unchanged (0.001 desktop, 0.018 mobile), and **the full suite is 170 passed, 1 skipped, 0 failed** on the deployed bytes. **D4 was reaffirmed after Rick asked whether the catalog load could become monthly: the weekly load stays, and plan § 4 holds the measurements and corrects D4's "and nothing else".** **Not verified:** a signed-in preview on production (Rick's first Friday), WebKit or a real phone, the OS file picker. **SOAK FRIDAY 1 (2026-12-04), recorded 2026-12-06: PRH matched on every fact (delivery 0076309976, 36 rows, all matched, on sale 12-09, 148 copies, confirmed read-only on production); Lunar NOT compared, because the dialog was given last week's already-loaded invoice (918142) while the CLI loaded 921201. The dialog's report on the old file was true (production holds exactly its 46 rows and 98 copies, from the 11-28 load). ~~A re-preview of this week's two files (already loaded) would complete it.~~ **Rick re-previewed them 2026-12-06: "all 107 already loaded, unchanged" (his report), so Friday 1 is GREEN for both distributors.** The 12-02 midweek PRH real run is also confirmed (20 rows, 75 copies). Plan § 10 "V10 Friday 1". Also seen: Run B sent the new-catalog email (22). **Intended (Rick, 2026-12-06): weekly reminders to check My List and the order deadline; a new month is loaded a week early with `n` and announced on the next weekly run.** `docs/import-sop.md` said `n` on shipment runs and is corrected to match.** **Next: ~~the soak, Fri 2026-12-11 (Rick previews the week's files in the dialog, then runs Run B and compares; reminders are set); S3, the write path, may start on staging during the soak, and nothing is promoted until V10 is green.~~ V10 is GREEN (2026-12-11); S3, the write path, on staging (not started).** The plan: A store admin loads the week's Lunar and PRH shipment invoices from an **Import shipment** dialog on `arrivals.html`'s Store Manager view, instead of Rick running `import.js`. New Edge Function `import-shipment` (preview, then apply), new SQL function `apply_weekly_shipment` (one transaction, service_role only), Step 9 (arrival pre-flight with F180's keep rule, then auto-fulfil) on apply. **Read-only first:** the preview ships to production and runs next to Rick's normal Run B for two real Fridays before any write path exists. Parity with the CLI is proven by output on real invoices (V1, V5, V8). A Shape D feature (D1 still stands, answered 2026-11-05); it shrinks Phase 6 gate G5 without opening Phase 6. **Out of scope:** catalog upload, Run C, F169, email intake (parked; Rick confirmed 2026-12-01 that the distributor emails match the shipping invoice; its prerequisite is decision D5's source column), and moving the subscriber catch-up and the `usage_events` purge off the weekly CLI run (D4, a follow-up). Built from the 2026-09-07 mockup "The Weekly Import" (its shipment screens and read-only rule). **No finding ID consumed; F186 remains the next free finding ID.**
**✅ NOVEMBER NEW-MONTH IMPORT RAN ON PRODUCTION 2026-10-28 (Rick; `node import.js` with `Lunar_Product_Data_1126.csv` + `2026_11_PRH_metadata_full_active.csv`, dry run first). This is the import that "revisit D1 after the November import", G-I's scripts half (F164) and G-G (F169/F157) were waiting on: all three are now unblocked, none started.** Read back from the database, not the console: `catalog` 2026-11 = **Lunar 1,283 / PRH 761**, all founding tenant (= raw rows, 0 rejected); 33 subscriber auto-reserves, all founding-tenant rows on 2026-11 titles; archived 342, purged 1,894, deduped 18; auto-fulfilled 2 (the one title over 14 days past on-sale; the "36 titles" warning ignores the 14-day hold). **F164 interim check passed first** (66 subscriptions, one tenant; `comicstore` holds only 2 rows in 2026-06). **F165 S1's first real exercise: the "Withdrawal marking is retired" line printed and no mark was written.** October's order (Run E, 10-27: 257 Lunar + 204 PRH lines) left nothing to confirm at the closing-cycle prompt. Afterwards: Maintenance Mode OFF (10-29 15:47Z), Order Deadline **2026-11-23** (set 10-29). Run A Step 3's revision sweep was skipped (Run C had run 10-23). **Not established:** whether the catalog notification email went out (`n` was answered at the prompt during the real run; a re-run was offered; `notify-customers` logs nothing to read). `docs/import-sop.md` brought current with the scripts the same session (`94746be`: Run B 5 to 3 steps since the import no longer publishes the feed; Run C's 2026-10-19 sections; Order Deadline location). No finding ID consumed; **F179 remains next free**.
**✅ F164 RESOLVED ON BOTH ENVIRONMENTS 2026-11-28 (T9 read); Phase 6 gate G8 CLOSED (docs only; no code, schema or deploy this session).** Rick pasted a production `node import.js` run (2026-12 catalog files plus the Lunar and PRH shipment files) and said "T9". That run was a **same-month refresh with `To insert: 0`**, so it never reached the trigger by itself (Step 5: `Found 76`, `Matched 31 | Already reserved 31 | Carried forward 0 | To insert 0`, none of the three warning lines). **The real exercise was the run before it, read from production by GET-only service-role queries:** all 31 reservations on 2026-12 listings were created in **one request at 2026-11-25T01:35:21Z** (11 customers), three days after the trigger went on, which is the December new-month import's auto-reserve passing through it; and a sweep of **all 4,761 production preorders read 0 on another shop's listing, 0 for another shop's customer** (453 written since the trigger). **The December new-month import itself (2026-11-25, about 01:35 UTC) is recorded nowhere else in the repo**: its console was not pasted, so its other counts (archived, purged, notifications) are unknown. **Not verified:** a production refusal by a real customer JWT. Records: `docs/f164-g-i-same-shop-guard.md` § 9 (and its STATUS), the SQL file's evidence note, `technical-reference.md` § 7.1 and § 13 F164, `pre-phase-6-gate-closure.md` (G8 row, G-I row, § 2e), `phase-6-self-service-signup.md` (G8 readiness row). **Seen in the same paste, not filed:** this same-month re-run sent the catalog email (22 sent, 0 failed), and whether the 11-25 run had already sent it is not known; 17 titles with no shipment record (15 PRH ratio covers; 2 reservations past F155's 14-day hold were closed, 16 wait) belong on Order Follow-Up's Never Arrived; two unmatched PRH shipment rows (D&D: The Fallbacks #4 CVR A / B); Step 4b's stale "until check-dates.js gains the candidate report (S2)" line. Phase 6 is still NOT READY on its other gates. **Finding-ID disposition, in words: closes F164; no new ID consumed. F186 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-25 -- the four admin / My List enhancements: Order Builder copies total, sortable My List, Suggested Shelf Order in Print Catalog order with an editable quantity, and the order deadline on the Print Catalog (PR #193, merge `cca911e`, merged 14:12:11Z by Rick; promotion commit `4a1cb44`, parents `699ec6d` main + `d7529fb` staging tip; staging code `43db3c2` + layout fix `051c7f7`).** Rick's `/promote-prod`. **What shipped** (detail in the staging entry directly below): the Order Builder's summary, record step and download toast carry the copies total (the downloaded file's quantity column); My List's table headers sort, remembered per account in that browser; the Suggested Shelf Order lists titles Lunar then PRH, each by title, like the printed sheet, and its Suggested Qty is editable (an existing store quantity is only raised, never lowered); the Print Catalog's page-1 header shows "Order deadline: <weekday, month day>" when a deadline is set and not passed. **Code: `admin.html`, `mylist.html`, `shelf-order.js` (and its unit test file); the PR is 7 files with three docs. No SQL, schema, RLS, Edge Function, `app.js` or `config.js` change.** **Gates:** step 0 listed only the two files whose `prod=APPLIED` sits on a continuation line; merge result `admin.html`, `mylist.html`, `shelf-order.js` and the test == staging's copy, `app.js` and every other page identical on both branches (`merge=ours` had nothing to discard); `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; PR file list re-read on GitHub: 7 files, MERGEABLE / CLEAN. Commit through `-F`, PR body through `--body-file`. **Staging evidence** as recorded below; Rick's own look at staging was not reported before the PR opened (the PR body said so). **Verified post-deploy, and how:** found on the first poll; on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `admin.html` (`4808c70c621fb4b2`), `mylist.html` (`4e02dffece3dab8e`), `shelf-order.js` (`15e6d99c57942985`), `app.js`, `config.js`, `catalog.html`, `arrivals.html` and `style.css` are byte-identical to `origin/main` (CR-stripped sha256), and the three code hashes equal the bytes staging serves, which the harness ran against; markers on both: `function updateBuilderSummary` x1, `function exportTotals` x1, `ph-deadline` x2 in `admin.html`; `sortListItems` x3, `th-sort-btn` x6, `shelf-qty-input` x7, `pulllist_mylist_sort_` x1 in `mylist.html`; `comparePrintCatalogOrder` x4, `MAX_SHELF_QTY` x4 in `shelf-order.js`; `config.js` prod ref x1, staging ref x0. **Write-smoke CLOSED GREEN, observed in the database.** Rick first reported "smoke green" when the database showed no write since the merge (a read at 14:29Z found one `visit` and nothing else). He then ran it again and reported "Reserved and canceled a title on My List - green"; a read-only production read at 14:57Z shows `reserve` 14:51:29Z and `cancel` 14:51:50Z on X-MEN #46 COVER A, then `reserve` / `cancel` pairs on AMAZING SPIDER-MAN #1010 COVER A and BATMAN #18 CVR A JORGE JIMENEZ (14:53:56Z to 14:56:44Z), every event `tenant_id` = founding tenant. The rows themselves were deleted by the cancels, so their `tenant_id` rests on the logged events. **Rick also reported (his report, not observed by me): the copies total checked as expected, the printed Print Catalog shows the deadline, and it displayed on a real phone.** **Not verified:** the already-ordered quantity box updating the copies live; WebKit (unless his phone was an iPhone, which he did not say). **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** **F186 remains the next free finding ID.**

**✅ FOUR ADMIN / MY LIST ENHANCEMENTS BUILT AND VERIFIED ON STAGING 2026-11-24 (`43db3c2`, layout fix `051c7f7`; ~~NOT promoted, production untouched~~ **PROMOTED TO PRODUCTION 2026-11-25, PR #193, see the entry above**).** Rick's list, all four done: (1) **Order Builder** summary reads "N titles ready to export · M copies" (copies = the downloaded file's qty column; live as an already-ordered qty box changes); the record step reads "N ordered (M copies) · R rejected" and the download toast carries copies. Title count stays first (spec 15 parses it). (2) **My List** Title / Publisher / Distributor / On Sale / Qty / Price / Line Total headers sort the table (click again to reverse), remembered per account in this browser (`pulllist_mylist_sort_<userId>`); phone cards follow the order but have no control; default unchanged (on-sale date, now with a title tiebreak); arrows hidden in print. (3) **Suggested Shelf Order** in Print Catalog order (Lunar band, then PRH, each by title: `localeCompare('en', base)` + item_code reproduces the database's `order by title, item_code` on 0 of 2,234 staging rows out of place) with an editable Suggested Qty 0-99; **never-lower kept** (an existing store qty is only raised; lower it on My List). Plan doc `docs/shelf-copy-suggested-order.md` § 8. (4) **Print Catalog** header shows "Order deadline: <weekday, month day>" in a ruled box when a deadline is set and not passed (same rule as the catalog's "Reserve by" banner), read fresh at print time; header height unchanged. **Files: `admin.html`, `mylist.html`, `shelf-order.js`, `test/shelf-order.test.mjs`; no `app.js`, `config.js`, SQL, RLS or Edge Function.** **Verified:** unit 16/16 (7 new; three broken copies each red); local harness `admin-list-enhancements-verify.mjs` (scripts `playwright/`, local-only) **43/43 on the deployed bytes**, red on the previous build's bytes (`--old=`), teardown re-read 0 and `order_deadline` restored to `2026-10-23`; **full suite 170 passed, 1 skipped, 0 failed, 27.4 min on `43db3c2`**; after the layout fix, specs 21/25/26 25 passed and the harness 43/43 again. **A defect of mine, caught by looking at a screenshot:** the first build's nowrap headers and reserved arrow slots narrowed the Title column up to 49 px and made one row 41 px taller at 1100 px; `051c7f7` puts the arrow in the cell padding, and `mylist-sort-layout-compare.mjs` (local-only) reads the layout identical to the previous build at 1350 / 1100 / 800 px. **Not verified:** the already-ordered qty box updating the copies live (no needs-a-call card on staging), WebKit or a real phone, Rick's own look. **Promotion:** needs Rick's `/promote-prod`; `app.js` untouched, so no `merge=ours` risk; a write-smoke is warranted (My List and the Shelf Order Apply write `preorders`). **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect). F186 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-24 (evening ET; merged 2026-11-25T03:39:37Z) -- seasonal snow over the default page banner (PR #192, merge `699ec6d`, merged by Rick; promotion commit `8f7500d`, parents `b6edb5d` main + `ff451d5` staging tip; staging code `ff451d5`, plan `docs/page-header-banner.md` § 12).** Rick's `/promote-prod` after he looked at it on staging ("Looks good to me"). **What shipped:** on the four customer pages that carry the page banner (Catalog, My List, Subscriptions, This Week), the DEFAULT platform art gets falling snow from **December 1 to January 5** by the customer's local date, then it stops by itself. Three CSS-drawn layers of soft dots fall by exactly one tile height per loop (seamless) with a slow sideways sway, `transform` only: no image file, no request, no layout change. It sits inside `.brand-banner`, so it is clipped to the art and thins out with the fade toward the title. **Not drawn** for a store's own custom image, for "No banner", under `prefers-reduced-motion`, or in print (the whole banner is already hidden there); dimmed with the art on a phone. `?snow=1` / `?snow=0` on a page address forces it on or off for that page load (how it is previewed out of season); nothing is stored and there is no Settings control. **Code: `app.js` +27 / -0 (`PageBanner.snowActive()`, `addSnow()`, one line in `mount()`) and `style.css` +84; the PR is 11 files and the other 9 are documentation and records that were waiting on staging (including the F164 trigger SQL record, already `prod=APPLIED`).** No SQL, schema, RLS, `config.js` or Edge Function change. **Rick chose the design:** snow over the banner art only (not the whole header), automatic by date (not a Settings switch). A first, much sparser build (about 4 flakes, read as dust) was rejected on sight in a screenshot and made denser (about 90 flakes across a desktop banner) before anything was pushed.

**Gates.** Step 0 listed two files whose `prod=APPLIED` sits on a continuation line (the same two as the 2026-11-21 promotion); nothing pending. Merge result: `app.js` and `style.css` == staging's copy (the `merge=ours` driver discarded nothing), `mylist` / `arrivals` / `admin` / `catalog` identical on both branches; `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; PR file list re-read on GitHub: 11 files, no `config.js`, nothing under `supabase/`, MERGEABLE. **Staging evidence:** new local harness `banner-snow-verify.mjs` (scripts `playwright/`, local-only) **24/24 on the working tree and 24/24 on the deployed staging bytes**, and it fails on the old deployed bytes (negative control, run before the push); **full suite on the deployed bytes 170 passed, 1 skipped, 0 failed, 28.6 min**, read from the suite's own summary line. Two of my own harness checks were wrong on their first run (the layout and file-request comparisons measured the snow-on page after more waiting than the snow-off page); both were made like-for-like (same page, same moment) and passed.

**Verified post-deploy, and how.** Found on the first poll. On BOTH `pulllist.app` and `rjbookstop.pulllist.app`, 11 files (`app.js` `8cd7afc10af42fa5`, `style.css` `ac61bf1d1769b249`, `config.js` and eight pages: catalog, mylist, arrivals, subscriptions, admin, analytics, settings, account) are byte-identical to `origin/main` (CR-stripped sha256), and the two code hashes equal the bytes staging served when the harness and suite ran; markers on both: `snowActive` x2, `addSnow` x2, `.banner-snow` x6, the reduced-motion `display: none` rule x1, `config.js` prod ref x1 / staging ref x0. **A read-only real-browser check on the live bytes** (`banner-snow-prod-check.mjs`, local-only; no account, no sign-in, no write: it loads the public sign-in page, builds a header card in the DOM and calls the live `PageBanner.mount()`): `?snow=1` gives three layers over `assets/banner-v3.webp` with every layer on `banner-snow-fall`, the date rule reads Nov 30 off / Dec 1 on / Dec 31 on / Jan 5 on / Jan 6 off with no override in the address, today (Nov 25) correctly shows no snow, reduced motion hides it, 0 page errors on both hostnames; the rendered screenshot was inspected. (One of its two date checks failed first because I evaluated the rule on a page loaded WITH `?snow=1`, which forces it on by design; the test was wrong, not the page, and was moved to the no-override page.) **Write-smoke deliberately skipped:** the diff adds a decorative layer and never touches `Preorders` or the reserve path (`app.js` is +27 / -0 inside `PageBanner`, confirmed from the diff).

**Not verified, stated plainly.** (1) The snow on a real signed-in production page: no production account exists for the agent, and it is outside the season until Dec 1, so the check above rebuilt the banner on the public page with the live code rather than loading Catalog. Rick can see it any time signed in at `https://rjbookstop.pulllist.app/catalog.html?snow=1`. **Rick then reported "confirmed in prod" (2026-11-25): his report, not an observation made here; his words did not say how he saw it, and he then clarified that he used `?snow=1` on production and that it matches what he asked for (the only way to see it out of season, so the override works on the live bytes). He did not say which page, account or device, so (1) is closed on his word and the phone and WebKit gaps below stay open.** (2) Chromium only: not WebKit or a real phone. **Rick then reported "looks good on phone" (2026-11-25): his report, not observed here; his words do not say which phone, browser or page, so a phone look is closed on his word and WebKit stays untested by me.** (3) Page-load time with the snow on was not measured (no Lighthouse run; the probe is staging-only and would have been run after the suite). (4) Nothing in git asserts it (the harnesses are local-only). **Rick's own unused file `assets/cape_snow.webp` (a 2.27 MB, 120-frame animated WebP) was never committed or used; it is no longer in the working tree.** **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** **F186 remains the next free finding ID.** Snow ends by itself after Jan 5; nothing to remove.

**✅ F165 CLOSED 2026-11-22 -- S3 (confirm-to-mark) and the two V5 false-positive fixes; the finding is RESOLVED (scripts repo only: no web code, no schema, no Edge Function, no deploy; record: `docs/f165-withdrawal-detection-redesign.md` § 11).** The request was to build S3; it was **already built and merged on 2026-10-19 (`83a7c52`, merge `ef3c90b`) and had been running on production**, with its first use recorded nowhere. **What the close-out found:** `check-dates.js`'s 2026-10-30 production run wrote **four Lunar withdrawal marks** (all stamped 19:29:23Z; confirmed by a read-only query, and none came from the 10-28 import). Three are corroborated: no shipment row ever existed, and the ledger shows each ordered and then adjusted -1 (Rick recorded "Rejected by supplier"); the two closed reservations were auto-fulfilled on 11-21 with nothing arriving. **The fourth is unexplained:** `0926DC0261` DC CONNECT #78 OPT-IN BUNDLES OF 25 (FREE) (NET) has no reservation left and a ledger net of +1 with no rejection (a free bundle; **Rick's call whether to record "Rejected by supplier" for it**). **V6 ran on staging, 19/19:** the real `classifyWithdrawalCandidates` and `confirmAndMarkWithdrawals` against the real database with a seeded `ZZTEST165` fixture, My List checked in Chromium as the customer, teardown re-read 0. **Two negative controls seen red** (the S2-era code lists the incentive cover and the re-catalogued PRH title as candidates; the mark without its `withdrawn_at IS NULL` guard re-marks a marked row). Harness `playwright/f165-s3-v6-verify.mjs` (local-only). **The V5 table was miscounted** (labels 8 true / 5 false PRH against code lists of 9 / 4): corrected to **9 true, 6 false of 15**. Unit suite 477/477. **Not verified:** the two-run gap and the prompt were simulated in V6; the 10-16 live replay was never run; My List on production; why PRH dropped the nine variants; whether the fourth mark was right. **Supersedes** the "Next scheduled work: soak F165 S2 ..." paragraph and the F165 mentions in the Phase 6 gate list (G2 and G-E now closed). **Finding-ID disposition, in words: no finding ID consumed (this closes F165, which already owns the work). F186 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-10 -- Store contact S1: Settings ▸ Store contact replaces the "Email Templates · Soon" placeholder (PR #185, merge `cd264bd`, merged 22:13:50Z by Rick; promotion parents `427df64` main + `5edc04b` staging tip; staging code `c333b3d` the warning removal and page estimate, `53575ae` the panel, `330af30` a heading-size fix).** Rick's `/promote-prod`. **What shipped:** a panel with phone, street address, town and website, saved through the new admin-only `admin_set_store_contact()` (tenant derived inside, admin only, length caps, blank stores NULL) into `tenants.contact_phone` / `postal_address` (new) / `location` / `website` (new), with a live preview and a tier note; plus the stale "filters are not applied yet" warning removed and the print estimate at 44.5 rows per page (fits all six measured prints; 46 matched none). **Nothing reads the new fields yet**: emails (S2) and pages and prints (S3) still show Ray & Judy's hardcoded text, so no customer sees a change. **`settings.html` is the only code file; no `app.js`, `config.js`, Edge Function or RLS change** (the `TenantContext` widening moved to S3 so a missing column can never break every page). **SQL `docs/sql/2026-11-10-store-contact.sql` applied on BOTH environments (Rick), production FIRST: verdict OK; an anonymous probe found the four-argument function refused by the grant (401, 42501).** The production names check ran after the file and read 2 / 1, so it proved nothing on its own; the body marker in the verdict and staging's 0 / 0 rule out a pre-existing object. **Gates:** step 0 empty; merge result `settings.html` == staging, every other page identical on both branches, `config.js` == `origin/main` (prod ref x1, staging ref x0), `supabase/migrations/` 2 files; PR file list on GitHub 7 files, MERGEABLE. **Staging evidence:** harness `store-contact-verify.mjs` (local-only) 45/45 on the working tree and the deployed bytes, four negative controls each red; full suite 169 passed, 1 skipped, 0 failed, 28.4 min. **Verified post-deploy:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `settings.html` (`2a733af7093cf612`, the bytes the harness ran against on staging), `app.js`, `config.js`, `catalog`, `mylist`, `admin`, `analytics`, `style.css` byte-identical to `origin/main`; markers `admin_set_store_contact` x3, `id="contact-panel"` x1, `ROWS_PER_PAGE = 44.5` x1, `preview-banner` x0 (the one "Email Templates" left is a code comment). **Write-smoke skipped:** admin-only page, the diff never touches `Preorders` or the reserve path. **Not verified:** no save through the panel on production yet; Chromium only. **Still owed (Rick):** the production data fill through the panel, then a service-role read-back; his phone format choice (`(973) 586-9182` keeps S2's emails byte-identical; staging holds `973-586-9182`); and whether staging's "View Online: raysandjudys.pulllist.app" on prints is just noted (production prints `rjbookstop.pulllist.app`, which resolves). **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** **F181 remains the next free finding ID.** Next: S2 (the six mail functions read the fields). Plan: `docs/store-contact-and-colors.md`.

**✅ PROMOTED TO PRODUCTION 2026-11-17 -- Top Picks S2: the catalog rail runs on `get_top_picks()` and `catalog.html?pick=<id>` opens one title (PR #190, merge `01b1a08`, merged 18:50:44Z by Rick; promotion commit `ab1d222`, parents `033c5c6` main + `012986a` staging tip; staging code `4a2434c`).** Rick's `/promote-prod`. **What shipped:** the rail asks the database for its picks (reserved titles and the store's hidden settings applied there, New #1s fill only what history leaves empty, which S0 measured never happens at Ray & Judy's today), its caption and "See more" follow what it holds, and a `?pick=<id>&ref=<source>` link opens that title's modal (never reserves by itself) and logs `pick_opened`. **Code: `app.js` and `catalog.html` only**; the PR is 10 files with docs and SQL records; no `config.js`, nothing under `supabase/`. The S1 SQL was already on production (two passes, earlier the same day). **Gates:** step 0 empty; merge result `app.js` and `catalog.html` == staging's copy (`merge=ours` discarded nothing), every other page identical on both branches; `config.js` == `origin/main`; `supabase/migrations/` 2 files; GitHub's file list 10, MERGEABLE. Rick's own look at staging was not reported before the PR opened (the PR body said so). **Verified post-deploy, and how:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `app.js` (`f095c966fa061938`), `catalog.html` (`9d21ae0624988596`), `config.js` and seven other pages and `style.css` byte-identical to `origin/main`, and the two code hashes equal the bytes staging served when the harnesses and full suite ran; markers `get_top_picks` x2 in `catalog.html` (call + comment), `pickOpened` x1 and `getTopPicks` x0 in `app.js`, `config.js` prod ref x1 / staging ref x0. **Write-smoke RUN (Rick: "Top Picks show and Reserved and canceled a title"), read back from the production log:** `reserve` 22:27:34Z and `cancel` 22:27:58Z, both `rjbookstop`. The rail showing is also the first production proof that a signed-in customer can call `get_top_picks()`. **Not verified:** a production `pick_opened` (no email carries a link until S5); the admin view-as-customer rail on production; WebKit or a real phone. **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** **F184 remains the next free finding ID.** Next: S3 (`account.html`, the toggles page). Record: `docs/top-picks-emails-and-notification-settings.md` § 6.

**✅ TOP PICKS S6 COMPLETE 2026-11-24 -- the production secret and the first email with picks; the Top Picks plan is COMPLETE (`docs/top-picks-emails-and-notification-settings.md` § 6 "S6 readiness").** `EMAIL_PREFS_SECRET` set on production 2026-11-23 02:48 UTC with Rick's go (digest `67ee22ee8c956bdf`, not staging's; the value lives only in the scripts `.env` as `EMAIL_PREFS_SECRET_PROD`), through `playwright/email-prefs-s6-secret.mjs` (local-only; `--unset` is rollback). **Verified:** Rick's own account 18/18 (`playwright/email-prefs-s6-prod-check.mjs`; staging rehearsal 15/15, a wrong-secret control red); `get_top_picks()` answers the service role on production; Rick's dry run through the cron job's command 200, `would_email` 10; **the scheduled Tue 2026-11-24 15:00 UTC run, read by Rick: cron `succeeded`, status 200, `sent` 10, `with_picks` 10, `failed` 0, 10 `arrival_notices`** (equal to my 02:33 UTC forecast). So F183 is RESOLVED too. Both DKIM signatures cover `List-Unsubscribe` and `List-Unsubscribe-Post` (Rick's pasted headers). **Open, none blocking:** (1) Rick's own copy, the only Microsoft recipient (the 10 are 8 Gmail, 1 Yahoo/AOL, 1 Hotmail), landed in **Hotmail Junk** with every authentication check passing (SCL 5, BCL 0): logged under **F152**, no new ID; the discriminating check is where the 11-17 email (no picks, no images) landed in the same mailbox; (2) **Resend advises hosting images on the sending domain**: the pick covers are the email's only images (none before S5) and every catalog cover is on `media.lunardistribution.com` or `images.penguinrandomhouse.com`; options recorded (serve covers from `pulllist.app`, or drop covers from email picks), Rick's decision, nothing built; decide before the December catalog email, which also carries picks; (3) O2 (exclude subscribed series) unbuilt. **Not verified:** Gmail and Yahoo inbox placement; a customer opening a pick link (`pick_opened` with `ref=email-arrivals`); Outlook rendering. **Finding-ID disposition, in words: no finding ID consumed (feature rollout); F183 resolved; the Junk placement was added to F152. F186 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-21 (evening ET; merged 2026-11-22T00:29:19Z) -- Top Picks S3 to S6, the client side and the three Edge Functions (PR #191, merge `b6edb5d`, merged by Rick; promotion commit `d84e610`, parents `01b1a08` main + `ebae078` staging tip; staging code `473d98b` / `8e2da2f` S3, `072d9fe` S4, `c18b865` / `7525dc3` / `33e067a` S5, `baedd98` link addresses). ~~S6 IS NOT FINISHED.~~ **S6 FINISHED 2026-11-24, see the entry directly above.** ~~THE SECRET IS NOT SET, SO NO EMAIL HAS CHANGED YET.~~ UPDATE 2026-11-23 02:48 UTC (Sun 11-22, 9:48 PM ET, Rick's go): `EMAIL_PREFS_SECRET` IS SET ON PRODUCTION (digest `67ee22ee8c956bdf`, not staging's), step 7's checks on Rick's own account 18/18; the F183 dry run through the job's own command read 200, would_email 10 (Rick, 02:56 UTC); NO EMAIL HAS BEEN SENT WITH IT YET. The first is the Tue 2026-11-24 15:00 UTC arrivals run (forecast 10, all with picks); read it by about 21:00 UTC (reminders set, plan § 6 "S6 readiness"). Rollback until then: `node email-prefs-s6-secret.mjs --unset` (scripts `playwright/`).** Rick's `/promote-prod` (Option 1: picks in Tuesday 2026-11-24's arrivals email). **What is live on production now:** My Account (`account.html`, three email switches) and the nav greeting link on every page; `email-preferences.html` and the new `email-preferences` function (public, `--no-verify-jwt`, answers 503 to everything while there is no secret, read live); `privacy.html` with its Top Picks sentence; and the new sources of `notify-customers` and `notify-arrivals` (deployed, `verify_jwt` OFF read by behaviour before and after, both unchanged). **Gates:** step 0 empty (two files flagged because their `prod=` sits on a continuation line, both `prod=APPLIED`); merge result `app.js` and 14 other code files == staging's copy (`merge=ours` discarded nothing); `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; PR file list on GitHub 18 files, MERGEABLE, no `config.js`; **full suite on the deployed staging bytes 170 passed, 1 skipped, 0 failed, 28.4 min**. **Verified post-deploy, and how:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, 12 of 13 checked files byte-identical to `origin/main` (`app.js` `610396cd44ef`, `account.html` `f3dcc51d6029`, `email-preferences.html` `2ed3a76cd088`, `style.css`, the seven nav pages, `config.js`); `privacy.html` differs ONLY by Cloudflare's `mailto:` rewrite and decoder script (diffed line by line); `account.html` and `email-preferences.html` answer 200. **Write-smoke (Rick: "Smoke is green"), read back from the production log:** `reserve` 00:32:16Z and `cancel` 00:32:27Z, both `rjbookstop`, IMMORTAL SOLDIERS #1 COVER A, three minutes after the merge. **Functions:** deployed from a worktree of `origin/main`; downloaded artifacts hash-equal to source (`email-preferences` `cf3bab7735115905`, `notify-customers` `5f332d7de40804a5`, `notify-arrivals` `28f9b2a20f19f5db`); rollback copies of what production ran before (hashes `9ef4e9e7f0e1562f` and `086469e6018799d7`, equal to `01b1a08`'s sources, so re-derive from git) saved in the session scratchpad only. **Read-only facts, 2026-11-18:** production `APP_BASE_URL` digest equals the SHA-256 of `https://pulllist.app`; `EMAIL_PREFS_SECRET` and `EMAIL_SHOP_LINKS` were absent. **What happens at the next send even WITHOUT the secret** (the one thing to remember): a paid shop's app links point at `<slug>.pulllist.app` (so `rjbookstop` customers get the shop's own sign-in, `EMAIL_SHOP_LINKS=off` reverts), and the arrivals email's stale "Turn it off on My List" sentence becomes "Open My Account ... and switch it off"; no picks, settings link or List-Unsubscribe header until the secret exists. **Readiness re-checked 2026-11-22 (Sun evening ET), production not written:** deployed functions still == `origin/main`; `get_top_picks()` answers the service role on production (200, 4 picks); Tuesday forecast **10 emails, all 10 with picks, Rick's admin account among them**; the secret is generated into the scripts `.env` as `EMAIL_PREFS_SECRET_PROD` (digest `67ee22ee8c956bdf`, not staging's) and NOT set; `playwright/email-prefs-s6-secret.mjs` (`--set` / `--unset`) and `playwright/email-prefs-s6-prod-check.mjs` (`--before` 3/3 on production; staging rehearsal 15/15, control red) are ready; Tuesday's read SQL is in the plan § 6 "S6 readiness" (read `net._http_response` by about 21:00 UTC, its rows expire). **Still owed, in order (Rick's go for the secret):** the F183 dry run through the cron job's own command (`docs/sql/2026-11-17-f183-pg-net-arrivals-cron-fix.sql` STEP 4; expect 200, `dry_run` true, `would_email` 0 or a few, because the 9 customers were already notified for the week of 2026-11-16); a DIFFERENT `EMAIL_PREFS_SECRET` set on production (saved as `EMAIL_PREFS_SECRET_PROD` in the scripts `.env`, never printed); checks with Rick's OWN production account only; then Tue 2026-11-24 15:00 UTC is the first send with picks AND F183's first unattended run (read `net._http_response`: `sent`, `failed`, `with_picks`). **Not verified:** DKIM over the new `List-Unsubscribe` headers (Rick has not pasted the Gmail "Show original" lines), a real production send with picks, the branded landing for a paid shop (seen read-only on `rjbookstop.pulllist.app`, not from an email), Outlook and Gmail rendering, Rick's own look at My Account on staging was not reported before the PR opened. **Known small defect:** `privacy.html` reads "Effective November 18, 2026" but went live 2026-11-21; Rick's call whether to fold the date into the next promotion. **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect); F184 and F185 were filed from this work's observations on 2026-11-18. F186 is the next free finding ID.** Plan and runbook: `docs/top-picks-emails-and-notification-settings.md` § 6.

**✅ TOP PICKS S5 BUILT AND VERIFIED ON STAGING 2026-11-18 -- Top Picks, the settings link and List-Unsubscribe in the catalog and arrivals emails (`c18b865`, `7525dc3`, `33e067a`; plan `docs/top-picks-emails-and-notification-settings.md` § 3.5 and § 6). ~~NOT promoted, production untouched~~ **PROMOTED TO PRODUCTION 2026-11-21 (PR #191, see the entry above; the secret is still unset)**; Rick ran the real-inbox check 2026-11-18 and reported it "performs as expected" (his report; no headers pasted, so DKIM over the new headers, inbox versus spam and Gmail's Unsubscribe button are unconfirmed).** `notify-customers` and `notify-arrivals` now add a "Top picks for you" section (up to 4 from `get_top_picks()`, each a Reserve link to `catalog.html?pick=<id>&ref=email-catalog|email-arrivals`) for an active, non-paper account with Top Picks on (O1: pending and paused accounts keep the catalog notice without picks), and put an "Email settings or unsubscribe" footer link plus `List-Unsubscribe` and `List-Unsubscribe-Post` (RFC 8058) headers on EVERY send, signed with `EMAIL_PREFS_SECRET`. `notify-customers` skips anyone with `email_catalog = false`, whatever their account state, and reports `with_picks` and `skipped_catalog_off`; `notify-arrivals` reports `with_picks`. **Safe by construction:** the token block is byte-identical in `email-preferences` and both mail functions and the picks block in the two mail functions (hash-compared by the harness; compare again after any edit); with no secret (or under 32 characters) the email goes out EXACTLY as before S5, proved byte for byte against the pre-S5 sources (the arrivals email then says "Open My Account ..." instead of the stale My List sentence); a picks failure sends the email without picks; a free shop with no `tenants.location` gets its arrivals email without picks, and `notify-customers` still refuses it (422). **Deviation from the plan, mine:** links use `APP_BASE_URL`, not a per-shop address (staging's founding shop is `pro` with no provisioned hostname, F145). `privacy.html` gained one sentence; its effective date is unchanged and should move the day this reaches production. **Deployed to staging only,** `--no-verify-jwt`, read by behaviour before and after (unchanged), artifacts hash-equal to the commit. **Verified:** `email-prefs-s5-logic.mjs` (local-only; real sources, fake Supabase and Resend, pre-S5 sources as a regression anchor): notify-customers 22/22, notify-arrivals 15/15, the pre-S5 sources fail the new checks, and 21 deliberately broken copies each turn their named checks red; `email-prefs-s5-staging.mjs` (local-only; deployed functions, real database, real `get_top_picks()`, REAL Resend API, a throwaway shop whose customers are `delivered+...@resend.dev` test addresses): **14/14 twice**, timing 0.7 to 1.0 s per recipient with picks; the real email HTML rendered in Chromium at desktop and phone width, six variants, inspected. **A defect found by looking at the render, not by any check:** a pick with no cover had two table cells where the others have three, so its Reserve button sat in the wrong place; fixed in the shared block (`33e067a`). **Not verified:** a real inbox (DKIM over the new headers, Gmail's Unsubscribe button, inbox versus spam, F152), Outlook or Gmail rendering, a link followed from a real mail client's inbox, the no-secret path live, 100 or more recipients, production. **Follow-up the same day (Rick: a Top Pick link in a Resend dashboard preview "shows the full catalog"):** that was a live-gate email whose throwaway shop the gate had already torn down, so no title existed to open and the page correctly showed the catalog with "That title is no longer in the catalog."; not a link defect. The link as the email writes it (`catalog.html?pick=<id>&ref=email-arrivals`) was then run end to end by `top-picks-email-link-verify.mjs` (local-only): **10/10 twice on the deployed staging bytes**, signed in AND signed out through the real sign-in form; S2's harness had used `/catalog?pick=` and an injected session, so this closes that gap. Only an email from `email-prefs-s5-inbox.mjs` can open a title; Resend dashboard previews of gate emails never can. Unfiled, Rick's call: an old email's link to a title the next import purged lands on the plain catalog with that same quiet message (plan § 6). **Also from his inbox check: signed out, the link lands on the platform marketing page (the apex front door), because the emails link to `APP_BASE_URL` and not the shop's own address (my flagged deviation from § 3.5); signing in from there still returns to the title. Recommended for S6, Rick's call, not built: a paid shop's links use `<slug>.pulllist.app` (production-only setting; no staging shop has a provisioned address, F145).** **Observed, not fixed, ~~not filed~~ FILED AS F184 later the same day:** `notify-customers` builds its email lookup from one `auth/v1/admin/users?per_page=1000` read of every user across all tenants, so once a project passes 1000 users the oldest customers silently get no catalog email (staging held 999 on 2026-11-18; `notify-arrivals` is not affected); Rick's call whether to file it. **Rick's check:** `node email-prefs-s5-inbox.mjs --to <an address that is not a staging account>` in the scripts `playwright/` folder (local-only; `--paid` for the paid layout, `--teardown` to remove everything), headers only. **For S6:** a DIFFERENT `EMAIL_PREFS_SECRET` on production first, confirm its `APP_BASE_URL`, the client PR (`app.js` `merge=ours`, write-smoke), then the three functions; deploying before Tue 2026-11-24 makes F183's first unattended arrivals run also the first send with picks. **Finding-ID disposition, in words: no finding ID consumed (feature build, not a defect). ~~F184 remains the next free finding ID.~~ F184 and F185 were filed later the same day (§ 13); F186 is next free.** **Later the same day (2026-11-18):** Rick's inbox check: the email arrived in the Gmail Inbox with the footer link (his report; DKIM over the new headers still unconfirmed). **Paid-shop link addresses built and deployed to staging (`baedd98`):** a paid shop's app links use `<slug>.pulllist.app` on production only (so a signed-out customer sees the shop's sign-in, not the marketing page), a free shop and staging are unchanged, `EMAIL_SHOP_LINKS=off` reverts with no deploy; harness link suite 16/16, 35 broken copies red, deployed artifacts hash-equal to the commit; the branded landing itself can only be seen on production. **S6 is PREPARED, NOT STARTED: runbook in the plan doc § 6** (read-only facts 2026-11-18: production has no `EMAIL_PREFS_SECRET`; its `APP_BASE_URL` digest equals the SHA-256 of `https://pulllist.app`; `notify-arrivals` does not exclude admins, so Rick's own admin account may receive Tuesday's email). **Next: Rick's DKIM check (Gmail Show original) and his explicit go for S6.**

**✅ TOP PICKS S4 BUILT AND VERIFIED ON STAGING 2026-11-17 -- the `email-preferences` Edge Function and the no-sign-in settings page (`072d9fe`; plan `docs/top-picks-emails-and-notification-settings.md` § 3.4 and § 6). ~~NOT promoted, production untouched: no function, no secret, no page there.~~ **PROMOTED TO PRODUCTION 2026-11-21 (PR #191): the function and page are live there, the secret is not.** A customer's three email switches, reached from an email link without signing in; the gate is a token (HMAC-SHA256 over `v1|<user_id>`, secret `EMAIL_PREFS_SECRET`, no expiry) that authorizes those three columns and nothing else. **New function `email-preferences`** (public, deployed to staging `--no-verify-jwt`, confirmed by behaviour; a new function, so no live setting to preserve): GET reads and changes nothing, and a browser navigation is redirected to the page; POST JSON sets only the three switches (booleans, three keys, all-or-nothing, 2 KB cap); POST `List-Unsubscribe=One-Click` with `?k=catalog|arrivals` turns that one email off (RFC 8058; `picks` deliberately not offered). **Every token failure is one identical 403; a missing or short secret fails closed (503); no `usage_events` row is written** (an event attributed to the customer would move their "last seen"). **New static page `email-preferences.html`** (no nav, so the sync set stays eight; no `app.js`, no Supabase client; `noindex` and `no-referrer` because the address carries the token): the three switch rows, saves on press and trusts the stored value the server read back, a "not valid" message, the same "once your account is active" rule as My Account for pending and paused accounts, and a `?k=` notice that points at the switch and changes nothing until it is pressed. **Staging secret:** generated locally, never printed, set with `supabase secrets set` on the staging project only, and saved as `EMAIL_PREFS_SECRET_STAGING` in the scripts `.env`. **My decisions, defaults, Rick to overrule:** the one-click POST is honoured for pending and paused accounts too (a mail client has already shown "unsubscribed"), so **S5's `notify-customers` must honour `email_catalog = false` for every recipient**; the page is not gated by Maintenance Mode (an opt-out must keep working). **Verified:** `email-prefs-s4-logic.mjs` (local-only) runs the REAL function source against a fake database: 65/65 plus three fail-closed secret cases, and 12 deliberately broken copies each turning its named checks red; `email-prefs-s4-verify.mjs` (local-only) against the DEPLOYED function, the real staging database and the page in Chromium: **56/56**, with whole-row comparisons for every write, an independent HMAC for the tokens, the function address opened in a browser, a failed save and a lying server both leaving the switch on the stored value, no Referer carrying the token, phone width with 44 x 24 switch tracks, layout shift 0.001, and three page controls (`trustclick`, `squeeze`, `noreserve`) each seen red on its own check; teardown re-read 0. **A defect found by my own harness, not by looking:** the first `noreserve` control passed vacuously (the first-paint reservation hides the default "off" switches, it does not affect layout shift), so the check was replaced by one that holds the settings request open. **One failure not explained:** check A3 failed once in one run and passed in every other; it now prints its detail. **Not verified:** a real inbox and a real mail client's one-click POST (the S5 gate); the fail-closed secret check live (proved against the real source locally); production, including that its `APP_BASE_URL` is `https://pulllist.app` (staging's was confirmed to be the staging site); WebKit or a real phone; the full Playwright suite (not run: no existing page, script or style changed). **For S6:** set a DIFFERENT `EMAIL_PREFS_SECRET` on production first, deploy with `--no-verify-jwt` and read it back by behaviour. **Finding-ID disposition, in words: no finding ID consumed (feature build, not a defect). F184 remains the next free finding ID.** Next: S5 (picks and the footer link in the two mail functions; needs Rick's go).

**✅ TOP PICKS S3 BUILT AND VERIFIED ON STAGING 2026-11-17 -- "My Account" (`account.html`), the three email switches, the greeting link (`473d98b`, switch fix `8e2da2f`; plan `docs/top-picks-emails-and-notification-settings.md` § 6). ~~NOT promoted, production untouched.~~ **PROMOTED TO PRODUCTION 2026-11-21 (PR #191).** `account.html` is the **eighth** page in the nav sync set (all eight nav blocks and footers hash identically; the check list in § Files That Must Stay in Sync is updated). Name and email read-only; three switches (new-catalog email, weekly arrivals email, Include Top Picks in my emails) save as switched, and the save reads the row back so a refused write reverts instead of reading as success. No switches while an admin views as a customer or for a pending or paused account (O1); a column the read does not return hides only its own row. The nav greeting's name now links to it (desktop bar and phone drawer; the same two lines on all seven existing pages). The gear takes a per-page opt-out, `<body data-nav-gear="none">` (an empty 44px spacer, so the phone logo stays centred). **D7:** the arrivals switch left My List for an "Email settings" link. `privacy.html` gained two sentences true with S3 alone. **No SQL, no Edge Function, no `config.js`.** **Verified on the deployed bytes:** `playwright/account-s3-verify.mjs` (local-only) **43/43**, including the F182 guard (the two new columns accepted from the customer's own browser; `full_name`, `is_admin`, a different `status` and a mixed write all refused); controls `--control=noreadback` and `--control=noimpersonation` each red on their own check, and the page cannot load on the pre-push bytes; **full suite 170 passed, 1 skipped, 0 failed, 26.8 min, `EXIT=0`** (run before the switch fix, which touches only `account.html`; harness rerun on the final bytes). **A defect found by looking, not by the harness:** on a phone the switch tracks shrank to 19-25px with the knob sticking out (the shared `.toggle-switch` is a flex item beside a wrapping description); fixed page-scoped and covered by check D10, seen red before the fix. **Not verified:** WebKit or a real phone; Maintenance Mode on this page; production; Rick's own look. **For S5:** the live arrivals email still says "Turn it off on My List, next to Email My List" (`notify-arrivals` line 461); after S3 reaches production that still leads to the right place, but S5 replaces it with the footer link. **Promotion** needs Rick's `/promote-prod` (`app.js` `merge=ours`: assert its merge RESULT; a write-smoke is warranted since the nav changed on every page). **Finding-ID disposition, in words: no finding ID consumed (feature build, not a defect); the one defect found (switch width) was in this build and fixed before anything was promoted. F184 remains the next free finding ID.**

**🔧 IN PROGRESS 2026-11-17 -- Top Picks in emails + a customer notification settings page (`docs/top-picks-emails-and-notification-settings.md`). S0, S1 and S2 DONE ON STAGING the same day; S1 and S2 PROMOTED TO PRODUCTION the same day (PR #190, see the entry above); S3, S4 and S5 DONE ON STAGING (entries above; S5 still needs Rick's inbox check), S6 not started.** *(The heading read "production untouched" until the promotion.)* **S1:** SQL `docs/sql/2026-11-17-top-picks-rpc-and-email-prefs.sql` (`email_catalog` + `email_picks` columns, F182 guard widened, `get_top_picks()`) APPLIED on staging by Rick (only the SMOKE pasted; the VERDICT's claims proven by behaviour), **prod=APPLIED 2026-11-17, in two passes** (the first landed only the function and its grants; a completion step added the columns and the widened guard; read-only checks: columns readable, 0 of 37 non-default, anon refused 42501). Parity harness `playwright/top-picks-rpc-parity.mjs` (local-only) 109/0 against the real `app.js` ranking for 12 customers plus auth, guard and exact-row checks; both negative controls red. **S2 (`4a2434c`, `app.js` + `catalog.html`):** the rail calls `get_top_picks()` (`Recommendations.getTopPicks()` removed), New #1 captions, D10, and `catalog.html?pick=<id>&ref=<source>` opens one title (never reserves by itself) and logs `pick_opened`; `top-picks-s2-verify.mjs` 19/19, the rail's original harness 46/46 (one check, B3, updated for the intended New #1 top-up), **full suite 170 passed, 1 skipped, 0 failed**. Promotion of S1+S2 needs the prod SQL first and Rick's `/promote-prod`; `app.js` carries `merge=ours`, so assert its merge RESULT; a write-smoke is warranted (catalog reserve path). *(This entry read "🗂️ PLANNED 2026-11-17, NOT STARTED" until S0-S2 ran.)* Rick: picks fall back to New #1s, never show a reserved title, appear (reservable) in the new-catalog and Tuesday arrivals emails, with an opt-out link and a profile page of toggles. **Rick decided D1-D3:** a pick link OPENS the title on the Catalog (no link reserves by itself; mail scanners open links); three toggles (catalog email, arrivals email, Top Picks); priority personal > store popular > New #1 (New #1 only fills what history leaves empty). **Also decided the same day:** D4 the reserved rule stays the exact row (the rail's), used in the emails too; D5 New #1s are comics only; D7 the arrivals toggle moves to the new page; D8 that page is `account.html`, "My Account"; O1 pending and paused accounts keep the catalog email as a transactional notice, never with picks. D6, D9, D10 are proposed defaults. **Measured on staging:** `issue_number` cannot identify a #1 even on comics: on Lunar comics it agrees with the title once Dynamic Forces copies are dropped, but PRH stores 0 on 25 of its 26 #1 comics, so #1 comes from the title: 59 distinct New #1 series in 2026-10. **Found, not changed:** `notify-customers` (already promotional) has no opt-out at all; the plan adds it. One SQL function `get_top_picks()` serves the rail and both emails; a new customer-writable column must widen the F182 guard (the S3b trap). Seven sessions, S0-S6. **No finding ID consumed by this work; F184 is next free (F183 was filed the same day for the arrivals schedule, found while confirming this promotion leaves it untouched).**

**✅ PROMOTED TO PRODUCTION 2026-11-15 -- customer engagement S1-S5: paper customers to app users, QR codes, bag-slip
claim code (PR #189, merge `033c5c69`, merged 2026-11-15T03:14:42Z; promotion parents `2c17265` main + `48ec32f`
staging tip).** Rick's `/promote-prod` (chose "accept the staging-only dead-link gap and test for real on
production" after staging's print-and-scan test, then asked for the full suite to run first). **What shipped:** S1
(invite a paper customer in place), S2 (closes F89, closes F181 — conversion/invite events, `signup_source`, a new
Analytics "Paper to App" card), S3a (the Bagging List Email button works for any past week), S3b (the Tuesday
`notify-arrivals` email + opt-out — its cron was already set up directly on production via SQL Editor earlier the
same day; this PR carries only the documentation file for it, no code), S4 (QR codes on the store poster, every
Bagging List card, and a new standalone Signup Sheet — after two same-day scope corrections, both kept in the
record rather than silently dropped: shelf tags built then removed, "not needed"; Print Catalog's own QR built
then removed, no room for a legible size without crowding the order table, replaced by the Bagging List QR and the
Signup Sheet), and S5 (a `paper_claim_codes` table + admin RPC, a public `claim` mode on `convert-paper-customer`
gated by Turnstile + a honeypot, a `?claim=` panel on the sign-in page). **13 files**: `CLAUDE.md`, `_headers`,
`admin.html`, `app.js`, `arrivals.html`, two `docs/` files, two `docs/sql/` files, `index.html`, `style.css`, both
`convert-paper-customer` and `register-customer` Edge Function sources, and the vendored `vendor/qrcode-generator.js`
(Kazuhiko Arase, MIT). No `config.js`, no `supabase/migrations/` change.

**Gates.** Step 0 found `docs/sql/2026-11-14-s5-paper-claim-codes.sql` at `prod=PENDING` — not a blocker: the
client's RPC call and the Edge Function's claim-mode table reads both fail open by design (confirmed from the code,
not assumed), so the PR was mergeable ahead of that SQL running on production, with the explicit caveat that S5's
claim feature would not functionally work there until it did (stated in the PR body). Merge-base / tree-integrity
checks all green: `app.js`'s `merge=ours` driver did not fire (asserted against the merge RESULT, not branch tips
— only staging had changed it since the last promotion); `supabase/migrations/` still 2 files; `config.js` carries
the production ref exactly once; PR file list re-read on GitHub itself matched the local diff exactly, 13 files,
`MERGEABLE`/`CLEAN`. **The hard smoke gate was actually enforced, not waved through:** no Playwright run existed
for any of this work until explicitly asked for; offered Rick the choice (run the suite first, or proceed on the
manual print/scan tests alone) and he chose the suite. First attempt through the PowerShell tool hit the documented
`NativeCommandError` stderr-wrapping trap (CLAUDE.md's own recorded failure mode) — recognized from the symptom
immediately, the interrupted run's state independently verified clean against staging (synthetic tenant gone,
`catalog_filters` back to its real, human-set value, no orphaned processes) rather than assumed, then re-run
directly via Bash per the documented fix: **170 passed, 1 skipped, 0 failed, 27.5 min**, teardown clean. Unit suite
**477 passed, 0 failed**.

**S5's SQL applied on production 2026-11-15 (Rick: "Script run on Prod").** No verdict was pasted this time;
independently confirmed anyway via a read-only service-role probe rather than taking the report alone: `paper_claim_codes`
reads 200 via service role, `admin_get_paper_claim_codes` exists and executes without error, and the project's own
tenant list reads `comicstore,rjbookstop` — confirming this was genuinely production, not staging. **Not
independently confirmed:** RLS/grant shape (`policies=0`, `non_service_grants=0`) — that needs the SQL Editor's own
system-catalog queries, which only Rick can run; the table and RPC existing plus the correct tenant list is as far
as a REST-only probe can verify.

**`convert-paper-customer` and `register-customer` both redeployed to production from a worktree of `origin/main`**
(Edge Functions deploy from the CLI working tree, not from the merge itself). `verify_jwt` read live by behaviour
before AND after each deploy: both still answer their own function-body error for an unauthenticated empty-body
POST, not the gateway's message — OFF, preserved, both deployed `--no-verify-jwt`. **Live probes against the
deployed `convert-paper-customer` on production:** no `code` field still requires admin auth (`{"error":"Unauthorized"}`,
unchanged from the pre-deploy baseline — regression check); a `code` with no Turnstile token reaches the new claim
path and is refused `{"error":"Verification required"}` (confirms `TURNSTILE_SECRET_KEY` is already set on
production); a `code` with the honeypot filled returns `{"success":true}`, no action taken. Both deployed artifacts
downloaded and diffed byte-for-byte (CR-stripped) against the `origin/main` worktree source — identical.

**Verified post-deploy against the bytes production actually serves**, on BOTH `pulllist.app` and
`rjbookstop.pulllist.app`: `app.js`, `admin.html`, `arrivals.html`, `style.css`, `vendor/qrcode-generator.js` all
byte-identical to `origin/main`; `config.js` carries the production ref exactly once, the staging ref zero times.
`index.html` differs only by Cloudflare's own email-obfuscation rewrite of the `mailto:` link plus its injected
decoder script — confirmed by diffing the served bytes directly against `origin/main` and finding exactly those two
lines different, nothing else. `/_headers` reading "different" is not drift — it is Cloudflare Pages' own fallback
HTML page at that path (`Content-Type: text/html`, confirmed), never the literal config file; this PR does not
touch it regardless.

**Write-smoke deliberately skipped:** confirmed from the diff itself (not assumed) that no line in this promotion
touches `Preorders.*` or `toggleReserve` — grepped the full `origin/main`..`origin/staging` diff for both and found
zero hits. Every changed surface is admin-only prints, a new public conversion endpoint, and a new sign-in panel,
none of them the reserve path.

**Rick scanned the poster, Bagging List and Signup Sheet on production — all three resolve correctly**, confirming
the staging dead link was exactly the provisioning gap it was diagnosed as (production's real paid tenant
subdomain is provisioned; staging's never was). **The Claim QR was deliberately NOT tested against a real
customer** ("concerns about compromising account data on Prod") — the right call: completing that flow for real
changes a specific customer's own account (auth email, `is_paper`, `status`), so exercising it against a genuine
paper customer would alter their real data.

**Claim flow verified end to end on production 2026-11-15 with a disposable fixture instead** (same pattern as
S1's "Paper Tiger"). A throwaway paper customer and claim code were created directly via the service-role API
(mirroring `create-paper-customer`'s own account-creation shape); Rick opened the real claim URL, completed the
real Turnstile challenge (the browser console showed a wall of Cloudflare's own internal Turnstile diagnostics —
WebGPU probing, a font warning, a `data:,` CSP block inside Cloudflare's own iframe — none of it from this app,
none of it stopping the challenge), and submitted a real email. **Read back from the database:** `is_paper` false,
`status` pending, `signup_source` slip, `converted_from_paper_at` set, email changed to what was typed, the claim
code's `used_at` set (spent exactly once), one `paper_converted` event logged `via: slip_code` attributed to the
account itself. **Teardown confirmed by a fresh read:** auth user deleted (404 on re-fetch), 0 profile rows, 0
claim-code rows, the `usage_events` row survives with `user_id` set to NULL (this project's standard convention
for a deleted test account).

**Not yet verified, stated plainly:** the RLS/grant shape of `paper_claim_codes` on production (policy count,
non-service grants) rests on Rick's report of running the SQL plus the earlier partial REST-only probe, not a
system-catalog read — everything else this plan set out to verify is now done.

**Finding-ID disposition, in words: no finding ID consumed.** S1-S5 are feature builds Rick asked for, not defect
fixes (S2's F89/F181 closures are its own sub-items, already recorded closed at the staging stage); the two S4
scope corrections (shelf tags, Print Catalog's QR) were design changes made after seeing the built feature, not
defects in what shipped. **F183 remains the next free finding ID.** **Next:** a real click-through of the claim
panel; Rick's own scan test of the poster/Bagging List/Signup Sheet on production, where the paid tenant's
subdomain is actually provisioned (unlike staging's, which is why that earlier test hit a dead link). Plan:
`docs/customer-engagement-paper-to-app.md`.

**🔧 customer engagement S4, SECOND SCOPE CORRECTION SAME DAY: Print Catalog's QR dropped, replaced by a Bagging
List QR and a standalone Signup Sheet — 2026-11-14.** Rick, after seeing the Print Catalog build: "add QR code on
bagging list pages and it appears that the Print Catalog will not support the QR code unless we sacrifice space by
making the image larger (better to remove the QR code). A signup sheet can be shared with the catalog." Three
changes: (1) **Print Catalog's QR (D8) is gone** — `admin.html`'s `buildCombinedCatalogHtml()` reverts exactly to
its pre-QR shape (no `.ph-right-group`/`.ph-qr`, no `printQrSvg`); the "View Online" text line is the whole feature
there now. (2) **Every Bagging List customer card gets a general QR** beside its existing "View Online" text
(`renderThisWeek()`, new `QR.baggingUrl()` in `app.js`, `?ref=bagging` — its own signup-source value, not reused
from the poster, since a scan while picking up a bag is a different circumstance from one in front of a poster). A
paper customer's card now carries two separate QR elements: this general one in the shared header, and their own
personal claim QR in the `bagging-claim-banner` further down — different jobs, kept distinct. Prints in-place
(`window.print()`), so it already has `style.css`'s `.qr-code` rule with no duplicate needed. (3) **New standalone
Signup Sheet** (`admin.html`, Ordering ▸ Paper Orders, a "Print Signup Sheet" button beside Print Catalog): one
page, a 3-inch QR (legible at the plan's own "arm's length" bar, which the catalog's cramped header could not
meet), the store poster's own copy reused rather than invented, `?ref=signup-sheet` — again its own value, meant to
be printed once and handed out alongside the catalog rather than embedded in it. `register-customer`'s
`SIGNUP_SOURCE_ALLOWED` and `app.js`'s `SignupSource._allowed` both widened to include `bagging` and `signup-sheet`;
`register-customer` redeployed to staging (`verify_jwt` re-confirmed OFF before and after by behaviour, artifact
diffed byte-identical to committed source). **Finding-ID disposition, in words: no finding ID consumed** — a design
correction after seeing the built feature, not a defect; the QR worked exactly as built, it just didn't fit where
it was first put. **F183 remains the next free finding ID.** **Not yet done:** none of this has been clicked
through in a real browser or printed for a real scan test; the full suite has not run; production has none of it.
Record: `docs/customer-engagement-paper-to-app.md` § 4 (S4) and § 6.

**🔧 customer engagement S4's shelf tags REMOVED FROM SCOPE 2026-11-14, same day they were built and deployed to
staging (Rick: "The shelf tags are not needed").** Pulled back out before any browser ever clicked the button:
`arrivals.html` loses the "Print #1 Shelf Tags" button, its standalone print window, and the `issue_number` field
added to the weekly-shipment catalog read purely to support it; `app.js` loses `QR.shelfTagUrl()`;
`subscriptions.html` loses the `SignupSource.capture()` call added solely to attribute that link's `?ref=shelf`
scans (nothing generates that link any more). **S4a (the store poster) and S4c (Print Catalog) are untouched —
both still carry their own QR, unaffected by this.** S5 (the bag-slip claim code) is also untouched. No SQL change,
no Edge Function redeploy needed (shelf tags were purely client-side). Committed and pushed to `staging` directly.
**Finding-ID disposition, in words: no finding ID consumed** — a scope change at Rick's request, not a defect; the
feature was built correctly and simply isn't wanted. **F183 remains the next free finding ID.** Record:
`docs/customer-engagement-paper-to-app.md` § 4 (S4) and § 6, both with the removed text struck through rather than
deleted.

**🔧 customer engagement S4 + S5 PUSHED TO STAGING, SQL APPLIED, EDGE FUNCTION DEPLOYED — 2026-11-14, same day as the
build below. (Describes the shelf-tags button too — see the paragraph just above for its same-day removal.)** Branch
`feature/customer-engagement-s4-s5` ff-merged and pushed (`17bec07`), confirmed served on
staging (the plain `curl` without `-L` hit the documented Cloudflare Pages redirect trap on the first check and
falsely read as nothing deployed; `-L` showed every marker present). **Rick ran
`docs/sql/2026-11-14-s5-paper-claim-codes.sql` on staging**: VERDICT matched the file's own expected line exactly
(`table_now_exists=true, rls_enabled=true, policies=0, non_service_grants=0, rpc_now_exists=true,
rpc_anon_grants=0, rpc_authenticated_grant=1, tenants_here=demoshop,raysandjudys,riverside-comics` — the tenant list
alone confirms staging, not production). STATUS line updated to `staging=APPLIED`. **`convert-paper-customer`
redeployed to staging with the new claim mode**, `verify_jwt` read live before AND after (the function's own
`{"error":"Unauthorized"}`, not the gateway's, both times — OFF, preserved, `--no-verify-jwt`). **Live probes against
the deployed function:** no `code` field still requires admin auth, unchanged from the pre-deploy baseline
(regression check); a `code` with no Turnstile token reaches the new path and is refused
`{"error":"Verification required"}` (confirms `TURNSTILE_SECRET_KEY` is set on staging — a missing key would 503
instead); a `code` with the honeypot filled returns `{"success":true}`, no action taken. Deployed artifact
downloaded and diffed byte-for-byte (CR-stripped) against the committed source — identical. **Not yet done:**
nothing has been clicked through in a real browser; the full suite has not run against these bytes; production has
neither the SQL nor the redeployed function. Record: `docs/customer-engagement-paper-to-app.md` § 6.

**🔧 customer engagement S4 + S5 BUILT ON STAGING 2026-11-14, SAME DAY (Rick: "Proceed to the next, S4 & S5 steps").
This paragraph describes the BUILD only — see the paragraph directly above for the same-day push, SQL apply and
Edge Function deploy that followed it.** Plan
`docs/customer-engagement-paper-to-app.md` § S4/S5, build record § 6. Branch
`feature/customer-engagement-s4-s5`. **S4 (QR on the store poster, shelf tags, Print Catalog):** vendored
`vendor/qrcode-generator.js` (Kazuhiko Arase, MIT, pinned `qrcode-generator@1.4.4`, unminified, no-cache in
`_headers`); `app.js` gains a `QR` helper (one URL builder per print surface + `QR.svg()`); `arrivals.html`'s store
poster now points at the shop's own address with a QR (was hardcoded `pulllist.app`, which has no sign-up); a new
"Print #1 Shelf Tags" button (admin store view) prints 8-per-letter-page cut-line tags, one per new series whose
shipment row links to a catalog row with `issue_number = '1'` and a standard cover, QR to `subscriptions.html?series=
<name>&ref=shelf`; `admin.html`'s Print Catalog gets the same QR beside View Online on page 1 only (CSS page-margin
`content` cannot embed an SVG, so the repeating footer stays text-only). **A real gap found and fixed in the same
session, before any push:** `subscriptions.html` (the shelf tag's own landing page) never called
`SignupSource.capture()`, so `?ref=shelf` would have been silently lost for a signed-out visitor before `initNav()`
bounced them to sign-in — fixed by calling it as the first line of that page's init, ahead of the redirect (S6c's
`PostAuthRedirect.stash()` pattern). **S5 (bag-slip claim code):** new table `paper_claim_codes` (RLS on, zero
policies — the only two readers, the new SECURITY DEFINER RPC and the Edge Function's service-role key, both bypass
RLS) and admin-only `admin_get_paper_claim_codes()` (D7: one live 60-day code per paper customer, reused until used
or expired); SQL `docs/sql/2026-11-14-s5-paper-claim-codes.sql`, **STATUS PENDING on both environments — not run
anywhere**. `admin.html`'s Bagging List prints a paper customer's card with a QR to `?claim=<code>` and "Your pull
list is online. Scan to claim it."; the RPC call fails open (the F115 lesson applied on purpose), so the whole
Bagging List keeps rendering normally with no claim banners until the SQL lands — pushing this branch is safe in any
order relative to running it. `convert-paper-customer` gains a third, PUBLIC mode (`{code, email, turnstileToken,
honeypot}`), dispatched on `body.code` BEFORE the admin-auth check (the function is already `--no-verify-jwt`, which
is what makes a public mode possible on an otherwise admin-only function with no platform change); every
distinguishable failure returns the identical generic "ask at the counter" denial. **A second gap found and fixed
in the same session:** the first draft spent the one-time code before checking whether the submitted email was
already taken — reordered to check first, spend last, so the single most likely real mistake (a typo/duplicate
address) doesn't burn the customer's only code. `index.html` gets a new `?claim=` panel (email + Turnstile), ahead
of the invite/sign-in branches and suppressing the "already signed in" redirect. **Checked before building, not
assumed:** `renderThisWeek()` and `fetchAllPreorders()` were read directly and neither filters on `user_profiles.status`
at all, so D6's "pending, then the admin approves" needed no code change to keep a pending account's reservations on
the Bagging list and the order export; `approve-customer` was confirmed generic (no `is_paper` dependency) the same
way. **Not verified, stated plainly:** the SQL has not run anywhere; the Edge Function has not been redeployed (its
live `verify_jwt` must be read first, F93, though the function already runs `--no-verify-jwt` by design);
`TURNSTILE_SECRET_KEY`'s presence was assumed, not re-confirmed; nothing has loaded in a real browser; the QR encoder
was read in full and never executed in this session (a sandboxed-tool-execution limit, not a design choice) — the
URL TEXT each print surface hands it was checked directly instead (a standalone string-equality harness, 7/7); no
decode-and-compare harness ran against a rendered image; **Rick has not scanned a real print of anything yet** — the
plan's own stated "test that counts," after the 2026-08-24 barcode trial failed on the shop's scanner for an
unrelated reason (laser-print resolution against that hardware, not an encoding defect — QR + a phone camera is a
different technology and untested here). **Finding-ID disposition, in words: no finding ID consumed** — both gaps
above were caught and fixed before any push, before any real customer could reach either path (the same pre-ship-catch
disposition this plan's own S3b entry already records). **F183 remains the next free finding ID.** Next: push the
branch; Rick runs the SQL on staging; deploy the function; a real browser pass; the full suite; Rick's own
print-and-scan of all four surfaces; repeat on production before `/promote-prod`.

**✅ customer engagement S3b's CRON SET UP ON PRODUCTION 2026-11-14, same day as PR #188 (Rick, walked through step by
step; first use of `pg_cron`/`pg_net` anywhere in this project; SQL only, `docs/sql/2026-11-14-s3b-notify-arrivals-cron.sql`;
no code, no deploy).** Plan `docs/customer-engagement-paper-to-app.md` § 6. **Pre-check:** `pg_cron_available=true,
pg_net_available=true`, neither installed yet, no prior job — both extensions available on the plan, so the
documented GitHub Actions fallback was not needed. **A real `42P01` parse-time bug in the pre-check's OWN existence
check was caught here, by Rick's first real run, not in advance:** `EXISTS (SELECT 1 FROM cron.job WHERE ...)` must
be resolved by Postgres at plan time regardless of how conditionally it looks wrapped, so with the `cron` schema not
yet existing the statement failed to parse before any availability check could even run. Fixed to `to_regclass('cron.job')
IS NOT NULL` — the same null-safe pattern already used elsewhere in this same plan's S3b pre-check for
`arrival_notices`, inconsistently missed here the first time. **`ARRIVALS_CRON_SECRET` set on production** (CLI);
`CREATE EXTENSION IF NOT EXISTS pg_cron` / `pg_net` and `cron.schedule('notify-arrivals-weekly', '0 15 * * 2', ...)`
each run as their own statement. **Verdict, read from `cron.job` directly, not assumed:** `jobid=1, schedule='0 15 * * 2',
active=true`, command text matching the intended URL/headers/body exactly. **Rick's own `dry_run` rehearsal run the
same way the cron itself will call it** (the real secret, the real deployed function, read-only): a wrong secret
still correctly refused with `401`; the correct secret with `dry_run: true` returned `200` with `would_email: 0` for
both real tenants (`comicstore`: no `weekly_shipment` rows for this week yet; `rjbookstop`: no reservation matches
this week's shipment) — this week's shipment data had not landed at the time of the check, consistent with every
earlier read-only check this session. **Accepted by Rick as sufficient**: the mechanism (auth, response shape, skip
reasons) is proven correct; the first real Tuesday fire is the actual first content check. **Not yet done:** reading
back that first scheduled run's response and one delivered email (headers only), and a Visits comparison two weeks
after the first send. **Finding-ID disposition, in words: no finding ID consumed** (the pre-check bug was caught and
fixed before the cron was ever scheduled, no real customer exposed). **F183 remains the next free finding ID.**
Customer engagement S1 through S3b are now all COMPLETE AND PROMOTED, cron included; only S4 and S5 of the plan
remain, not started.

**✅ PROMOTED TO PRODUCTION 2026-11-14 -- notify-arrivals skips a customer whose only match is unavailable (PR #188,
merge `2c17265`; promotion commit `75c4053`, parents `cd10a2d` main + `5355048` staging tip; staging code `5355048`).**
Rick's `/promote-prod`, same day as and directly following PR #187. **Rick's direction, caught before the cron exists
and before `ARRIVALS_CRON_SECRET` is even set on production, so no real customer was ever exposed to the old
behaviour.** A customer whose only matching reservation this week was withdrawn, rejected by the supplier, or
otherwise marked unavailable no longer gets emailed — `recipients` now requires at least one *available* title; a
tenant where every matching customer falls into this case skips with its own distinct reason ("nothing worth a trip"),
separate from the existing "shipment import has not run" skip. **One file:
`supabase/functions/notify-arrivals/index.ts`; the PR is 4 files, the other three doc-only carrying forward the prior
close-out record (already on staging, never separately promoted — the normal doc-rides-along-in-the-next-merge
shape).** **Gates:** step 0 only the deliberately-deferred cron file unresolved; merge-result and tree-integrity checks
all green; PR file list on GitHub 4 files, `MERGEABLE`/`CLEAN`. **Staging evidence:** the gate harness
(`s3b-gates.mjs`, local-only) extended with two new cases — a rejected-only customer on the founding tenant confirmed
excluded from both `dry_run` and the real send (no `arrival_notices` row), and a second tenant (`riverside-comics`)
where the only matching customer is rejected-only confirmed to skip with the new, distinct reason — **40/40, full
teardown clean**. This diff is Edge-Function-only, so the Playwright suite (drives the web client) could not exercise
it; the gate harness against the real deployed function is the right-shaped smoke test, already green before
promoting. **Verified post-deploy:** `verify_jwt` re-confirmed OFF by behaviour (the function's own
`{"error":"Unauthorized"}` on both an unauthenticated and a garbage-token POST, before and after); deployed artifact
hashed equal (CR-stripped) to committed `origin/main` source. **Read-only spot-check of real production data (both
tenants, this week): 0 matching rows for either — the weekly shipment hasn't landed yet, so this refinement currently
changes nothing for a real customer either way; informational only, not part of the verification, since the logic
itself was already fully exercised by staging's synthetic fixtures.** **Write-smoke not applicable:** this is a
backend-only Edge Function with no live caller yet (no cron, no secret) and no customer-facing surface. **Finding-ID
disposition, in words: No finding ID consumed (design refinement, not a defect found after shipping).** **F183
remains the next free finding ID.** Next: set `ARRIVALS_CRON_SECRET` on production, then the cron file's own
`pg_cron`/`pg_net` pre-check.

**✅ PROMOTED TO PRODUCTION 2026-11-14 -- customer engagement S2 + S3a + S3b (PR #187, merge `cd10a2d`; promotion commit
`3adbbee`, parents `a6a6b0b` main + `1390a27` staging tip; staging code as recorded in the two entries directly below).**
Rick's explicit `/promote-prod` ("PR Merged"), a full merge (20 commits staging was ahead, one of them an unrelated
doc-only commit from a concurrent session, `c9003fb`, carried along harmlessly). **What shipped:** S2 (closes F89,
closes F181) — `claim-paper-customer` tenant-filters its profile reads and delete, both functions log their usage
events, native signup captures `?ref=` into `signup_source`, Analytics gets a Paper to App card; S3a — the This Week
Email button works on any past week, not just the current one; S3b — a Tuesday "your books this week" email
(`notify-arrivals`, new) matching reservations to shipment rows the same three-key way `auto_fulfill_past_on_sale()`
does, plus a My List opt-out toggle. **17 files: `app.js`, `admin.html`, `analytics.html`, `index.html`, `mylist.html`,
`privacy.html`, four Edge Functions (`claim-paper-customer`, `invite-customer`, `register-customer`,
`notify-arrivals` new), three new SQL doc files, `docs/import-sop.md` (the unrelated carry-along), docs. No
`config.js`, no `supabase/migrations/`.** **S3b's SQL (both the main migration and a same-day null-safety fix a gate
harness caught before any promotion) was already applied on BOTH environments by Rick, ahead of this code** — safe
sequencing, SQL before anything reads it. **Not part of this promotion, deliberately:** the weekly cron that calls
`notify-arrivals` — its own file is scoped production-only and still pending Rick's `pg_cron`/`pg_net` pre-check.

**Gates.** Step 0: only `2026-11-14-s3b-notify-arrivals-cron.sql` unresolved (`prod=PENDING` by design — the
deliberately-deferred cron step; the client code promoted here references nothing it adds). Merge result: `app.js`,
`mylist.html`, `arrivals.html`, `admin.html` all == staging's copy (`merge=ours` discarded nothing); `arrivals.html`
identical to main on both sides (untouched by S2/S3a/S3b — S3a's change is in `admin.html`'s `renderThisWeek()`, not
`arrivals.html`). Tree integrity: `supabase/migrations/` 2 files, `config.js` == `origin/main` (prod ref x1, staging
ref x0), diff scope exactly 17 files. PR file list re-read on GitHub itself: 17 files, matching local exactly,
`MERGEABLE`/`CLEAN`.

**Edge Functions deployed separately from a worktree of `origin/main`** (merging only updates git source):
`claim-paper-customer` (verify_jwt read live before and after, confirmed **ON** both times — the gateway's own
`UNAUTHORIZED_NO_AUTH_HEADER`, not the function's body, unlike its five siblings — deployed WITHOUT `--no-verify-jwt`
to preserve it), `invite-customer` and `register-customer` (both confirmed OFF by behaviour before and after — the
function's own body-validation error on both probes — deployed `--no-verify-jwt`), `notify-arrivals` (new, confirmed
OFF after deploy the same way, `{"error":"Unauthorized"}` on both an unauthenticated and a garbage-token POST). All
four downloaded and hashed equal (CR-stripped) to the committed `origin/main` source. **`ARRIVALS_CRON_SECRET` is NOT
yet set on production** — expected, the cron doesn't exist yet; until it is, `notify-arrivals`'s cron-secret path can
never activate there (`CRON_SECRET` undefined ⇒ `viaCron` always false), so the only way to call it on production
today is a signed-in admin's own session, scoped to their own tenant.

**Verified post-deploy, and how.** On BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `admin.html`, `mylist.html`,
`app.js`, `analytics.html`, `config.js` byte-identical between the two hostnames and to `origin/main`; `index.html`
and `privacy.html` byte-identical to `origin/main` **modulo Cloudflare's own `mailto:` obfuscation** (confirmed it is
exactly that and nothing else: two consecutive fetches of the SAME hostname already differ, and a normalized diff —
negative-controlled, so a real difference elsewhere in the page is still caught — shows the only variance is the
rewritten anchor). Markers, both hostnames: `canEmailWeek` x2 in `admin.html`, `email-arrivals-toggle` x2 in
`mylist.html`, `SignupSource` x3 in `app.js`, `paper-app-card` x1 in `analytics.html`, `SignupSource.capture` x1 in
`index.html`; `config.js` prod ref x1, staging ref x0. **Write-smoke deliberately skipped:** the diff never touches
`Preorders` or the reserve/cancel path (confirmed from the diff — S3a is `admin.html`'s own This Week panel, S3b's
toggle writes only `user_profiles.email_arrivals`, S2 is account-management and a read-only Analytics card). **Not
verified:** a real Tuesday send on production (the cron doesn't exist yet), Rick's own click-through of either new
surface, Chromium only.

**Finding-ID disposition, in words: No finding ID consumed.** S2 closes F89 and F181 (both already recorded closed on
staging when S2 was built; this promotion is what makes both RESOLVED on production too). S3a and S3b are feature
builds; the S3b three-valued-logic defect was caught and fixed before any promotion or customer exposure. **F183
remains the next free finding ID.** Next: the cron pre-check, the cron itself, and Rick's own `dry_run` on production
before the first Tuesday. Plan: `docs/customer-engagement-paper-to-app.md`.

**✅ customer engagement S3b BUILT AND VERIFIED ON STAGING 2026-11-14 ("Your books this week," a Tuesday email + a My List
opt-out; `3c1a801` the Edge Function, `d7191ef` + `00958f0` + `d526fe2` + `03c422b` the SQL, `53c396f` the toggle +
`privacy.html` sentence). NOT YET STARTED ON PRODUCTION.** Plan `docs/customer-engagement-paper-to-app.md` § S3b. New
`arrivals_this_week_digest(tenant, week_start, week_end)` RPC matches open reservations to the week's `weekly_shipment`
rows the same three-key way `auto_fulfill_past_on_sale()` does (never by `on_sale_date` alone — F115's own "it's here"
false), classifying withdrawn / ledger-rejected / admin-marked the same way `admin.html`'s `renderThisWeek()` and
`app.js`'s `exportCode()`/`ledgerRejected()` already do, moved server-side so the Edge Function doesn't re-derive it in
TypeScript; a new `arrival_notices` table dedups per (tenant, user, week); `user_profiles.email_arrivals` (default true)
is the opt-out, toggled on My List next to Email My List. **Found and fixed in the same session, before any promotion:
the F182 self-update guard trigger only allowlisted `has_seen_welcome` for a customer's own profile, so the new
customer-toggleable `email_arrivals` column would have silently failed every customer's own write (`42501`) without
widening it — built into the same SQL file rather than discovered later as a confusing bug report.** `notify-arrivals`
deployed `--no-verify-jwt` (confirmed live by behaviour: unauthenticated and garbage-token POSTs both return the
function's own `{"error":"Unauthorized"}`, never the gateway's). **A second defect, also found and fixed the same
session, before any promotion:** the digest RPC's `is_unavailable` column read NULL instead of `false` for a title with
no withdrawal, outcome or rejection — classic three-valued logic (`arrival_outcome IN (...)` is NULL, not false, when
`arrival_outcome` is NULL). **Not customer-visible** (the Edge Function's `row.is_unavailable ? unavailable : available`
treats JS `null` as falsy same as `false`, confirmed in the harness's real send: `title_count=2`, correctly split), but
a boolean column should never silently read NULL, so it was fixed the same day: `docs/sql/2026-11-14-s3b-digest-null-safety-fix.sql`
wraps the expression in `COALESCE(..., false)`. **The fix's own first verification query was ALSO wrong** — a `LIKE`
pattern that matched the function's unrelated, pre-existing `COALESCE(` in its `export_code` CASE expression, reading
`already_coalesced=true` before the fix had ever run; caught by probing the live RPC directly with a throwaway row
(`is_unavailable` still read `null`), not by trusting the query, and corrected to a regex anchored at the clause's own
first condition before asking for a second SQL round-trip. **Gates: 33/33 green** on the real deployed function and RPC
with four throwaway customers (one reserving both an available and a ledger-rejected title on the week's shipment, one
reserving a title with no shipment row this week, one opted out, one suspended): no-auth refused (401); the RPC
classifies the available title `false`/`null` and the rejected one `true`/`'Rejected by the supplier'`, both attributed
to the right customer, and the no-shipment title never appears at all; `dry_run` names exactly the one eligible customer
and writes nothing; a tenant with 0 shipment rows this week is skipped with the stated reason, not silently; the real
call sends exactly 1, 0 failed, writes exactly 1 `arrival_notices` row; a second identical call sends 0 (no double
send — the dedup excludes already-notified users from the plan entirely, `dry_run` included). FK-ordered teardown
re-read 0 throughout. **Both SQL files APPLIED on staging 2026-11-14, confirmed live, not from their own verdict alone**
(an independent throwaway-row probe against the deployed RPC, both before and after the null-safety fix). **✅ BOTH
FILES ALSO APPLIED ON PRODUCTION 2026-11-14, Rick, ahead of any client-code promotion** (SQL first, before anything
reads it — this project's standard sequencing). The main migration's verdict matched exactly
(`tenants_here=comicstore,rjbookstop` confirmed it was production); **its own RPC body is the unfixed one** (the
null-safety fix was a deliberate separate follow-up, never folded back in), so production briefly carried the same
NULL-vs-false bug staging had — caught by reading the file's own text rather than assuming "applied" meant "applied
correctly," before any further verdict was requested. The follow-up ran on production the same day, verdict matching
staging's exactly; not re-probed with throwaway production data (a pure source-text check against an already
functionally-verified `CREATE OR REPLACE`, unlike the data-dependent staging gates). **Not yet done:** promotion of
`notify-arrivals`, the My List toggle and `privacy.html` to production, `docs/sql/2026-11-14-s3b-notify-arrivals-cron.sql`'s
own pre-check (`pg_cron`/`pg_net` availability — genuinely unverified on this project; stop and use the documented
GitHub Actions fallback if either is unavailable), the cron itself, Rick's own `dry_run` on production before the first
Tuesday, and a
Visits comparison two weeks after the first scheduled send. **Finding-ID disposition, in words: No finding ID
consumed** — both defects above were caught and fixed in the same build session, before any promotion and before any
real customer was exposed to either. **F183 remains the next free finding ID.**

**✅ customer engagement S3a BUILT AND VERIFIED ON STAGING 2026-11-14 (the This Week Email button works for any past
week; `b153701`, `admin.html` only). NOT YET PROMOTED TO PRODUCTION.** Plan `docs/customer-engagement-paper-to-app.md`
§ S3a. `renderThisWeek()`'s Email button was gated on `isCurrentWeek` alone, so it was disabled for every past week —
`canEmailWeek = weekAnchorMonday <= currentMon` replaces that, with a tooltip explaining a future week ("becomes
available once it starts") and the confirm dialog naming the week and adding a past-week-only caveat. **Verified**:
spec 06 extended with seeded past-week and future-week fixtures (`weekStartShiftedBy()`), asserting the enabled/disabled
state and tooltip on the SEEDED card by `data-user-id`, never `.first()` — 4/4 against deployed staging. **Finding-ID
disposition, in words: No finding ID consumed (feature build, not a defect).** **F183 remains the next free finding ID.**

**✅ customer engagement S2 BUILT AND VERIFIED ON STAGING 2026-11-14 (closes F89, closes F181 on staging; `948d575`, `fc9e5c9`,
`2234db6`, `2d3963f`, `266d6fd`). NOT YET PROMOTED TO PRODUCTION.** Plan `docs/customer-engagement-paper-to-app.md` S2. **Five
commits, each its own concern:** (1) **F181 fix** (`claim-paper-customer`'s two profile reads and the profile delete now carry
`tenant_id=eq.<callerTenantId>`; an admin holding another shop's UUID gets a 404 indistinguishable from an unknown id,
filed as its own commit per the plan's D3); (2) `claim-paper-customer` logs `paper_claimed` on a successful merge; (3)
`invite-customer` logs `invite_sent`; (4) `?ref=` capture (`SignupSource` in `app.js`, kept the same way `PostAuthRedirect`
keeps the return path — captured once at page load, NOT one-shot, read back at submit time) flows through `doSignup()` into
`register-customer`, which re-validates server-side against the same six-value allowlist and stores it as
`user_profiles.signup_source`; (5) a new **Paper to App** card on `analytics.html`'s Customer Intelligence tab: paper
customers now, converted ever (from `converted_from_paper_at`, so it survives the 90-day `usage_events` purge — F90 stays
open, untouched), invited-but-never-signed-in (the same later-of-sign-in-and-event rule the Win-back list already uses),
and native sign-ups by `signup_source`. Both new events are attributed to the ACTING ADMIN with the customer's id in
`metadata`, matching S1's `convert-paper-customer` convention — never to the customer, which would otherwise read as their
own activity in Analytics' tally and Accounts' "last seen". **`invite-customer` and `register-customer` deployed to staging
with `--no-verify-jwt` (both measured OFF, unchanged); `claim-paper-customer` deployed WITHOUT that flag (measured ON,
unchanged — a genuine surprise: all five of its siblings are OFF, and assuming so would have silently flipped it per F93).**
All three downloaded and hashed byte-identical (modulo CRLF) to the committed source. **Verified live:** `s2-verify.mjs`
(scripts repo, local-only) **25/25** — same-shop claim still succeeds and logs correctly (T1); a read-only pre-fix-shape
query is shown to match a cross-shop paper account first (the vulnerability existed), then the deployed, fixed function
refuses it and a cross-shop real-account id, both accounts confirmed untouched afterward (T2/T3); `invite-customer`'s event
reconciles the same way (T5); `SignupSource` captures a valid `?ref=`, rejects an unlisted one, and persists across a plain
navigation (not one-shot), confirmed in a real browser against the deployed bytes, with the `doSignup()`/`capture()` wiring
confirmed present in the served `index.html` (T6 — a full click-through is untestable here, same Turnstile limit
`native-customer-signup-verify.mjs` already records). SELFTEST caught one wrong expectation in the harness itself (the
server trims `signup_source` before validating it, matching every other field in that file; the test's own expectation,
not the code, was corrected). **The card's numbers were read off a real browser session as a founding-tenant admin and
matched an independent service-role count exactly: 10 paper / 1 converted / 1 invited-never-signed-in.** Spec 18 (nav/footer
sync) 13/13. **Full Playwright suite 169 passed, 1 skipped, 0 failed, 28.5 min.** Zero stray auth users confirmed by a fresh
scan of all 993 staging users, before and after. **Finding-ID disposition, in words: closes F89** (a genuine defect — the
store's own stated adoption goal could not be measured at all) **and closes F181 on staging** (a genuine defect — a
cross-tenant authorization gap); neither is a feature build. **F183 remains the next free finding ID.** **Not yet done:**
promotion to production (both the F181 fix and the F89 instrumentation are staging-only); S3-S5 of the plan.

**✅ PROMOTED TO PRODUCTION 2026-11-14 -- customer engagement S1: an Invite… button converts a paper customer in place (PR #186,
merge `a6a6b0b4`; staging code `5980dc5`; plan `docs/customer-engagement-paper-to-app.md`, ~~STATUS was NOT STARTED~~ now S1
COMPLETE, both environments).** Rick's `/promote-prod`. New admin-only Edge Function `convert-paper-customer` (convert + resend
modes): changes the SAME auth user's email and profile (nothing moves, unlike Claim), emails a `type: 'recovery'` sign-in link
through the F72 G-F shared tenant-identity block (now six byte-identical copies), writes `paper_converted` / `invite_sent`
usage events attributed to the ADMIN (not the customer). `app.js` `PaperCustomers.convert()` / `resendInvite()`; `admin.html`
gets the **Invite…** button + modal on paper rows, a **Resend invite** button on a converted customer who has never signed
in, and Claim's old UUID `prompt()` is now a pick-list of the shop's own accounts (decision D2) that also offers "Merge
into…" when an Invite targets an address already in the same shop. New columns `user_profiles.converted_from_paper_at` /
`signup_source` (`docs/sql/2026-11-13-paper-conversion-columns.sql`, **APPLIED on both staging and production**, before any
code read them; step 0 of this promotion found it and nothing else pending). **Gates:** merge-result check on `app.js` /
`mylist.html` / `arrivals.html` / `admin.html` all == staging's copy (the `merge=ours` driver did not fire); `supabase/migrations/`
still 2 files; `config.js` restored == `origin/main`, absent from the PR diff; PR file list re-read on GitHub itself, 12 files,
MERGEABLE/CLEAN. **Staging evidence that earned it:** a fake-network logic harness 64/64 (six deliberate source mutations each
seen red); a live staging harness against the deployed function and the deployed `admin.html`, 81/81, teardown re-read 0; full
Playwright suite 169 passed / 1 skipped / exit 0, three times. **Step 10 (a real admin click, a real delivered email) took
three tries on staging, recorded in the plan § 6 for the pattern:** two false starts pressed the WRONG pre-existing button
(the sidebar's "Invite Customer," which created an ordinary account via `invite-customer`; then a paper row's "Claim…," which
genuinely merged via `claim-paper-customer`) -- both are existing, correct functions, so neither is a defect, and both
throwaway accounts were torn down after reading what each had actually done. The third, on a fixture named "ZZZ CLICK INVITE
HERE," used the real **Invite…** button and worked: delivered email subject "...pull list is online," `type=recovery`,
`dkim`/`spf`/`dmarc` pass, the paid-tier contact line present (confirms the tier gate); read back from the database, not
assumed from the email: same user id, `is_paper` now false, both events logged correctly. **Verified post-deploy, and how:**
on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, served `app.js` and `admin.html` byte-identical to `origin/main`,
confirmed on 5 consecutive polls of the plain URLs. The new function was deployed to production separately (Edge Functions
deploy from the working tree, not from the merge) from a worktree of `origin/main`: `convert-paper-customer` is now ACTIVE on
production (v1); `verify_jwt` confirmed OFF by behaviour (an unauthenticated POST and a garbage bearer token both return the
function's own `{"error":"Unauthorized"}`, not the gateway's `UNAUTHORIZED_INVALID_JWT_FORMAT`, which a known-ON control,
`approve-customer`, does return for the same garbage token); downloaded artifact hash equal to `origin/main`'s source (and to
staging's deployed copy -- identical bytes on both environments); the F72 G-F identity-block gate still reads six copies, one
hash, on `origin/main`. **Write-smoke deliberately skipped:** confirmed from the diff that neither `app.js` (54 changed lines,
confined to the two new `PaperCustomers` methods) nor `admin.html` mentions `Preorders` or `toggleReserve` anywhere -- this
diff is account-management only and never touches the reserve path. **Found while building this, unrelated to its own code
and not part of this PR's diff: F182** (filed and RESOLVED on both environments the same day via a Rick-run SQL trigger, kept
in the local-only security notes per the F75 pattern -- see the F182 entry in the open-findings table). **Not yet started:
S2-S5 of the plan.** **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** The old
Claim UUID prompt was not miscalculating or hiding anything -- it worked as designed, just needed Supabase dashboard access a
shop owner does not have -- so replacing it is different behaviour Rick wanted, not a fix; S1 does not close F89 (that is S2,
not yet built). **F183 remains the next free finding ID.** *(This paragraph previously read "PLANNED ... NOT STARTED," true until S1
shipped the same day.)* **A real admin click on PRODUCTION ITSELF, 2026-11-14, closing the one thing step 10 left unverified:**
Rick clicked **Invite…** on a real paper row on `rjbookstop` (fixture "Paper Tiger," `PaperTiger@mrcyberrick.us`) and sent the
screenshot and the delivered email; read back from the production database, not assumed from the email: `is_paper` false,
`converted_from_paper_at` `2026-11-14T04:19:37Z` (one second before the email's own timestamp), `status` `active`; one
`paper_converted` and one `invite_sent` event, both `metadata.via` correct, both attributed to the ADMIN's `user_id` (zero
events logged under the customer's own id, confirming the no-pollution design). Email: `From: Ray & Judy's Book Stop
<noreply@pulllist.app>`, `type=recovery`, the paid-tier contact footer present (`rjbookstop` is `plan=pro`), `dkim`/`spf`/`dmarc`
all pass. **Production verification is now complete on both the client and the Edge Function.** Rick chose five ideas from a brainstorm: S1 (done above), S2 conversion measurement (closes F89), S3 a
"your books this week" email on a Tuesday schedule (production only, titles on that week's invoice only) plus the Bagging
list's per-customer Email button enabled for past weeks, S4 QR codes on the store poster, new-#1 shelf tags and the Print
Catalog, S5 a personal claim QR on a paper customer's bag slip. A public "this week" page is out of scope
(`rjbookstop.com/news` covers it). Decisions D1-D9 (plan § 3) answered 2026-11-13. **Read from code, not tested, not filed:**
the store poster's call to action is hardcoded `pulllist.app` (`arrivals.html:574`, `:595`), a page with no customer sign-up;
S4 fixes it.

**🗂️ PLANNED 2026-11-10 -- Store contact details and store colors in Settings (`docs/store-contact-and-colors.md`; Rick: "Go with Recommended"). *(Read "NOT STARTED" until S1 shipped the same day; see the entry above. S2-S4 are still not started.)*** Replaces the Settings rail's "Email Templates · Soon" entry with a **Store contact** panel (phone, street address, town, website on `tenants`, written through an admin RPC), then the six mail functions (S2) and about 20 page and print spots (S3) read it instead of Ray & Judy's hardcoded text (Q14's literal), then an **accent color** picker (S4). **Seen live 2026-11-10 (production, signed out, Chromium):** `comicstore` (free) renders its own accent `#00FF00`, against the F72 tier rule and about 1.4:1 for white button text; `rjbookstop`'s sign-in page hides its logo (the anon path never knows the plan). **Also in S1:** the Settings page's "Preview — these filters are not applied yet" warning (`settings.html:264-272`) is stale on production since PR #159 and is removed there, with the print estimate moved from 46 to 44 rows per page. **Decisions D1-D4 (plan § 2) ANSWERED 2026-11-10 (Rick: "defaults"): accent color only, paid shops only, one phone value shown as typed, paid shops' logo and color on the signed-out sign-in page. Next: S0 (Rick-run read-only SQL).** **Runbook guard added the same day: do not set `plan = 'pro'` on a second shop until S2 and S3 are on production** (`tenant-onboarding-runbook.md` Step 3). **No finding ID consumed; F181 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-09 -- the Order Follow-Up redesign (PR #184, merge `427df642`, merged 18:34:19Z by Rick; promotion commit `f800462`, parents `cda070c` main + `5917095` staging tip; staging code `48c3c75` + help fix `1ea2172`).** Rick's `/promote-prod` ("If all checks out"). **Code: `admin.html`, `app.js`, `mylist.html`, new `help-order-follow-up.html`; the PR is 10 files with docs. SQL `docs/sql/2026-11-09-order-follow-ups.sql` applied on production FIRST (Rick, verdict green, tenants comicstore,rjbookstop; only the verdict was pasted).** **Gates:** step 0 list empty; merge result `app.js`, `admin.html`, `mylist.html`, help page == staging's copy (`merge=ours` discarded nothing), every other page identical on both branches; `config.js` == `origin/main`; `supabase/migrations/` 2 files; PR file list re-read on GitHub: 10 files, no `config.js` or `supabase/`, MERGEABLE (Cloudflare check pending when read). **Rick's own look at staging was not reported before the PR opened; the PR body said so.** **Verified post-deploy, and how:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `admin.html` (`796e093f9c3226d6`), `mylist.html` (`e6363e02fff2bdc4`), `app.js` (`85b25bbbbf00d6f3`), `config.js`, the help page, `catalog`, `arrivals`, `subscriptions`, `settings`, `analytics` and `style.css` byte-identical to `origin/main`, and the three code hashes equal the bytes staging served when spec 26 and the full suite ran; markers `id="ofu-snooze-overlay"` x1, `onFollowUpPanelClick` x4, `ofu-ack-btn` x2 in `admin.html`, `'not_available'` x5 in `mylist.html`, `removableWhenClosed` x3 in `app.js`; `config.js` prod ref x1, staging ref x0. **Rick's report after merging (2026-11-09): he cleared the Follow-Up screen, marked `9781603096270` Received, and ran the write-smoke on one title, "green".** That is his report; production rows were not read by me (the session's permission check refused a production read earlier the same day). **F180 consequence:** the example is now closed (`fulfilled` true, per C1), so Friday's import cannot touch it either way; V3 is now the import printing `N already marked (...), kept as marked (F180).`, which happens only if some reservation marked Didn't arrive / Damaged / Can't get it is still open. **Not verified:** any production read of the marks or `order_follow_ups` rows; the attention dot with a snoozed row; Chromium only. **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** The defect half is F180 (scripts repo `271e824`), still open for V3. **F181 remains the next free finding ID.**

**✅ ORDER FOLLOW-UP REDESIGN BUILT ON STAGING 2026-11-09 (`48c3c75`, help-page fix `1ea2172`; plan `docs/order-follow-up-redesign.md` S2-S4, Rick's D1-D7). ~~NOT promoted, production untouched.~~ PROMOTED TO PRODUCTION the same day, PR #184 (see the entry above).** Snooze with a date and note on Never arrived / Backordered / At risk (hidden until the date, "N snoozed — Show them", Wake now); Mark Ordered and Can't get it on Backordered / At risk (Can't get it confirms and writes the new `arrival_outcome` value `not_available`); Received also marks the open reservations fulfilled (C1); every mark stamped with who and when in the new admin-only `order_follow_ups` table; Turned up after all (a Didn't arrive title with a later invoice line comes back once); the Withdrawn panel (still its own grey panel, C7) gets Acknowledge, Move reservations and Rejected by supplier; one help line per section plus `help-order-follow-up.html` (the SOP, static, no app nav, so the nav sync set stays seven); the bagging list puts Can't get it / Didn't arrive / Damaged under "Not arriving this week"; My List shows "Not available — the store could not get this title." with Remove, open or closed (`Preorders.cancel()` allowance in `app.js`). Fails open if the table cannot be read. **SQL `docs/sql/2026-11-09-order-follow-ups.sql`: staging APPLIED (Rick, verdict green), production PENDING (must run before promotion; step 0 blocks on it).** **Verified:** local spec 26 (8 tests) red on the old bytes for the right reasons, then 8/8 on the deployed bytes; specs 03/06/15/17/21/22/23/25 86/86; **full suite 169 passed, 1 skipped, 0 failed, 0 flaky, 28.1 min**; screenshots inspected at 1350 and 390 px; teardown re-read 0. **Not verified:** the attention dot with a snoozed row (staging's own alerts keep it lit), Chromium only, production. **Promotion needs Rick's `/promote-prod`; `app.js` carries `merge=ours`, so assert its merge RESULT; a write-smoke is warranted (`app.js` and `mylist.html` are on the cancel path).** **Finding-ID disposition, in words: no new ID consumed (a feature build Rick asked for; the defect half is F180). F181 is the next free finding ID.**

**🔧 F180 FIXED IN THE SCRIPTS REPO 2026-11-09 -- the import no longer undoes an admin's Order Follow-Up mark (scripts `main` `271e824`, pushed; plan `docs/order-follow-up-redesign.md` S1).** Rick's report: `9781603096270` marked Received came back after the next weekly import; his read-only production query confirmed it read `unknown`, still open, ordered (monthly 1), no invoice line. Cause: Step 9's pre-flight wrote `arrived` / `unknown` onto every open past-on-sale reservation without reading the current value, and F155 S3(a) keeps a no-invoice title open 14 days. **Now:** the import writes only where `arrival_outcome` is NULL or `unknown` (unknown may rise to arrived), the PATCH carries the same filter server-side and reports rows marked since the read, and kept rows get one console line. **Verified:** 36 new unit tests (12 red with the fix removed), suite 449/449; staging V2 9/9 (real functions against the real database, throwaway reservations torn down, re-read 0). **Not verified:** a real import (V3 = Rick's Fri 2026-11-13 run: expect `N already marked (...), kept as marked (F180).`). **No web app change, no SQL.** The rest of the redesign (snooze + note, Mark Ordered / Can't get it on Backordered and At risk, Withdrawn acknowledgeable, the "Not available" customer line, late-invoice resurfacing, panel help lines + help page; Rick's decisions D1-D7) is PLANNED, NOT STARTED; S0 Query 2 (does the arrival match miss ISBNs on other titles) is still Rick's. **Finding-ID disposition, in words: F180 consumed (a genuine defect: an admin's decision was silently replaced and the customer's "No longer coming" notice removed). F181 is the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-06 -- F72 G-F S3: customer sign-up open on every store's own hostname, and F72 RESOLVED (PR #183, merge `cda070cd`, merged 05:15:13Z; staging code `9c70646`).** Rick's `/promote-prod`. `index.html` only; no SQL, Edge Function, `app.js` or `config.js` change. **Verified post-deploy:** served `index.html` on `pulllist.app` and `rjbookstop.pulllist.app` equals `origin/main` except Cloudflare's `mailto:` rewrite; `signup-agree-policy` x2 and the gate line x1 on all three hostnames; `config.js` prod ref x1, staging ref x0. **A real sign-up on production `comicstore` (Rick, 2026-11-06/07), each email read from delivered headers:** the pending email (`register-customer`), a reset (`reset-password`) and the approval (`approve-customer`) all came from `The Comic Store <noreply@pulllist.app>`, with no Ray & Judy's name, phone or address, dkim/spf/dmarc pass; the profile read pending, then `active` (database read). A reset to a mistyped address sent nothing, by design. **Write-smoke skipped:** the diff never touches `Preorders` or the reserve path. **Not verified:** `invite-customer`, `notify-customers` and `send-my-list` live on production; the paid branch live; inbox versus spam (F152 untouched). **Test account deleted 2026-11-08** (with Rick's go, through the service-role auth admin API, because the Accounts tab has no delete for an active account, an F126-family gap): auth user 404, 0 profiles, its 4 usage events kept with the user cleared; this also voided the live links in the pasted emails. **Finding-ID disposition, in words: closes F72** (a genuine defect: other shops' customers got Ray & Judy's identity, and no other shop could take a sign-up), RESOLVED on both environments; no new finding ID consumed. **F179 remains the next free finding ID.** Plan: `docs/f72-g-f-mail-and-signup-gate.md` § 11.

**✅ F72 G-F S3 BUILT ON STAGING 2026-11-05 -- customer sign-up open on every store's own hostname (`9c70646`, `index.html` only; ~~NOT promoted~~ PROMOTED TO PRODUCTION 2026-11-06, PR #183, see the entry above).** **D1 answered by Rick: "we should have the capability to allow self-service sign up even if we are not promoting it yet"**, so Shape D and the Phase 6 gate stand; only CUSTOMER sign-up opens, not shop sign-up. "Create one" now shows on any store hostname that resolved to its store (was founding-only), never on the apex, `*.pages.dev` or localhost; an unknown name still halts (F171). Q16: Ray & Judy's Pull-List Policy link and its error wording show on the founding store only; other shops agree to Terms and Privacy. `register-customer` needed no change. **Verified:** local harness `f72-s3-signup-gate-verify.mjs` 20/20 on the working tree (control red on the old file); spec 12 rewritten for the new contract (it asserted "Contact the shop" on `demoshop`), 5/5; staging serves the new bytes; **full suite on the deployed bytes 161 passed, 1 skipped, 0 failed, 25.5 min, exit 0**. **Not verified:** a completed real sign-up (impossible on staging); that is Rick's production check after `/promote-prod` (sign up on `comicstore`, approve, read both emails, delete the account). **Finding-ID disposition, in words: advances F72 (S3 was its last open item; it closes when production is verified); no new finding ID consumed. F179 remains the next free finding ID.** Plan: `docs/f72-g-f-mail-and-signup-gate.md` § 10.

**✅ PROMOTED TO PRODUCTION 2026-11-05 -- F72 G-F S2: the five mail functions use each shop's own name (PR #182, merge `4ccf239`; promotion commit `bad6de3`, parents `59362be` main + `8b42450` staging tip; staging code `6bda474`).** `approve-customer`, `invite-customer`, `notify-customers`, `reset-password` and `send-my-list` put the shop's own `display_name` in From, subject, header and body; the address and phone appear only for `plan = 'pro'`; a failed lookup says PULLLIST; `notify-customers` uses a free shop's own location and sends nothing (422) without one. **Deployed to production from a worktree of `origin/main`** (versions 31 / 53 / 43 / 31 / 32). **Verified, and how:** `verify_jwt` read by behaviour before and after, unchanged (approve-customer and send-my-list ON, the other three OFF); deployed artifacts downloaded and hashed equal to `main` and to staging's; live unknown-address reset `{"success":true}`. Staging evidence: harness 48/48 (Ray & Judy's mail byte-identical), Rick's three real-inbox checks green; production `rjbookstop` display_name read exactly `Ray & Judy's Book Stop` by Rick. **Real production email READ 2026-11-05 (Rick's own forgot-password reset, 02:39 UTC, Outlook): `From: Ray & Judy's Book Stop <noreply@pulllist.app>`, subject `Ray & Judy's Book Stop — Reset your password`, the paid address and phone footer, `dkim=pass` (pulllist.app and amazonses.com), `spf=pass`, `dmarc=pass`, `compauth=pass`, delivered to the Inbox (partly because the sender is on his safe-sender list, so F152 is untouched). Not verified: `approve-customer`, `send-my-list` and `notify-customers` have not sent live on production since the deploy.** Write-smoke skipped: no web byte changed. **Finding-ID disposition, in words: advances F72 (a genuine defect: other shops' customers received Ray & Judy's name, address and phone), which stays OPEN for S3, the signup gate; no new finding ID consumed. F179 remains the next free finding ID.** Plan: `docs/f72-g-f-mail-and-signup-gate.md` § 9.

**✅ PROMOTED TO PRODUCTION 2026-11-04 -- "Last seen" agrees across Customers > Accounts, Analytics > Customer Activity and the Win-back List (PR #181, merge `59362be`; promotion commit `30c7188`, parents `85bea29` main + `a0817c5` staging tip; staging code `ed4b5a0` Accounts, `a0817c5` Win-back).** Rick's report: Brian Moss read Last Seen **Nov 2, 2026** on Customer Activity and **Mar 8, 2026** on Accounts. **Cause:** Accounts used only the auth `last_sign_in_at` (from `get_account_activity()`), which moves only on a real sign-in, so a customer on a persisted session never advances it; Customer Activity uses `usage_events`. Win-back had the mirror gap (events only, so a customer who signed in but logged no event in the 90-day retention read as never seen). **Now:** Accounts shows the later of the sign-in time and the newest `usage_events` row (promo-banner events excluded, paged with a count that uses the same filter, non-fatal if the read fails; "never signed in" now also requires no events), formatted as a local date; Win-back takes the later of its event time and the sign-in time. The Customer Activity table is unchanged (it lists only customers with events in the last 30 days). **Code: `admin.html` and `analytics.html` only; the PR is 5 files with `CLAUDE.md` and two docs that were waiting on staging. No SQL, `app.js`, `config.js`, Edge Function or RLS change.** **The Brian Moss cause is an inference:** a read of his production rows was refused by the session's permission check and not worked around.

**Gates.** Step 0 empty. Merge result: `admin.html` and `analytics.html` == staging's copy; `app.js` and every other page identical on both branches (`merge=ours` had nothing to discard); `config.js` == `origin/main`; `supabase/migrations/` 2 files; PR file list re-read on GitHub: 5 files, no `config.js`, nothing under `supabase/`. **Staging evidence:** `node --check` on the inline scripts; served bytes confirmed (`lastEventById`, `signInById`); specs 17 + 19 24/24 and spec 18 13/13. **Rick accepted the targeted runs without a full suite ("I checked staging, promote"), and no spec asserts a Last seen date.**

**Verified post-deploy, and how.** On BOTH `pulllist.app` and `rjbookstop.pulllist.app`, the served `admin`, `analytics`, `app.js`, `config.js`, `catalog`, `mylist` and `style.css` are byte-identical to `origin/main`; markers `lastEventById` x6 in `admin`, `signInById` x4 in `analytics`, `config.js` prod ref x1 / staging ref x0. **Rick: "PR done and updates agree now"** (his report: the two views now agree; his words do not say which customers he checked). **Write-smoke deliberately skipped:** both pages are admin-only and the diff never touches `Preorders` or the reserve path. **Rick then sent screenshots (2026-11-04) showing all three views agree:** Brian Moss reads Nov 2, 2026 on Accounts and Customer Activity, and Brian Adams reads Sep 22, 2026 on Accounts and the Win-back List, with 43 d inactive (Sep 22 to Nov 4 is 43 days, so the count is consistent). The screenshots do not show the hostname; that they are production is inferred from their timing, after the merge. **Not verified:** Chromium only.

**Finding-ID disposition, in words: No finding ID consumed.** It is a defect fix (two admin views stated different "last seen" dates for the same customer, so one was misleading), reported and fixed in the same session with nothing left open, the disposition PR #153's marker fix records. **F179 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-11-01 -- customer policy pages and the sign-up agreement checkbox (PR #180, merge `85bea29`; promotion commit `14deb5e`, parents `7380fab` main + `046c649` staging tip; staging code `7a46228` the pages and footer links, `43db594` the checkbox).** Rick's explicit `/promote-prod` ("We can push this as a /promote-prod and work from there"), merged by him. **What shipped:** three static pages, `policy.html` (Ray & Judy's Pull-List Policy: six-week pickup, no deposits, 10% off pre-orders, no minimum), `terms.html` and `privacy.html` (platform-wide); one footer line on all seven nav pages (the Pull-List Policy link is `data-paid-only`, so free-tier tenants show only Terms and Privacy); Terms and Privacy on the apex footer; and a required "I agree" checkbox on the sign-up form (`doSignup()` refuses with "Please agree to the Pull-List Policy, Terms of Use and Privacy Statement." before Turnstile). **Code: 12 files, +276 / -0 (the seven nav pages, `index.html`, `style.css`, the three new pages). No SQL, `app.js`, `config.js`, Edge Function or RLS change; the acceptance is client-side only and nothing records it.** Draft and defaults: `docs/customer-policies-draft.md`.

**Gates.** Step 0 empty. The merge RESULT was asserted per file: every changed page, `style.css` and the three new pages == staging's copy; `app.js`, `forgot-password.html` and `_headers` identical on both branches (so `merge=ours` had nothing to discard); `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files. PR file list re-read on GitHub: 33 files (12 code, `CLAUDE.md`, docs), no `config.js`, nothing under `supabase/`. **Suite: 161 passed, 1 skipped (pre-existing).** Spec 12 failed during the run and on a rerun because it serves the LOCAL working tree, which I had switched to the promotion branch (so it read production's `config.js`); back on `staging` it passed 5/5. **Lesson: keep the working tree on `staging` while the suite runs.** The checkbox was proven by a local harness (unchecked = error and no `register-customer` call; checked = moves on to Turnstile), because staging cannot complete a sign-up: no staging hostname shows "Create one", and the Turnstile widget rejects `staging.pulllist.pages.dev` (error 110200, expected).

**Verified post-deploy, and how.** On BOTH `pulllist.app` and `rjbookstop.pulllist.app`, the served `catalog`, `mylist`, `arrivals`, `subscriptions`, `admin`, `analytics`, `settings`, `policy`, `style.css`, `config.js` and `app.js` are byte-identical to `origin/main`; `index`, `terms` and `privacy` differ ONLY by Cloudflare's email obfuscation of their `mailto:` link (diffed by eye for `index.html`; `terms`/`privacy` equal after stripping it), the known rewrite recorded at PR #159. `policy`, `terms` and `privacy` return 200; markers `site-footer-links` x1 on catalog and `id="signup-agree"` x1 on the sign-in page; `config.js` prod ref x1, staging ref x0. **Rick: "PR pulled and looks good", then: "a real sign-up with the checkbox on production was done and a warning was shown when not checked" (his report, not observed by me; it confirms the unchecked refusal on production and that a sign-up went through).** **Write-smoke deliberately skipped:** the diff never touches `Preorders` or the reserve path (static pages, a footer line, CSS, and one check in `doSignup()`). **Not verified by me:** the production sign-up (Rick's report only); whether it left a pending test account in the store's Pending panel; Chromium only for the harness. **Not done (not asked):** a lawyer's read of Terms and Privacy; the welcome-modal wording; recording the acceptance server-side.

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** **F179 remains the next free finding ID.**
**🧭 RICK'S DECISIONS 2026-10-22 (status review), and where each stands — record: `docs/pre-phase-6-gate-closure.md` § 2h.** (1) Newsletter date-line contrast: done (`weekly-pull-feed` `d5a96816`). (2) **F172: drop at import, BUILT** (scripts repo `main` `6de0c5f`, `isLunarShipmentPromo()`, 16 tests, suite 413/413; first real run = Fri 10-23 import). (3) **G-J DONE, F150 RESOLVED on BOTH environments, gate G7b CLOSED** (`docs/sql/2026-10-22-g-j-f150-anon-revoke.sql` APPLIED on both; verdict OK; anon probe PASS on both; staging suite 162/0 after the revoke; production signed-out pages clean). (4) **G1: live test RUN 2026-10-22, halted and torn down, G1 still OPEN (narrowed)**: Q2 Pages answers 522 for an unregistered hostname behind a forwarding Worker; Q3 a Route saved as `spike-*.pulllist.app/*` ALSO ran for `rjbookstop` and `comicstore` (stores kept serving `main`, own certificates; exposure about 4-5 min; DNS back to baseline at 16:50Z); per-tenant Pages custom domains are the only model proven safe; record `docs/phase-6.0-serving-model-spike.md` § 6a. *(Was: "G1: RUN the live test (reverses 10-07 skip); kit READY, NOT STARTED")* (`docs/phase-6.0-spike-kit/`: pass-through Worker, edge and DNS checks, before-baselines taken 2026-10-22); Rick operates Cloudflare (Worker, `spike-*.pulllist.app/*` route, one proxied `*` CNAME to `pulllist.pages.dev`), teardown in the same sitting. (5) **Nav overflow FILED as F178.** (6) **F145 RESOLVED** (its last item was already done 2026-08-30; status lagged). **F179 is next free.**
**✅ PROMOTED TO PRODUCTION 2026-10-20 -- F171 (session G-K): an unknown `<slug>.pulllist.app` never renders as the founding store (PR #179, merge `7380fab`, merged 04:33:15Z by Rick; parents `90a975e` main + `8ed31e4` staging tip; staging code `04c6d05`, Step 1 answers `d1b07fa`).** Rick's explicit `/promote-prod`; he accepted the automated staging evidence without a manual staging check (an unknown name cannot be visited for real on staging). **Code: `app.js` (+86 / -17) and `forgot-password.html` (comment only); the PR is 8 files, the rest docs. No SQL, schema, RLS, Edge Function, `config.js` or `style.css` change.** What it means: on a store-subdomain hostname an unknown name shows a neutral "No store at this address" page and a failed lookup a "Can't reach this store right now" page with Retry, neither with any store's branding or sign-in, and `?t=` / `sessionStorage` are ignored there; apex, `*.pages.dev`, localhost and the signed-in profile route are unchanged. **Gates:** step 0 empty; merge result `app.js` and `forgot-password.html` == staging's copy (the `merge=ours` driver discarded nothing), every other page identical on both branches; `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; PR file list re-read on GitHub: 8 files, MERGEABLE. **Staging evidence:** harness `f171-unknown-subdomain-verify.mjs` (local-only, scratchpad) RED 17/30 on the pre-fix bytes and 30/30 on the deployed fix; full suite 160 passed, 1 failed, the failure a stale spec-12 test that faked `comicstore.pulllist.app` (absent on staging) and passed only BECAUSE of the defect, rewritten to `demoshop` plus a new unknown-name test (red on the pre-fix `app.js`), spec 12 5/5; not one uninterrupted green run. **Verified post-deploy:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `app.js`, `config.js`, `forgot-password`, `catalog`, `mylist`, `admin`, `arrivals`, `subscriptions`, `settings`, `analytics` and `style.css` byte-identical to `origin/main`; markers `haltTenantPage` x2 and `tenant-halt:` x2, `config.js` prod ref x1 / staging ref x0. **Runbook Step 5 (b) run by me in a real Chromium, signed out, on the REAL hosts (real DNS):** `rjbookstop.pulllist.app` shows Ray & Judy's sign-in and `comicstore.pulllist.app` shows The Comic Store's, neither halted, 0 page errors; production's `resolve_tenant_by_slug` returns both and `[]` for a made-up slug. **Write-smoke deliberately skipped:** the diff changes tenant resolution only and never touches `Preorders` or the reserve path (confirmed from the diff). **Not verified:** a real unknown name on production (no wildcard DNS exists, F145, so none can be reached; the halt path is proven only by the intercepting harness); the failed-lookup page on production; Chromium only. **Finding-ID disposition, in words: closes F171** (a genuine defect: an unknown hostname showed another store's branded sign-in), now **RESOLVED on BOTH environments**; no new ID consumed. **F178 remains the next free finding ID.** Phase 6 is still NOT READY (G1, F150, F164's guard, F165, G3 remain); F171 was a 6.0 precondition and is now met.
**✅ PROMOTED TO PRODUCTION 2026-10-19 -- the Catalog banner shows to every customer, and is renamed from "Subscribe banner" (PR #178, merge `90a975e`, merged 18:11:00Z by Rick; parents `bee206f` main + `2a389ea` staging tip; staging code `0e202da` and `d66392a`, docs `469bf08` and `2a389ea`).** Rick's explicit `/promote-prod` ("Smoke = green"). **Code files: `catalog.html`, `settings.html`, `analytics.html`; the PR is 5 files with `CLAUDE.md` and the plan doc. No SQL, `app.js`, `config.js`, `style.css` or `supabase/` change.** What it means: subscribers see the banner, an admin viewing as a customer sees it (a close there is not remembered and logs nothing), a customer's close lasts until "Show it again to everyone", and Settings / Analytics call it the Catalog banner (the stored key `promo_banner`, events and dismiss keys unchanged, so the live campaign `sub-promo-20261019-113756` and existing closes carried over). **Gates:** step 0 empty; merge result of the three pages == staging's copy, `app.js` and every other page identical on both branches; `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` 2 files; PR file list re-read on GitHub: 5 files, MERGEABLE (Cloudflare check pending when read). **Verified post-deploy:** on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, `catalog`, `settings`, `analytics`, `app.js`, `config.js`, `style.css` and `mylist` are byte-identical to `origin/main`, and the three pages equal the bytes staging served when the harness ran (`catalog.html` `5420413b383bac44`); markers: `mySubscriptions.size > 0` x0, `const impersonating = AdminContext.isActive()` x1, `<h3>Catalog banner</h3>` x1 in settings, `<h3>Catalog Banner</h3>` x1 in analytics. **Read-only production look after the merge:** 1 `promo_banner_shown` and 1 `promo_banner_dismissed` on the live campaign (the first events of the new behaviour; whose is not established). ~~**Write-smoke: Rick reported "PR merged on Prod and tested"; that is his report, and the database shows NO `reserve` or `cancel` event since the merge, so a reserve-then-cancel on production is NOT observed.**~~ **Write-smoke CLOSED GREEN (Rick: "smoke completed = green"), and observed in the database: a `reserve` at 18:32:00Z and a `cancel` at 18:32:13Z on JESSICA JONES: ALIAS #1 COVER A, both `tenant_id` = `rjbookstop` (`20941129-…`). The row itself was deleted by the cancel, so its `tenant_id` rests on the logged events.** The diff does not touch `Preorders` or the reserve call (reasoning, not an observation). **Not verified:** Chromium only, no real phone. **Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect): the old hiding was the designed behaviour and Rick wanted different behaviour. F177 remains the next free finding ID.** Record: `docs/promo-banner-settings-analytics.md` §§ 8.8-8.10.
**✅ BANNER SHOWS TO EVERY CUSTOMER, BUILT AND VERIFIED ON STAGING 2026-10-19 (`0e202da`; `catalog.html`, one line each in `settings.html` / `analytics.html`; ~~NOT promoted, production still hides it from subscribers~~ PROMOTED TO PRODUCTION the same day, PR #178, see the entry above).** Rick: the banner is the store's general message channel, so nothing hides it except the customer closing the current campaign, and **a close lasts until the admin presses "Show it again to everyone"** (a Save that edits the wording does not re-show it; unchanged). The hide-if-subscribed rule is removed; an admin viewing as a customer now sees it, but a close there is not remembered and logs nothing. **Prompted by Rick's production report that "Show it again" did nothing:** a read-only read showed the save HAD landed (`sub-promo-20261019-113756`, 15:37:56Z); the banner was hidden from him by the subscriber rule. **Evidence:** harness 103 green on the unpushed tree, the three new V6 checks RED on the old deployed bytes, harness ALL CHECKS PASSED and spec 09 5/5 on the deployed bytes, **full suite 161 passed, 0 failed, 26.3 min**. **Not verified:** production, Chromium only. Promotion needs Rick's `/promote-prod`; no SQL, `app.js` untouched. The "Subscribe banner" name is now narrower than the feature (not renamed, Rick's call). **Finding-ID disposition, in words: no finding ID consumed (a feature change Rick asked for). F177 remains the next free ID.** Record: `docs/promo-banner-settings-analytics.md` § 8.8. **Rick checked it on staging the same day ("looks correct", "Smoke - green", his report) and asked to rename it: "Subscribe banner" is now "Catalog banner" in Settings and Analytics (`d66392a`, visible text only; the stored key `promo_banner`, events and dismiss keys unchanged); harness green and specs 09 + 18 18/18 on the deployed bytes; § 8.9. ~~Both changes still staging only.~~ Both promoted the same day, PR #178.**
**✅ PROMOTED TO PRODUCTION 2026-10-16 -- the Subscribe promo banner (Settings editor + Analytics card) and the Analytics speed fix (PR #176, merge `eb52f12`, merged 17:22:48Z by Rick; parents `fad4cc0` main + `c676bbc` staging tip; promotion commit `d74d59e`; staging code `b464471`, `7bd1a5d`, `daed27d`, `5b9bba0`, `47946d9`, `e2b73d5`, `99d98f9`, `8224ab0`, `30d144f`).** Rick's explicit `/promote-prod` ("Performance is much better. /promote-prod"), a FULL merge (59 commits staging was ahead). **Code files: `app.js` +197 / -0 (purely additive), `catalog.html` +45 / -35, `settings.html` +297, `analytics.html` +199 / -28; the PR is 21 files and the rest are docs plus `README.md` and a `.claude/skills/wrap-up` file, which do not deploy. No SQL, schema, RLS, Edge Function, `config.js` or `style.css` change.** The staging-only catalog filter-border commit `c4e3aa7` had already reached production as PR #175 (`2c49601`) with identical content, so it did not appear in this diff. What it means in one breath: a store admin can now edit, switch off, reword, re-aim (or remove the link from) the catalog's closable Subscribe banner in **Settings > Branding > Subscribe banner**; the catalog logs `promo_banner_shown` / `promo_banner_dismissed`; Analytics has a **Subscribe Banner** card; and the Analytics page loads in parallel with its timestamps parsed once and its space reserved at first paint, so it no longer jumps.

**Gates.** Step 0: every `docs/sql` file reads `prod=APPLIED` or `N/A` (the three that differ from main are doc records of functions already live). The merge RESULT was asserted per file: `app.js`, `catalog.html`, `settings.html` and `analytics.html` == staging's copy, so the `merge=ours` driver discarded nothing; `style.css` and every other page identical on both branches; `config.js` restored == `origin/main`. Branch tree: `supabase/migrations/` still 2 files, `config.js` prod ref x1 and staging ref x0, parents exactly main and the staging tip. PR file list re-read **on GitHub itself**: 21 files, no `config.js`, nothing under `supabase/`, no `style.css`; it read MERGEABLE / UNSTABLE while Cloudflare's preview check was pending (I did not re-read it after the check settled). Commit through `-F`, PR body through `--body-file`. **Suite on the exact staging tip `c676bbc`, with the served staging bytes confirmed equal to it first: 160 passed, 0 failed, 1 flaky, exit 0, 26.3 min (the log's own summary line).** The flaky test was `07-tenant-isolation:155`: its own `afterAll` `deleteUser` lost the connection (`read ECONNRESET`) and the retry passed, test infrastructure and nothing in this diff. **It orphaned `pw-iso-b-c35f6242` (F170's family), which I deleted after reading the spec's teardown (re-read: auth 404, 0 profiles); `pw-pending-99bf8b78` was left alone as an intended F64 survivor.**

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`, sha256 first 16 hex, piped straight into the hasher because `$(...)` strips trailing newlines), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `app.js` (`ad6bd6ed78d44a97`), `catalog.html` (`1d39ef6388b8528a`), `settings.html` (`5217db6154014dc8`), `analytics.html` (`ad36f46ed58cc892`, the same bytes the promo harness ran against on staging), `config.js` (`a1484dd7f798fd24`), `style.css`, `mylist`, `arrivals`, `admin` and `subscriptions` all **byte-identical to `origin/main`**. Markers on both hostnames: `const PromoBanner` x1, `promoBannerShown` x1, `promoBannerDismissed` x1 in `app.js`; `PromoBanner.mount` x1 in `catalog.html`; `id="promo-panel"` x1, `pb-again-btn` x5, `No link (message only)` x2 in `settings.html`; `id="an-root"` x1, `promo-card` x1, `e.user_id != null &&` x1, `Date.parse(e.created_at)` x1 in `analytics.html`; `config.js` production ref x1, staging ref x0. Negatives: `NavSettingsPlaceholder` x0 and `CatalogBanner` x0 in `app.js`. **One count run down, not waved through:** `new Date(e.created_at).getTime()` reads x1 in the served `analytics.html` where the previous `main` had x7; the one left is the new code's own explanatory comment (comments ship in the HTML), so 7 to 1 is itself the change landing.

**Read-only production look at 23:28Z (service role, counts only, no user ids; the numbers are a snapshot, not a rate).** (1) **The first production save from Settings is already in the database:** an `app_settings.promo_banner` row on `rjbookstop`, `updated_at` 2026-10-16T18:44:02Z, `enabled: true`, campaign id `sub-promo-20261016-144402`, link target `subscriptions`, a 74-character message and a 10-character label, with the legacy `tenants.branding.promo_banner` value still in place (never deleted, by design). The row does not say who saved it; I infer Rick, and **it corroborates only that Settings can save on production, not what else he exercised**. (2) **3 `visit` events since the 17:22:48Z merge** (so real traffic is on the new build, the newest a `catalog_view` at 23:09:49Z). (3) **0 `reserve` and 0 `cancel` events since the merge, so the write-smoke below has NOT been observed.** (4) **0 `promo_banner_shown` events ever, 0 dismissals**, about 4.7 hours after the banner went live, with a catalog view after it. The gate code (`catalog.html` `renderPromoBanner()`) explains zero without a defect: it returns for a customer who already has any subscription, while impersonating, and for a browser that closed that campaign. **I did not establish which one applied to the 23:09 viewer, so this is "nothing recorded yet", not "working" and not "broken"; the Analytics card on production will read empty until a customer with no subscriptions loads the catalog.**

**Write-smoke deliberately NOT run, and not yet reported by Rick.** `catalog.html` and `app.js` are on the reserve path, so one is warranted: the diff does not touch `Preorders` (`app.js` is purely additive, confined to `PromoBanner` and two `UsageEvents` methods), but that is reasoning, not an observation. **Rick's step: reserve one title on production, confirm the row lands with the right `tenant_id`, then cancel it.** **Rick's words after the merge, "PR migrated, working as expected", are his report; they do not say which pages or accounts he tried.** **NOT verified, stated plainly:** (1) production performance was never measured (the Lighthouse script refuses production by design; production's 90-day event window was about 3,055 events when measured, against staging's 21,619, so it was never as slow as staging was); the 79 / 92 figures in the entries below are STAGING, and the 92 also reflects the one-time staging data cleanup; (2) the Analytics card has never seen a real customer's event; (3) Chromium only, no WebKit or real phone; (4) no committed spec asserts any of it (the Playwright suite is local-only; the evidence for the feature is the harness).

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** The Settings editor and the card are features Rick asked for; the Analytics speed work advances **F141 (Pattern C), which already owns the Analytics layout shift**, and the one defect found in my own card (deleted accounts counted as a phantom customer) was fixed on staging before any promotion. **F177 remains the next free finding ID.** Observed, deliberately not filed (Rick: "No need to file over-count"): the page's older metrics also count a NULL-user event as one customer. Plan: `docs/promo-banner-settings-analytics.md` (now COMPLETE, § 8.7).
**✅ SUBSCRIBE PROMO BANNER: EDITABLE IN SETTINGS, TRACKED IN ANALYTICS, BUILT AND VERIFIED ON STAGING 2026-10-15 (code `b464471` / `7bd1a5d` / `daed27d` / `5b9bba0`, docs `3c54071`; ~~NOT promoted, production untouched~~ **PROMOTED TO PRODUCTION 2026-10-16, PR #176 (see the entry directly above)**).** Standalone feature, no sub-deploy; plan and full record `docs/promo-banner-settings-analytics.md` (§ 8). **Files: `app.js` +197 / -0 (purely additive), `catalog.html`, `settings.html`, `analytics.html`. No SQL, schema, RLS, Edge Function, `config.js`, nav or footer change** (the seven-page nav and footer hashes are identical). What it means in one breath: the catalog's closable "Subscribe to a series…" banner is now stored in `app_settings.promo_banner` and edited in **Settings > Branding > Subscribe banner** (On/Off, message up to 200 characters, link label, link target from a fixed list of four app pages, live preview, **Restore default text**, and **Show it again to customers who closed it**, which assigns a new campaign id behind a confirm); `tenants.branding.promo_banner` stays as a READ fallback and is never written or deleted, so nothing changes until someone saves; the catalog logs `promo_banner_shown` (once per customer per campaign per browser) and `promo_banner_dismissed`; and Analytics has a **Subscribe Banner** card for the live campaign (saw it, closed it with a rate, subscribed after seeing it, the last 10 closes by name and time). The two new event types are split out of `state.events` once at load, so no existing analytics metric counts an impression as activity.

**Gates.** Harness `promo-banner-settings-verify.mjs` (local-only): **86 / 86 against the unpushed tree AND against the deployed staging bytes** (served files equal to the committed ones on 5 of 5 consecutive samples first), teardown re-read clean (both tenants' rows restored exactly, 0 profiles, 0 events, 16 auth users 404). **Five negative controls, each seen RED on the gate it targets**, by a server that breaks the served response only (working tree untouched): `nofallback` (V1), `noshownguard` (V6, a reload logged a second impression), `nonewid` (V5), `innerhtml` (V8, the injected `onerror` actually ran), `nosplit` (V7, the Customer Engagement Score moved 90 to 88). Spec 09 unchanged (untouched since 2026-07-17) and green 5 / 5. Lighthouse on the authenticated catalog, before vs after: desktop 100 / CLS 0.011 in all three runs; mobile 86 before, 91 and 88 after (CLS 0.019 before, 0.016 and 0.018 after; FCP and LCP identical), i.e. no regression and the spread is the probe's TBT noise. Unit 333 / 333 (no import-script code). **Full suite, once post-push on the deployed bytes: 161 passed, 0 failed, 0 flaky, exit 0, 27.8 min (the log's own summary line), but it took two runs:** the first was 160 passed / 1 failed, spec 15 V4's fixtures getting **HTTP 504 Gateway Timeout from Supabase on three different endpoints** (never reached an assertion); spec 15 alone then passed 36 / 36 on the same bytes and the full suite passed clean. **That failure leaked two `pw-ordexp-*` users (F170's mechanism, already filed), deleted after classifying them by prefix and run window (re-read: auth 404, 0 profiles); nothing else of the suite's was touched.**

**Deviations from the plan, all in § 8.2 of it:** the shown key carries the user id; the shown guard is written before the event is logged (so a throwing `setItem` logs nothing); the analytics exclusion is one split at load rather than per metric (the pre-check found several metrics that count any event type, and two raw `state.events` reads outside `filteredEvents()`); the card follows the page's staff toggle; `fromLegacy()` maps all four app-page hrefs; the catalog read has a 4 s bound and Settings refuses to save over a row it could not read; one conditional "No link" option; and every `localStorage` access in the banner code is now try/catch (a throwing `getItem` used to abort the catalog's init).

**NOT verified, stated plainly.** (1) Chromium only; Rick has used the Settings panel on staging (the follow-up below came from it) but **has not yet looked at the Analytics card** (screenshots inspected by me at 1350 and 390 px). (2) ~~**A production save from Settings has never been run, and the Analytics card has only seen throwaway users' events.**~~ *(Superseded 2026-10-16: a production save exists, `rjbookstop`, 18:44:02Z; the card has still seen no real customer's event. See the entry at the top.)* (3) No committed spec asserts any of it (harness local-only). (4) Lighthouse covered the catalog only; Settings and Analytics were checked for horizontal scroll, not scored. (5) "Subscribed after seeing it" is an approximation (no "Learn more" click tracking, by decision D6) and counts per browser.

~~**Promotion (separate, needs Rick's explicit `/promote-prod`):**~~ *(Done 2026-10-16, PR #176: the `app.js` merge result WAS asserted equal to staging's copy and the write-smoke is still Rick's, see the entry at the top. The notes follow as written.)* no SQL; `app.js` carries `merge=ours`, so assert its merge RESULT equals staging's copy; a write-smoke is warranted (`catalog.html` and `app.js` are on the reserve path); production keeps showing the legacy branding value until someone saves from Settings there. **Finding-ID disposition, in words: no finding ID consumed (a feature build Rick asked for, not a defect; nothing was miscalculating or hidden). F177 remains the next free finding ID.** **Observed, not fixed, not filed:** `docs/page-header-banner.md`'s STATUS line still says its § 9-11 follow-ups are "NOT promoted", but PR #167 shipped them on 2026-10-02 (`banner-v3.webp` is on `origin/main`); a stale sentence, outside this session's scope.

**FOLLOW-UP, SAME DAY (Rick: "Cannot restore a closed message from the admin settings screen"): FIXED ON STAGING `47946d9` (`settings.html` only, +49 / -25), ~~NOT promoted~~ PROMOTED TO PRODUCTION 2026-10-16 with PR #176.** Record: plan § 8.4. **Root cause, read from the row his attempt left on staging** (`enabled:false` with a NEW-format campaign id and his own placeholder wording): he pressed "Show it again" while the banner was switched OFF. The old code accepted that, saved a new campaign and showed nothing, and the status line read "Live campaign started ..." for a banner nobody could see; "Restore default text" also did nothing visible when the wording was already the default. **A plan conflict I did not flag:** D1 (Rick's decision) said "Reset = two buttons", § 2.4 described the second as a tick-box applied on Save, and I built the tick-box. **My first reproduction passed because it only tried the banner ON, and my harness had the same blind spot.** Now: "Show it again to everyone" is a BUTTON (available with no edits, confirms, saves the controls as they stand; with the banner Off it says why and saves nothing); an Off banner reads "Switched off - customers see nothing", never a live campaign; "Restore default text" says so when there is nothing to restore. **Evidence:** harness 90 / 90 on the unpushed tree and 90 / 90 on the deployed bytes (served `settings.html` equal to the committed file on 4 consecutive samples), four new negative controls each seen RED on its own check (`nonewid`, `againneedsedit`, `silentrestore`, `livewhileoff`); two errors in my own tests were caught on the way (a patch that ate the backslashes in a regex, and a control stopped one section too early so it passed vacuously). **Rick then reported "This is working as expected" (2026-10-15, after follow-up 2 below was also on staging): his report, not an observation made here, and his words do not say which controls he used or on which account.** **Not verified:** no committed spec loads `settings.html` so the full suite was not rerun (nav and footer blocks unchanged). **The staging banner is currently OFF with his placeholder wording** (the harness snapshots and restores that row exactly; I did not change it): switch it On and Save to see it on staging. **Finding-ID disposition, in words: no finding ID consumed (a defect in a feature built the same day on staging only, fixed before any promotion, so it is recorded here and in the plan rather than filed); F177 remains the next free ID.**

**FOLLOW-UP 2, SAME DAY (Rick: "I would also like to have no link option and simply go with a message"): DONE ON STAGING `e2b73d5` + `99d98f9` (`settings.html` only), ~~NOT promoted~~ PROMOTED TO PRODUCTION 2026-10-16 with PR #176.** Record: plan § 8.5. "No link (message only)" is now an always-present last entry in "Link goes to" (before this, a message-only banner needed the label cleared, which nothing said, and a "No link" entry appeared only in one legacy case); choosing it greys out the link label (typed text stays in the box), stores no label, and a label left in the box neither marks a saved banner "changed" nor blocks Save when over 40 characters. `app.js`, `catalog.html` and `analytics.html` untouched (`''` already meant no link). **Evidence:** harness 100 / 100 across all 13 sections on the unpushed tree AND on the deployed bytes (served file equal to the committed one on 4 consecutive samples each time; Rick's staging row restored exactly), three new negative controls each seen RED (`nolinkoption`, `keeplabel`, `nogrey`), screenshot of the deployed render inspected. **Two errors of mine, caught:** I claimed the label "greys out" and it did not (no disabled style existed on that page); found by looking at the deployed screenshot, fixed in `99d98f9`, and the harness now measures the computed opacity and cursor; and a logic error in my own test crashed one normal run, which I first mis-attributed to a control's deliberate break (the log showed Save was disabled, not enabled). **Rick's one reply, "This is working as expected", covers both follow-ups (his report; it does not say which parts he exercised).** **Not verified:** Chromium only; no committed spec; production never run. **Finding-ID disposition, in words: no finding ID consumed (a small feature on top of a staging-only build); F177 remains the next free ID.**

**FOLLOW-UP 3, SAME DAY: "THE ANALYTICS PAGE SEEMS SLOW TO LOAD" (Rick: Lighthouse 35 mobile, 75 desktop). FIXED ON STAGING `8224ab0` (`analytics.html` only) + `30d144f` (a bug in my own card), ~~NOT promoted, production untouched~~ PROMOTED TO PRODUCTION 2026-10-16 with PR #176.** Record: plan § 8.6, and the F141 Pattern C note. **Reproduced first on the live staging page: mobile 39, desktop 67. After, two live runs: mobile 79 / 79, desktop 98 / 99** (CLS 0.29 / 0.85 to about 0.003; mobile now limited by LCP, 5.6 s, which is the data download). **Not the Subscribe banner card:** an interleaved A/B of the pre-feature page against the then-current one showed identical load time (the card's own cost was about +0.018 desktop CLS, now gone). **Three causes, each measured:** (1) the page read every `usage_events` row of 90 days one 1,000-row page at a time in series (23 requests with a CORS preflight each, about 14 s on staging), now six at a time (about 7.7 s); **staging's window is 21,619 events, 97% of them from DELETED test accounts, whereas production's is 3,055 with 10 from deleted accounts**, so production is much lighter and was never this slow; (2) about 40% of main-thread time was `new Date(e.created_at).getTime()` repeated per event and inside nested scans, now parsed once at load, plus an indexed cancel scan (`renderAll()` as one block 3,286 ms to 1,446 ms under 4x throttle); (3) the one-shot panel fill-in shift, fixed by keeping the panels laid out but unpainted until the first render (a technique different from the per-panel height reservations that made it WORSE and were reverted under F141). **The rendered text of every panel is identical before and after (6 of 6, including the cancel-timing note on real data), and the cancel index passed a 4,000-trial randomised equivalence test with 0 mismatches.** **A bug in my own card, found on the way and fixed `30d144f`:** deleted accounts' events (user_id NULL) were counted as one phantom customer; the card now ignores them, with a harness check and a control seen red (saw 3, closed 2, "Unknown"); harness 101 / 101. **Errors of mine, stated plainly:** a long-task proxy told me TBT had not moved while direct timing showed `renderAll()` had more than halved (I had told Rick the opposite and corrected it); my first deploy did not happen because another session pushed a catalog commit and the fast-forward was refused, which my own marker check caught (I rebased my one commit; a later "hash mismatch" was my check stripping a newline); and inline patch scripts mangled backslashes three more times (product edits now go through the Edit tool). **Not verified:** production (the Lighthouse script refuses it), a real phone, Rick's own rerun, and no committed spec asserts any of it (spec 18 loads the page for nav checks only; it passed 13 / 13 against the deployed bytes, and the promo harness, whose V7 and V9 exercise the Analytics page, passed 101 / 101 on the deployed bytes with the served file equal to the commit `ad36f46e`). **Rick's calls:** (1) **STAGING CLEANUP DONE 2026-10-16 (Rick: "proceed")**: `DELETE FROM usage_events WHERE user_id IS NULL` on staging only (URL guarded), after a dry run: **21,682 events deleted** (raysandjudys 21,564, demoshop 25, two leftover synthetic test tenants 47 + 46; dated 2026-07-15 onward), **real-account events untouched (687 before, 687 after)**, none left with a null user; the one-off script was removed. **Live Lighthouse after it, mobile: Analytics 92 (LCP 3.2 s, TBT 0 ms, CLS 0.002; was 39 originally, 79 after the first fix), Settings 100; desktop 100 on both.** **Same day, the other customer mobile pages on live staging (authenticated probe; My List with 30 reservations and Subscriptions with 20 subscriptions seeded): Catalog 93, My List 96, Subscriptions 98, This Week 97, so nothing measurable on staging is below 92.** It is a one-time clean: every Playwright suite run and Lighthouse probe deletes its users and leaves their events behind (`user_id` ON DELETE SET NULL), so staging will fill up again; nothing prevents that yet. (2) ~~promote the performance work to production on its own: **not asked for**~~ **promoted 2026-10-16 together with the banner as PR #176, after Rick's "Performance is much better. /promote-prod"; production's Lighthouse is unmeasured.** (3) the page's OTHER metrics (weekly and monthly active customers, cohorts) also count a NULL user as one customer: **Rick: "No need to file over-count" (2026-10-16), so it is deliberately NOT filed**; older than this work; one customer on production. **Finding-ID disposition, in words: no finding ID consumed (this advances F141, which already owns the Analytics layout shift, and fixes a defect in a feature built the same day on staging; the NULL-user counting in the older metrics is observed and not filed); F177 remains the next free ID.**
**✅ MAILERLITE (AND MAILERSEND) RETIRED END TO END 2026-10-15, CLOSED 2026-10-29 (Rick-run external steps; docs only on this side; no code, no schema, no deploy).** The app side was already done (webhook path 2026-08-30, `register-tenant` 2026-10-06); this closes the outside. (1) **DNS, `mrcyberrick.us` (GoDaddy zone):** the `litesrv._domainkey` CNAME, both `mailerlite-domain-verification=` apex TXTs, `include:_spf.mlsend.com` in two `dc-…._spfm` records, **and MailerLite's `book-stop` subdomain (an MX to `mail.litesrv.io` plus an SPF TXT, probably its custom return-path domain), which only a full zone export revealed**, are removed. **MailerSend is gone too:** Rick removed the domain from the MailerSend account and deleted its DNS (`email`, `inbound`, `mlsend2._domainkey`, `mta`, and `include:_spf.mailersend.net` from `dc-3cb1d11d42._spfm`). **Verified, not taken on report:** a final zone export (SOA serial 2026101512) read by eye, plus queries to both GoDaddy nameservers (`ns77`/`ns78`, serials equal): every one of those names is gone, no `mlsend`/`litesrv`/`mailersend` text anywhere in the SPF tree, a PrivateEmail sending address passes SPF (8 of 10 lookups), and the PrivateEmail MX, `mail.` CNAME, `default._domainkey`, DMARC `p=none` and the `pulllist.app` Resend records are unchanged. **The docs had attributed all three `dc-…._spfm` hashes to MailerSend; two chained MailerLite's SPF (corrected in `technical-reference.md` § 13 F99).** **Two lessons from this cleanup:** (a) a name-by-name DNS sweep only finds names you thought to query (mine missed `book-stop`); the zone export is the inventory, so export first and diff after. (b) **One GoDaddy edit dropped the leading `v=spf1 ` from `dc-3cb1d11d42._spfm`**, which makes the apex SPF a permanent error for every sender (the PrivateEmail mailbox included; DMARC is `p=none`, so nothing was rejected). It was live at the authoritative server for at most about 15 minutes (between the 15:32 and 15:47 UTC exports), caught by reading the next export against the nameserver, and fixed; resolvers may have cached it for up to an hour. When editing a managed SPF record, set the full value and check it still starts `v=spf1`. (2) **Secrets:** `MAILERLITE_WEBHOOK_SECRET` and `MAILERSEND_API_KEY` unset on both Supabase projects (Rick's report; the lists were not re-read; no code in `supabase/` reads either). Removing `MAILERSEND_API_KEY` also ended the optional MailerSend rollback (F99 M8). (3) **MailerLite account deleted** (Rick's report), subscriber list exported and decided first. (4) **End-to-end proof:** a production Forgot-password send delivered to the Inbox with SPF, DKIM (`pulllist.app` and `amazonses.com`) and DMARC all passing, nothing from either old provider in the headers. **Caveats:** the Inbox result is partly the sender being on Rick's own safe-sender list (F152 stays "monitor"); the paste carried a live reset link (ask for headers only). **✅ GATE CLOSED 2026-10-29 -- see the CLOSE-OUT paragraph at the end of this entry.** *(Was: "Still open, GATE SCHEDULED 2026-10-15 (Rick: "set a reminder in two weeks to tighten mrcyberrick.us"): the DMARC aggregate-report watch (two weeks, in progress, Rick) to confirm `mlsend.com` stops appearing, then the separate decision whether to tighten `mrcyberrick.us`.")* Reminders fired **Thu 2026-10-29, 8:00 AM ET** (earliest valid date: 14 days after the cleanup; weekday checked from the system): cloud routine `trig_01SwSakp3uft7RE7khDPgYbo` (one-shot, reminds only, takes no action) and Google Calendar event `ni7srpe773f1kguv42o9oo5c9s` (popup at 8:00, email an hour before). The reminder text lists the report read, the alignment check, the DNS and secrets recheck, and the halt-and-report rule. The decision (it is the sending domain for Rick's PrivateEmail mailbox; no other sender is known, and `default._domainkey` looks like the mailbox's own key, an inference). **SPF FLATTENED the same day (Rick: "flatten now"):** the stacked `dc-…._spfm` chain double-evaluated two of its records, so a sender matching nothing hit the 10-lookup limit (permanent error instead of softfail). The apex is now `v=spf1 include:spf.privateemail.com ~all`: one record, identical on `ns77` and `ns78` (serial 2026101513). Checked with my own simplified evaluator (not a full RFC 7208 implementation): a PrivateEmail sender passes at 2 lookups, an unauthorized sender gets softfail (no longer permerror), worst case 4 lookups against 8 before. The three `dc-…._spfm` helpers are now unreferenced and harmless; delete them after a week or two. Rollback value = the previous three-include apex string (`v=spf1 include:dc-3cb1d11d42._spfm.mrcyberrick.us include:dc-b48c5c7534._spfm.mrcyberrick.us include:dc-db9e4b7a04._spfm.mrcyberrick.us ~all`). **Outbound VERIFIED (Rick's test from the mailbox to Gmail, 2026-10-15 16:08 UTC; headers read):** `spf=pass` with `smtp.mailfrom=hello@mrcyberrick.us` (aligned; sending IP 63.250.43.97, `out-2uec-a97.jellyfish.systems`), `dkim=pass header.i=@mrcyberrick.us header.s=default` (aligned, so `default._domainkey` IS the mailbox's live signing key and must be kept), `dmarc=pass`. **Caveat:** Google may have evaluated a cached copy of the old apex (TTL up to 3600 s), so the message alone does not prove which SPF record it saw; separately, my evaluator passes that sending IP against the flat record, via `spf.jellyfish.systems` (`ip4:63.250.43.96/27`) at 4 lookups. (An earlier Gmail-to-mailbox test was inbound and proves only MX and delivery.) **For tightening: on this send path both SPF and DKIM align, so DMARC has two independent routes to pass.** Other PrivateEmail send paths (forwarders, other mailboxes) have not been seen; the DMARC reports will show them. **Finding-ID disposition, in words: no finding ID consumed (decommissioning of a vendor Rick chose to leave, not a defect); F176 was the next free ID when this was written (F179 as of 2026-10-29).** **CLOSE-OUT 2026-10-29 (the reminder fired; Rick: "ready to close this out").** Three checks made from the source, not from reports of what was done: (1) **DNS**, read from the public resolver and both GoDaddy nameservers: all seven MailerLite and MailerSend names (`litesrv._domainkey`, `book-stop` MX and TXT, `email`, `inbound`, `mta`, `mlsend2._domainkey`) absent; apex SPF still the flat `v=spf1 include:spf.privateemail.com ~all`; `default._domainkey`, MX, the `mail` CNAME and `_dmarc` (`p=none`) unchanged; `ns77` and `ns78` both still on serial 2026101513, so no zone edit since the flatten. (2) **Supabase secret NAMES on both projects**, read with the CLI and an explicit `--project-ref` (digests discarded): `MAILERLITE_WEBHOOK_SECRET` and `MAILERSEND_API_KEY` ABSENT; `RESEND_API_KEY`, `MAIL_FROM_EMAIL` and `MAIL_FROM_NAME` present. This is the first time the removal was READ rather than reported. (3) **DMARC aggregate reports**, saved by Rick into `scratchpad/DMRC REPORT/` (Google, Microsoft, Yahoo/AOL, Comcast) and parsed locally with a throwaway script (`python -I`, duplicate copies counted once): **`mrcyberrick.us` has ONE report in the whole 10-15..10-28 window (Google, 10-15): one message, Rick's own test mail from PrivateEmail's relay `63.250.43.97`, `dkim=pass` d=mrcyberrick.us s=default and `spf=pass`, both aligned, `dmarc` pass (which also confirms `default._domainkey` is the mailbox's live key). No MailerLite or MailerSend source and no unexplained sender.** The same mailbox received 19 distinct `pulllist.app` reports in that window, so the lack of other `mrcyberrick.us` reports reads as "no mail from that domain", not a delivery gap (assuming Rick saved every report that arrived). **`pulllist.app`: 70 messages, 0 from MailerLite or MailerSend, 0 without an aligned pass:** 42 Resend (DKIM d=`pulllist.app` and SPF via `send.pulllist.app`, both aligned) and 28 Brevo newsletter (DKIM d=`rjbookstop.pulllist.app` aligned; SPF fails alignment, as already documented, so DKIM is Brevo's only route). **Caught on the way:** the first parse counted 73 messages because three reports were saved twice (compressed and extracted); deduplicated by report ID it is 70. **Not established:** mail seen only by receivers that send no aggregate reports; that every arrived report was saved. **Verdict: MailerLite and MailerSend are retired in code, secrets, DNS, accounts and observed traffic.** **Tightening `mrcyberrick.us` is a SEPARATE decision and was NOT made here:** the evidence supports a conservative first step (`v=DMARC1; p=quarantine; sp=none; pct=25; rua=mailto:hello@mrcyberrick.us`, set by editing the existing `_dmarc` TXT in place with the full value, then a mailbox test and a read of the next reports), but the benefit is small because the domain sends almost nothing, so leaving `p=none` is also defensible. The three unreferenced `dc-…_spfm` helper rows are safe to delete at any time. The cloud routine `trig_01SwSakp3uft7RE7khDPgYbo` was one-shot and has fired. F152 unchanged (monitor). **UPDATE, later 2026-10-29: both of Rick's remaining items are DONE and verified on both nameservers.** (1) **DMARC tightened:** `_dmarc` is now `v=DMARC1; p=quarantine; sp=none; pct=25; rua=mailto:hello@mrcyberrick.us` (TTL 600), exactly one record, identical on `ns77` and `ns78`. Rick's mailbox test to Gmail (17:26 UTC) read `dmarc=pass (p=QUARANTINE sp=NONE dis=NONE)`, `spf=pass` aligned (relay `63.250.43.113`) and `dkim=pass` d=mrcyberrick.us s=default; that SPF pass was evaluated against the flat record, which had been live two weeks, so it closes the 10-15 cache caveat. Rollback = `v=DMARC1; p=none; rua=mailto:hello@mrcyberrick.us`. **Only 25% of mail that fails both mechanisms is quarantined, and nothing has yet exercised the policy against a spoof.** (2) **The three `dc-…_spfm` helper rows are deleted** (gone on both nameservers, serial 2026102902); the apex SPF, `default._domainkey`, `_dmarc`, the `pulllist.app._report._dmarc` authorization record, the MX records and the `mail` CNAME are unchanged, and the six old MailerLite and MailerSend names are still absent. **Optional next step: read the next reports and raise `pct` (25, then 50, then 100); no reminder is set unless Rick asks for one.**
**Next scheduled work: soak F165 S2 through Rick's next two real weekly `check-dates.js` runs (no hard
date; the first records first sightings and can raise nothing, the second is the first that can list a
candidate), then V5 with Rick, then decide S3.** Plan: `docs/f165-withdrawal-detection-redesign.md` § 4, § 8. **RUN 1 OF 2 DONE 2026-10-09 (production, dry run then the real apply, counted as one observation): 29 first sightings recorded, 0 candidates, as designed. The next real run, on a LATER date (next Friday, 2026-10-16), is the first that can list a candidate.**
*(This paragraph previously read: "Next scheduled work: F165 S2, a weekly report-only withdrawal-candidate
section in `check-dates.js` (no hard date; it needs two weekly runs to soak before it can raise anything)."
True until S2 landed.)*
**📰 WEEKLY NEWSLETTER (F135 + the multi-tenant direction), 2026-10-13: plan `docs/weekly-newsletter-architecture.md` (read its § 0 first).** The newsletter has been built by `weekly-pull-feed`'s own Tuesday workflow, from the database, since 2026-10-01, and the first unattended cron (10-06) was green and sent (campaign 35 confirmed SENT). **The F135 records had never reached `staging`** (they sat on a local-only branch, `claude/newsletter-feed-decoupling-akur2e`), so this file said "deferred" for twelve days; **W0 (2026-10-13) copied them over and corrected the F135 row.** **F135 is at S3 done, S4 CODE DONE (2026-10-13, scripts repo `fc044f9`: `import.js` / `import-staging.js` publish nothing and the scripts-repo `build-pull-feed.js` is deleted; `import.js` itself not yet dry-run, its first real run is the next production shipment import), S5 OPEN.** The old path had still published on 2026-10-10 (`faf6feaf`). **✅ F135 RESOLVED 2026-10-21: the Tue 2026-10-20 cron (run `39516136199`, `schedule`) was read from its log: ONE `github-actions[bot]` commit `17eaf1f2` for 2026-10-19..25, `55/55 served`, `Campaign 38 confirmed SENT`; the Mon 10-19 preflight was green and nothing was published by the Fri 10-16 import. W1 DONE. Rick-only hygiene DONE 2026-10-21: the `GITHUB_TOKEN_PULL_FEED` line is gone from the scripts `.env` (checked: 0 matches); all three fine-grained PATs (`pulllist-pull-feed`, `Weekly-Feed-Consolidation` (already expired), `weekly-pull-feed-script`) deleted on GitHub and Brevo draft campaign 34 deleted (Rick's report; before deleting, the `weekly-pull-feed` repo was checked to hold no PAT secret and no `.env` under `BookStop` held a GitHub token).** *(Was: "F135 closes only when the Tue 2026-10-20 cron ... is read from its log".)* **A read-only Monday preflight ("Newsletter Preflight", Mon 13:00Z, `weekly-pull-feed` `c0a423c`) is live**: red (empty week) and green (loaded week) both observed on the runner 2026-10-13 evening ET; its first scheduled fire is Mon 2026-10-19. **Tue 10-13's own send (run `38488388486`, +3h08m late) was read: 119 titles, `52/52 served`, `Campaign 37 confirmed SENT`.** Cron start delay is now seen at +3h08m and +3h20m; the cron stays at 21:00Z (Rick, DST decision). **The newsletter builder exists ONLY in `weekly-pull-feed/scripts/build-pull-feed.js`; edit it there.** W2-W5 (tenant profile, matrix, database settings, `feed.json`) wait for a real second tenant (F131, F169).
**📰 ON-SALE DATE ON THE NEWSLETTER: BUILT AND LIVE ON `weekly-pull-feed` `main` 2026-10-21 (`800f460d`, wording changed the same day in `a74692a8`, date line made readable 2026-10-22 in `d5a96816`; plan `docs/newsletter-arrival-date.md` § 6; no finding ID, a feature Rick asked for); ~~its first real send is the Tue 2026-10-27 cron (E9 open)~~ **✅ COMPLETE 2026-10-28 (E9, plan § 6.8): the Tue 10-27 cron (run `40607464282`) sent campaign 39 (`confirmed SENT`, 144 titles, `29e7520c`); the delivered email's source (Rick's paste) reads subject `This Week's Comic Previews - in store Wednesday, October 28`, the date line at 12px `#9a9390`, no "on sale", dkim/spf/dmarc pass; `rss.xml` and the news-page worker carry 144 items at `Wed, 28 Oct 2026 16:00:00 GMT`. Not verified: a rendered client view, the news page in a browser, Flipboard.** The web page and email say **"In store Wednesday, ..."** under "This Week's Releases" (Rick, 2026-10-21: no "on sale" anywhere a customer sees; it first read "On sale / in store ...", plan § 6.6), the preheader and email subject use the same date (stamp `pull-feed-onsale`, an HTML comment, name kept; a missing stamp keeps today's subject), and each RSS item is dated the on-sale day at noon Eastern so every card on `rjbookstop.com/news` reads it. Tests 49 to 78 (guards now fail if "on sale" reaches the page, email or RSS, or if the date line drops below 4.5:1 contrast or 12px); seen red first, three injected breakages each red; a scratch-branch publish was byte-identical to the local build; the read-only Newsletter Preflight passed on the runner at both commits (runs `39607704459`, `39610235213` at `a74692a8`). **Not verified: the delivered email, Flipboard's view of a future-dated item, or any real send with this code. The send script was driven against a Brevo stub, not a real draft.** ~~**One call is open for Rick (plan § 6.3): the new date line is built "same styling as the count line", about 2.2:1 contrast and hard to read; a legible variant (12px `#9a9390`, about 5.3:1) is a two-spot edit, best landed before Mon 2026-10-26.**~~ **FIXED 2026-10-22 (Rick: "Fix it!"; `d5a96816`, plan § 6.7): the date line is 12px `#9a9390`, 5.27:1, measured as computed style in a real browser at 1350 and 390 px; the count line and section label are unchanged. Not verified: a real mail client (Outlook, Gmail dark mode).** The email has no `<title>`, so the subject prefix stays "This Week's Comic Previews" (the plan's "Weekly Previews" example was wrong). **Another session shares `weekly-pull-feed`'s `main` (the Facebook post, FB1); it touches none of these files.**
**✅ PROMOTED TO PRODUCTION 2026-10-11 -- F174, Mark Ordered finds its row in every month (PR #174, merge `1ba4cb3`, merged 23:14:45Z; parents `093e36e` main + `5f86da9` staging tip; staging code `8609fd8`, docs `5f86da9`).** Rick's `/promote-prod`, merged by him. **`admin.html` is the only code file (+21/-9); the PR is 5 files and the other 4 are docs; no SQL, schema, RLS, Edge Function, `app.js`, other page or `config.js` change.** What it means in one breath: `openMarkOrderedModal()` used to find its row with `distributorRows()` (the SELECTED month only) while By Distributor's search spans every month, so a row found by search from any other month had a live Mark Ordered button that silently did nothing; it now looks the listing up across all months (a catalog id belongs to one month, so the month-selector path is unchanged) and shows an error toast instead of returning silently when the page's data does not hold it.

**Gates.** Step 0: every `docs/sql` file `prod=APPLIED` or `N/A`. The merge RESULT was asserted per file: `admin.html` == staging's copy and the only code difference from main (and identical to the bytes the suite ran against, `8609fd8`); `app.js` and every other page identical on both branches (so the `merge=ours` driver had nothing to discard); `config.js` restored == `origin/main`. Branch tree: `supabase/migrations/` still 2 files, `config.js` prod ref x1 and staging ref x0, parents exactly main and the staging tip. PR file list re-read **on GitHub itself**: 5 files, no `config.js` or `supabase/`, MERGEABLE/CLEAN, Cloudflare Pages passed. **The hard gate was met in part: Rick invoked `/promote-prod` while the suite was still at 140 of 161, so I waited for it to finish (161 passed, 0 failed, 0 flaky, 25.1 min, exit 0, read from its own summary line) before cutting the branch; his own manual check on staging was NOT reported, I opened the PR anyway and said so in the PR body and in my message, and he merged.** Commit through `-F`, PR body through `--body-file`.

**Verified post-deploy, and how.** Found on the first poll (three consecutive samples). Against the bytes production actually serves (`curl -L`, sha256 first 16 hex), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `admin.html` (`6a409be7cd24540b`), `app.js`, `config.js`, `catalog`, `mylist`, `arrivals`, `subscriptions`, `settings`, `analytics` and `style.css` all **byte-identical to `origin/main`**, and the served `admin.html` hash equals the one the full suite and the F174 harness ran against, so production runs exactly the tested bytes. Markers: `F174: this used to look` x1 and `loaded data any more` x1; `const viewRows = distributorRows();` reads x1 where it was x2 (the one left is the print report, which follows the selected month on purpose, and the `openMarkOrderedModal` copy is gone); `mrSuggest` x2 (F173, preserved); `config.js` production ref x1, staging ref x0. **Staging evidence that earned it:** the new harness `f174-markordered-verify.mjs` was **RED on the unfixed bytes** (the search-path click opened nothing; the month-selector control passed) and **12/12 on the fixed bytes**, run only after the served hash matched the committed one on 5 of 5 consecutive samples (an earlier single poll found the marker and then served old bytes: edge propagation lag); the F173 harness still 50/50 with its Mark Ordered observation now "dialog OPENED"; full suite 161 passed.

**Write-smoke deliberately NOT run, and why:** the diff changes how Mark Ordered finds its row and never touches `Preorders` or the reserve path; the `order_submissions` insert itself is unchanged code, and the harness's A4/A5 read the ledger row it writes on staging. ~~**A click of Mark Ordered on a search result on production has NOT been reported by Rick.**~~ **Rick then replied "Confirmed" (2026-10-11) after being asked to click Mark Ordered on a search result on production and cancel the dialog; I record that as HIS report of the F174 check, not something I observed.** His one word did not say which title; Rick then said the title was DC CONNECT. A read-only look at production the same day found DC CONNECT listings holding reservations in FIVE months (#75 in 2026-06, #76 in 2026-07, #77 in 2026-08, #78 in 2026-09, #79 in 2026-10) against a selector default of 2026-10, and the old code already worked for a row in the selected month, so a click exercises the fix whenever the SELECTED month differs from the row's month (**my first reading here, that only issues #75 to #78 could discriminate, assumed he had left the drop-down on 2026-10 and was incomplete; see his clarification below**). Nor does it say which account, and I read no usage event or ledger row. **He then reported (2026-10-11): "works on multiple catalog months - changed drop-down between three different months and all allowed the dialog to open."** That confirms the Mark Ordered dialog still opens from the month selector across three months (so the lookup change did not break the path that always worked). **He then clarified (2026-10-11): the row was "DC CONNECT #79 BUNDLES OF 25 (PAID) (NET)", a 2026-10 listing, with text in the search box and the drop-down set to June, July and August in turn, and the dialog opened each time.** **That IS the discriminating case:** before the fix the lookup searched the SELECTED month (June, July, August) and would have found nothing, so the click would have done nothing. **This is Rick's report of a real production click, the first human confirmation of the F174 fix on production.** His words do not say which account. He was asked to cancel the dialog, and a read-only look afterwards (during the F173 production test) found NO order-record row for either DC CONNECT #79 code, so he cancelled rather than saved. **NOT verified, stated plainly:** (1) beyond Rick's one-word "Confirmed" the fix has not been observed on production; (2) the no-match toast was forced by the harness (a button pointed at an id the page does not hold), not run red against the old code, because normal use cannot reach that branch; (3) no wider sweep for another control that resolves a row through `distributorRows()` while a search is active; (4) Chromium only.

**Finding-ID disposition, in words: closes F174** (a genuine defect: a visible button silently did nothing, which is wrong behaviour, not merely different behaviour), now **RESOLVED on BOTH environments**; no new ID consumed. **F175 remains the next free finding ID.**

**✅ PROMOTED TO PRODUCTION 2026-10-11 -- F173, the "Move reservations…" control and SOP Run D (PR #173, merge `093e36e`, merged 22:12Z; parents `402d5bc` main + `b6ed850` staging tip; staging code `06a3fe6` the control and `2ca2c58` the UPC suggestion, docs `3620d0b`, `3b5783e`, `7748c29`, `b6ed850`).** Rick's explicit `/promote-prod` (his second invocation, with "update SOP"; the first was stopped at the hard gate because the suite had not finished and he had not yet checked staging). **`admin.html` is the only code file (+379); the PR is 8 files and the other 7 are docs; no `app.js`, other page, `config.js`, `supabase/`, schema, RLS or Edge Function change.** What it means in one breath: Ordering → By Distributor has a **Move reservations…** button and dialog that moves a listing's open reservations to another listing (any catalog month, same distributor) through `admin_move_reservations()` (`technical-reference.md` § 6.11), optionally carrying the order record across and suggesting the replacement by same UPC in a different month; `docs/import-sop.md` Run D now makes it the normal route for a Lunar recode, with the old patterns and the SQL kept as fallbacks.

**Gates.** Step 0: every `docs/sql` file `prod=APPLIED` or `N/A`; the F173 SQL went to production FIRST (2026-10-11), **inferred from Rick's verdict paste, which named no project, and confirmed by an anonymous probe: the function exists and anon is refused (42501, HTTP 401), re-probed after the merge with the same result.** The merge RESULT was asserted per file: `admin.html` == staging's copy and is the only difference from main; `app.js`, `mylist`, `arrivals`, `catalog`, `subscriptions`, `settings`, `analytics`, `index`, `forgot-password`, `style.css` and `_headers` identical on both branches (so the `merge=ours` driver had nothing to discard); `config.js` restored == `origin/main`. Branch tree: `supabase/migrations/` still 2 files, `config.js` prod ref x1 and staging ref x0, parents exactly main and the staging tip. PR file list re-read **on GitHub itself**: 8 files, no `config.js` or `supabase/`, MERGEABLE/CLEAN, Cloudflare Pages passed. Commit through `-F`, PR body through `--body-file`.

**Verified post-deploy, and how.** Found on the first poll. Against the bytes production actually serves (`curl -L`, sha256 first 16 hex), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `admin.html` (`399595bec24d0d60`), `app.js` (`c9d5f6b149fd8f46`), `config.js`, `catalog`, `mylist`, `arrivals`, `subscriptions`, `settings`, `analytics` and `style.css` all **byte-identical to `origin/main`**; and the served `admin.html` hash equals the one committed at `2ca2c58` and served by staging when the harness and suite ran, so **production runs exactly the tested bytes**. Markers in the served `admin.html` on both hostnames: `admin_move_reservations` x3, `mrSuggest` x2, `move-res-overlay` x3, `move-res-btn` x2, the `Same ${label}` suggestion heading x1; `config.js` production ref x1, staging ref x0. **Staging evidence that earned it:** local harness `f173-move-verify.mjs` 50/50 on the deployed bytes with a real throwaway admin JWT; full suite 160 passed + 1 flaky (a DNS error in `17-admin-modes` V3, unrelated), 25.1 min; Rick's manual check against a seeded fixture, reported "done", after which the database showed three moves with the order record balanced every time.

**Write-smoke deliberately NOT run, and why:** the diff never touches `Preorders` or the reserve path, so a reserve/cancel smoke would not exercise it. ~~The check that would is a reversible move-and-back on a production reservation of Rick's choosing, with the order-record box left unticked, and it has NOT been reported.~~ **That check was RUN on 2026-10-11 (Rick walked a seven-step script and replied "done"), and I read the result back from the production database:** the Book Stop account's own unfulfilled, unjudged reservation (1 copy of DC CONNECT #79 BUNDLES OF 25 (PAID) (NET), `1026DC0241`, 2026-10, no order-record rows, no notes) was moved to DC CONNECT #78 BUNDLES OF 25 (PAID) (NET) (`0926DC0262`, 2026-09) and back; afterwards the same reservation (id `db7981c0`) is on `1026DC0241` again, **everything except `notes` identical to a baseline saved beforehand** (quantity 1, unfulfilled, no arrival verdict, not admin-cleared), `notes` holding **exactly two audit lines** (there and back), **no order-record row created for any of the three codes**, and the same account's reservation on the FREE bundle (`1026DC0240`, the same UPC in the same month, the intended "already reserved" target) **untouched**. **So the function's grants and body work for a real admin session on production, and the move and the move back both landed.** **NOT verified, stated plainly:** (1) ~~the control has never run on production~~ **Rick's words do not say what each dialog screen read** (the empty UPC suggestion, the red "already has a reservation" block with Move greyed out, the toast text); the database shows the move, the move back, and that the FREE listing was not written to, and nothing about the screens; (2) a phone layout, WebKit, a PRH title, the ISBN suggestion path, two admins moving at once, and a real recode by a real store admin; (3) the SOP's Run D describes what the code does and has not been used for a real recode; (4) the "negative controls" were before/after flips, not red runs against deliberately broken code.

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** The earlier behaviour (no screen could move a reservation) was a gap Rick wanted closed, not a miscalculation, and F173 already owns the work. **F173 stays OPEN for fix direction (a), the weekly recheck correcting and reporting recode-shaped pairs; F174 remains the next free finding ID.** Observed, not fixed, and **FILED as F174 the same day (Rick: "file bug")**: Mark Ordered does nothing on a row found by the cross-month search (SOP Run D says to use the month selector).

**✅ F173 MOVE-RESERVATIONS CONTROL BUILT AND VERIFIED ON STAGING 2026-10-11 (Rick: "lets build it"); ~~the CLIENT is NOT promoted as of this entry~~ PROMOTED TO PRODUCTION the same day, PR #173 (see the entry directly above); the SQL IS applied on production.** Staging code `06a3fe6` (the control) and `2ca2c58` (the UPC suggestion); SQL `docs/sql/2026-10-11-f173-admin-move-reservations.sql`; plan and evidence `docs/f173-move-reservations.md`. **What it is:** `admin_move_reservations(from, to, move_order)` (admin-only, tenant derived inside, one transaction; `technical-reference.md` § 6.11) and a **Move reservations…** button and dialog on Ordering → By Distributor. It moves a listing's OPEN reservations to another listing in any catalog month (same distributor), clears the old arrival verdicts, writes an audit line to `preorders.notes`, and optionally carries the order record across (-N / +N adjustments, unticked by default). **No date field:** the weekly recheck corrects the target's dates once it holds a reservation (Rick's decision; PRH catalogs older than about 3 months are not rechecked, accepted). The dialog **suggests** the likely replacement by same UPC (or ISBN) in a DIFFERENT month. **UPC is a suggestion, not the key:** measured read-only on production, 12 Lunar UPCs sit under two codes; six are the same title in different months (recode-shaped; only Hyde Street CVR A is confirmed), six are different products in the same month (a $0 FREE and a $6.25 PAID DC CONNECT bundle, a $3,431.90 pallet and a $42.50 bundle of 5), and 27% of Lunar rows carry an ISBN instead of a UPC. **Evidence:** local harness `f173-move-verify.mjs` **50/50** on the deployed staging bytes with a real throwaway admin JWT (every refusal, atomicity, the order carry-over, the dialog, the UPC suggestion; teardown re-read 0); **full suite 160 passed, 1 flaky, 0 failed, 25.1 min, exit 0** (the flaky one an `ERR_NAME_NOT_RESOLVED` DNS error in `17-admin-modes` V3, passed on retry, unrelated); **Rick's manual check on staging against a seeded demo fixture (`f173-manual-seed.mjs`), reported "done" with no problems**, after which the database showed three moves (old to new, back, new again) with the order record balanced every time and the audit note accumulating. His words do not say what each screen read. Fixture torn down, re-read 0. **Production SQL: applied 2026-10-11 by Rick, INFERRED from a repeated verdict paste that named no project and confirmed by an anonymous probe (the function exists, anon refused 42501); its admin path on production was untested when this was written and was run once on 2026-10-11 (see the F173 PROMOTED entry).** **Not verified:** a phone layout, WebKit, a PRH title, the ISBN suggestion path, two admins at once, a real recode by a real store admin, and the control on production. **The "negative controls" are before/after flips, not red runs against deliberately broken code.** **Observed, not fixed, FILED as F174 on 2026-10-11 (this read "not filed (Rick's call)" until he said "file bug"): Mark Ordered does nothing on a row found by the cross-month search** (SOP Run D now says to use the month selector). **Finding-ID disposition, in words: no new finding ID consumed (this advances F173, which already owns the work and stays open until promotion and for fix direction (a), the recheck). F174 remains the next free finding ID.**
**✅ PROMOTED TO PRODUCTION 2026-10-09 -- catalog search + Filters toggle row and "Top picks for you" rail, desktop only, including the remembered open/close (PR #172, merge `402d5bc`, parents `3fadc00` main + `3ed5b0f` staging tip; staging code `95022b2`, `1f6fae1`, `9b59773`, `fcf9500`, `3781c4b`, `f15ba8b`, `aab315d`, `504c07d`, `3d77722`; plan and evidence `docs/catalog-top-picks-redesign.md` §§ 9-12).** Rick's explicit `/promote-prod` ("1) approved 2) Promote"), merged by him 2026-10-09 23:22Z. **`app.js`, `catalog.html` and `style.css` are the only code files (the PR is 13 files, the other 10 are docs); no SQL, `config.js`, Edge Function, RLS or other page.** What it means in one breath: on a desktop (>= 641px) the catalog has the Filters toggle beside the search box with the panel collapsed, a "Top picks for you" rail above the grid that alternates the customer's reservation-based picks with the store's most popular, and the order-deadline message centred over the banner at >= 1101px; the rail collapses while a search or any non-default filter is active, leaving only "Show top picks", and a hand open/close is remembered per user for those two situations (`localStorage` key `pulllist_picks_open_<userId>`); unpinning a filter resets the Filters badge at once; and "Recommended For You" now obeys the tenant's visibility settings. **A phone keeps the previous layout and has no rail** (proven equal to the pre-redesign build element by element).

**Gates.** Step 0: all 29 `docs/sql` files read `prod=APPLIED` or `N/A`, and the change adds no SQL. The merge RESULT was asserted per file: `app.js` (which carries `merge=ours`), `catalog.html` and `style.css` == staging's copy, so the driver discarded nothing (only staging had changed them since the last promotion); `mylist`, `arrivals`, `admin`, `subscriptions`, `settings`, `analytics`, `index`, `forgot-password` and `_headers` identical on both branches; `config.js` restored == `origin/main`. Branch tree: `supabase/migrations/` still 2 files, `config.js` prod ref x1 and staging ref x0, parents exactly main and the staging tip. PR file list re-read **on GitHub itself**: 13 files, no `config.js`, nothing under `supabase/`, `MERGEABLE`/`CLEAN`, Cloudflare Pages check passed. Commit and PR body went through files (`-F` / `--body-file`), not PowerShell `-m`. Two doc-only commits from another session (`14e12ad`, `d405ea1`, the import SOP) were on local `staging` and rode into the push and the PR.

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`, sha256 first 16 hex), found on the first poll, on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `app.js` (`c9d5f6b149fd8f46`), `catalog.html` (`0f672889babaf254`), `style.css` (`736d99df6d28af9a`), `config.js`, `mylist`, `arrivals`, `admin`, `subscriptions`, `settings`, `analytics` and `forgot-password` all **byte-identical to `origin/main`**. The served `catalog.html` hash is the one staging served when the final harness and suite ran, so production runs exactly the tested bytes. Markers on both hostnames: `pulllist_picks_open_` x1, `savePicksPref` x2, `top-picks-collapse` x3, `deadline-hero` x4 in `catalog.html`; `getTopPicks` x1 in `app.js`; `config.js` production ref x1, staging ref x0. **`_headers` reads "differs" and is NOT drift:** it is not a served file (a request returns 200 `text/html`, a fallback page that differs per host), and this PR does not touch it; a future served-bytes check should skip it. **Staging evidence that earned it:** full Playwright suite 161 passed (25.5 min, exit 0) on the final bytes; the whole local harness 50 of 51 on the deployed bytes (the one PAR4 failure was run down to a `nav-logo` font-swap shift that the old build also shows; eight reruns pass); every new assertion seen red against a deliberate break first.

~~**Write-smoke: NOT established, stated plainly.**~~ **Write-smoke CLOSED GREEN 2026-10-09 (Rick: "smoke closed, reserve and then cancel one title from a rail card on production = Green"), recorded as HIS report, not something I observed.** His words establish that the rail-card route into `toggleReserve()` reserved and cancelled on production; they do not say which account or title, and I read no row or usage event, so the `tenant_id` the row carried is not independently checked. *(The paragraph read as follows until he reported it:)* `catalog.html` and `app.js` are on the reserve path and reserving from a rail card's modal is a new route into `toggleReserve()`, so one is warranted. Rick wrote "Smoke green" **before** the PR was merged (production still served the old build then, checked by hand), so it cannot have been a production check of this build; after the merge he reported only "PR merged on Prod". ~~**A reserve-then-cancel from a rail card on production has not been reported.**~~ **NOT verified, also:** (1) the rail on production data or with a customer holding a large signal (the Lighthouse probe is staging-only); (2) Chromium only, no WebKit or real phone; (3) layout shift and Lighthouse for a remembered-open rail under a pinned filter, and the storage-throws path (private windows); (4) nothing in git asserts any of it (the harness and specs are gitignored); (5) Rick is not recorded as having seen the remembered behaviour on staging.

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** The pre-existing defect it found on the way (Recommended For You skipped the tenant's visibility settings) was fixed without an ID at Rick's call, and the unpin-badge report was fixed in the same session with nothing left open. ~~**F172 remains the next free finding ID.**~~ *(True when written. A separate session then filed F172 for the Lunar shipment promo filter, commit `42edfa8`, so **F173 is now next free**; this promotion consumed none.)*

**✅ CATALOG TOP PICKS REDESIGN BUILT ON STAGING 2026-10-09 -- search row + collapsed filter panel, a "Top picks for you" rail, and a fix to "Recommended For You"; ~~STAGING ONLY, NOT PROMOTED~~ **PROMOTED TO PRODUCTION the same day, PR #172 (see the entry directly above)** (staging `95022b2`, `1f6fae1`, `9b59773`, `fcf9500`, then Rick's same-day round two `3781c4b`; plan and full evidence `docs/catalog-top-picks-redesign.md` § 9 and § 10; a standalone feature, no sub-deploy).**
**ROUND TWO, SAME DAY (Rick: "Restore previous mobile view. This change is for desktop view only. Top Picks should [be] based on reservations and most popular reservations for the store. Move Reserve by message centered over banner."):** (a) **the whole redesign is now DESKTOP ONLY (>= 641px)**: the old phone layout is the base CSS and the new look sits inside `@media (min-width: 641px)`; a phone has the labelled "Filters" pill, a panel that is closed until tapped and not remembered, and **no rail (hidden, and never fetched)**; proven EQUAL to the pre-redesign build (`6ef128d`) element by element at 393 and 320 px in three states, and equal in layout shift, shift by shift (0.0185); (b) the rail **alternates** the customer's reservation-based picks with the store's most popular, personal first (1:1 is my choice of ratio), caption "Based on your reservations and the store's most popular reservations"; (c) the "Reserve by" message is a second element **centred over the banner at >= 1101px** (out of flow, so it shifts nothing), and the original row under the header is untouched for phones and widths up to 1100px. **Round two on the final bytes: harness 37/37, 18 new negative controls all red, Lighthouse mobile 93 and 93 (CLS 0.018, the original baseline) and desktop 100 and 100 (CLS 0.011), full suite 161 passed (24.9 min).** **ROUND THREE, SAME DAY (Rick: "... I would like it to hide or collapse when search or filter is active. I am leaning to collapse since you can pin a filter." then "TOP PICKS FOR YOU title is still visiable when collapsed"; `f15ba8b`, `aab315d`):** the rail **collapses while a search is typed or any non-default filter is active** (a pinned one included, so it loads collapsed; "See more" collapses it too), and a collapsed rail shows **only a quiet "Show top picks" control**, not the title, caption or "See more". The rule acts on transitions, so a rail opened by hand stays open until the next one. Harness 44/44, 10 new negative controls all red, full suite on the final bytes **161 passed (25.1 min), no flaky** (the interim build's suite had one flaky test, a Supabase 502 in an admin fixture's teardown, unrelated; the orphaned `pw-admin-` user it left was deleted). ~~**Observed, not fixed, not filed:** unpinning leaves the Filters button's accent border and "1" badge on although the controls are back to defaults (pre-existing, every width; fixing it would change the phone view).~~ **FIXED at Rick's report the same day (`504c07d`, one `syncFilterBadge()` call in the unpin path, at every width; new checks UN1/UN2 red before and green after, harness 46/46; the phone's LAYOUT is still equal to the pre-redesign build). No finding ID consumed.** Record: plan § 11. **ROUND FOUR, SAME DAY (Rick: "1) approved 2) Promote"; item 1 was my question whether a hand open/close should be remembered, his answer "Yes, remember it (build it first)"):** the rail now **remembers a hand open/close per situation**, so a pinned filter no longer costs a click on "Show top picks" every visit. Two situations are remembered separately, **a search or filter on** and **neither**, in `localStorage` key `pulllist_picks_open_<userId>` as `{active, inactive}`; nothing remembered keeps the automatic rule; applied when the situation changes (including first paint); **desktop only** (a phone neither reads nor writes it); every storage access wrapped. `catalog.html` only (`3d77722`, +31/-3). RC4's expectation changed with it (the choice now survives to the next transition), and "See more" follows the remembered *active* choice. **Evidence:** harness MEM1-MEM5 green; five negative controls, each red on the check it should (not saved, not applied, one slot for both situations, not per user, written on a phone); whole harness on the deployed bytes **50 of 51, the one failure PAR4** (phone layout shift old 0.0185 vs new 0.0206, from `nav-logo` font-swap shifts; four deployed and four local reruns all pass, and the OLD build shows the same `nav-logo` shift in one local run, so it is probe noise, not this change, though the larger two-shift version was seen once and not reproduced); **full suite 161 passed (25.5 min), exit 0**. **Not verified:** Rick has not seen it on staging; layout shift and Lighthouse were not re-measured for a remembered-open rail under a pinned filter; the storage-throws path was not exercised. Record: plan § 12. No finding ID consumed (a feature build).
The paragraph below describes the first build; where it says "every width", "icon-only on phones" or "Popular with other customers", § 10 supersedes it. Files: `app.js`, `catalog.html`, `style.css` only; no SQL, `config.js`, Edge Function or other page. In one breath: (1) the Filters toggle now sits beside the search box and the panel is **collapsed by default** and remembered per user (D1; ~~at every width, icon-only on phones~~ **desktop only after round two**); (2) a horizontal Top picks rail above the grid, ranked by `Recommendations`, one standard cover per series, nothing already reserved, nothing the store hides, no reason chips and no Reserve button (a card opens the modal); (3) **§ 6 fixed without a finding ID (Rick: "Fix without an ID")**: `getCatalogIds()` returned rows without `publisher`/`foc_date`/`order_requirement`/`price_usd`, so with "Recommended For You" chosen the tenant's hidden publishers, past-FOC, ratio and zero-price rules were silently skipped; reproduced on the old bytes (4 of 5 cards from a hidden publisher) and green on the new. **No hero (D2) and no nav change:** the plan's `margin: 0 auto` was **measured to be a no-op** (the links were already centred between logo and user block, equal gaps at 1350/1100/900/700 px; they sit 65 px left of the PAGE's centre because the user block is wider than the logo), so Rick chose "Skip".

**Gates, on the deployed bytes.** Harness `catalogs/scripts/playwright/catalog-top-picks-verify.mjs` (local-only) **28/28**; seven-page nav and footer hashes identical; `buildComicCard`'s default output byte-identical to before; the three D1-affected specs (10, 20, 24) updated through one `openFilters()` helper and shown necessary (spec 20 without it fails on "element is not visible"); **21 negative controls, every one seen red** (three first failed to go red for flaws in my own check or mutation, recorded in § 9.6); full suite **161 passed** on the first build (26.1 min) **and again on the final bytes (25.0 min, exit 0, 0 failed)**. **V5 failed once and was fixed:** the rail painted from first paint put CLS at **0.064 desktop / 0.117 mobile** (baseline 0.025 / 0.018), because the deadline and promo banners above it arrive after awaited fetches and pushed it down twice; the rail's space is now reserved but `visibility: hidden` until those have settled. After: **CLS 0.018 desktop / 0.022 mobile (0.011 / 0.010 with no deadline), Performance 97-98 mobile and 99-100 desktop** against a 90-93 / 100 baseline, on a fresh no-history account and on one with 30 reservations. **Not verified:** WebKit or a real phone (the swipe used `scrollBy`), production data or a 1,345-row signal, a returning customer whose panel was left open (one shift on restore), a pending account, the admin customer switch, keyboard use of the rail.

~~**Promotion notes (Rick's explicit `/promote-prod` is still required).**~~ *(Done: promoted as PR #172, and the `app.js` merge result WAS asserted equal to staging's copy; see the entry above. The notes follow as written.)* `app.js` carries `merge=ours`, so assert its merge RESULT against staging's copy; **G-K (the F171 fix) also edits `app.js`**, so land one and promote it, then the other, or together. A write-smoke is warranted (`catalog.html` and `app.js` are on the reserve path, and reserving from a rail card's modal is a new route into `toggleReserve()`). **Finding-ID disposition, in words: no finding ID consumed (a feature build; the one pre-existing defect it found was fixed without an ID at Rick's call). F172 remains the next free finding ID.**
**✅ PROMOTED TO PRODUCTION 2026-10-06 -- F151: `register-tenant` stops minting the dead webhook secret, and production finally runs the reviewed `register-tenant` (F153) and `register-customer` (F72 S2a) (PR #171, merge `3fadc00`, parents `b5be5d7` main + `08d1f4e`; staging code `784a51c`, docs `4e5f7b6`; pre-Phase-6 session G-B).** Rick's explicit `/promote-prod`, merged 2026-10-06 20:48Z. **`supabase/functions/register-tenant/index.ts` is the only code file in the PR (the rest is docs); no `app.js`, page, SQL, `config.js` or RLS change, and merging changes nothing at runtime because Edge Functions deploy from the CLI.** What it means in one breath: `register-tenant` no longer generates a per-tenant `mailerlite_webhook_secret`, stores `settings: {}` and returns `{ tenant_id, admin_user_id, slug, invite_sent }` (the secret had been dead config since 2026-08-30 and re-added itself to every tenant the function created), and then both functions were **deployed to production from a worktree of `origin/main`**: `register-tenant` **v10 to v11**, `register-customer` **v33 to v34** (both source files had sat reviewed on `main` but undeployed since 2026-09-03).

**Gates.** Step 0: every `docs/sql` file `prod=APPLIED` or `N/A`, no SQL in the change. The merge RESULT was asserted per file: `register-tenant/index.ts` == staging; `register-customer/index.ts`, `app.js` and every page identical on both branches (so the `merge=ours` driver had nothing to discard); `config.js` == `origin/main`; branch tree `supabase/migrations/` still 2 files, `config.js` prod ref x1 and staging ref x0, parents exactly main and the staging tip. **PR file list read on GitHub itself: 9 files, no `config.js`, nothing under `supabase/migrations/`, `MERGEABLE`, Cloudflare check passed.** The commit was made from a Bash heredoc. **Staging evidence first:** the extended local harness `f72-s0-plan-allowlist.mjs` went **RED 8 of 8 new assertions on staging v22** (the negative control: response keys included `webhook_secret`, `settings` held the key) and **15/15 green on v23**; `verify_jwt` probed by behaviour OFF before and after; artifact hash `8748d2c0f19da63a` == committed source; `f72-admin-invite-verify.mjs` `invite_sent` true; 0 leftovers (967 auth users scanned, paginated).

**Verified post-deploy, and how.** (1) **`verify_jwt` read OFF by behaviour before AND after on both production functions** (the function's own `{"error":"Unauthorized"}` / `email, name, and slug are required`, never the gateway's message), deployed `--no-verify-jwt`. (2) **Artifacts downloaded and hashed:** `register-tenant` `8748d2c0f19da63a` == `origin/main` == staging v23; `register-customer` `931c29e433431936` byte-identical to the `origin/main` worktree (CR-stripped `bb0a3a51599a12f4`, the S2a hash recorded 2026-09-03). Rollback artifacts (v10 / v33) were saved first and equal `d4d5250~1` / `efadbf0~1` modulo CR (the scratchpad copy is session-temporary; re-derive from git). (3) **6a, a real throwaway tenant on production** (Rick ran the curl; the production operator secret never entered the session): response keys exactly `admin_user_id, invite_sent, slug, tenant_id`, `invite_sent` true; service-role read: `plan` `free`, `settings` `{}`, one active admin profile, `settings` empty on all 3 tenants; the delivered invite read `From: PULLLIST <noreply@pulllist.app>`, `dkim=pass` for `pulllist.app` (selector `resend`) and `amazonses.com`, `spf=pass`, `dmarc=pass`, direct links (no tracker), no pixel, shop link the apex `?t=<slug>`; FK-ordered teardown (Rick ran the SQL) confirmed by fresh read: 0 rows everywhere, auth user 404. **Two earlier attempts failed usefully and are recorded in the plan § 2c:** an address that already belonged to a real `rjbookstop` customer returned `409 admin_email_exists` (compensation verified by fresh read: no tenant left, the customer untouched, no email sent), and an address submitted with literal angle brackets (from my placeholder) returned a 500, reproduced on staging as GoTrue's own `400 invalid format`. (4) **6b, a real free-tier signup on production:** `comicstore.pulllist.app` has **no "Create one" link by design** (`index.html:573`), so it was reached by revealing the link in DevTools (the click handler is bound unconditionally); the email read `From: The Comic Store <noreply@pulllist.app>`, subject "The Comic Store — Your PULLLIST access is being set up", footer without phone or address, **no Ray & Judy's name, phone, address or city anywhere**, all auth results pass; one pending non-admin `comicstore` profile landed; deleted with Rick's go by a guarded service-role script, fresh read 0 and auth 404.

**Write-smoke deliberately skipped, and why:** the diff never touches `Preorders` or the reserve path (confirmed from the diff). **NOT verified, stated plainly:** (1) the set-password link was never clicked; (2) **inbox versus spam is not established for either email**, and the receiving mailbox was PrivateEmail-hosted, **so F152's Microsoft question is untouched**; (3) the `plan = 'pro'` path was not exercised on production; (4) the paid branch of `register-customer`'s email was not live-tested (a test signup on `rjbookstop` would land in the real store's Pending panel; staging's V6 proved it byte-identical); (5) the full Playwright suite was **not run** (no web byte changed; the evidence is the harnesses above); (6) **both pasted emails carried a live one-time link token** (a credential in the transcript); each was bounded by deleting its auth user inside the session, and the instruction for next time is "headers only, link replaced by `[link]`".

**Finding-ID disposition, in words: closes F151** (a defect: a credential the platform itself kept writing into a tenant-readable row long after anything read it) **and finishes F153's production half; no new finding ID consumed. F171 remains the next free finding ID.** **Observed, deliberately NOT filed (Rick's call):** (a) the client signup gate is still founding-only, which Phase 6 and G3 will need relaxed; (b) `register-tenant` checks the admin address only for an `@`, so a malformed address is a 500 rather than a 400 (operator-facing, compensated cleanly). Full record: `docs/pre-phase-6-gate-closure.md` § 2c, `docs/technical-reference.md` § 13 F151 / F153.

**✅ PROMOTED TO PRODUCTION 2026-10-06 -- F163 follow-up: an empty My List shows "No longer coming" inside the empty-state block (PR #170, merge `b5be5d7`, parents `95ff4d2` main + `4d862d4`; staging code `4e2b0ea`, staging tip `c32b36a`).** Rick's explicit `/promote-prod` (he wrote "My List is 11"); merged 2026-10-06 18:03Z. **`mylist.html` is the only code file (+26 lines); the rest is docs. No `app.js`, SQL, `config.js`, Edge Function or RLS change.** What it means in one breath: when a customer's main list is genuinely empty (not a search with no matches), the "No longer coming" section now sits directly under the "Your list is empty" message instead of 2.4 screens (desktop) / 4.2 (phone) further down, below the F141 100vh hold. Measured on staging: 0.80 / 1.07 viewport heights, 0.76 for an impersonated empty list; layout shift unchanged (0.006 / 0.005). `parkUnavailableSection()` runs first in `renderList()` and before the load-error rewrite (a `container.innerHTML` write detaches a seated section); `.empty-state #unavailable-section { text-align: left; }`.

**Gates.** Step 0: every `docs/sql` file reads `prod=APPLIED` or `N/A`, and the change adds no SQL. The merge RESULT was asserted per file: `mylist.html` == staging; `app.js`, `arrivals`, `admin`, `catalog`, `subscriptions`, `settings`, `analytics`, `index`, `style.css` and `_headers` identical on both branches (so the `merge=ours` driver had nothing to discard); `config.js` == `origin/main`. Branch tree: 4-file scope (`mylist.html`, `CLAUDE.md` and two docs), `supabase/migrations/` still 2 files, `config.js` on the production ref (x1, staging ref x0), parents exactly main and the staging tip. PR file list re-read **on GitHub itself**: 4 files, no `config.js`, `app.js` or `supabase/`, `MERGEABLE`/`CLEAN`, Cloudflare Pages check passed. The commit was made from a Bash heredoc (the PR #165 lesson about PowerShell `-m`).

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`, found on the first poll: `mylist.html` (`2c0e97400f3c491a`), `app.js` (`883d34292426afad`, unchanged since PR #169), `config.js`, `catalog.html`, `arrivals.html`, `admin.html` and `style.css` all **byte-identical to `origin/main`**. Production's `mylist.html` is the SAME bytes staging served when the harness (108/108) and the full suite (160 passed + 1 flaky) ran. Markers: `parkUnavailableSection` x3, `seatUnavailableSection` x2, `if (isEmptyList) seatUnavailableSection();` x1, `.empty-state #unavailable-section { text-align: left; }` x1; the PR #168/#169 markers are still present (`const canRemove = isWithdrawn || isRejected;` x1, "Store is handling this" x2, `clear-btn-unavailable` x2, `UNAVAILABLE_WINDOW_DAYS = 180` x1, `loadDismissedIds` x2); `config.js` production ref x1, staging ref x0.

**The F163 own-count human check is CLOSED, with its limit stated: Rick reported "My List is 11" on 2026-10-06**, which equals the read-only replay's figure for his own account that day (14 on 10-05, before three older rows crossed the 180-day window). His words do not say which element he read, so I take it as the "No longer coming" count; it is a count match, not a visual check of the empty-list placement.

**Write-smoke deliberately skipped, and why:** `mylist.html` only, placement code plus one CSS rule; the diff never touches `Preorders`, `app.js` or the reserve/cancel path (confirmed from the diff). **NOT verified, stated plainly:** (1) the empty-list placement as rendered on production has not been seen by me or reported by Rick (the screenshot that prompted it was the before state; the natural check is Rick opening the same customer through impersonation); (2) Chromium only, no WebKit or real phone; (3) the "park before every container rewrite" invariant is checked statically only (PS1: the call is present before each of the 3 `container.innerHTML =` writes), not exercised by a runtime path; (4) nothing in git asserts any of it (the harness and spec are gitignored).

**Finding-ID disposition, in words: No finding ID consumed (feature change, not a defect).** Rick had accepted the far-down placement on 2026-10-05 (plan § 7), so the old behaviour was a recorded decision rather than a miscalculation or hidden state; seeing it on production he wanted different behaviour. F163 stays closed and, with the own-count check done, has nothing left open on this surface. **F170 remains the next free finding ID.** *(Consumed later the same day by the Playwright fixture-leak filing below; F171 is now next free.)* Full record: `docs/f163-never-arrived-customer-surface.md` §§ 19 and 21.

**Open, carried forward.** The sign-in fixture that throws before its teardown leaks its auth user: **FILED as F170 later the same day, at Rick's request** (this read "Test-infra, unfiled, Rick's call" until then); open, not fixed.

**✅ PROMOTED TO PRODUCTION 2026-10-06 -- F163 follow-ups: supplier-rejected cards removable by the customer, and no "contact the store" for items the store already has in hand (PR #169, merge `95ff4d2`, parents `fcba6ba` main + `997b6a5`; staging code `57cc20a` the allowance, `483f843` the section wording, `a601283` the main-list alignment).** Rick's explicit `/promote-prod`; he merged it at 16:53Z. **`app.js` and `mylist.html` are the only code files; the rest is docs. No SQL, `config.js`, Edge Function or RLS change.** What it means in one breath: (1) `Preorders.cancel()` (`app.js`) now lets a customer cancel a CLOSED reservation when the supplier rejected its code (ledger rows net <= 0) and `arrival_outcome` is not `arrived`; the signed ledger is read once, up front, and also serves the ordered-code guard; the database already permitted it (the F109 trigger never reads `fulfilled`). `mylist.html`: `canRemove = isWithdrawn || isRejected`. (2) Did-not-arrive / damaged items say the store already knows and handles it with the supplier ("Store is handling this" chip, reworded note, and the main table's and mobile cards' 8 spots) instead of "contact the store", because "if we have one damaged item when 6 were ordered, I do not want six phone calls." FOC passed / Locked still say contact the store.

**Gates.** Step 0: no unapplied migration, and the promotion added no SQL. **`app.js` carries `merge=ours` and its merge RESULT was asserted equal to staging's copy** (not discarded); `mylist.html` == staging; `arrivals.html` and `admin.html` identical on both. Branch tree: 5-file scope, `supabase/migrations/` still 2 files, `config.js` on the production ref, parents exactly main and the staging tip. PR file list re-read **on GitHub itself**: 5 files, no `config.js`, `supabase/` or `docs/sql/`; it read `UNSTABLE` while Cloudflare's check ran and settled to `CLEAN`. One slip caught before pushing: my commit message said "11 negative controls"; the count is 12 across the three changes, and the unpushed commit was amended.

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `app.js` (`883d34292426afad`), `mylist.html` (`2a837dae7ac8d8a1`), `config.js`, `arrivals.html`, `admin.html`, `catalog.html` and `style.css` all **byte-identical to `origin/main`**; the same `app.js` and `mylist.html` bytes staging served when the suite ran. Positive markers: `rejectedAndNotArrived` x3 and `orderState === 'unavailable'` x1 in `app.js`; `const canRemove = isWithdrawn || isRejected;` x1, "Store is handling this" x2, "the store already knows and handles it with the supplier" x4 in `mylist.html`. **Negatives x0:** the old `canRemove` as code, the old section chip label, the old main-table "Did not arrive — contact the store" and "Arrived damaged — contact the store" lines. The staging-only empty-list placement is correctly absent (`parkUnavailableSection` x0; it shipped later the same day, PR #170). `config.js`: production ref x1, staging ref x0. **A read-only service-role replay of the rules against production (GET only, 2026-10-06):** 45 eligible rows across 10 accounts; **30 are supplier-rejected and ALL now have Remove (25 of them newly: 5 already did), 15 are did-not-arrive and keep the chip.** Real customers 9 / 8 / 4 / 2 / 1; four paper accounts 5 / 3 / 1 / 1; **Rick's own account reads 11 today, not the 14 recorded on 10-05: three of his older rows crossed the 180-day window overnight, so the 10-05 count of 48 is now 45.**

**Write-smoke deliberately NOT run, and the reason is weaker than usual, stated plainly.** The diff changes `Preorders.cancel()`, a customer WRITE path (a delete), though not the reserve path. The agent cannot create a production account. The evidence for it is staging only: the harness removed a closed supplier-rejected row as a customer and read the row gone (VG3), the ordered-code guard still refuses with its own message (VC3), an "arrived" row is still refused (VH3), and the full suite passed (160). **No real cancel has been observed on production by me.** A safe check, if wanted: Rick removes a closed supplier-rejected card on his own account and confirms it goes.

**Finding-ID disposition, in words: No finding ID consumed (feature change, not a defect).** The earlier behaviour (no Remove on a closed rejected card, "Contact store" wording) was what Rick had decided on 2026-10-04; he later wanted different behaviour, and nothing was miscalculating or hidden. F163 itself stays closed (PR #168). **F170 remains the next free finding ID.** Full record: `docs/f163-never-arrived-customer-surface.md` §§ 18 and 20.

**Open, carried forward.** (1) ~~**Rick's own production My List count: it should read 11 today** (the replay), and that is still the one unconfirmed human check.~~ **CLOSED the same day: Rick reported 11 (see the PR #170 entry above).** (2) ~~The empty-list placement (§ 19) is on STAGING ONLY, not promoted.~~ **PROMOTED the same day, PR #170.** (3) **Test-infra, FILED as F170 later the same day (this read "unfiled, Rick's call" until then):** a sign-in fixture that throws before its teardown leaks its auth user (a spec 15 first attempt failed on a DNS error at the magic-link step, passed on retry, and left one `pw-admin-` user, which I deleted after classifying it). Same family as F130, a new mechanism: `adminPage` / `authenticatedPage` create the user, then `signInVia` can throw before `use()`, so `deleteUser` never runs.

**✅ PROMOTED TO PRODUCTION 2026-10-05 -- F163, My List's "No longer coming" keeps confirmed rows, plus the admin "Clear" (PR #168, merge `fcba6ba`, parents `5fc1b6c` main + `0f0b321`; staging code `9fbb71b` F163 and `6583a6c` Clear).** Rick's explicit `/promote-prod`, after he looked at a staging demo account and approved the copy. **`mylist.html` is the only code file (185 lines changed); the rest is docs and one SQL file. No `app.js`, `config.js`, Edge Function or RLS change.** What it means in one breath: a withdrawn / supplier-rejected / did-not-arrive / damaged reservation no longer vanishes ~14 days after on-sale when auto-fulfil closes it (180-day window from on-sale, undated rows kept, a ledger-rejected row whose outcome is `arrived` excluded, bare `unknown` stays staff-only); Remove only where `Preorders.cancel()` and F109 allow it; the section moved BELOW the main list and is hidden in print; and admins (impersonating or on their own list) get a confirm-gated Clear on cards with no Remove, which stamps `preorders.unavailable_dismissed_at` and hides the card for everyone while keeping the reservation. **The column was applied on production by Rick the same day (`docs/sql/2026-10-05-preorders-unavailable-dismissed.sql`, `prod=APPLIED`) and re-read independently through the production REST API (3,574 preorders, 0 cleared) BEFORE the merge; the client fails open if it were ever absent.**

**Gates.** Step 0: no unapplied migration. The merge RESULT was asserted per file: `mylist.html` == staging; `app.js`, `arrivals.html` and `admin.html` identical on both branches, so the `merge=ours` driver had nothing to discard. Branch tree: 9-file scope, `supabase/migrations/` still 2 files, `config.js` on the production ref, parents exactly main and the staging tip. The PR file list re-read **on GitHub itself** was 9 files, no `config.js`, `app.js` or `supabase/`, `MERGEABLE`/`CLEAN`.

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: `mylist.html` (`c616c0b86deec8e3`, the same bytes staging served when the suite ran), `app.js`, `config.js`, `arrivals.html`, `admin.html`, `catalog.html` and `style.css` all **byte-identical to `origin/main`**; the deploy had propagated by the first poll. Positive markers: `UNAVAILABLE_WINDOW_DAYS = 180` x1, the `arrived` exclusion x1, `isRejected && !item.fulfilled` x2, `clear-btn-unavailable` x2, `loadDismissedIds` x2, the `not('unavailable_dismissed_at', 'is', null)` filter x1, the new chip title x5, `#unavailable-section,` in the print rule x1. **Negatives x0: the old guard as a STATEMENT (`^\s+if \(i\.fulfilled\) return false;`) and the old note copy.** (The plan's literal "old guard x0" cannot be used: an explanatory comment still quotes it, so it reads x1.) `config.js`: production ref x1, staging ref x0. **A read-only service-role replay of the rules against production's database** (GET only): 48 eligible rows across 10 accounts, matching the design's figures: Rick's own account **14** (all fulfilled), real customers 9 / 8 / 4 / 2 / 1, four paper accounts 5 / 3 / 1 / 1.

**Write-smoke deliberately skipped, and why:** the diff changes one customer page and never touches the reserve path or `Preorders`; the only new write is the admin Clear stamp, which was exercised end to end on staging (harness PD4-PD13, spec 25 V7) and which nobody should fire against real customer rows just to test it. **NOT VERIFIED, stated plainly:** (1) **Rick's own production My List count has not been reported back: it should read 14 (the replay above), and that is the last open check on F163.** *(Closed 2026-10-06: Rick reported 11, which equals that day's replay; the 14 was 10-05's figure, before three of his older rows aged out of the 180-day window. See the PR #170 entry.)* (2) Chromium only: no WebKit, no real phone. (3) No production Lighthouse (the probe is staging-only); the layout-shift evidence is synthetic, staging data: 0.006 desktop / 0.005 mobile with the section, against 0.131 / 0.202 for the old position. (4) Nothing in git asserts any of it: the harness and spec are gitignored.

**Finding-ID disposition, in words: closes F163** (a genuine defect: a store-confirmed "this will not come" notice reached the customer for about two weeks and then silently vanished, which is wrong behaviour, not merely different behaviour), pending only Rick's own-count check *(done 2026-10-06)*. **The admin Clear is a feature build, not a defect, so it consumed no ID. No new finding ID consumed; F170 remains the next free ID.** Plan and full record: `docs/f163-never-arrived-customer-surface.md` (§ 15 build, § 16 Clear, § 17 production). **Decisions on record:** the empty-main-list customer's section lands 2.4 screens down on desktop and 4.2 on a phone (Rick: accept); the admin dashboard's "Withdrawn by Distributor" panel stays read-only by F110 design (Rick: leave it); no in-app undo for Clear.

**✅ F157 SESSION E (design only) DONE 2026-10-04 -- `docs/f157-distributor-scoping.md` written, STATUS NOT STARTED; F169 filed.** No code, no SQL run, no deploy; scripts repo read-only. The only database contact was Rick's read-only Step 0 query on both projects: `delete_dropped_catalog_items` is **identical on staging and production** (one signature, `search_path=public`, ACL service-role only, body = F66's guard). Design: optional `p_distributor text DEFAULT NULL` via `DROP` + `CREATE` in one transaction (a `CREATE OR REPLACE` with a new parameter list leaves a second function behind, and a new function is executable by `anon`/`authenticated` until revoked, F124), passed only on an explicit `--only=Lunar|PRH` run, default path unchanged; the SQL is embedded in the doc and deliberately **not** committed under `docs/sql/` (a `PENDING` file there would block every `/promote-prod`). **⚠️ Headline: the RPC matches zero rows in its real wiring** (F66, F110 had said so; re-derived against the live body), so F157's Effect 1 was never reachable and **scoping it does not unblock a one-distributor tenant**: the scripts' two mandatory positional catalog files, month inference from the Lunar filename and F157's own zero-row guard do, which had no owner and is now **F169** (filed at Rick's request). Tripwire: a new-month import printing `Removed N dropped item(s)` would falsify this. Alternative for Rick at build time: retire the call (cheaper, no migration). Not verified: that the shipment path still "requires both invoices" (stale since `f5fb6f0`?). **Observed, not fixed (scripts repo is read-only here):** Step 4b's console line in both import scripts still says nothing marks a title withdrawn "until check-dates.js gains the candidate report (S2)", though S2 landed (`3ef4b89`); cosmetic. **Finding-ID disposition: F169 consumed; F170 is the next free ID.**
**✅ F165 S2 LANDED 2026-10-04 (scripts repo `main` `3ef4b89`, pushed and confirmed on origin).**
`check-dates.js` now has a weekly, **report-only** withdrawal-candidate section: each reserved title is
compared with a fresher copy of its **own** source (Lunar's Available Products export; its own PRH catalog
month's master data), never with the next month's file. A title is listed only after it is absent on **two
runs on different dates** (so one late or partial export cannot raise it, and a `--no-write` dry run plus the
real run on the same day count once), its own source was supplied (PRH months more than 3 months old are
skipped as frozen), its in-store date is today or later, and it has no shipment evidence. **No database write
of any kind.** Unit suite **345/345** (was 326); negative controls observed red then reverted. **V4 replay on
staging (09-22 then 09-29 exports): 0 candidates, and all 7 of F165's false marks were confirmed to be in the
evaluated set and excluded only by presence in their own source; a synthetic withdrawal (one of the 7 removed
from both exports) was raised in week 2, so the pass is not vacuous. The real state file, logs and inputs
hashed identically before and after.** **Not proven: never run on production, not even dry; the first real run
is Rick's next weekly one. Staging's 39 open-reservation rows say nothing about production's candidate volume;
that is V5 (check each candidate by hand on the distributor's site).** `check-dates.js` also gained a
`require.main === module` guard and now records its streaks in `check-dates-state.json` even under
`--no-write`. Full record: plan § 4 and § 13 F165.
**✅ F165 S1 LANDED 2026-10-04 (scripts repo `main` `5919130`, pushed and confirmed on origin).** The
automatic withdrawal mark is gone from `import.js` and `import-staging.js`: `planWithdrawalDetection()`
returns `shouldMark: false` for every import, `detectWithdrawals()` and its Step 4b call are deleted,
and `computeWithdrawalCandidates`/`narrowWithdrawalCandidates` went with their 20 tests (unit suite
**326/326**, was 346; negative control observed red then green). F146's clear-on-reappearance is unchanged.
**So the November new-month import no longer carries the F165 exposure, and the interim rule ("run it
`--no-write` first and read the candidate list") is RETIRED: the import prints no candidate list and
writes no mark.** **Not yet proven on a real import:** V2 was a `--no-write` dry run of the STAGING script
only (same-month, then a forced new-month run against the pre-change code as a control); `import.js`
(production) was syntax-checked, unit-tested and shown byte-identical to staging in every edited region,
but never dry-run. **The first real exercise is Rick's November import, which should print the line
`Withdrawal marking is retired from the import (F165 S1)` and NO `Checking for withdrawn titles` header.**
The S1 reminders (cloud routine `trig_01Kb5XJp1urERxry29UArQnD`, Google Calendar event
`9n9766hfoe3d0q3r9vbdqj0e0k`, both Mon 2026-10-19) are now obsolete; deleting them is Rick's call *(Rick, 2026-10-06: he will delete them himself)*.
*(This paragraph previously read: "Next scheduled work (corrected 2026-10-04 ...): F165 S1, retire the
automatic withdrawal mark in `import.js`/`import-staging.js`, MUST land before the November new-month
import (expected late October)." True until S1 landed.)*
**✅ RESOLVED 2026-10-04: the uncommitted work in those two files is COMMITTED** (scripts repo `main`
`f5fb6f0`, ~~local only, NOT pushed: `main` is 1 ahead of `origin/main`~~ *pushed to origin the same day,
together with S1*). It is multi-shipment-file
import: every argument after the two catalogs is a shipment file, any number, any order; a missing file
skips the whole shipment import, a file named twice (by path or delivery number) is refused rather than
doubling its quantities. `import.js`/`import-staging.js` +144/-38 each, `test/README.md`, new
`test/shipment-files.test.mjs`; unit suite 346/346 (was 321). **It was already in real use:** Rick's
2026-10-02 production import loaded Lunar + three PRH deliveries through it. **Not unit-tested:** the
`main()` path-collecting glue (CLI and prompt), only exercised by `--no-write` dry runs. S1 can now edit
those files from a clean tree. *(This paragraph previously read: "The scripts repo has UNCOMMITTED work
in exactly those two files (seen 2026-10-04 ... recorded nowhere). Resolve it (commit or park, Rick's
call) before S1 edits those files.")* **Superseded wording: "Next scheduled work:** none pending." **Sequencing reminder — window CLOSED 2026-08-28:**
production ran its real September import this session (`catalog_month` 2026-08 → 2026-09) — the
transition this reminder existed to protect has already happened, both environments. The
constraint is dormant until October's import opens the next one; no admin-ordering-surface work is
currently blocked. ***Residual CLEARED 2026-08-29 — Rick confirms production is serving customers,
so Step 8 (Maintenance Mode OFF) is done.*** *(This paragraph previously read "Residual, not yet
done: production's Maintenance Mode is still ON…" — written 2026-08-28 and left standing for a day
after it stopped being true, which is the same stale-claim pattern as F132/F138/F139/F145.)*
**One sub-item is still unconfirmed, and it is small but not cosmetic:** whether **Step 7** (set
`order_deadline`) was run. A live store with a cleared deadline is not broken, but per F108's
order-deadline-supersedes rule it changes what the At-Risk / Backorder panels classify, and it is
the ambient value F133's date-dependent specs trip over. **Check the value before trusting either
surface** — `app_settings` is not anon-readable, so it needs a service-role read or the admin
Settings screen.

**📏 MEASURED 2026-10-04 (read-only, production service role) — two stale claims corrected; the claims below are left in place.** (1) **Production `order_deadline` = `2026-10-23`** (set 2026-09-29T18:14Z, the founding tenant), so Step 7 WAS run; the "empty, not yet re-set" text in the gate paragraph below and in the PR #159 entry is superseded. (2) **The PR #166/#167 write-smoke concern is answered by real traffic, not a synthetic smoke:** since 2026-10-02 13:00Z production logged **3 `reserve`, 5 `cancel`, 32 `visit`** events, and the newest founding-tenant `preorders` row is 2026-10-02T22:28Z, after PR #167 merged (16:47Z). So the reserve path writes on the new build. Not established: which pages they came from, or that every row carries the right `tenant_id` (only the newest row was read). Also read: `tenants.plan` is `rjbookstop=pro`, `comicstore=free`, both exact lowercase (G6's CHECK constraint is still not applied).

**✅ OCTOBER IMPORT GATE — RAN 2026-09-27 on PRODUCTION; recorded 2026-09-29.** `node import.js` with the 2026-10 Lunar/PRH files, `catalog_month` 2026-09 → 2026-10 (Rick's console output, cross-checked by a read-only service-role measurement; **staging was not run and still reads 2026-09** *(superseded the same evening: Rick ran the October import on staging on 2026-09-29, which now reads 2026-10 with the same 2,215 rows)*). **Measured (M1–M6):** production `catalog` 2026-10 = **Lunar 1,402 / PRH 813** (exactly the printed counts; F157's guard printed matching raw/normalised figures, no false positive); **0 withdrawn marks** tenant-wide; `maintenance_mode` = false (`updated_at` 2026-09-01, so it was **OFF during the import — customers were live**); `order_deadline` is empty, cleared by the import at 2026-09-27T23:32Z and **not yet re-set — Rick's planned step, after the next weekly shipment** (Step 7 open); preorders 3,494 total. Auto-reserved 32, archived 342, purged 3,973, deduped 30, auto-fulfilled 157 (18 with no shipment record, flagged not blocked).

**⚠️ What the gate did NOT prove, stated plainly.** **F146's clear half was not exercised** — production held 0 marks going in ("nothing to check"). **F147's mark half was a weak test** — "2299 code(s) left 2026-09's catalog; none hold an unfulfilled future reservation" means no candidate reached the FOC check, so the FOC narrowing did not discriminate. Clean result, no regression, but neither fix has yet met a live candidate. Both stay "first real exercise pending" until a run starts with marks present or a candidate with a future FOC. *(2026-09-29, STAGING only: its October import supplied exactly that candidate mix for F147, and the FOC narrowing discriminated: 17 candidates, 7 marked with passed FOC, 10 held back with unpassed FOC. F146's clear half was EXERCISED on staging later that day (7 of 7 cleared, verified by read-back); PRODUCTION's mark path remains pending. **CORRECTION: that verified the implementation, not the rule; the 7 marks are CONFIRMED false positives (fresh Lunar export lists all 6 Lunar codes; PRH title confirmed by Rick) and the rule fires by import timing. See the 'CORRECTED' note in `admin-settings-catalog-visibility.md` § 5.2.**)* **The October hold on F157's distributor-scoping half and on the Admin Settings S4 production promotion is lifted by this result** (each remains Rick's call to schedule).

*(Superseded text, kept visible: this paragraph previously read "⏰ GATE SCHEDULED: October catalog import — target Fri 2026-09-25 … one-time cloud reminder `trig_01FQesEHRh9XdRXgwASFJoh7`" and "October's import is an attended-session gate, not a formality … Re-open the admin-ordering freeze for that window." The import actually ran 2026-09-27, two days after the target, and nothing in the repo recorded it for two days.)*

**S0 CLOSED OUT 2026-09-02, later the same session — the data fix landed, `register-tenant` deployed
to BOTH projects, and V11's server half found a real discrepancy that turned out to be in the TEST,
not the code.**

**V13 done (Rick):** `UPDATE public.tenants SET plan = 'pro' WHERE slug = 'rjbookstop'` on
production. **Independently verified by a service-role read afterwards, not taken on trust:**
`rjbookstop='pro'`, `comicstore='free'`, **both exact lowercase.** That exactness matters — see the
residual below.

**`register-tenant` deployed to BOTH projects at Rick's explicit request** (staging v19→v20,
production v9→v10). Two things were measured rather than assumed:

1. **`verify_jwt` was determined by BEHAVIOUR, not a dashboard label**, and the probe is reusable: an
   unauthenticated POST to the function returns its **own** `{"error":"Unauthorized"}` body when
   `verify_jwt` is OFF, versus the platform gateway's `{"code":401,"message":"Missing authorization
   header"}` when ON. Both projects returned the function's body before **and** after each deploy ⇒
   OFF, preserved. Deployed with `--no-verify-jwt` (the CLI defaults to JWT **on**, so a deploy that
   ignores the current setting silently flips it — the F93 hazard, avoided by measurement).
2. **The deployed artifact was read back**, not inferred from the CLI's success line:
   `supabase functions download --workdir <scratch>` on both projects, then sha256 — both
   `458f31b1c4f24ea0`, **byte-identical to local**. The repo tree was never touched by the download.

**⚠️ `main`'s source is now BEHIND production's runtime.** Production runs S0's `register-tenant`
while `main` still has the hardcoded `plan: 'free'`. This is the F99 M6 drift shape, entered
knowingly: the deploy was explicitly requested and Edge Functions deploy from the working tree, not
from a branch. **The promotion PR is owed** — the divergence is small and clean (`app.js` and
`register-tenant` are the only code; the rest is docs, plus `config.js`'s expected per-branch
difference and F125's `supabase/migrations/` asymmetry). Not opened unilaterally: CLAUDE.md requires
production promotions be explicitly requested.

**V11 server half (V11s) — 7/7 on staging, and the first run FAILED for the right reason.** Four
throwaway tenants created through the real deployed function, read back service-role, then torn down
FK-ordered per the runbook, with **zero orphaned auth users** confirmed by fresh read (F130's own
failure mode, checked rather than assumed). Measured: `' PRO '` → `pro`, `'pro'` → `pro`, omitted →
`free`, `'paid'` → `free`.

**The first run asserted `'Pro'` should be REJECTED to `free`, and it failed.** The code lowercases
*before* the allowlist, so it **normalises** case and whitespace rather than rejecting them. **The
code was right and the test was wrong** — normalising honours the operator's evident intent while
still guaranteeing the column can only hold a value `Tier.isPaid()` matches exactly. The assertion
was corrected rather than "fixing" working code to satisfy a bad test; the plan doc's own § 4.0.1
wording, which had implied rejection, was corrected too.

**⚠️ RESIDUAL, and it is the more useful half of this result: `register-tenant` is not the only
writer, and today it is not even the main one.** `tenants.plan` is set **manually** (§ 6), and a
hand-written `UPDATE tenants SET plan = 'Pro'` bypasses normalisation entirely. The column is `NOT
NULL` with **no CHECK constraint**, so `'Pro'` would persist and `Tier.isPaid()` — testing
`=== 'pro'` exactly — would read it **false**: the tenant silently renders free while the operator
believes they set it paid. Production's current values are exact, so nothing is wrong today; this is
about the *next* hand-typed UPDATE. **Fix, raised for Rick's call, NOT applied:**
`ALTER TABLE public.tenants ADD CONSTRAINT tenants_plan_check CHECK (plan IN ('free','pro'));`
***(Superseded 2026-10-06: APPLIED on BOTH environments in session G-A, `convalidated` true; see the G-A
paragraph at the top of this section.)***

**Three local-only harnesses** (gitignored playwright folder, `f149-maintenance-verify.mjs`
convention): `f72-s0-tier-verify.mjs` (anon), `f72-s0-authed-verify.mjs` (authenticated read),
`f72-s0-plan-allowlist.mjs` (the server allowlist + teardown).

**✅ PROMOTED TO PRODUCTION 2026-10-02 (PR #167, merge `5fc1b6c`, 12:47 -04:00) — recorded 2026-10-04, two days late, the F132/F138/F139/F145 stale-claim pattern again. Everything in the paragraph below that says "production untouched", "Production still has" or "not promoted" is SUPERSEDED.** Verified 2026-10-04 against the bytes production serves (`curl -L`), both `pulllist.app` and `rjbookstop.pulllist.app`: served `app.js` == `origin/main` (`081487d2a351`), `banner-v3` x2 in `app.js`, `assets/banner-v3.webp` `200 image/webp`, `monthLabelOf` x4 in `catalog.html`, `config.js` prod ref x1. **Not known:** whether the PR #166 write-smoke (which gated this) was ever run, and any post-merge human check; nothing in the repo records either. **Finding-ID disposition: none consumed. F169 remains the next free ID.**

**Last completed work: STAGING ONLY, NOT PROMOTED — the banner follow-ups: reframed art, a warmer catalog subtitle and a hard red offset shadow on the title, 2026-10-02 (code commits `fb854bb`, `9e404ba`, `36b5627`, `0e9a3fd`; production untouched and STILL serving PR #166's first build).** Rick's live design review of the banner after PR #166. **Production still has:** the v1 art (a tight waist-up crop), the full-height bolt on the art's left edge, and the old subtitle "Catalog for 2026-10 — browse and reserve items". **Staging has:** (1) `assets/banner-v3.webp`, the redesigned image's scene (no baked text) fitted to the art slot so the whole figure shows (**14 KB**, re-fitted from the lossless source at WebP q50 after a first 19 KB `banner-v2.webp`, which is deleted; v1 is kept in the repo and `_headers` because production still references it; `0e9a3fd`); (2) the catalog subtitle **"October 2026 · Browse and reserve your comics"**, written in THREE places in `catalog.html` (the initial load and both branches of `updateReservedStat()`) through one `monthLabelOf()`, so a reserve click cannot revert it; (3) the title accent: **`text-shadow: 2px 2px 0` at 55% of `--accent`** (a `color-mix()` rule inside `@supports` so a store's own colour tints it, plain red otherwise), replacing the bolt entirely. **The sequence matters and is recorded in `docs/page-header-banner.md` § 9-10:** a bolt on the title and then a soft glow were each built and seen on staging before Rick chose the hard offset. **`style.css` carries a `var()` trap worth knowing:** a declaration containing `var()` is accepted at parse time and then computes to `none` where `color-mix()` is unsupported, instead of falling back, hence the separate `@supports` rule.

**Verified.** Harness `playwright/page-banner-verify.mjs` (local-only) **145/145 on the working tree and on the deployed staging bytes**, including 2px right / 2px down / **zero blur** / about 55%, that the shadow **follows a changed `--accent`**, header height **unchanged** (141 / 141 / 164 / 141 px), the new subtitle format, print flattened, and the title inside the card on a phone. **Full Playwright suite: 151 passed, 0 failed, exit 0, 22.9 min** (the log's own summary line) on the hard-shadow build, **and 151 passed again (22.4 min, exit 0) after the `banner-v3` swap**; the harness is 145/145 on the deployed v3 bytes. Screenshots inspected at 1350, 700 and 393 px. **Lighthouse (staging, authenticated):** My List unchanged (mobile 97-98, desktop 100); **Subscriptions mobile was 96 (LCP 2.5 s) with the 19 KB art against 98 (2.1 s) on v1, and after the 14 KB `banner-v3.webp` it is 97 (LCP 2.39-2.41 s) on three runs: about a point and 0.1 s recovered, NOT the whole gap, and the remainder is not explained by file size and was not isolated** (see `docs/page-header-banner.md` § 11; only that one metric was re-measured, My List and desktop were not). **Not measured on production** (the probe is staging-only).

**Stated plainly.** (1) **Chromium only**: not WebKit, not a real iPhone. (2) No committed spec asserts any of it (the suite is gitignored). (3) **The production write-smoke from PR #166 is still unconfirmed**, and that gate sits in front of promoting this. (4) **A `page_banner` row exists on STAGING that is not mine**: `{"v":1,"mode":"default","imageUrl":""}` on `raysandjudys`, saved through Settings at 2026-10-02T13:32Z by an admin (Rick, by inference: it is the shape of choosing Off then back to Default). My harness snapshots it, deletes it for its own runs and **puts it back each time, so its `updated_at` moves while its value does not**. It behaves exactly like having no row. (5) **A patch of mine duplicated about 130 lines of `style.css`** (an `index()` search for an end marker started at the top of the file and matched an earlier `@media` line); it was caught by the diff size (+143 where about +20 was expected) and restored from git before anything was committed. **Promotion note:** a `/promote-prod` of this needs `assets/banner-v3.webp` and the new `_headers` lines to travel with it (`-v3` is load-bearing: a later re-export REQUIRES `-v4`), and `app.js` carries `merge=ours`, so assert its merge RESULT.

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** These are design changes Rick chose; nothing was miscalculating or hidden. **F169 remains the next free finding ID.**

**Last completed work: PROMOTED TO PRODUCTION — the page banner, the header card, the lightning bolt and My List's table card, 2026-10-02 (PR #166, merge `dc94e29`, merged 12:58:00Z; staging tip `2ae70ff`; code commits `473186b`, `47d6c28`, `4f9c3d8`, `e2e289a`, `0fb5067`, `9043611`, `5783057`).** Rick's explicit `/promote-prod`, after a session of his live design review on staging. **A full merge, not a cherry-pick:** only these commits separated `staging` from `main`. **14 files (+877/-14): `app.js` +160 (purely additive: `PageBanner`), `style.css` +160, `catalog.html`, `mylist.html`, `arrivals.html`, `subscriptions.html`, `settings.html`, `_headers` +2, `assets/banner-v1.webp` (new, 11 KB) and five docs. No schema, no RLS, no Edge Function, no `config.js`, no SQL.**

**What shipped, in one breath.** (1) A **page banner** in the empty space beside the title on Catalog, My List, Subscriptions and This Week, cut from the apex hero, stored in `app_settings.page_banner` (`{v, mode, imageUrl}`; **an absent row means the default art, so it is ON for every tenant**, Rick's call), editable in **Settings > Branding > Page banner**. `PageBanner` in `app.js` owns the shape, URL rule, tier rule and render. A custom image is **paid-tier only** (a free tenant resolves to the platform art, `Tier` direction), must be `https:`, is load-tested before save, and a custom image that will not load shows NOTHING, never the platform art. (2) The page header is a **defined card** (`#222` band, 1px `#2e2e2e` edge, 8px corners, `--shadow`) using the weekly newsletter's header-band recipe, applied through `.page-header--banner` so all four customer pages match; flattened in print. (3) The accent mark on the art is a **lightning bolt** (one 7-point `clip-path` on `.brand-banner::after`, hidden on phones). (4) **My List's main table** gets a card surface (desktop, screen only; the phone's `.mobile-card` list and print are untouched). (5) Subscriptions' long subtitle wraps to two lines clear of the art. **Named `page_banner`, not `catalog_banner`**: it began as the catalog's banner and was widened before anything was saved or promoted, the only time the key renames for free.

**Gates.** The step-0 unapplied-migration list was **empty**. **The merge RESULT was hash-asserted per file, not the tips:** `app.js`, the four pages, `settings.html`, `style.css`, `_headers`, the image and the five doc files all == staging's copy, so the `merge=ours` driver discarded nothing (only staging had changed `app.js` since the previous promotion); `admin`, `analytics` and `index` are identical on both branches. `config.js` == `origin/main` (prod ref x1, staging ref x0); `supabase/migrations/` still 2 files; merge parents exactly `a640a8b` (main) and `2ae70ff` (staging tip); the PR file list re-read **on GitHub itself** was 14 files, no `config.js`, nothing under `supabase/`, `MERGEABLE`/`CLEAN`.

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: **`app.js`, `style.css`, `config.js`, the four pages, `settings.html`, `admin.html`, `analytics.html` and `assets/banner-v1.webp` all byte-identical to `origin/main`** (served `app.js` hashes `94a0c8618ef9`, **the same bytes staging served when the suite ran**). The image returns `200`, `image/webp`, `Cache-Control: public, max-age=31536000, immutable`. Positive markers: `const PageBanner` x1, `async show(host)` x1, `window.PageBanner` x1; `PageBanner.show(document.getElementById('page-banner'))` x1, the `rel="preload" as="image"` link x1 and `id="page-banner"` x1 on each of the four pages; `page-header--wrap-sub` x1 on subscriptions; `class="table-card"` x1 on mylist; `id="banner-panel"` x1 on settings; the bolt polygon x1 in `style.css`. **Negatives all x0:** `CatalogBanner`, `catalog_banner`, the old slash polygon and the old slanted art clip; `config.js` staging ref x0, prod ref x1. **Read-only service-role check of production:** `app_settings` holds **0** `page_banner` rows (so the default art applies to both tenants: `rjbookstop` = `pro`, `comicstore` = `free`), and `catalog_filters` already exists on the founding tenant, i.e. the same RLS read/write path the banner uses is exercised in production today. **Staging evidence that earned it:** full Playwright suite **151 passed** on the final build (21.1 min, from the log's own summary line), `playwright/page-banner-verify.mjs` **124/124** against the deployed staging bytes, My List's layout shift **0.0067 with the banner vs 0.0067 without** over six alternating runs.

**⚠️ NOT YET VERIFIED, stated plainly.** (1) **No customer had loaded a page by 13:03Z** (0 `usage_events` in the first five minutes after the 12:58Z merge), so no real production load of the new `app.js` has been observed yet. (2) **The write-smoke (reserve one title, confirm the row and `tenant_id`, cancel) has NOT been run.** It is warranted, not optional: `app.js` and `catalog.html` are on the reserve path, and every page's init now calls `PageBanner.show()` BEFORE `initNav()`. The diff never touches `Preorders` (`app.js` is +160 and 0 removed, confined to the new `PageBanner` object), and `show()` never throws or rejects, but that is reasoning, not an observation. The agent cannot create a production account, so this is **Rick's**: baseline founding-tenant `preorders` = **3,572**; the newest `usage_events` row was a `visit` at 12:46Z. **UPDATE THIS PARAGRAPH when it is done.** (3) **Chromium only**: not WebKit, not a real iPhone; the bolt and card rely on `clip-path`, gradients and `overflow: hidden`. (4) **No committed spec asserts the banner, the card or the bolt** (the Playwright suite is gitignored); a green suite says nothing else broke, and the evidence for the feature is the local harness. (5) **Production's Lighthouse was not measured**: `lighthouse-auth.mjs` refuses a production URL by design, so the numbers below are staging's.

**Performance, measured, because the first build regressed it.** Lighthouse on staging, banner on vs off, same account: the 11 KB art became the **LCP element on pages with no cover grid**, arriving at the end of the auth/tenant/settings chain. My List mobile was **94 on vs 100 off** (LCP 2.9 s vs 1.5 s) on the first build. Two fixes shipped before promotion: a `<link rel="preload" as="image">` in each page head, and `PageBanner.show()` called FIRST in each init (it reads its config in parallel with auth and paints `default`/`off` without waiting for the tenant; `custom` is the paid tier's and waits for it, and shows nothing if the tenant never resolves). Result: My List mobile **98**, desktop **100**; Subscriptions mobile **98**. **Residual: about +0.7 s mobile LCP (1-2 points) on My List and Subscriptions**, the floor of "read a setting, then fetch and paint an image"; going further means caching the decision in `localStorage`, which adds a stale-config and cross-user hazard for decoration, so it was not done. **Not caused by this work and NOT FILED:** Subscriptions **desktop** scores 78-79 with the banner on AND off (CLS 0.512, identical both ways), measured on a brand-new empty account (F141's own caveat). It is the F141 Pattern B family, uninvestigated.

**Two things this work taught that are worth carrying.** (a) **My List's own layout shift is bimodal**: its content shifts land either in one burst (about 0.0115) or in three (about 0.0057), flipping run to run in BOTH banner states, so a best-versus-best comparison over two runs fails on a coin flip; the harness now compares the best banner-on run to the WORST banner-off run over three. (b) **`.page-header` text must stay out of the way of decoration on a phone**: the first phone screenshot showed the slash cutting through the title, so the accent mark is dropped at <=640px. Method notes: a git-bash CLI arg like `--path=/catalog` is rewritten to `C:/Program Files/Git/catalog` (set `MSYS_NO_PATHCONV=1`; recorded in memory), and a harness that hides an element to measure layout must restore it before taking a screenshot (an empty tablet screenshot was my own test's `display:none`, not a product defect).

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect).** The prior header and table were not miscalculating or hiding anything; Rick wanted different design, and the one defect found along the way (the art becoming the LCP element) was introduced by this work and fixed before it shipped. **F169 remains the next free finding ID.** Plan docs: `docs/page-header-banner.md` (sections 5, 7, 8 hold the performance, card and bolt records) and `docs/table-card.md`. **Promotion-time note for next time:** `app.js` carries `merge=ours`, and the asset `assets/banner-v1.webp` plus its `_headers` line must travel with any cherry-pick of this work; `-v1` is load-bearing, so re-exporting the art REQUIRES `-v2` and updating `PageBanner.DEFAULT_SRC`.

**Last completed work: PROMOTED TO PRODUCTION — F168, the phone drawer carries Welcome (first row) and Sign Out (last row), 2026-09-30 (PR #165, merge `a640a8b`, merged 23:12:19Z; staging code `51d4b06`, docs `63f38b6`).** Rick's explicit `/promote-prod`, after he checked the layout on a phone ("much better format"). **A full merge, not a cherry-pick:** only the F168 commits and two earlier doc records separated `staging` from `main`. **9 code files: `app.js`, `style.css` and the seven nav pages. No schema, no RLS, no Edge Function, no `config.js`.** F168 is now **RESOLVED on BOTH environments**; the desktop nav is untouched.

**Gates.** The unapplied-migration list was empty. **The merge RESULT was hash-asserted per file, not the tips: all nine code files == staging's copy, and `app.js` was NOT discarded by the `merge=ours` driver** (it only fires when both sides changed the file; only staging had since the last promotion). F125 on the committed branch tree: `supabase/migrations/` still 2 files, `config.js` == `origin/main` (prod ref x1, staging ref x0), merge parents exactly `0c53083` (main) and `63f38b6` (staging tip); the PR file list re-read **on GitHub itself** was 13 files (9 code + 4 docs), no `config.js`, nothing under `supabase/`, `MERGEABLE`/`CLEAN`, Cloudflare Pages check passed. **One hiccup, caught by the tell the skill names:** my first `git commit -m` from PowerShell 5.1 carried a multi-line message with embedded double quotes, which the shell split into stray pathspecs, so git refused (`cannot do a partial commit during a merge`) and every assertion after it ran against an UNCHANGED `HEAD`; the blank `git diff --stat` exposed it. Recommitted from a Bash heredoc (`-F -`) and every assertion re-run on the real branch. **Pass multi-line commit messages through a heredoc or `-F`, not PowerShell `-m`.**

**Verified post-deploy, and how.** Against the bytes production actually serves (`curl -L`), on BOTH `pulllist.app` and `rjbookstop.pulllist.app`: **10 of 10 files (`app.js`, `style.css`, `config.js` and the seven pages) byte-identical to `origin/main`**, and the served `app.js` hashes `192477c82c91`, **the same hash staging served when the harness and suite ran**, so production runs exactly the tested bytes. Positive markers: `style.css` `nav-drawer-signout-btn` x3, `calc(100dvh - 150px` x1; `app.js` `nav-drawer-name` x1, `nav-drawer-signout-btn` x1; all seven pages carry `class="nav-drawer-user"` x1 and `nav-drawer-signout-btn` x1. Negative: the superseded bar-growth comment `F168: the bar must CONTAIN` x0, `navUser` x0 in `app.js`; `config.js` prod ref x1, staging ref x0. **Human check: Rick: "PR pulled and showing on phone."** That establishes the new drawer renders on his phone; **his words do not say which page, which account, or whether he tried Sign Out from the drawer, and the harness's real Sign Out click ran on STAGING only, so Sign Out from the phone drawer on production is not independently confirmed.** **Write-smoke (reserve a title) deliberately skipped:** the diff never touches `Preorders` or the reserve path; its `app.js` change (18 lines) is confined to `initNav()`'s name fill, the sign-out binding and the hamburger toggle, confirmed from the diff.

**Finding-ID disposition, in words: closes F168** (a genuine defect: the name was covered by the drawer and the header jumped, which is wrong behaviour, not merely different behaviour) and **consumes no new ID. F169 remains the next free finding ID.** **Residuals, not closed:** the unfiled 641-760 px desktop nav overflow is untouched and still exists; my evidence was Chromium emulation, with Rick's phone check the only real-device one; and the suite that judged this was 148 passed / 2 failed / 1 skipped, the two failures cleared by targeted reruns (see the entry below), not one uninterrupted green run.

**Last completed work: F168 FIXED ON STAGING, 2026-09-30 (`51d4b06`; 9 code files: `app.js`, `style.css` and the seven nav pages; ~~production untouched, so production STILL HAS THE DEFECT~~ PROMOTED TO PRODUCTION the same day, PR #165, see the entry above).** Rick's "close out F168", then his pointer to the Amazon mobile menu ("does something like the screenshot work better?") and "Build the new style menu". **The open phone drawer now carries "Welcome," over the name as its FIRST row and Sign Out as its LAST, under a divider, like the ADMIN block above it.** The bar's own Welcome / Sign Out block is hidden on a phone, so **the bar never changes height, the header never moves and the page is never pushed.** Desktop is untouched. **No schema, no RLS, no Edge Function, no `config.js`.** Full record: `docs/technical-reference.md` § 13 F168.

**A first fix was built, suite-tested and then BACKED OUT before promotion.** Direction (a), `5ca4eb9`, let the bar grow to contain the wrapped row: it closed the defect (suite 150 passed, 1 skipped, 0 failed, 24.2 min) but **measured, it grew the bar 61 -> 128 px and pushed the page down 67 px on every open**, and left Sign Out a small button that wrapped to "Sign / Out". That cost was stated to Rick before he chose. Its one lasting finding: **the old build also jumped the header up 8 px whenever the menu opened**, unreported.

**A real defect in my own new design, caught by the harness before the push:** with Sign Out last, a drawer taller than the screen puts it out of reach, and on a 640x320 screen a hit-test at Sign Out returned **`a.tab-cell.is-active`**, the fixed tab bar (the drawer sits inside `.nav`, a stacking context at z-index 100, so its own 200 cannot beat the tab bar's 150). Fixed with a `max-height` that ends above the tab bar and a self-scrolling drawer.

**Verified.** Harness `playwright/f168-drawer-verify.mjs` (local-only): **533/533 on the working tree AND on the deployed staging bytes**, covering both roles, pages with the magnifier and with the gear, 390 / 360 / 320 px, **no movement of the bar, header or page on open**, a 640x320 landscape case, a real Sign Out click from BOTH the phone drawer and the desktop bar, and desktop at 641 / 700 / 1280. **Negative controls observed red:** 322 fail on the pre-fix tree, 299 on (a)'s tree (including the no-push checks, which had passed on the pre-fix tree and so had never been seen to fail). Three harness flaws were found and fixed, none in the product (a crash instead of a red, a session re-seed that made "signed out" unpassable on any tree, a `< 24` px threshold against a 24.3 px line). Unit 321/321; all seven nav blocks and footers hash identically; served `app.js` == committed. Screenshots inspected. **Full suite on the deployed fix: 148 passed, 2 failed, 1 skipped, 25.9 min (the launcher's "exit code 0" notice was wrong; the log read `EXIT=1`).** The two failures: **spec 18 A3 was a STALE TEST** (it asserted `.nav-user` has a box below the header, which the fix removes) and **my earlier claim that no spec touches the hamburger was WRONG**, from a search tool that skips the gitignored Playwright folder; A3 was rewritten for the new contract and negative-controlled (red on the pre-fix bytes with `Received: 8`, the old 8 px jump), spec 18 is 13/13. **Spec 10** failed twice on `net::ERR_NAME_NOT_RESOLVED` (a DNS error on the test machine) and reran 8/8. **Not one uninterrupted green run**: 148 passed, then two failures cleared by targeted reruns against the same bytes.

**Stated plainly, not glossed.** (1) **Chromium phone emulation only: NOT WebKit, NOT iOS standalone mode, NOT a real phone**, which is where Rick photographed the defect; a real-phone check is owed. (2) The Playwright suite is gitignored, so nothing in git asserts any of this; the evidence is the local harness and the rewritten A3. (3) The unfiled 641-760 px desktop nav overflow is untouched and still exists. ~~**Not promoted: Rick's explicit `/promote-prod` is required, and `app.js` is in the diff, so step 2 must assert its merge RESULT (the `merge=ours` driver has dropped it three times).**~~ **SUPERSEDED the same day: promoted, PR #165; the `app.js` merge-result assertion WAS run and the driver discarded nothing.** **Finding-ID disposition: closes F168 on staging, consumes no new ID; F169 remains the next free ID.**

**Last completed work: PROMOTED TO PRODUCTION — S2b, the `Admin ▾` NAV GROUP, 2026-09-30 (PR #164, merge `0c53083`, merged 17:02:16Z; staging `4bf08c5`; 9 files, +270/-30).** ~~GREEN on STAGING, production untouched, NOT promoted~~ **SUPERSEDED the same day by the promotion paragraph below.** Rick's request ("Apply the proposed nav setting for admin users", from the Nav rework board of the Admin Settings mockup). **No schema, no RLS, no Edge Function, no `config.js`.** Desktop nav is now Catalog / My List / Subscriptions / This Week plus one `Admin ▾` disclosure holding Dashboard, Analytics, a divider and Settings; below 640px the button is hidden and the three links list flat in the hamburger drawer under a small ADMIN label. **The drawer layout was NOT in the mockup — my call, chosen for one tap fewer to Settings (the header gear self-gates on `#search`'s absence, so the four customer pages have no other route); confirm it on a real phone.** `NavAdminGroup` in `app.js` (a disclosure, deliberately not an ARIA menu: `aria-expanded` on a button owning plain links; click, outside click, Escape with focus return, and Tab-out all close it — Escape is listened for on the document because Safari does not focus a button on click); `initNav()` reveals the one group `<li>`; the current-page marking now also lights the button. The nav block hashes identically across all seven pages.

**Verified.** Local harness `playwright/s2b-admin-nav-verify.mjs` (local-only, `f149-maintenance-verify.mjs` convention; password grant, not a magic link): **64/64 against the unpushed working tree served locally, and 64/64 again against the deployed staging bytes**, 0 uncaught page errors, both throwaway users torn down and re-read (0 left). It checks the exact row, panel order and targets, panel flush under the bar (within 2 px) and on top, each close path, the current-page tint on admin/analytics/settings, a non-admin seeing exactly four links, the panel inside the viewport from 641 to 1440 px, and the phone drawer for admin and customer; screenshots inspected. **Full suite: 150 passed, 1 skipped, 0 failed, exit 0, 23.2 min** (from the log's own summary line, not the launcher's exit notice), teardown restored `catalog_filters` (167 bytes) and deleted its synthetic tenant. The one skip is consistent with spec 15's last-day-of-month self-skip (today was 2026-09-30); the line reporter does not name it, so that is inferred. Unit 321/321. Served bytes confirmed on the plain URL first (`NavAdminGroup` x1, `.nav-group-menu` in `style.css`, `class="nav-group"` on all seven pages, the old flat admin `<li>` x0).

**Stated plainly, not glossed.** (1) **No committed spec asserts the nav group** (the Playwright suite is gitignored anyway); a green suite says nothing else broke, and the evidence for the feature itself is the local harness. (2) **Chromium only** — not WebKit, not a real iPhone or iPad. (3) **A recorded claim was wrong and is corrected in the plan:** it said nothing references `#nav-analytics`, but each page's own script still sets it visible; the `<li>` keeps its id so that code stays a live no-op. (4) **Unfiled, Rick's call: the nav row is wider than the window between about 641 and 760 px** — the "Welcome / Sign Out" block does not fit. PRE-EXISTING and measured against `HEAD`, where the flat seven-link row needed **833 px (catalog) / 930 px (admin)**; the new row needs **761 px**, so 800 px and 900 px now fit and only 641-760 px still overflows. Opening the panel adds no overflow at any width. (5) **The screenshot Rick attached was not visible to me; I built from the mockup board.** ~~**Promotion is a separate, explicitly requested step, and needs care:** it touches `app.js`, which carries `.gitattributes` `merge=ours`, so `/promote-prod` step 2 must assert the merge RESULT for `app.js` (the driver has dropped it three times).~~ *(Done the same day; see the next paragraph. The `app.js` merge-result assertion WAS run and the driver discarded nothing — only staging had changed `app.js` since the previous promotion's merge, so `ours` was never invoked.)*

**Promotion and production verification (PR #164, Rick's explicit `/promote-prod`).** A full merge, not a cherry-pick: only 3 commits separated `staging` from `main` (this feature and two doc records). **Gates:** the unapplied-migration list was empty; the merge RESULT was hash-asserted per file, all 9 code files == staging's copy (`app.js`, `style.css`, the seven pages); F125 on the committed branch tree: `supabase/migrations/` still 2 files, `config.js` == `origin/main` (prod ref x1, staging ref x0), merge parents exactly `4d10fb7` (main) and `eccac6c` (staging); the PR file list re-read **on GitHub itself** was 12 files (9 code + 3 doc), no `config.js`, nothing under `supabase/`, `MERGEABLE`/`CLEAN`, Cloudflare Pages check passed. **Verified post-deploy against the bytes production actually serves, on BOTH `pulllist.app` and `rjbookstop.pulllist.app`:** `app.js`, `style.css`, `config.js` and the seven nav pages all **byte-identical to `origin/main`**; `const NavAdminGroup` x1, `NavAdminGroup.mount(nav)` x1, `NavSettingsPlaceholder` x0, `.nav-group-menu` x12 in `style.css`, `class="nav-group"` on the served catalog, the old flat admin `<li>` x0; `config.js` prod ref x1, staging ref x0. **Write-smoke deliberately skipped:** the diff never touches `Preorders` or the reserve path (nav markup, one nav helper, CSS), the disposition PRs #141/#145/#147/#149-#154 record. **Human check:** Rick posted an iPhone screenshot of the open drawer the same afternoon, showing the flat ADMIN / Dashboard / Analytics / Settings layout rendering as designed; **it does not show which environment it was taken on**, so it is evidence the layout works on a real phone, not a production check. ~~**The production desktop dropdown has not been reported back by Rick.**~~ **Rick confirmed the production desktop dropdown works ("Prod desktop is working fine", 2026-09-30).** His words establish that it works; they do not say which pages or accounts he tried.

**Found AFTER promotion, PRE-EXISTING, and FILED as F168 the same day (Rick: "File it").** *(This heading read "unfiled ... (Rick's call)" until he answered.)* The same screenshot shows the open phone drawer covering the "Welcome, name" half of the Welcome / Sign Out row, so only Sign Out is visible. **Measured against `HEAD` before S2b, for a customer AND an admin, at 390 and 360 px: identical.** The wrapped `.nav-user.open` row overflows the fixed 60 px `.nav-inner` (it hangs 57 px below the bar at 390 px, 74 px at 360 px) and the drawer, absolutely positioned at `top: 100%` of `.nav-inner`, lands on it: **83-88% of the Welcome text is covered, a tap on it hits the drawer, Sign Out stays tappable.** S2b did not cause it; it only made the ADMIN drawer taller (bottom edge 384 -> 455 px, the Welcome row unmoved). Fix direction, not built: let `.nav-inner` grow to contain the wrapped row on mobile, or move Welcome / Sign Out inside the drawer; both need a real-device check because the tab-bar work (`mobile-nav-tab-bar.md`) re-ordered this header. Sits beside the unfiled 641-760 px desktop overflow above. *(Fixed on staging 2026-09-30 as the second of those, `51d4b06`; see the entry at the top of this list.)*

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect)** — the flat links were not miscalculating or hiding anything, and S2b is a nav restructure Rick wanted. The phone-drawer overlap above is now **FILED as F168**; the narrow-width overflow in (4) is still **unfiled**. **F169 is now the next free finding ID.** *(This sentence read "both unfiled ... F168 remains the next free finding ID" until Rick said "File it".)*

**Last completed work: PROMOTED TO PRODUCTION — Analytics "Visits" replace password-only "Logins", 2026-09-30 (PR #163, merge `4d10fb7`; staging `0201660`).** Rick's report: Customer Activity showed Brian Moss with 0 logins and Last Seen Sep 29. The `login` event fired **only** in `Auth.signIn()` (email + password), so magic-link sign-ins and every return visit on a persisted session were never counted (production held 53 logins against 1,669 reserves). **Now:** `initNav()` calls `UsageEvents.visit()` (`app.js`), which logs a `visit` event on the first signed-in page load after **30 min** of inactivity, tracked per user in `localStorage` (`pl_last_activity_<userId>`); if storage is unavailable nothing is logged (an under-count over a per-page count), and it is skipped while impersonating. `analytics.html`'s KPI tile and Customer Activity column read **Visits**; `login` events are still written, just no longer displayed. **`app.js` +25, `analytics.html` 8 lines changed. No schema (`event_type` is free text, no CHECK), no RLS, no Edge Function, no `config.js`.** A full merge: those were the only code differences between `main` and `staging`, and both merged as staging's copy (hash-asserted; `app.js` was not discarded by `merge=ours`, since only staging had changed it).

**Verified.** Staging: local harness `playwright/visits-verify.mjs` 9/9 in a real browser (1 visit on first load with the correct `tenant_id`, 0 on two further pages, a 2nd after 31 min, none after 29 min, Visits labels, no page errors, teardown 0 profiles / auth 404); targeted specs 10/11/18 29 passed; **full suite 150 passed, 0 failed, 1 skipped (spec 15's last-day-of-month self-skip), exit 0, 24.4 min**. Production: `app.js`, `analytics.html` and `config.js` served on BOTH `pulllist.app` and `rjbookstop.pulllist.app` are **byte-identical to `origin/main`**; `u.logins` x0 in the served `analytics.html`; `config.js` staging ref x0; and **2 real `visit` rows already in production `usage_events`** from two different customers within ~20 minutes of deploy, both on the founding tenant. Rick confirmed Visits show on production. **Write-smoke deliberately skipped:** the diff never touches `Preorders` or the reserve path (confirmed from the diff). **Known effects, stated to Rick:** visits count from 2026-09-30, so the first cycle-over-cycle delta reads as a jump; the count is per browser (phone + laptop within 30 min = 2).

**Finding-ID disposition: No finding ID consumed (feature build, not a defect)** -- the `login` event recorded exactly what its code said; Rick wanted a different measure. **F168 remains the next free ID.**

**Last completed work: PROMOTED TO PRODUCTION — F166, the arrivals admin layout shift, 2026-09-29 (PR #162, merge `74ccb7e`, merged 2026-09-30T00:06:16Z; staging code `ee401ed`).** Rick's explicit `/promote-prod`. **A full merge, not a cherry-pick:** the only code difference between `main` and `staging` was `arrivals.html`, so the merge carried exactly it plus 3 doc files. **`arrivals.html` +68/-12. No schema, no RLS, no Edge Function, no `config.js`, no other page.**

**Gates.** The step-0 unapplied-migration list was empty (so 0b had nothing to check). The merge RESULT was asserted per file, not the tips: `arrivals.html` == staging (blob `fc5ad3a509`), and `app.js`, `mylist`, `admin`, `catalog`, `settings`, `subscriptions`, `analytics` and `style.css` are identical on both branches, so the `merge=ours` driver had nothing to discard. F125 on the branch tree: scope 4 files, `supabase/migrations/` still 2, `config.js` == `origin/main` (prod ref x1, staging ref x0), merge parents `af6116a` (main) and `f196a14` (staging tip). The PR file list re-read **on GitHub itself** was 4 files, `MERGEABLE`; it read `UNSTABLE` for about a minute while Cloudflare's preview check ran and settled to `CLEAN` (the check passed).

**Verified post-deploy against the bytes production actually serves, on BOTH `pulllist.app` and `rjbookstop.pulllist.app`:** `arrivals.html`, `app.js`, `catalog`, `admin`, `mylist`, `settings`, `subscriptions`, `analytics`, `style.css` and `config.js` all **byte-identical to `origin/main`** (and the served `arrivals.html` hashes the same as staging's, `2826b7c967`); positives `function mountStage` x1, `mountStage();` x1, the `renderReconciliation(shipment, preorders, preRes.error, names)` call x1, `gridHost.id = 'store-grid'` x1; **negatives x0**: `await renderReconciliation` and `async function renderReconciliation`; `config.js` prod ref x1, staging ref x0. **Live check, Rick's own production Lighthouse readout after the merge: CLS 0.001, FCP 0.8 s, LCP 2.7 s, TBT 0 ms, Speed Index 1.0 s.** **Stated plainly: the paste did not say which page, account or form factor, and gave no Performance score**, so it is consistent with the fix (CLS was the whole loss) and is not a like-for-like production before/after; there is no production "before" reading taken this session. **I could not run my own probe on production: `lighthouse-auth.mjs` is staging-only by design** (it refuses a production URL and creates a user), so Rick's readout is the only production measurement. **Write-smoke deliberately skipped, and why:** the diff is `arrivals.html` only and touches the admin Store Manager view; it never changes `Preorders` or any customer write path (the F156 rejection handler in that file is unchanged, confirmed from the diff).

**Print Store Report: CONFIRMED on production by Rick the same evening ("Store Report also prints correctly")** -- the one path nobody had exercised (on staging it was inferred from the CSS, not run). His first reply named **Print Catalog**, which is a different print (`admin.html`, Ordering > Paper Orders, untouched by F166) and was not counted as this confirmation; he then confirmed the Store Report itself. What his words establish is that it prints correctly; they do not say what he looked at in the preview. **Still not measured: the production panel's real size**, expected to be larger than staging's (his CLS 0.001 readout suggests it did not matter).

**Finding-ID disposition, in words: closes F166** (a genuine defect: the view visibly shifted, and the old behaviour was wrong, not merely different) and **consumes no new ID**. F166 is now RESOLVED on BOTH environments. **F168 remains the next free ID.**

**Prior entry, the same session (staging only), kept for its measurements.** *(Its header read "FIXED ON STAGING ... production untouched, so production STILL has the defect" until the promotion above.)* **Last completed work: F166 FIXED ON STAGING, 2026-09-29 (`ee401ed`; `arrivals.html` only, +68/-12).** Rick's request ("F166: Arrivals admin layout shift fix"). The admin (Store Manager) view of `arrivals.html` moved `#arrivals-container` three times as the toolbar + week nav, the empty reconciliation panel, and the filled panel each arrived above it in a frame of their own.

**The filed diagnosis was incomplete, and that decided the design.** The toolbar + week nav were 0.088 of the 0.208 desktop total and none of the three filed directions (skeleton / panel below the grid / collapse) touches them. **Chrome scores a moving container by its own box whatever is inside it**, so batching the reveals into one frame would only have made one larger shift. **What landed: the container never moves.** `mountStage()` re-parents the existing toolbar / week-nav / panel nodes (same nodes, listeners survive) into `#arrivals-container` in front of a `#store-grid` host; `loadStoreWeek()` does every await first (customer names joined the `Promise.all`; `renderReconciliation()` is now synchronous) and writes everything in one synchronous block. Customer and impersonation paths untouched.

**Measured.** Panel size was an input, not luck (temporary exception rows, K = 0 / 2 / 12): CLS before **0.161 / 0.208 / 0.439 desktop, 0.295 / 0.395 / 0.573 mobile**; after **0.003 and 0.018 at every size**. Lighthouse admin **91 / 86 -> 99, 98 / 97, 97** (two runs after), which matches the customer view. **The filed 78 / 75 (CLS 0.614 / 0.503) did NOT reproduce**; CLS scales with panel height, so the filing's panel was bigger than today's data produces (which panel is not known). **Verified against the deployed bytes** (served == committed blob `2826b7c967e7`): 12/12 CLS and 13/13 behaviour checks, inspected before/after screenshots identical, **full Playwright suite 151 passed, 0 failed, 0 flaky, exit 0, 21.4 min**, unit 321/321, teardown clean (re-read).

**Stated plainly, not glossed.** (1) No committed spec asserts a layout shift (F141's situation); the CLS evidence is the local harness `playwright/f166-arrivals-admin-cls-verify.mjs` only. (2) **The Print Store Report button was not clicked**; the print path is inferred from the CSS, not exercised. (3) A 0.018 mobile residual remains (a wrapping subtitle; cause consistent with the screenshot, not isolated) and the week-nav shift is unchanged from before; both in § 13. (4) **Production's panel holds real exceptions and is bigger than staging's, so re-measure after promotion.** ~~**Not promoted -- Rick's explicit request required.**~~ **PROMOTED the same evening: PR #162 (see the entry above).**

**Finding-ID disposition, in words: No new ID consumed** (this closes F166, which already owns the work). **F168 remains the next free ID.** ~~**Still owed by Rick:** whether to promote F166.~~ **Answered: promoted, PR #162.** *(A background launcher's "completed, exit 0" notice was checked against the suite log rather than trusted, per the note in § Smoke Test Suite; it was genuine this time.)*

**Last completed work: PROMOTED TO PRODUCTION — mobile tab bar auto-hide, 2026-09-29 (PR #161, merge `af6116a`, merged 23:00:50Z; staging `4a1c795`).** Rick's explicit request ("Promote auto-hide"). **A full merge, not a cherry-pick:** the only code differences between `main` and `staging` were `app.js` and `style.css`, plus 3 doc files. **`app.js` +44/-0 (purely additive), `style.css` +11/-0. No schema, no RLS, no Edge Function, no `config.js`, no HTML page.**

**Gates.** The step-0 unapplied-migration list was empty. **The `merge=ours` trap was checked, not assumed:** `app.js` merged as STAGING's copy because only staging had changed it since the previous promotion -- git invokes the `ours` driver only when BOTH sides changed a file, which is the shape of the three earlier incidents -- and that was asserted by hash on the merge result. `main`'s `app.js` was byte-identical to staging's copy just before the feature (`ecb05fd`) and the diff has 0 removed lines, so the merge carried the auto-hide and nothing else. All eight HTML pages were identical on both branches; `supabase/migrations/` still 2 files; `config.js` prod ref x1, staging ref x0; the PR file list re-read **on GitHub itself** was 5 files, 2 of them code, `MERGEABLE`/`CLEAN`.

**Verified post-deploy against the bytes production actually serves, on BOTH `pulllist.app` and `rjbookstop.pulllist.app`:** `app.js`, `style.css`, `catalog`, `arrivals`, `admin`, `mylist`, `settings`, `subscriptions`, `analytics` and `config.js` all **byte-identical to `origin/main`**; positives `_autoHide` x2 (definition and call), `this._autoHide(bar)` x1, `THRESHOLD = 8` x1, `'pageshow'` x1, and `style.css` `.tab-bar.is-hidden` x2 (the hide rule and its `:focus-within` reveal), `prefers-reduced-motion` x3; `NavSettingsPlaceholder` x0; `config.js` prod ref x1, staging ref x0. **One count run down rather than waved through:** `getReservedPublishers` reads x4 in the served `admin.html`; all four are comments and **0 are in code**, the same as PR #159's record, and that file is not part of this diff. The deploy had propagated by the first poll. **Live check: Rick, on production, after the merge: "PR merged and looks good - works as expected."** That shows `app.js` loaded, the bar mounted and `_autoHide` ran on his device; it does not exercise the reserve path.

**Write-smoke deliberately not run, and why:** the diff is confined to `TabBar` and one CSS block and never touches `Preorders` or any write path -- confirmed from the diff (+44/-0, no line outside `TabBar`) -- the PR #152 disposition for an `app.js` change. **Unconfirmed, stated plainly:** whether "works as expected" covered his **Home Screen app**, and whether the bar half-way up the screen has recurred. He promoted before testing staging as a Home Screen app, so that test is still undone, and the standalone-mode symptom remains **not reproduced by me and not diagnosed**. If it recurs, that is the moment to file it, against a real device.

**Finding-ID disposition, in words: No finding ID consumed (feature build, not a defect)** -- the pinned bar was specified behaviour and this is different behaviour Rick wanted. **F166** (the Arrivals admin layout shift) stays open. **F168 is the next free finding ID.**

**Last completed work: MOBILE TAB BAR AUTO-HIDE, GREEN on STAGING, 2026-09-29 (`4a1c795`; `app.js` +44, `style.css` +11; production untouched).** Rick's request after an iPhone screenshot of the catalog: the bottom bar should **hide on scroll down and return on scroll up** (his answer to "what should it do"). Nothing hid it before: it was `position: fixed` by design and `docs/mobile-nav-tab-bar.md` specifies no hiding (addendum § 7.3 added). `TabBar._autoHide()` decides when; `.tab-bar.is-hidden` (<=640px) is the slide (`translateY(100%)`, 0.22 s). **Rules, each with a reason:** an 8 px threshold so jitter does not flicker it; always visible in the top 60 px and the last 24 px of the page; iOS rubber-band overscroll (`y < 0` or `y > max`) ignored; **frozen while a text field has focus** so scrolling results while typing does not hide navigation; re-shown on `pageshow` (a back/forward-cache restore can return a stale hidden state); no animation under `prefers-reduced-motion`; revealed to keyboard users by `:focus-within`; the reserved 84 px body padding is unchanged so nothing reflows.

**Verified.** Local harness `playwright/tabbar-autohide-verify.mjs`, iPhone 15 emulation, catalog and arrivals: **RED on staging's old bytes (6 failures: the bar never hid), GREEN after (27 checks)**, run only after the new bytes were confirmed served on the plain URL (`_autoHide` x2 in `app.js`, `.tab-bar.is-hidden` in `style.css`). Hides on a 700 px scroll down, returns on a 90 px scroll up, **3 px jitter = 0 class changes**, visible at the top and at the very bottom, padding still 84 px, the magnifier-focus freeze and re-hide after blur, desktop untouched (`display:none`, class unchanged). The reduced-motion check passed vacuously on the old code (no animation existed), so it was **paired with a control**: normal motion reads `0.22s`, reduced motion `0s`. Teardown re-read clean. **Full Playwright suite: 151 passed, 0 failed, 0 flaky, exit 0, 21.9 min, run against the deployed staging bytes after the push; teardown restored catalog_filters (167 bytes) and deleted its synthetic tenant.**

**⚠️ HONEST LIMITS, stated plainly.** (1) All of this is **Chromium iPhone emulation only**: NOT WebKit and NOT iOS standalone (Home Screen) mode, which is the environment Rick reports from. (2) **The symptom in his screenshot is NOT fixed and NOT diagnosed.** On his Home Screen app (production) the bar is drawn about half-way up the screen with no top nav and stays wrong until the app is closed; in Brave on staging he does not see it. Production and staging serve **byte-identical** `app.js`, `style.css` and `catalog.html` (asserted on the PR #160 promotion), so it is not a code difference between environments; it points at Home Screen (standalone) mode. No page has a manifest or `apple-mobile-web-app-capable`, and a recent iOS opens such a bookmark as a bare web app with no Safari chrome, which is why his screenshots show none. **This change may not affect it either way.** (3) Whether hiding the bar happens to cure the stuck position is knowable only on his phone.

**Next step, Rick's:** add **staging** to the Home Screen (Share -> Add to Home Screen from Safari) and see whether the bar goes wrong there too. If it does, it is a standalone-mode defect to file and diagnose against a real device, not from a desktop harness; if it does not, the difference is something else about the production icon (an old cached shell) and the first move is to delete and re-add it. **Finding-ID disposition: No finding ID consumed (feature build, not a defect)** -- the pinned bar was specified behaviour and this is different behaviour Rick wanted. The standalone mispositioning is **unfiled** pending that test. **F168 remains the next free finding ID.** ~~**Not promoted** -- Rick's explicit request.~~ **SUPERSEDED the same evening: promoted, PR #161 (see the entry above).**

**Last completed work: PROMOTED TO PRODUCTION — F167, the reconciliation-row phone layout fix, 2026-09-29 (PR #160, merge `bc02f18`; staging code `f314af6`).** Rick's explicit request ("looks good on staging... promote F167"), merged 22:12:48Z. **A full merge, not a cherry-pick:** the only code difference between `main` and `staging` was `arrivals.html`, so the merge carried exactly it plus 5 doc files. **`arrivals.html` only, +16/-2, CSS only. No schema, no RLS, no Edge Function, no `config.js`, no other page.** **Gates:** the step-0 unapplied-migration list was empty; the merge RESULT was hash-asserted (not the tips): `app.js`, `mylist`, `admin`, `catalog`, `settings` and `style.css` are identical on both branches, so the `merge=ours` driver had nothing to discard, and `arrivals.html` == staging; `supabase/migrations/` still 2 files; `config.js` prod ref x1, staging ref x0; the PR file list re-read **on GitHub itself** was 6 files, one of them code, `MERGEABLE`/`CLEAN`.

**Verified post-deploy against the bytes production actually serves, on BOTH `pulllist.app` and `rjbookstop.pulllist.app`:** `arrivals.html`, `app.js`, `catalog.html`, `admin.html`, `mylist.html`, `settings.html`, `style.css` and `config.js` all **byte-identical to `origin/main`**; positives `flex: 1 1 18rem` x1, `overflow-wrap: anywhere` x2, `F167: a real basis` x1, the corrected F156 comment x1; **negative: the old bare `flex: 1;` inside `.recon-row-title` x0**; `config.js` prod ref x1, staging ref x0. **One grep count was run down rather than waved through:** `overflow-wrap: anywhere` reads x2 where a reader might expect x1 -- it was **0 before this change and both hits are this change's** (the rule and its own explanatory comment; comments ship in the HTML, the PR #151/#153/#154 shape). The deploy had propagated by the first poll, about six minutes after the merge. **Write-smoke deliberately skipped, and why:** the diff is CSS on an admin-only page and never touches the customer reserve path, the disposition PRs #141/#145/#147/#149-#154 record, confirmed from the diff itself. **Not yet reported back:** Rick opening the same admin row on his iPhone against production; his original screenshot came from there, so that is the live acceptance check.

**Finding-ID disposition, in words.** **Closes F167** (a genuine defect, fixed and now resolved on both environments) and consumes **no new ID**. **F166 stays open** (the panel's layout SHIFT; not fixed by this). **F168 is the next free finding ID.** **Open, unfiled, not yet understood:** the same evening Rick sent an iPhone screenshot (6:14 PM) of `catalog.html` with the bottom tab bar drawn about half-way up the screen and no top nav; he first put it down to deploy propagation, then reported it "still an issue". The tab bar is `position: fixed; bottom: 0` and the nav `position: sticky; top: 0`, with no hide-on-scroll logic anywhere in `app.js`, `style.css` or `catalog.html` (`docs/mobile-nav-tab-bar.md` specifies none). It is NOT reproduced and NOT diagnosed: whether he expects an auto-hide (a feature) or is seeing a stuck viewport (a bug) is unanswered. *(Answered later the same evening: he wants **hide on scroll down, return on scroll up** -- built on staging, see the MOBILE TAB BAR AUTO-HIDE entry above -- and the mispositioned bar appears on his **Home Screen app (production)** only, not in Brave on staging, and stays wrong until the app is closed.)*

**Last completed work: PRODUCTION PERFORMANCE READINGS INTERPRETED, F166 FILED, F167 FIXED ON STAGING, 2026-09-29 (`f314af6` code; `5eee3bd` F166; staging only, production untouched).** Rick reported production Lighthouse readings after PR #159 (catalog 92 desktop / 75 mobile; Arrivals 84 impersonating / 69 as Admin; My List 77 / 87) and then an iPhone screenshot of a crushed admin row. **Outcome:** (1) **Catalog 75 is NOT production-specific and NOT a PR #159 regression** -- staging measured from Rick's own machine also scores 75 (FCP 2.9 / LCP 5.1 s against production's 2.8 / 5.4 s), and production and staging public pages are indistinguishable from mine. The loss is LCP: the first cover is `loading="lazy"`, JS-built, no `fetchpriority`; about 2.3-2.7 s of a 3.1-3.5 s LCP is the sign-in -> tenant -> query -> render chain, not the image. A cold cache costs ~10 mobile points; the rest is his machine. (2) **Arrivals as Admin is a real defect: F166** (CLS 0.614 desktop / 0.503 mobile, identical with zero reservations), filed, NOT fixed. (3) **My List 77 / 87 are the F161 mechanism** (the 2-row probe scores 78, the 3-row curve 89-90). (4) **F167 -- the crushed row on an iPhone -- filed and fixed on staging:** `.recon-row-title` `flex: 1` (basis 0) never forced a wrap; now `flex: 1 1 18rem` + `overflow-wrap: anywhere`, CSS only, +16/-2. **Verified:** harness RED (7 failures) on the live staging bytes before the fix, GREEN (21/21) after, the new bytes confirmed served on the plain URL first; screenshots inspected at 393 and 320; **full Playwright suite: 151 passed, 0 failed, 0 flaky, exit 0, 21.9 min, run against the deployed staging bytes after the push; teardown restored cleanly.** ~~**Not promoted** -- Rick's explicit request, one file, cherry-pick safe.~~ **SUPERSEDED the same evening: promoted, PR #160 (see the entry above).** **Finding-ID disposition:** F166 filed (open); F167 filed and resolved on staging (a genuine defect -- text unreadable on the shop-floor device -- so it consumed an ID, the F154 disposition); **F168 is the next free ID.** **Method notes worth keeping:** (a) Lighthouse's own scorer was checked against a saved report before it was used on Rick's numbers (97 = 97; his 75 reproduced exactly); (b) a probe that keeps a warm HTTP cache flatters LCP/FCP-driven scores by ~10 points but not CLS-driven ones -- F161's conclusion stands; (c) a background launcher's "completed, exit 0" notice arrived seconds after a 23-minute suite started -- it was the launcher shell, not the suite; only the log's own `N passed` counts; (d) a geometric box-overlap check passed on the broken build while the text visibly overlapped, so the overflow check carries the weight. **Still owed by Rick:** F166's disposition to fix (three candidate designs in § 13), and whether to promote F167 (answered: promoted, PR #160).

**Last completed work: SESSION D (F161) — MEASURED, ROOT CAUSE FOUND, 2026-09-29. Measurement only; no code or data changed; no finding ID consumed (F161 owns it).** The leading hypothesis (the heavy account's data volume) is **REFUTED**. On production, `mylist.html` scores 78 for Rick's account because that account has **exactly 2 current-month main-table rows**, not because it holds 1,864 reservations or renders 1,187 cards. Desktop CLS goes 0.04 -> 0.46 (20.3 of the 21 points lost; TBT 0) when the main table has 1-3 rows: the F141 `100vh` loading placeholder collapses while `#month-arrivals-section`, which sits BEFORE `#list-container`, pops in above it, and the footer lands inside the viewport. **Proven by separating the two variables:** a 2-row / 36-card account scores 79; a 5-row / 1,185-card account scores 98; the 0-5 row curve is 100 / 78 / 79 / 89-90 / 99 / 99. **6 of production's 24 reserving accounts are in the trigger range today**, and every customer passes through it early each month, so the exposed population is desktop customers with 1-3 reservations, not one heavy account. A residual of F141's fix; mobile is unaffected. **Volume's real but small cost:** mobile TBT 4 -> ~200 ms at ~8,700 DOM elements (3-4 points). Method notes worth keeping: (1) **my first design had a confound** (small = 5 main rows, heavy = 2) that would have "confirmed" volume; it was caught by reading the layout geometry, not the score, and fixed with a 2x3 grid. (2) The synthetic probe reproduced both scores Rick had reported (98 and 78), which is what made its deltas trustworthy. (3) Staging had only 37 past-on-sale catalog rows, so 679 temporary `ZZTEST161-` rows were created and removed; every run's teardown was re-read (0 preorders, 0 profiles, auth 404, catalog back at 8,576, 0 orphans). **Still owed:** Rick's own DevTools per-metric readings on production. **Fix (not started, F141 territory):** reserve or move the arrivals section, and/or hold the list's min-height for short non-empty lists. Record: `docs/technical-reference.md` § 13 F161.

**Last completed work: PROMOTED TO PRODUCTION — Admin Settings, the F72 tier mechanism, the Q8 default, F153/F154, 2026-09-29 (PR #159, merge `5b661ff`; staging tip `4b4f132`; functional staging commits `cd88153` S2, `886cab0` S4, `71ce076`, `e64f3d8` Q8).** Rick's explicit `/promote-prod`, and his choice of a **full `staging → main` merge** (149 commits ahead) over a cherry-pick. **12 non-doc files:** `settings.html` (new), `app.js`, `catalog.html`, `admin.html`, `mylist.html`, `arrivals.html`, `subscriptions.html`, `analytics.html`, `index.html`, `style.css`, and the SOURCE of `register-tenant` / `register-customer`. What it means in one breath: tenant-wide catalog visibility filters govern both the customer catalog and the Print Catalog; the hardcoded 7-reservation publisher bar is deleted (**F160's fix is live**); with nothing saved only titles whose FOC is earlier than today are hidden (Q8); F72's `Tier` gating is live for the free tier and unchanged for `rjbookstop` (`plan='pro'`).

**⚠️ THE `merge=ours` DRIVER DISCARDED `app.js` A THIRD TIME** (after PRs #149 and #152), caught only because step 2 asserts the merge RESULT: it read `merge result == MAIN`. Restored from `origin/staging` as its own visible commit `f219eec`; the branch's `app.js` then hash-equalled staging's (`b1ce2ea0a0`). Had it shipped, `catalog.html`, `settings.html` and `admin.html` would have called `CatalogFilters`, `Tier` and `NavSettingsLink` from an `app.js` that defines none of them. Four doc conflicts resolved to staging's copies after reading the 42 main-only lines: every one was a stale predecessor (including a `prod=PENDING` on main for a function applied since 09-05).

**Verified post-deploy, and how.** (1) **Served bytes on BOTH `pulllist.app` and `rjbookstop.pulllist.app`**: ten files (`app.js`, `catalog`, `admin`, `settings`, `mylist`, `arrivals`, `subscriptions`, `analytics`, `style.css`, `config.js`) **byte-identical to `origin/main`**; positive markers `const CatalogFilters` ×1, `focMode: 'today',` ×1, `const Tier` ×1, `NavSettingsLink` ×1, `PostAuthRedirect` ×1, F162 wrapped `get_ordered_codes` ×2; negatives `NavSettingsPlaceholder` ×0, `getReservedPublishers` and `MIN_RESERVED` in code ×0, unwrapped `get_ordered_codes` ×0; `config.js` prod ref ×1, staging ref ×0. (2) **`index.html` is NEVER byte-equal to main and that is not drift:** Cloudflare's Email Address Obfuscation rewrites the `mailto:` link with a fresh random key per request (two fetches of the apex differ from each other). Strip that one anchor and the injected `email-decode.min.js` script and all four fetches hash to main's (`38f3cd082944`). **A future served-bytes check must normalise this or it will report a false FAIL.** (3) **Write-smoke RUN, not skipped** (this diff touches `catalog.html`/`app.js`, on the reserve path). Rick reserved and cancelled live; read-only from the database: `usage_events` shows `reserve` at 17:21:48Z and `cancel` at 17:22:00Z, both `tenant_id` = `rjbookstop`; founding-tenant preorders back at the 3,494 baseline; and the promotion's `app.js` diff contains no line in `Preorders.add`/`cancel`, so the `tenant_id` write path is the code already live. **Honest limit: the row itself was deleted by the cancel, so "landed with the correct `tenant_id`" rests on the logged event and unchanged code, not on reading the row.** (4) Rick's live check: the Print Catalog prints **50 pages at 100%**, matching the measured 2,215 rows.

**Finding-ID disposition, in words.** The promotion itself consumed **no new finding ID** (Admin Settings is a feature build Rick wanted, not a miscalculation). It **closes F160** (a genuine defect: a blank Print Catalog) on production, so F160 is fully RESOLVED on both environments, and promotes **F154**'s client fix. **F153 is promoted as SOURCE only:** the `register-tenant` Edge Function is NOT deployed on production. ***(Superseded 2026-10-06: deployed as `register-tenant` v11 in session G-B, PR #171; see the entry at the top of this section.)*** F164 (cross-tenant preorders) and F165 (withdrawal detection fires by import timing) were filed during this work and **remain open**; F146's clear half and F147's mark path were exercised on staging only.

**Deliberately not done / carried forward.** (a) **No Edge Function was deployed.** Production runs `register-tenant` from the 2026-09-02 S0 deploy and a pre-S2a `register-customer`; F153's invite email and F72 S2a's tenant-aware email are staging-only until Rick deploys them (read live `verify_jwt` first, F93). ***(Superseded 2026-10-06: both deployed to production in session G-B, `register-tenant` v11 and `register-customer` v34, `verify_jwt` read live and preserved; see the PR #171 entry.)*** (b) **F165's interim before the November new-month import:** run it with `--no-write` first and read the candidate list; the mark step writes with no prompt. (c) S2b (the `Admin ▾` dropdown grouping) and the `isStandardCoverType()` migration stay deferred. ***(Corrected 2026-09-30: S2b is BUILT and PROMOTED TO PRODUCTION, PR #164 merge `0c53083` — see the entry above this one. Only the `isStandardCoverType()` migration is still deferred.)*** *(An earlier correction here read "BUILT and green on staging, `4bf08c5`, NOT promoted", true for a few hours.)* (d) Sessions D (F161) and E (F157 design) of `docs/next-work-sequencing-2026-09-29.md` are not started. (e) Production's `order_deadline` is still empty (Rick's Step 7).

**Last completed work: ADMIN SETTINGS GATES V2 / V4 / V10 CLOSED ON STAGING, 2026-09-29 (Session B of `docs/next-work-sequencing-2026-09-29.md`).** Verification only: **no app code changed, no production write** (production was read-only for V4). Full record: `docs/admin-settings-catalog-visibility.md` § 5.2.

**V2 (parity):** the threshold-7 publisher sets are **identical (5 = 5)**, but the plan's own snippet printed **`V2 FAIL`** on its stricter per-publisher check (`marvel` 25 vs 24, `boom entertainment` 19 vs 18). Run down, not waved through: 2 founding-tenant `preorders` on staging reference `demoshop` catalog rows, which the RLS-bound old code cannot see and the `SECURITY DEFINER` RPC counts. Reconciled for all 72 keys, independently recounted by service role. **Filed as F164** (production: 0 of 3,495). **V4 (production, October, read-only):** no config **2,038 rows → 46 pages**; the 46 formerly-under-bar publishers hidden **1,546 → 35 pages**; 2,215 = 2,038 + 177 and 2,038 = 1,546 + 492, with an independent server-side predicate agreeing. **The page counts are MEASURED on the real print (staging, rendered to PDF) and correct the plan: it runs 44.0-44.3 rows per page, not 46**, so the old "45 pages" was 47. **Tell the shop to expect about 46 pages, up from about 35.** *(Superseded the same day by Q8's default change: with no exclusions saved it is now **50 pages**, 2,215 rows; 46 applies only if the month rule is chosen on the settings page.)*

**V10 landed, and the recorded diagnosis was wrong.** Spec 24 had been skipped blaming F107 magic-link pressure; switching to a password-grant session (`pwTest` in `fixtures/auth.ts`) did not fix it. The real cause was an **overlapping-load race in the spec's own `settle()`** (a filter change and a debounced search start two `loadCatalog()` calls; `catalog.html` has no out-of-order guard, so the slower earlier one renders last). Rick approved **one bounded attempt**: 3 consecutive runs, `--retries=0`, 3/3 each; two negative controls observed red and restored byte-identical. **The page race itself is real, unfixed and unfiled (Rick's call).**

**Full suite, CLEAN on the rerun: 151 passed, 0 failed, 0 flaky, 23.2 min** (147 + spec 24's 4), after Q8. *(The first run that day was 146 passed / 4 failed, all spec 20: `catalog_filters` was saved through the real settings page at 10:07:51 mid-run, leaving a filter live, and `globalTeardown` then restored the pre-run value over that save, so that save is gone. Spec 20 alone was 6/6.)* The rerun needed protection against a repeat, so the suite's **teardown now refuses to restore if the row's `updated_at` moved** (only the app's `Settings.set()` stamps it; fixture writes never do). Proven both ways: silent on a normal run, and with a simulated mid-run bump it named the moved timestamp, left the value alone and kept the state file. Local-only, uncommitted.

**Rick's decisions, same day (2026-09-29), and where each stands.** **Q8 RESOLVED: the default past-FOC rule is "FOC earlier than today"** (`e64f3d8`, served bytes confirmed at `app.js:1242`). The month rule would have hidden 177 October titles from customers that were all still reservable (FOC 2026-10-12 to 10-26; 0 past, because `isFocPast()` is date-based). **The price he accepted: the print follows the same default**, so with no exclusions saved October is **2,215 rows / 50 pages** (measured), against 46 under the month rule and 35 under the old bar. Spec 24 gained a 4th test covering the default, negative-controlled. **F164 predicate: "Add it", WRITTEN as RPC v2** (`7c31e5c`), **PENDING on both environments**. **Production HAS the S1 RPC, v1**, applied by Rick 2026-09-29 (grants `OK - authenticated only`, definition `OK`, anon probe `42501`, smoke `rjbookstop` 22 / 14 / 4,678, equal to my independent measurement). *(This paragraph previously said "S1's RPC is still absent from production": true when written, false the same afternoon.)* **v2 has since landed on production too (see the next paragraph).** The **promotion shape** decision (full merge recommended) and an explicit `/promote-prod` request are still Rick's.

**Later the same day (2026-09-29): RPC v2 APPLIED and VERIFIED on staging, and Rick moved staging to October.** **V2 now passes:** the plan's own snippet prints `V2 PASS - identical`, exact parity on 61 publishers; at 11:20 the same snippet on v1 printed FAIL on the two cross-tenant publishers, so it is a real before/after (definition check `...F164 predicate present`; smoke `raysandjudys` 112 records against v1's 114). My independent recount had to be corrected to apply v2's rule (it disagreed by exactly the two cross-tenant rows). **RPC v2 is now on PRODUCTION too, and the SQL file's STATUS reads `staging=APPLIED 2026-09-29 | prod=APPLIED 2026-09-29`.** Rick's first production run did NOT land: the check query returned `has_f164_predicate = false` (cause not established), and the old verdict string could not have caught it; the F164 check did. A re-run printed the F164 verdict and the smoke named `rjbookstop`/`comicstore` (22 / 14 / 4,678, unchanged); with 0 cross-tenant preorders on production only that marker can prove v2 landed. **Staging is now the same October catalog as production (2,215 rows).** Read back from the databases, not the logs: production is exactly as measured that morning; staging archived 4 reservations, purged 4,402 stale rows, recorded 9 order confirmations, cleared `order_deadline`, `maintenance_mode` still false.

**F147's mark path met live candidates for the first time (staging) and discriminated:** 17 unfulfilled reservations on 2026-09 titles absent from 2026-10; **7 marked withdrawn, all with FOC 2026-09-28 (passed); 10 held back, all with FOC 2026-10-05..10-19 (not yet passed); 0 violations.** Without the F147 fix all 17 would have been marked (the 519 shape). **CORRECTED the same evening: "discriminated" verified the IMPLEMENTATION (the code marks exactly the FOC-passed candidates), NOT the premise.** Evidence against the premise: all 6 Lunar marked codes were on Lunar's own *Available Products* export on 09-14 and 09-22 (In-Store 11/4-11/11), and consecutive monthly files share almost no FOC dates (Lunar's September file spans FOC 09-14 to 12-14, its October file starts 10-12), so a title is absent from the next month's file by construction, withdrawn or not. The same predicate on production's data, using today's reservations, marks **0** for an import on 09-27 (the actual run, which matches the record), **4 reservations / 2 titles / 3 customers** on 09-29, **182 / 101 titles / 14 customers / 289 copies** on 10-06 and **368 / 217 / 18 / 591** on 10-13: the outcome depends on WHEN the import runs relative to FOC dates, not on anything a distributor did, and production's 0 was calendar luck. **UPDATE, later the same day: the 7 staging marks are CONFIRMED FALSE POSITIVES.** A fresh Lunar Available Products export (2026-09-29 12:02, after the 9/28 FOC) lists all 6 Lunar codes with their FOC and in-store dates unchanged (11/4 and 11/11), which I verified independently. The test has teeth: the export still lists 2,146 past-FOC titles, and 49 of the 555 titles from that same 9/28 batch DID drop out since 09-22 (mostly incentive variants and unlock bundles), so a real removal shows. Rick confirmed the PRH title (Minor Arcana #20) is in PRH's product catalog; I did not verify that one myself. Not yet filed as a finding. Still true: **production's mark path is unproven.** **F146's clear half was EXERCISED on staging at 16:17 UTC (first live exercise anywhere): Rick's older-month backfill re-import on staging (September's Lunar and PRH files, `--skip-autoreserve`; the procedure F146 was originally verified with) logged '7 previously-withdrawn title(s) reappeared - clearing', and a fresh read afterwards confirms it: withdrawn marks tenant-wide 0 (was 7), both mark columns null on all 7, their 7 reservations intact and still open, October's 2,215 rows, preorders (80), `order_deadline` and `catalog_filters` unchanged, September back to its original 2,302 rows.** Production's clear half is still unexercised (0 marks there). Whether the 7 were truly withdrawn is answered above: they were not. **The October print, measured directly on staging: no config 2,215 rows = 50 pages; explicit month rule 2,038 rows = 46 pages, equal to the figure derived independently from production's database.** The customer default on real October data: absent = malformed = permissive = 2,215 titles (the month rule would have hidden 177); `s4-visibility-verify.mjs` 9/9 (its month is now derived, not hardcoded). **The clean 151/0 suite ran on staging's September data and was RE-RUN on the October state (after the import, the September backfill and the mark clear): 151 passed, 0 failed, 0 flaky, no retries, 23.2 min, teardown restored normally.**

**Last completed work: OCTOBER IMPORT GATE CLOSED OUT, 2026-09-29 (doc-only, read-only against both databases).** See the ✅ gate paragraph above for the measured result. Production ran the real October import 2026-09-27; F157's guard behaved, no false withdrawal marks were written, F146's clear half and F147's mark half were **not** meaningfully exercised (0 marks going in; no candidate with an unfulfilled future reservation). Production `order_deadline` is empty pending Rick's post-shipment planning; `maintenance_mode` false. Plan: `docs/october-import-closeout-and-doc-truth.md`.

**Last completed work: F162 PROMOTED TO PRODUCTION, 2026-09-28 (staging `fdad392` + `4a6b7a1`; PR #158,
merge `9c9629c`).** Rick's explicit request, merged the same day it was opened. **Not a cherry-pick —
staging is 110 commits ahead of `main`, carrying F72/F155/F156/register-customer/register-tenant and
much more, none of which went.** `app.js` carries the `merge=ours` driver that has silently dropped
this exact file on prior cherry-pick promotions (documented several times in this project's history),
so the fix was **applied directly to `main`'s own copy** instead of cherry-picked — both call sites
were confirmed byte-identical to staging's pre-fix code before editing, and `fetchAllRows()` (the
helper both fixes route through) was already live on production since F140, so nothing new was
introduced. **`app.js` only, +18/−3. No schema, no RLS, no Edge Function, no `config.js`, no other
page.** PR file list re-checked **on GitHub itself** — exactly 1 file.

**Verified post-deploy against the bytes `pulllist.app` actually serves**, not inferred from the
merge: `app.js` carries `fetchAllRows(() => db.rpc('get_ordered_codes')` ×**2** (both call sites) and
a bare, unwrapped `db.rpc('get_ordered_codes')` ×**0** beyond those two — confirming neither call site
was missed and nothing shipped half-fixed. **Rick smoke-tested live on production himself** (reserve
+ cancel path), independent of the byte-level check above.

**Companion SQL now APPLIED on BOTH environments, 2026-09-28.**
`docs/sql/2026-09-27-f162-get-ordered-codes-order-by.sql` (adds `ORDER BY` to `get_ordered_codes()`
for pagination determinism across separate page requests) ran on production the same day, verified the
same way as staging: Rick pasted back `pg_get_functiondef`'s output, body confirmed ending
`GROUP BY distributor, order_code ORDER BY distributor, order_code;`, identical to staging's. Since
`GRANT`/`REVOKE` sit in the same `BEGIN`/`COMMIT` block as the `CREATE OR REPLACE`, their landing
follows from the body having landed — no separate grants re-check was needed.

**F162 is FULLY RESOLVED, both environments — nothing left open.** *(F163 was filed 2026-09-29; F164 is now the next free finding ID.)*

**Prior work (2026-09-27, same finding, staging-only phase): F162 filed AND fixed on STAGING.**
Rick's own screenshot, not an audit: DICK TRACY #20 CVR B LEE WEEKS VAR (Lunar `0626MA0893`) read
**"✓ Ordered (3)"** on admin's Order Builder but carried **no "Order placed" badge** on a customer's
My List Upcoming Arrivals card, despite a real, correctly-recorded net-3 order.

**Root cause: the sixth instance of the F82/F113/F139/F140/F156 unbounded-query defect, in a code
path none of those five audits touched.** `app.js`'s `getOrderedCodes()` called the
`get_ordered_codes()` RPC (§ 6.8) with **zero pagination**. Measured live on production:
`order_submissions` holds **2,017** rows / **1,895 distinct** `(distributor, order_code)` pairs, and
an unranged request against the same table independently confirmed PostgREST's cap here is **exactly
1000** (`HTTP 206`, body of 1000 against `content-range: 0-999/2017`). `0626MA0893`'s order is
genuinely correct in the ledger — it simply fell outside whichever ~1000 of the 1,895 codes the
truncated call happened to return. `admin.html`'s own ledger read (`fetchPaged()`, `:959`) has been
paginated since the table was built, which is exactly why the two surfaces disagreed.

**Not merely cosmetic — found and fixed a SECOND, independent instance of the same call while writing
this up.** `mylist.html`'s `isOrdered` drives `isLocked`, which disables the quantity stepper and
swaps the Remove/Cancel button for a locked chip (`:1149`) — so the truncation could leave an active
**Remove** button on a reservation the store had already submitted to the distributor. Worse:
`Preorders.cancel()` has its own **independent, un-paginated** `db.rpc('get_ordered_codes')` call
(`app.js:1455`, pre-fix) that is the actual guard deciding whether to let the delete through — same
truncation risk, but here it is the guard itself, not just a display label. A tenant past 1,000
distinct ordered codes could have this guard silently miss a genuinely-ordered code and let a
customer **actually cancel** stock the shop already ordered. Both call sites fixed identically.

**Fix: both call sites routed through the existing `fetchAllRows()` helper** — `app.js`'s own
generalized pagination convention (F140), same as every other paginated query in the file. Two lines
changed per call site.

**⚠️ A real trap caught before shipping, worth carrying forward for any future RPC pagination in this
project: `.range()` on this vendored `supabase-js` is query-string `offset`/`limit`, NOT HTTP `Range`
headers, and this project's PostgREST does not honour a `Range` header on an RPC POST at all.** A
first verification attempt built a raw-fetch harness using the textbook `Range: 0-999` /
`Range-Unit: items` pagination headers against the live RPC, and it **hung indefinitely** — every
"page" silently returned the identical first 1000 rows regardless of the requested range, so the
loop's short-page exit condition never fired. Read directly out of `vendor/supabase.min.js`:
`range(e,t,...)` sets `this.url.searchParams.set('offset', e)` / `.set('limit', t-e+1)` — confirmed
live against the real RPC to correctly return a genuinely different second page. **Had this not been
caught first, the "fix" would have hung every customer's My List page load the moment their tenant
crossed 1000 ordered codes — worse than the bug it was meant to close.**

**Verified live on staging by reproducing the exact truncation and confirming the fix closes it**
(`playwright/f162-verify.mjs`, local-only, `f149-maintenance-verify.mjs` convention): seeded 1,050
throwaway `order_submissions` rows (prefixed `ZZTEST162-`, never colliding with a real code) against
the founding tenant, pushing it to **1,913** true distinct pairs. The unpatched single-call shape
returned exactly **1,000**; the paginated shape recovered all **1,913** in 2 pages; a specific
late-sorting throwaway code was absent before the fix and present after — the same shape as the real
DICK TRACY #20 symptom, reproduced and closed on command. Teardown confirmed by a fresh read: 0
`ZZTEST162-*` rows and 0 throwaway profiles/auth users remain.

**⚠️ A process mistake made and corrected in the same session, recorded so it isn't repeated:** an
early verification run of the targeted `15-order-export-ledger` spec was killed by hand after reading
flat `tasklist` CPU time as "stuck" — it was not; Node buffers stdout when redirected to a file
(the exact `run-smoke.ps1` trap this document already records under § Smoke Test Suite), and the kill
happened at test 32 of 36, genuinely mid-progress. The interrupted run skipped Playwright's own
`globalTeardown`, leaving the STAGING founding tenant's `catalog_filters` in its suite-neutralised
state and a synthetic test tenant (`pw-4530b271`) undeleted. **Both recovered immediately and verified
by fresh read**: `catalog_filters` restored to its exact original 167-byte value (captured from the
interrupted run's own `.pw-catalog-filters.json` before it could be overwritten by a fresh run), the
orphaned tenant deleted. The spec was then re-run to completion without incident.

**Gates.** `node --check` clean on `app.js`. Unit suite **321/321** unchanged (no import-script code
touched). **Targeted `15-order-export-ledger.spec.ts`: 36/36 passed, 6.9 min** — including the two
tests that exercise exactly this code (`"an ordered code shows Order placed and cannot be removed"`
and `"V-B2 — a zero-only ledger code does NOT read Order placed and remains cancellable"`).
**Full Playwright suite: 147 passed, 3 skipped (pre-existing spec 24 skips, unrelated), 0 failed,
exit 0, 22.6 min** — run against the deployed staging bytes post-push, `globalTeardown` confirmed
clean. Zero regressions from either fix.

**⚠️ The SQL file's first run tripped two bugs, the second more serious than the first — both fixed
the same day.** (1) Its verification query used `'name'::regprocedure` with no argument list, invalid
for a zero-arg function (`22P02: expected a left parenthesis`). (2) **The file had no explicit
transaction**, and the Supabase SQL Editor sends a pasted block as one implicit transaction — so that
syntax error risked silently rolling back the `CREATE OR REPLACE FUNCTION` above it too. Fixed by
wrapping the DDL in `BEGIN; … COMMIT;` before any verification runs (matching
`order-submissions-signed-quantity.sql`'s own convention), and re-verified clean:
**`get_ordered_codes()`'s companion `ORDER BY` migration is now APPLIED and confirmed on staging** —
`pg_get_functiondef` shows the body ending `GROUP BY distributor, order_code ORDER BY distributor,
order_code;`, grants unchanged (`postgres`/`authenticated`/`service_role`, no `anon`/`PUBLIC`).

*(At this point in the session the `app.js` fix was staging-only and the companion SQL was staging-only
too — both since changed. See the "Last completed work" entry above this one for the production
promotion: PR #158, merge `9c9629c`, 2026-09-28. The companion SQL's production run remains the one
open residual.)*
*(Corrected 2026-09-29: that residual is CLOSED — the companion SQL was applied on production 2026-09-28, verified by `pg_get_functiondef`; the SQL file's STATUS line reads `prod=APPLIED 2026-09-28`, and the "Last completed work: F162" entry above records it. Only this parenthetical was stale; every other F162 statement in this file already reads fully resolved.)*

**Prior work (2026-09-21): PROMOTED TO PRODUCTION — Order Follow-Up's resolve control now clears an
UNFULFILLED Never Arrived row (PR #154, merge `df483a3`; staging `6dcbc01`, pick
`a99da07`).** Rick's explicit request, merged the same day it was opened. A **cherry-pick, not a
merge** — `staging` was **67 commits ahead**, carrying F72 S0/S1a/S3, F153, F154, F156,
`register-customer`/`register-tenant` and 9 client files; **none of it went.** **`admin.html` only,
+33/−2. No schema, no RLS, no Edge Function, no `config.js`, no other page.**

**Found live by Rick, from a real symptom, not an audit.** `0726AC0632` (LIFE WITH ARCHIE #1
FACSIMILE CVR A, Lunar, "Cancelled" on Lunar's own site) stayed on Order Follow-Up after he clicked
**Didn't arrive**. The write landed, the toast read "Marked didn't arrive", `loadData()` reloaded —
and the row came straight back, permanently.

**The cause is a second producer nobody extended.** Never Arrived is fed from **two** places:
`neverArrivedFromFulfilled()` requires `p.fulfilled` and filters on `arrival_outcome`, so the control
works there — and **F155 S3(b) (2026-09-05) added a second producer inside
`computeBackorderRisk()`'s own `forEach`** for a released-but-unfulfilled title, which **read
`arrival_outcome` nowhere**. So the resolve buttons were rendered on rows they structurally could not
clear. **F134's own comment — *"any value other than 'unknown' drops the row out of
`neverArrivedFromFulfilled()`'s filter, so no additional clearing logic is needed here"* — was TRUE
when written and was falsified the moment S3(b) landed**; that filter governs only the FULFILLED
path. Corrected in place, old wording kept visible per convention.

**The fix is one line**, placed with the settled-outcome exits rather than inside the S3(b) branch so
a judged title also clears Backordered and At risk — it is not an open case on any of the three.
**`'unknown'` deliberately still does NOT clear** (judged, and we still don't know — the open state
the panel exists to surface); **NULL is "not yet judged"** (F115 § 3.1) and does not clear either.

**⚠️ THE ASSERTION WAS OBSERVED RED BEFORE IT WENT GREEN, and that was free rather than engineered.**
Staging was still serving pre-fix bytes when the test was written, so that run **was** the negative
control: `Expected: 0, Received: 1`, the row resolving **23 times over 10s**. Everything ahead of it
passed — row present, `data-state="neverArrived"`, `fulfilled=false`, `arrival_outcome=null` — so the
failure was the clearing itself, nothing incidental.

**The coverage gap that let this ship is now closed, and it is the reusable lesson.** Spec 21's V4
was the **only** test asserting the resolve control clears the panel, and **its fixture is
`fulfilled: true`** — so it only ever exercised the producer that already worked. A green suite said
"nothing else broke" for two weeks while the control was dead on the other path. New **V7** drives
the unfulfilled path, with the fixture shaped to reach **only** the S3(b) line (no shipment row, no
ledger row) so the clearing cannot be credited to F129's exit instead, and it asserts **`fulfilled`
stays false** — clearing the panel must never be bought by marking the row fulfilled, which is the
exact lie F115 exists to stop.

**Gates.** `node --check` clean on the single inline `<script>`. Unit **295/295** (unchanged — no
import-script code). **Full Playwright suite: 147 passed, 0 failed, exit 0, 20.7 min** against
deployed staging bytes post-push — **146 → 147 reconciles exactly as V7**. Spec 21 **7/7**. **Zero
orphaned auth users** confirmed by fresh read (one leftover found is dated 2026-08-24, pre-existing
F130, left alone per that finding's own rule — and now classified as originating from spec 21's V4
block).

**Verified post-deploy against the bytes `pulllist.app` actually serves** (`curl -L` — the documented
302 trap), not inferred from the merge: `admin judged it — settled` ×1, `pending-accounts-panel` ×2
(PR #153's, preserved). **Negative assertions hold** — the excluded staging work did not ride along:
`Tier.isPaid` ×**0**, `data-paid-only` ×**0**, `print-store-info` ×**0**, `window.Tier` ×**0**.
`config.js` prod ref ×1, staging ref ×**0**. PR file list re-read **on GitHub itself** — exactly
1 file.

**⚠️ ONE PRODUCTION GREP COUNT MOVED AND IT IS COMMENTS, NOT CODE — recorded so a future session does
not read it as drift.** `neverArrivedFromFulfilled` goes **×4 → ×6**. Run down against the diff
rather than waved through: **3 added lines mention it, 1 removed, net +2**, and **0 of the additions
are non-comment** — all three are `//` lines (the new exit returns early, it never calls the
function). Comments ship in the HTML. Exactly PR #151's `catalog_month` ×3-where-×2 and PR #153's
`recordSupplierRejection` ×3→×4 shape.

**Blast radius measured on production BEFORE promoting, and it held: exactly 1 row.** Of **23**
unfulfilled rows carrying an `arrival_outcome`, **22 read `'unknown'` and correctly stay**; only
`0726AC0632` clears, and its mark was already in the database, so it cleared with no re-click and no
data fix. **Rick confirmed it live on production: *"I see that the marked followup row has been
hidden as expected."*** Production data is unchanged by this promotion — the fix is a pure render
change and writes nothing (re-read post-deploy: still 23/22/1).

**Write-smoke deliberately skipped**, same disposition PRs #141/#145/#147/#149/#150/#151/#152/#153
record: the diff is `admin.html` only and never touches the customer reserve path, confirmed from the
diff itself before deciding.

**⚠️ THE CUSTOMER-FACING HALF IS NOT FIXED, IS NOT FILED, AND IS THE MORE USEFUL RESULT.** Rick's
question had two halves — *move it off Follow-Up* (done) and *show this status to the customer* (**not
done**). Measured: **a stranded row is in NEITHER My List section**, so **no** arrival status can
reach the customer no matter what an admin marks. `mylist.html:937` scopes the main table to
`catalog_month === currentMonth` (this row is `2026-07`, current is `2026-09`) and `:938-940` scopes
Upcoming Arrivals to `on_sale_date >= today` (`2026-09-09 < 2026-09-21`). **The copy already exists
and simply has no row to render on** — `⚠ Did not arrive — contact the store.` (`mylist.html:1099`).
This is **F155's own stranding mechanism reaching its terminal case**: F155 S1/S2 addressed date
*drift*, but a title that genuinely will never arrive still vanishes from the customer's view.
**All 23 of the rows above are stranded this way.** Filing was offered and Rick chose to fix the panel
first; **it remains unfiled, so it will be lost unless someone files it.** *(Superseded: filed as F163 on 2026-09-29, and **partly fixed the same day this paragraph was written**: a "No longer coming" section for OPEN confirmed rows was committed 2026-09-21 (`c514c79`) and reached production in PR #159, recorded nowhere until the 2026-10-04 F163 design session. What is still missing is rows that auto-fulfil has since closed; see the F163 row and `docs/f163-never-arrived-customer-surface.md`.)*

**⚠️ Two smaller residuals, stated rather than left to be rediscovered.** (1) **The resolve buttons
have no confirm and no un-resolve.** On the unfulfilled path a mis-click used to be harmless — the row
just came back — and is now consequential, with no UI to undo it. That is a real change in exposure,
and it is the same gap F143's confirm gate closed for the rejection write. (2) The **22 `'unknown'`
unfulfilled rows** behave correctly and stay on the panel, but **where that value came from on an
unfulfilled row was not traced** — F115's import writes it at fulfilment time, so their origin is
unexplained.

**No finding ID consumed.** This is a genuine shipped **defect** — the control was dead on one path,
which is wrong behaviour, not merely different behaviour — but it was reported and fixed in the same
session and is now RESOLVED on **both** environments with nothing left open to track on *this* half,
the same disposition the 2026-08-24 Lighthouse sweep and PR #153's marker fix record. **F160 remains
the next free finding ID — and the customer-facing half above is the thing most worth spending it
on.**

**Last completed work: PROMOTED TO PRODUCTION — admin Customers tab badges, the Pending Accounts
Follow-Up panel, and the Order Follow-Up disclosure-marker fix, 2026-09-12 (PR #153, merge
`c2f9f42`; staging `cde24cf` + `515721a`).** Rick's explicit `/promote-prod` request, merged the
same day it was opened. **A cherry-pick, not a merge** — `staging` was **61 commits ahead** of
`main`, carrying F72 S0/S1a/S2a/S3, F153, F154, F156, `register-customer`/`register-tenant` and 9
client files; **none of it went.** **`admin.html` + `style.css`, +381/−62. No schema, no RLS, no
Edge Function, no `config.js`, no other page.**

**What shipped, in one line each.** (1) Pull Lists / Accounts / Subscriptions each carry a **muted**
count badge stating that tab's TOTAL — the Pull Lists figure is taken from `fullTotals` *before*
`renderByCustomer()` applies its search, so it cannot become a filtered subtotal wearing a total's
clothes, which is F121's own defect on the very strip F121 rebuilt. (2) The amber `#pending-badge`
is **retired**; pending approvals are a Follow-Up panel above Order Follow-Up with **Approve /
Decline / Hide**, where Approve and Decline call the *same* writers the Accounts tab uses
(`approveAccount()`/`declineAccount()`), so the decline confirm wording — the actual safeguard —
cannot drift between two copies. (3) The disclosure marker no longer renders a control character
plus the literal text `BE`.

**Hide is VIEW STATE ONLY — Rick confirmed the design 2026-09-12, and it is deliberately not a
column.** Per-admin, per-browser `localStorage`, tenant-scoped, every access wrapped. It writes
nothing server-side: the account stays `pending`, stays fully actionable on the Accounts tab, and
nothing in the database can tell Hide was ever pressed. **Hidden rows do not light the Customers
attention dot** — a dismissal that still nags is not a dismissal. Nothing is silently lost: a
standing **"N hidden — Show them"** line persists while any are hidden, and the set is **pruned
against what is actually pending on every fetch**, so a stale id cannot suppress a live row.

**The marker bug's cause is the reusable part.** The source wanted the CSS escapes `\25B8` / `\25BE`
(▸ ▾); **something on the way in read `\25` as a legacy OCTAL escape — octal 25 is `0x15`, the NAK
control character** — leaving a control char followed by the characters "B8". **Same class as the
`\00b7` print-CTA bug caught pre-deploy 2026-08-27, except this one shipped and sat live.** Fixed
with literal glyphs, which have no backslash to misread.

**Verified post-deploy against the bytes `pulllist.app` actually serves** (`curl -L` — the
documented 302 trap), not inferred from the merge: `admin.html` returns `pending-accounts-panel` ×2,
`class="tab-count"` ×3, `setTabCount` ×7, `pending-hide-btn` ×2, `approveAccount` ×3,
`declineAccount` ×3, `readHiddenPending` ×6, `pending-unhide-btn` ×2, and the marker lines carrying
literal **▸ / ▾**; `id="pending-badge"` is ×**0**, confirming the retirement. `style.css` carries
`printing-this-week #pending-accounts-panel` ×1. **Negative assertions hold — the excluded staging
work did not ride along:** `Tier.isPaid` ×0, `data-paid-only` ×0, `print-store-info` ×0,
`window.Tier` ×0. `config.js` carries the prod ref `plgegklqtdjxeglvyjte` ×1 and the staging ref
×**0**. PR file list re-read **on GitHub itself** — exactly 2 files.

**⚠️ TWO PRODUCTION GREP COUNTS MOVED, AND BOTH ARE COMMENTS, NOT CODE — recorded so a future
session does not read them as drift.** `recordSupplierRejection` goes **×3 → ×4** (PR #149's
recorded figure) and `ofu-never-scroll` **×2 → ×3** (PR #146's). Both were run down against the
diff rather than waved through: the extra occurrences are this change's own explanatory comments,
and comments ship in the HTML. Exactly PR #151's `catalog_month` ×3-where-×2-was-predicted shape.

**Write-smoke deliberately skipped**, same disposition PRs #141/#145/#147/#149/#150/#151/#152
record: the diff is `admin.html` + `style.css` and never touches the customer reserve path,
confirmed from the diff itself before deciding.

**⚠️ THE PENDING PANEL HAS HAD NOTHING TO DISPLAY ON PRODUCTION SINCE IT SHIPPED — measured
read-only 2026-09-18, six days in: 31 accounts, **0 pending**, 60 subscriptions.** So the badges are
live and correct (Accounts reads 31, Subscriptions 60), but the panel is correctly *hidden*, and
**its rows, its Approve/Decline/Hide controls and the hidden-set persistence have never been
exercised against production data.** That is the same "first live exercise still pending" shape
F146 and F147 carry, and it is stated rather than left to be assumed from a green promotion: the
next real signup is the first time any of it renders for a customer-facing decision.

**⚠️ One verification is SKIPPED, not passed, and it stays open: whether hiding every pending
account clears the amber attention dot.** Staging's Customers dot is already `dot-alert`, raised by
Order Follow-Up / Withdrawn, so the pending contribution cannot be isolated there; production has no
pending accounts at all, so it cannot be isolated here either. The logic is covered in an isolated
render harness; **the live path is unproven on both environments.** Worth a real check the first
time production carries a pending account and Never Arrived is empty.

**The evidence that covers this change is a local harness, because the suite has none.** No
committed spec asserts a tab badge (they did not exist), the Pending panel (new), or a `::before`
glyph. `playwright/admin-tab-counts-pending-verify.mjs` (local-only, `f149-maintenance-verify.mjs`
convention, password grant + `addInitScript` rather than a magic link, per F107): **36 checks green,
1 skipped.** Badges reconcile **three ways** — against a service-role count, the rendered customer
groups, and the Accounts tab's own summary line. **F121's trap is tested directly**: a nonsense
search narrows the list 2→0 while the Pull Lists badge holds at 2. Decline genuinely deleted a
profile, Approve genuinely flipped `status`, a hostile display name is escaped, no horizontal scroll
at 390px, **zero orphaned auth users** on teardown. The marker fix was **negative-control tested** —
re-injecting the original rule computes `"\15 BE"` and the assertion goes red, which also confirms
the diagnosis. Full suite **146 passed, 0 failed, exit 0, 23.7 min**; unit **295/295**.

**⚠️ Two assertions failed on the harness's first run and the TEST was wrong, not the code — F133
variant (b), reproduced.** Staging carries **2 real pending accounts of its own**, so "the panel is
now empty" was never a property of that environment; both assertions assumed the panel held only
their own fixture. Re-scoped, and the replacement is a **better** check: *Hide is per-row — the other
pending accounts are untouched.*

**⚠️ A process trap that cost real time twice, recorded so it is not rediscovered.** (1) `TaskStop`
— and killing an agent shell generally — stops the **shell wrapper, not the Playwright process
tree**, so a "stopped" run keeps going and races the next one against the same staging tenant, where
`15-order-export-ledger` mutates `app_settings.order_deadline` globally; `Get-CimInstance
Win32_Process` showed two live `npx playwright test` trees. Compounding it, `npx playwright test >
file` is **block-buffered**, so `tail` reads stale and progress looks frozen when it is not — the
run's own `N passed (Xm)` summary is the only trustworthy figure, which is the same rule
§ Smoke Test Suite already records for `run-smoke.ps1`. **Two healthy runs were killed on that
misreading.** (2) **Resuming a session days later left the working tree on the `*-prod` promotion
branch, so `CLAUDE.md` re-read into context as `main`'s copy — 61 commits stale, still claiming
F157 was the next free ID.** Nothing was written from it, but an edit made against that tree would
have reverted four other sessions' doc work. **Check `git rev-parse --abbrev-ref HEAD` before
trusting any re-read of this file.**

**No finding ID consumed.** (1) and (2) are **feature builds to request** — the prior behaviour was
not miscalculating or hiding anything; it was different behaviour Rick wanted. (3) is a genuine
shipped **defect**, but it was reported and fixed in the same session with nothing left open to
track, the same disposition the 2026-08-24 Lighthouse sweep records. **F160 remains the next free
finding ID.**

**Last completed work: admin Customers surface — tab count badges, Pending Accounts moved to
Follow-Up, and the Order Follow-Up disclosure marker fixed, GREEN on STAGING, 2026-09-12**
(`cde24cf` code, `515721a` print-CSS follow-up, both merged `--ff-only`, pushed). Rick's request,
three items in one pass. **`admin.html` +376/−62 and `style.css` +5. No schema, no RLS, no Edge
Function, no `config.js`, no other page.** ***PROMOTED TO PRODUCTION 2026-09-12 via PR #153
(merge `c2f9f42`) — see the entry above. This sentence read "Production untouched" and was left
standing after it stopped being true, which is the F132/F138/F139/F145 stale-claim pattern; the
words are kept here rather than deleted so the correction is visible.***

**(1) Secondary count badges on the three Customers tabs** — Pull Lists, Accounts, Subscriptions.
Deliberately **muted, not accent**: the only badge that had ever sat on that strip was the amber
pending count, and that is now a panel, so nothing up there should read as "act on me" any more.
Each states its tab's **TOTAL**, never the filtered or searched subset — `count-pull-lists` is set
from `fullTotals` *before* `renderByCustomer()` applies its search (and before its empty-result
early return), so the number does not move as you type. A number that silently narrows while still
looking like a total is the whole of F121, and these badges sit on the very tab strip that finding
rebuilt. `null` renders as **no badge**, a measured 0 renders as **"0"** — `.is-set` is what keeps
those two claims apart, the same not-loaded-is-not-zero rule `pendingCount` already followed.
Subscriptions gets a cheap **head-only** count at page load (`count: 'exact', head: true`), which
`loadSubscriptions()` overwrites with the real figure on first open; it counts **subscriptions, not
series rows**, so it reconciles with the sum of that table's own Count column.

**(2) The amber `#pending-badge` is RETIRED; pending approvals are now a Follow-Up panel** —
`#pending-accounts-panel`, a third `data-chrome="customers"` sibling placed **above**
`#backorder-risk-panel`, with **Approve / Decline / Hide**. A count is not an action, and that one
sat on a tab you had to be looking at already. Placed first because it is the smallest of the three
(usually zero rows, hidden entirely) and the only one where a *person* is waiting; bounded by scroll
at 260px like `.ofu-never-scroll`, and for the same reason — these rows carry the decision, so
hiding all but the first N would put a real action behind an invisible boundary.

**Approve and Decline are the SAME writers the Accounts tab uses**, extracted to
`approveAccount()` / `declineAccount()` + `refreshAccountSurfaces()`. The decline confirm **wording
is the safeguard** — it deletes a profile and says so — and two copies of a safeguard is one copy of
a safeguard (the single-`recordSupplierRejection()` reasoning, F143/F156). Each button's own label
is captured and restored on the error path rather than hardcoded, which is the bug F156 fixed in
`wireArrivalRejectActions()`. **The Accounts tab keeps its own Approve/Decline unchanged**, so
`19-admin-account-actions.spec.ts` is untouched, and the pending number still appears in the
Accounts summary line and the Pending filter.

**Hide is VIEW STATE ONLY — Rick confirmed the design 2026-09-12.** A per-admin, per-browser
`localStorage` dismissal, tenant-scoped key, every access wrapped (storage throws outright in some
privacy modes, and a dead panel is worse than a forgotten dismissal). It writes **nothing**
server-side: the account stays `pending` and stays fully actionable on the Accounts tab, and nothing
in the database can tell Hide was ever pressed. **Hidden rows deliberately do NOT light the
Customers attention dot** — that is what Hide means, and a dismissal that still nags is not one.
Nothing is silently lost: the panel keeps a standing **"N hidden — Show them"** line for as long as
any are hidden, and the set is **pruned against what is actually pending on every fetch**, so a
stale id cannot suppress a live row and approve/decline need no cleanup of their own.

**(3) The Order Follow-Up disclosure marker, and the cause is worth carrying forward.** Rick
screenshotted the collapsible link rendering an unprintable box followed by the literal text `BE`.
The source wanted the CSS escapes `\25B8` / `\25BE` (▸ ▾); **something on the way in read `\25` as a
legacy OCTAL escape — octal 25 is `0x15`, the NAK control character** — leaving a control char plus
the characters "B8". **Same class as the `\00b7` print-CTA bug caught pre-deploy 2026-08-27, except
this one shipped and sat live.** Now literal glyphs, which have no backslash to misread; **zero
control characters remain anywhere in the file**, verified.

**A real gap found alongside, not asked for: the bagging-list print.** `style.css` explicitly hides
`#backorder-risk-panel` and `#withdrawn-panel` from `body.printing-this-week` because they sit above
`.admin-tabs` and are not `.admin-section`s — a fix made **after** one of them was found on a real
printed sheet (2026-08-06). The new panel has the identical shape and was caught by none of those
rules. Listed at birth instead (`515721a`). Belt-and-braces today, since printing is only reachable
from Bagging mode where `.chrome-off` already applies — but that mechanism arrived two days *after*
the print fix, and this panel should not be the one that regresses if it changes.

**Gates.** `node --check` clean on the single inline `<script>` block. Unit suite **295/295**
(unchanged — no import-script code touched). **Full Playwright suite: 146 passed, 0 failed, exit 0,
23.7 min**, run against deployed staging bytes post-push, with `globalTeardown` clearing its own
synthetic tenant. Deployed bytes verified directly (`curl -L`): `pending-accounts-panel` ×2,
`class="tab-count"` ×3, `setTabCount` ×7, `id="pending-badge"` ×**0**, and the marker lines carrying
the real E2 96 B8 / E2 96 BE bytes.

**The evidence that actually covers this change is a local harness, because the suite has none.** No
committed spec asserts a tab badge (they did not exist), the Pending panel (new), or a `::before`
glyph — so a green suite says "nothing else broke", which is worth having and is not the same as
"this works". `playwright/admin-tab-counts-pending-verify.mjs` (local-only,
`f149-maintenance-verify.mjs` convention, password grant + `addInitScript` rather than a magic link,
per F107): **36 checks green, 1 honestly skipped**. Badges reconcile **three ways** — against a
service-role count, against the rendered customer groups, and against the Accounts tab's own summary
line. **The F121 trap is tested directly**: typing a nonsense search narrows the list 2→0 while the
Pull Lists badge holds at 2. Decline genuinely deleted a profile, Approve genuinely flipped `status`
to active (edge function stubbed *with its DB effect*, as spec 19 does), a hostile display name is
escaped, no horizontal page scroll at 390px, teardown left **zero orphaned auth users**.

**⚠️ Two assertions failed on the first run and the TEST was wrong, not the code — the F133 trap,
reproduced.** Staging carries **2 real pending accounts of its own**, so "the panel is now empty"
was never a property of this environment; both assertions assumed the panel held only their own
fixture, which is exactly what § 13 F133 variant (b) describes. Re-scoped to the fixtures, and the
replacement is a **better** check: *Hide is per-row — the other pending accounts are untouched*.

**The marker fix was negative-control tested rather than trusted.** Re-injecting the original rule
over a live page computes `"\15 BE"` and the assertion goes **red**; the fixed rule computes `"▾"`
and goes green — which also confirms the diagnosis, since that is precisely the box-plus-BE Rick
photographed. The panel renderer was separately exercised in an isolated Node harness (22/22) across
not-loaded, zero-pending, all-hidden and stale-hidden-id, and negative-control tested by breaking
the code in a scratch copy and observing 5 assertions go red.

**⚠️ ONE CHECK IS SKIPPED, NOT PASSED, and it is stated rather than glossed: V21 — whether hiding
every pending account clears the amber dot.** Staging's Customers dot is already `dot-alert`, raised
by Order Follow-Up / Withdrawn, so the pending contribution **cannot be isolated on this data**. The
logic is covered in the isolated harness; the live path is unproven. Worth a real check the next
time staging's Never Arrived panel is empty.

**⚠️ A process trap that cost this session real time, recorded so it is not rediscovered.**
`TaskStop` (and killing an agent shell generally) stops the **shell wrapper, not the Playwright
process tree** — the run keeps going. Two runs then raced each other against the same staging
tenant, where `15-order-export-ledger` mutates `app_settings.order_deadline` globally. Compounding
it, `npx playwright test > file` is **block-buffered**, so `tail` on the log shows stale content and
progress looks frozen when it is not; the run's own `N passed (Xm)` summary line is the only
trustworthy figure — the same "check for a test count before believing either colour" rule
§ Smoke Test Suite already records for `run-smoke.ps1`. **Two healthy runs were killed on that
misreading before it was diagnosed** (by `Get-CimInstance Win32_Process`, which showed two
`npx playwright test` trees alive at once). Kill by process tree, and read the summary line rather
than the tail.

**Two fixture tenants created by those interrupted runs were cleaned up** (`pw-5308211e`,
`pw-67c2e26c`), using the suite's own `deleteTestTenant` shape. **Four older ones remain**
(`pw-56132e92`, `pw-fc2e3fc7`, `pw-a62e4116`, `pw-2d3c4d60`, all August) — pre-existing **F130**
territory, deliberately left alone, since that finding's own next step is to classify by originating
spec before deleting anything. Staging's own data was confirmed unchanged afterwards by a fresh
service-role read: 43 accounts, both real pending accounts intact, zero harness leftovers.

**No finding ID consumed.** (1) and (2) are feature builds to request — the prior behaviour was not
miscalculating or hiding anything, it was different behaviour Rick wanted. (3) is a genuine shipped
defect, but it was reported and fixed in the same session with nothing left open to track, the same
disposition the 2026-08-24 Lighthouse sweep records. **F158 remains the next free finding ID.**

**Last completed work: PROMOTED TO PRODUCTION — newsletter S6c, the post-auth return path,
2026-09-08 (PR #152, merge `1b2cc90`; staging `aaa6ca8`).** Rick's explicit `/promote-prod` request,
later the same day as S6b. **`app.js` + `index.html`, +61/−4. No schema, no RLS, no Edge Function,
no `config.js`.**

**What shipped.** `initNav()` redirected a signed-out visitor to `index.html` and **discarded the
requested URL** — there was no `?next=` — so a newsletter or social link carrying `?series=` lost its
intent at the sign-in wall. A new **`PostAuthRedirect`** helper in `app.js` (one implementation,
shared, so `initNav()` and `index.html` cannot drift) stashes the intended path; the **four** places
`index.html` hardcoded `catalog.html` after successful auth now honour it. `localStorage`, **not**
`sessionStorage` — a magic link opened from a mail client frequently lands in a *new tab*, which
starts with an empty `sessionStorage` and would silently lose the intent, the exact failure this
fixes.

**⚠️ THE `merge=ours` DRIVER SILENTLY DROPPED `app.js`, AND IT WOULD HAVE BROKEN PRODUCTION SIGN-IN.**
`.gitattributes` sets `app.js merge=ours`; a cherry-pick is a 3-way merge, so the driver kept `main`'s
copy and discarded the entire helper. **The tell was the stat line, exactly as in PR #149** — staging
`aaa6ca8` was *"2 files changed, 61 insertions"*, the pick landed *"1 file changed, 8 insertions"*.
Uncorrected this ships `index.html` calling `PostAuthRedirect.take()` **four times against an
undefined object** — a ReferenceError on the sign-in page. **That is worse than PR #149's silent
no-op button**, and it is the second time this driver has bitten a cherry-pick promotion. Restored as
its own visible commit (`7695f70`).

**`git apply` then REFUSED, and the refusal was correct rather than an obstacle.** Staging's `app.js`
carries **F72 S0's `Tier` helper, which `main` does not have**, so the hunk's context did not exist
here — and taking staging's whole `app.js` would have dragged **F72 S0 to production**, unrequested.
The block was instead lifted **verbatim from `origin/staging`** and inserted at `main`'s own
equivalent anchor. **Proven, not assumed: the helper hashes `6339a8aa6edbe031` on `origin/staging`,
on the promotion branch, AND in the bytes production serves** — production runs exactly the code the
harness and suite exercised. No leakage: `window.Tier` ×**0**, `Tier.isPaid` ×**0**.

**Verified post-deploy against the bytes `pulllist.app` actually serves, and functionally in a real
browser — which mattered here because the failure mode was a broken sign-in page.** Served bytes:
`app.js` `const PostAuthRedirect` ×1, `window.PostAuthRedirect` ×1, `PostAuthRedirect.stash()` ×1;
`index.html` `PostAuthRedirect.take` ×4 with **0** remaining hardcoded `href = 'catalog.html'`.
`config.js` prod ref ×1, staging ref ×**0**. **Real-browser check on production, no account created:**
`typeof window.PostAuthRedirect` is `object`, `stash`/`take` are both functions, **a poisoned
`//evil.example.com/` stash was rejected by live production code** (returned `catalog.html`), and
**zero console/page errors** on both front doors. **`#email` is correctly invisible on the apex and
visible on `rjbookstop.pulllist.app`** (`data-front-door` = `apex` vs `tenant`) — a first assertion
called that a FAIL, and the assertion was wrong, not the code: the apex renders the platform
marketing page by design.

**Write-smoke deliberately skipped**, same disposition PRs #141/#145/#147/#149/#150/#151 record: the
diff never touches the customer reserve path. The meaningful check here was the sign-in page, done
above. **Rick confirmed the flow himself on staging before merging: *"Links works as expected."***

**Staging verification that earned it.** `playwright/s6c-post-auth-return-verify.mjs` **11/11** in a
real browser against deployed staging bytes — the intent stashed and restored, the stash **one-shot**,
a **2h-old stash ignored** (1h TTL), **three open-redirect payloads rejected**
(`//evil.example.com/`, `https://evil.example.com/`, `javascript:alert(1)`), a **regression guard**
that a login with no stash still lands on `catalog.html`, and teardown with zero orphaned auth users.
**V2a was negative-control tested** — inverted to the pre-S6c expectation and confirmed to go red.
**Full Playwright suite 146 passed, 0 failed, exit 0, 23.6 min**, which is the evidence that matters
since `initNav()` runs on every nav page.

**⚠️ Account creation is deliberately NOT covered, and the code is why.** A new signup lands
`status='pending'` (`register-customer:121`) awaiting approval, and a pending profile makes
`subscriptions.html`'s `isBlocked` true (`:405-407`), which **disables the search input**. Carrying
intent through a signup form, an email round trip and an approval delay would deposit the newcomer on
a page they cannot act on. **Rick's call, 2026-09-08:** existing accounts get their link back; a new
visitor follows the standard onboarding process.

**The funnel is now complete on production for signed-in AND signed-out customers with accounts.**
Remaining: **S6a**, the producer half that emits the links, is in the **scripts repo** (`main`
`f0189a8`) and publishes at the next shipment import, expected **Fri 2026-09-11** — until then the
live newsletter still carries the old links. **S1x** (the cover cap) stays open, still needing a real
send measurement.

**These links are now a social-media tool too** (Rick's observation): `?series=` is shareable, but
**use the tenant hostname** — `rjbookstop.pulllist.app/subscriptions.html?series=…` — because a bare
apex link resolves no tenant slug and renders the platform marketing page instead of the branded
sign-in, measured above.

**No finding ID consumed (feature build, not a defect).** Discarding the URL at the sign-in wall was
not miscalculating or hiding anything; this is different behaviour, wanted for the acquisition goal
Rick stated 2026-09-08. Plan doc: `docs/newsletter-acquisition-funnel.md`. **F158 remains the next
free finding ID.**

**Last completed work: PROMOTED TO PRODUCTION — newsletter S6b, the `?series=` deep link,
2026-09-08 (PR #151, merge `4548fc4`; staging `68e3144`, cherry-pick `ead8df9`).** Rick's explicit
`/promote-prod` request. **One file, `subscriptions.html`, +28/−0. No schema, no RLS, no Edge
Function, no `config.js`.**

**What shipped.** `subscriptions.html` now reads a `?series=` query param, prefills its search box
and runs the existing `searchSeries()`, so a cover clicked in the weekly newsletter lands on that
series with its Subscribe button. It drives the **same** code path a typed query uses — no second
query, no separate rendering — so deep-linked and typed results cannot diverge. It honours
`isBlocked`, so a pending/paused account's deliberately-disabled search is not routed around.

**Why this page and not the catalog, which is the whole finding.** The weekly newsletter is built
from `weekly_shipment` — what *arrives* this Wednesday, solicited two to three months ago — while
`catalog.html` hard-scopes to the current `catalog_month` (`:634`). **Measured on production
2026-09-08: 0 of that week's 68 arriving titles existed in the current catalog month** (55 sat in
2026-07, 9 in 2026-06, 4 had no catalog row). The two surfaces are disjoint by design, so a catalog
deep link could never have shown the clicked title. `arrivals.html` was the next guess and Rick
rejected it correctly — it renders the same week the email already shows, so the click returns the
reader to the covers they just looked at. `searchSeries()` has **no** month filter (its own comment
reads *"across all catalog months"*), which is exactly why subscribing works where the catalog could
not. On production, **10 of this week's 30 shipment series are absent from the current month**.

**A cherry-pick, not a merge, and the scope decision was real.** `staging` is **54 commits ahead**
of `main`, carrying F72 S0/S1a/S2a/S3, F153, F154, F156, `register-customer`, `register-tenant` and
9 client files. **None of it went.**

**Verified post-deploy against the bytes `pulllist.app` actually serves** (`curl -L` — the documented
302 trap): `subscriptions.html` returns `deepLinkSeries` ×4, `get('series')` ×1,
`searchSeries(deepLinkSeries)` ×1, `scrollIntoView` ×1. **Negative assertions hold** — the excluded
staging work did not ride along: `data-paid-only` ×**0**, `Tier.isPaid` ×**0**, `print-store-info`
×**0**. `config.js` carries the prod ref `plgegklqtdjxeglvyjte` with **zero** staging ref. PR file
list re-checked **on GitHub itself** — 1 file, +28/−0, `config.js` and `supabase/` both absent.
**`catalog_month` came back ×3 where ×2 was predicted; run down rather than waved through** — the
third is this change's own explanatory comment (comments ship in the HTML). The `searchSeries()`
query in the served bytes carries **no** `catalog_month` filter, confirmed by reading it directly.

**Two cherry-pick-specific checks worth reusing.** (1) **Stat lines matched** — staging `68e3144`
*"1 file changed, 28 insertions(+)"*, picked `ead8df9` identical; that is the PR #149 tell, and
`.gitattributes` carries `merge=ours` only on `app.js`/`config.js`, so `subscriptions.html` was never
at risk of the silent drop. (2) **A cherry-pick can apply cleanly and still break at runtime**, so
every identifier the new code references (`isBlocked`, `BLOCKED_TITLE`, `searchInput`,
`resultsPanel`, `searchSeries`) was confirmed defined in **`main`'s** copy, all before the insertion
point — and `searchSeries()` was confirmed **byte-identical between `main` and `staging`**, so
production behaves exactly as tested.

**Staging verification that earned it.** Targeted harness `s6b-series-deeplink-verify.mjs` **11/11**
against deployed staging bytes in a real browser (password grant + `addInitScript`, not a magic link
— F107), including a Subscribe click that **wrote the row** with the correct `user_id`, a negative
control (no param → no search), an unknown series degrading to "No series found", zero console
errors, and teardown with **zero orphaned auth users** confirmed by fresh read. **Full Playwright
suite 146 passed, 0 failed, exit 0, 24.9 min.** **⚠️ V2 failed on its first run and the FIXTURE was
wrong, not the code** — *Absolute Green Lantern* is an ongoing series present in every month
including the current one, so it discriminated nothing; re-keyed to *Absolute Batman*. That failure
forced a measurement worth keeping: **1,470 of staging's 3,287 series (45%) are absent from the
current catalog month.** **Rick confirmed it in his own browser: *"The URL works as expected when I
signin first."***

**Write-smoke deliberately skipped**, same disposition PRs #141/#145/#147/#149/#150 record: the diff
is `subscriptions.html` only and never touches the customer reserve path, confirmed from the diff
itself before deciding.

**⚠️ KNOWN LIMIT, shipped knowingly: this works only for a SIGNED-IN customer.** A logged-out
visitor is bounced to the front door by `initNav()` (`app.js:508-511`), which **discards the
requested URL** — there is no `?next=` return path, and `index.html` hardcodes
`window.location.href = 'catalog.html'` in four places after auth (`:601`, `:661`, `:807`, `:852`).
So a newcomer's intent is lost, and **that is the half that serves acquisition**, since a newcomer is
by definition logged out. Tracked as **S6c**, scoped and not started.

**⚠️ The producer half (S6a) is NOT in this repo and lands separately.** `build-pull-feed.js` lives
in the scripts repo (`main` `f0189a8`, pushed) and is invoked by `import.js`, so the cover links
themselves publish at the **next shipment import**, expected **Fri 2026-09-11**. Until then
production's live newsletter still carries the old links.

**No finding ID consumed (feature build, not a defect).** The prior behaviour — covers linking to a
distributor's cover image — was not miscalculating or hiding anything; this is different behaviour,
wanted for an acquisition goal Rick stated 2026-09-08. Plan doc:
`docs/newsletter-acquisition-funnel.md`. **F158 remains the next free finding ID.**

**Last completed work: PROMOTED TO PRODUCTION — F155 S3, the bounded arrival guard, 2026-09-05
(PR #150, merge `787b0ee`; staging code `b5ad0e4`).** Rick's explicit request. A **cherry-pick**
promotion, not a merge: staging carries a large amount of unrequested work (F72 S0/S1a/S2a/S3, F153,
F154, F156, `register-customer` + `register-tenant`), none of which went. **5 files —
`admin.html`, `docs/sql/auto_fulfill_past_on_sale.sql`, and three doc-journal files. No `config.js`,
no `supabase/`, no `app.js`, no other page.**

**What shipped, in one sentence each.** **S3(b)** reorders `computeBackorderRisk()`'s tests so an
**ordered** title that has been released with no arrival record reaches Never Arrived instead of
being cleared by the `ledgerNetQty > 0` exit that used to run first — the reason DNX #1 appeared on
no panel at all while Mark Ordered was correctly `disabled`. **S3(a)** gives
`auto_fulfill_past_on_sale()` a **bounded 14-day deferral** when nothing shows a title arrived:
evidence present → fulfil immediately (unchanged, 212 of 218 rows in F115's own September figures);
no evidence → wait, then fulfil exactly as before. **It defers, it never blocks** — F115 Option A was
rejected for trading "a silent miss for a silent stall", and that objection is preserved.
**The two halves are inseparable**: S3(a) without S3(b) defers rows no panel displays, which *is*
that stall. **Sequencing was therefore client-first, the reverse of F149's** — PR merged, then Rick
applied the SQL.

**The SQL half was verified on production independently, not taken on report** — which matters,
because this whole finding exists about a stale claim nobody checked. `pg_get_functiondef()` on
production returns the F155 body: the grace predicate `OR s.on_sale_date < CURRENT_DATE - 14` and
the three-key `weekly_shipment` EXISTS are both present, `SECURITY DEFINER` and
`SET search_path TO 'public'` survived, and the signature is still **single-argument** — so
`CREATE OR REPLACE` left no stray overload behind while `import.js` calls the one-arg version.
**Grants checked behaviourally, since the definition cannot show them (F124):** an anon POST to
`/rest/v1/rpc/auto_fulfill_past_on_sale` returns **`42501 permission denied`**, so the
REVOKE-from-`anon`/`authenticated` hardening survived the replace. Nil-risk to run — production held
0 eligible rows at the time.

**Verified post-deploy against the bytes `pulllist.app` actually serves** (`curl -L` — `/admin.html`
302s to `/admin` and without `-L` the empty body reads as a stale build): `admin.html` returns
`THE ORDER OF THESE TESTS IS THE FIX` ×1 and `ordered, not yet released` ×1; **negative assertions
hold** — F72's `Tier.isPaid` ×**0** (the ten print hunks did not ride along) and PR #149's
`recordSupplierRejection` still ×**3** (preserved); `config.js` carries the prod ref
`plgegklqtdjxeglvyjte` ×1 and the staging ref ×**0**. PR file list re-checked **on GitHub itself** —
5 files, exactly the intended scope. **Write-smoke deliberately skipped**, same disposition as PRs
#141/#145/#147/#149: the diff is `admin.html` plus docs and never touches the customer reserve path,
confirmed from the diff itself before deciding.

**⚠️ TWO REAL PROBLEMS THE PROMOTION GATES CAUGHT, both worth carrying forward.**
**(1) `/promote-prod` step 0 returned CLEAN and was WRONG.** The SQL file's own STATUS line read
`prod=APPLIED 2026-08-08 (pre-F155 body)`; the gate matches `prod=(APPLIED|N/A)`, so it passed while
production was missing the body entirely — **the "gate that lives only in prose" failure F105 is
named for, reproduced by the file that documents it.** A qualifier the regex cannot see is not a
qualifier. Worse, PR #149's wholesale `docs/` sync (`bd1724a`) had **already carried the F155 SQL
body to `main`**, so `main` had been claiming applied for a body production did not run. Fixed:
the line now says `prod=APPLIED 2026-09-05` and said `PENDING` until it truly was.
**(2) The cherry-pick's stat lines did not match** — staging's `b5ad0e4` was *"2 files changed, 98
insertions"*, the pick landed *"1 file changed, 31 insertions"*. **That is exactly the PR #149 tell**,
and it was investigated rather than waved through: the SQL file was already on `main` from that same
doc sync, so there was genuinely nothing to apply, and `admin.html` matched byte-for-byte (31+/13−).
**Anyone doing another cherry-pick promotion should keep comparing stat lines commit by commit.**

**Staging verification that earned the promotion.** SQL verified **live 3/3** by seeding three
discriminating fixtures and calling the function — **the RPC returned `2`, not `3`**; the
no-evidence, recently-released row was held back, which the pre-F155 body fulfils. **V9 was observed
RED** against the pre-fix code via a **Cloudflare Pages preview branch** (`toHaveCount` expected 1,
received **0** — the row absent from the panel entirely), then green 3/3 on staging; **`staging`'s
tip never moved**, so staging never carried the reverted code. That technique is reusable and costs
one branch push. Read-only impact measured first, per the F122 precedent: production OLD would fulfil
**131**, NEW **124**, **7 deferred**. Full suite **143 Playwright passed, 0 failed, 21.3 min**; unit
**279/279**.

**The case S3 exists for was observed live the day before it shipped.** Production's weekly import
ran **2026-09-04** and fulfilled **131** rows on the pre-F155 body — exactly the predicted number.
Seven had no shipment evidence. **F115's net held** — six carry `arrival_outcome = 'unknown'` and sit
in Never Arrived with resolve controls, the seventh was already resolved `not_arrived` by hand — so
nothing was lost, but six customers were told "Order placed" for books with no arrival evidence.
**That run is why the October sequencing advice was reversed**: this failure fires **weekly**, not
monthly, so promoting now buys S3 three weeks of production soak *before* the 2026-09-25 gate rather
than making October its first outing.

**No finding ID consumed (this closes F155, which already owned the work).** **F156 is filed and
separately resolved; F157 was the next free ID at the time — **consumed 2026-09-07, see § 13 F157; F158 is now next.**

**Last completed work: PROMOTED TO PRODUCTION — supplier-rejection surfaces + confirmation gate +
7-day order-correction window, 2026-09-05 (PR #149, merge `1212f04`).** Rick's explicit request, and
a **cherry-pick** promotion rather than a merge: staging carries a large amount of unpromoted work
(F72 S0/S1a/S2a/S3, F153, F154, F155 S1–S3, `register-customer` + `register-tenant`), none of which
went. Staging commits `37d1383` / `12942f9` / `74ea7ec` (code) plus this session's doc commits.
**`admin.html`, `arrivals.html`, `app.js` only — no schema, no RLS, no Edge Function.**

**⚠️ THE CHERRY-PICK SILENTLY DROPPED `app.js`, AND IT WOULD HAVE SHIPPED BROKEN.** `.gitattributes`
sets `app.js merge=ours`; a cherry-pick is a 3-way merge, so the driver kept `main`'s copy and
discarded `confirmSupplierRejection()`. **The tell was a stat line** — staging's `12942f9` was
*"3 files changed, 49 insertions"*, the cherry-picked `ed42925` landed as *"2 files changed, 14
insertions"*. The branch then had **two call sites and zero definitions**, which on production would
have made "Rejected by supplier" a **silent no-op** on all three entry points (the confirm runs
before the button is disabled, so a click would simply do nothing rather than error). Restored with
`git apply` — not subject to merge drivers — as its own commit `9204f2b` so it was visible in
review. **This is exactly the failure F59 is named for, and why `/promote-prod` step 2 asserts the
MERGE RESULT rather than comparing branch tips: a tip comparison reports "ok: differs" in precisely
this case.** Anyone doing another cherry-pick promotion should compare stat lines commit by commit.

**Verified against the bytes `pulllist.app` actually serves, positively AND negatively.** Present:
`app.js` `confirmSupplierRejection` ×1; `admin.html` `recordSupplierRejection` ×3,
`arrival-reject-btn` ×4, `ORDER_CORRECTION_DAYS` ×4, `correctionOpen` ×3; `arrivals.html`
`recon-reject-btn` ×3, `recon-row-order` ×7, `recon-row-restriction` ×1. **Absent, confirming the
excluded staging work did not ride along:** `print-store-info` ×0 (F72 S3), `Tier.isPaid` ×0 and
`data-paid-only` ×0 (F72 S0/S1a), `F155 S3(b)` ×0. `config.js` still carries the prod ref
`plgegklqtdjxeglvyjte` and **zero** occurrences of the staging ref. PR file list re-checked **on
GitHub itself** — 13 files, `config.js` absent, `supabase/` absent, no other client page touched,
`supabase/migrations/` still 2 files (F125).

**Write-smoke deliberately skipped**, same disposition PR #141/#145/#147 record: the diff is
`admin.html` / `arrivals.html` / `app.js` and never touches the customer reserve path — confirmed
from the diff itself before deciding, not assumed.

**The real post-deploy proof is Rick's own use, not a synthetic check.** He cleaned up live data
through **both** new surfaces the same day. Read back service-role afterwards: **six rejections
recorded**, all well-formed `order_type = 'adjustment'` rows netting their code to exactly 0 — the
five SPAWN 77 covers (`0726IM0315`–`0319`, −1 each) and PRH `82771403592600151` (−2), which are
precisely the titles from the screenshot that opened this session. One `adhoc` **+2** was also
recorded for `0826DE0733` (FIRE AND ICE #5 — F155's own pulled-forward title), i.e. the Mark Ordered
path working as a correction tool. **`arrival_outcome` is NULL on every affected reservation**,
confirming F143's design held: the ledger rejection and the arrival judgement stay separate
statements. The six titles' customers now correctly see F120's Rejected badge on My List.

**No finding ID consumed.** This advances **F155** (whose "two correct behaviours, no surface"
collision the new surfaces close) and **F143** (whose § 13 entry documented the four-navigation
workaround the 7-day window retires). Both already own the work. **F156 is unrelated to this PR's
code** — it was a pure data fix, already applied and verified on both environments earlier the same
day. **F157 was then the next free finding ID — consumed 2026-09-07, see § 13 F157; F158 is now next.**

**Last completed work: F156 filed + the supplier-rejection write reached from two more surfaces,
GREEN on STAGING, 2026-09-05** (`482778d` doc-only, `37d1383` code, merged `--ff-only`, pushed).
Both halves of a single live report from Rick, a production screenshot of `arrivals.html`'s This
Week reconciliation panel. **Production untouched. The F156 data backfill is written and NOT
applied — Rick's step, both environments.**

**Half 1 — F156, and `arrivals.html` was NOT the defect.** Five SPAWN 77 incentive variants
(1:25–1:500) sat in "Not in shipment" with no restriction badge while every PRH row beside them had
one. Both badge sites read `catalog.order_requirement` and never parse the title, exactly as F144
requires; the column is **empty**. Root cause: it is derived at *import* time by
`parseLunarVariantRestriction()` (`import.js:272`), added by F132 on **2026-08-20**, and Lunar keeps
the ratio in `variant_type` rather than a column of its own — so a row imported earlier keeps the
ratio and carries NULL forever, because an older catalog month is never re-pulled. **The same
never-re-pull assumption F155 is about, hitting a different column.**

**Measured live, service-role: 67 production rows** (2026-07 = 58, 2026-06 = 5; 05/08/09 clean),
**66 on staging**, out of 555/554 true-ratio rows. **6 carry live unfulfilled reservations** and are
exactly the unbadged rows in the screenshot. **Wider than the admin report** — the same column
drives the *customer's* catalog badge (`app.js:1906`) and modal notice (`catalog.html:1261`), so
those six were reserved with no restricted-variant warning shown at all. **The backfill is a replay,
not a guess: 0 Lunar rows carry `order_requirement` without a matching `^[0-9]+:[0-9]+$`**, so the
UPDATE applies the import's own predicate. `docs/sql/2026-09-05-f156-lunar-order-requirement-backfill.sql`.

**The "1:500" Rick circled in the admin panel is `variant_type`** (`admin.html:2285`, warning
colour, its own line) — **not** a restriction badge. Admin and arrivals never disagreed; neither was
showing the F144 badge.

**Half 2 — no reachable control, which advances F155 rather than consuming an ID.** Measured on
production: `0726IM0319` has one `monthly` ledger row of qty 1 from 2026-07-26 against 1 reserved →
Mark Ordered reads "✓ Ordered (1)" and is **correctly `disabled`** (nothing left to order), while
`computeBackorderRisk()` clears any code with `ledgerNetQty > 0` before every other test → it is on
**no** Order Follow-Up panel either. `fulfilled=false`, so `neverArrivedFromFulfilled()` cannot see
it. **Two correct behaviours, no surface** — F155's own recorded collision, reached from the
shipment-reconciliation side instead of a customer complaint. F155 S3 fixes the panel *ordering* but
defers 14 days past on-sale, so it would surface this ~2026-09-23, after the fact.

**F143's write now has three entry points, and one writer.** `recordSupplierRejection(btn)` was
split out of `wireArrivalRejectActions()` so the payload cannot drift; the button's label is now
captured and restored on the error path instead of being hardcoded to the panel's wording.
(1) The **admin distributor-table Status column**, offered when `ledgerNetQty > 0` **and**
`!hasShipmentEvidence(c)` — the evidence guard is deliberate, since recording a rejection for a book
on the shelf would flip F120's customer-facing rejected badge on a title the customer can collect;
`allFulfilled` is **not** the guard, because a fulfilled row with no arrival evidence is exactly
F115's never-arrived case, where a rejection *should* be offered. Wired through the container's
existing delegated handler, because `renderByDistributor()` replaces the node every render.
(2) The **arrivals recon exceptions list**, which now also states each row's order state — answering
in place the question its own footnote sent the admin elsewhere to answer. Keyed on `exportCode()`,
not the display code (the display chain is `item_code → upc`; the ledger uses the export's PRH
isbn-first chain, so a PRH title with an ISBN would silently read "no order recorded"). Ledger loaded
via `fetchAllRows` — **paged, not a bare select**: production held 857 rows against PostgREST's
1,000 cap, F82/F113/F139/F140's shape a fifth time. A rejected row **stays** in the exceptions list
reading "Rejected — recorded": it is still absent from the invoice, which is a fact about the
shipment and does not change because the ledger did. **"No order recorded", never "never ordered"** —
the ledger's history starts at the May 2026 cycle.

**Gates.** Unit suite **279/279** (unchanged — no import-script code touched). **Full Playwright
suite: 146 passed, 0 failed, exit 0, 24.7 min**, run directly against the deployed staging bytes
post-push, confirmed served on the plain URL first. **Targeted harness 18/18** —
`playwright/f156-reject-surfaces-verify.mjs`, local-only, same convention as
`f149-maintenance-verify.mjs`.

**⚠️ The harness had to SEED, and that is a finding about the environment, not a detail.** Measured
across staging's ten most recent shipment weeks: **every** recon exception row has ledger net 0, so
the new button would never render against staging's natural data and a green run would have proved
nothing — the same fixture-limitation trap F72 S3 hit. It seeds a throwaway admin, reservations and
one ledger row, then tears down FK-ordered with **zero orphaned auth users** confirmed by fresh read.

**Two assertions went red for real along the way, and both were worth it.** (1) The control-row
lookup keyed on `title.slice(0, 30)`, and "…CVR A" / "…CVR B" of the same issue are identical for 42
characters — `.first()` returned the target's row and reported a genuine pass as a failure. Exactly
the shared-prefix trap the spec-15 note warns about; re-keyed on the item code. (2) **V18 failing
exposed a vacuous V7**: an unscoped `.arrival-reject-btn` count also matches the Order Follow-Up
panel's own F143 buttons on the same page, so V7 could have passed without the Status column gaining
anything. Both now scoped to `#lunar-list, #prh-list`. Two intermediate runs also failed on
transient network errors (a `Failed to fetch` inside the Supabase bundle during sign-in, and one
30 s page-load timeout) — infrastructure, not this change; the passing run is the 18/18 above.

**Two follow-ups from Rick landed the same session, both on staging** (`12942f9`, `74ea7ec`).

**(1) The rejection write is now CONFIRMATION-GATED** — *"I do not think there is an in-app (UI)
recovery from a misclick[;] a confirmation is needed."* Measured before building to it, and he is
right where it counts: `arrivals.html`'s recon row offers nothing once it reads "Rejected —
recorded", and while `admin.html`'s Status button becomes clickable again in the rejected state,
what it opens is Mark Ordered — it records a **fresh** submission, it does not undo, and nothing
announces itself as recovery. `confirmSupplierRejection()` lives in **`app.js`** because the
*wording* is the safeguard and three copies would drift; it names the title, the adjustment
quantity, the customer-visible effect (F120's badge, immediately), and states plainly that the
ledger is append-only. Native `confirm()`, matching `admin.html`'s own convention for irreversible
admin actions (`:3666` clear deadline, `:4376` decline account, `:4403` suspend) — the move away
from native dialogs here was about `prompt()` for INPUT, not confirmation. Gated **inside the shared
writer**, so all three entry points are covered including F143's original panel button: the
reasoning holds identically there, and gating two of three would leave the same misclick
unrecoverable on the third.

**(2) Mark Ordered now unlocks until 7 days after fulfilment** — *"I would like to see the order
button unlocked up to 7 days after fulfilment."* It was `disabled` for the entire life of a matched
code, which is the greyed "✓ Ordered (1)" in his screenshot. **This directly retires a workaround
§ 13 F143 already documented**: that entry records, against a real live case (PRH
`75960621630700217`, 1 ordered / 1 reserved), that "there is nothing else to click on that row" and
the only working route was four navigations through the Order Builder's cycle selector. Unlocking is
a *real* correction path — the Mark Ordered modal already accepts 0 and **negative** quantities
(F117/F108 § 4.4), and its suggested quantity is `Math.max(0, totalQty - priorQty)`, so a covered
code defaults to 0 rather than nudging toward the F102 over-order the modal exists to prevent. The
rule: not all fulfilled → unlocked (cycle live); fulfilled ≤ 7 days → unlocked; fulfilled > 7 days →
locked; fulfilled with a NULL `fulfilled_at` → **locked**, preserving today's exact behaviour, so
the change is strictly additive. **The window closing is what makes it safe** — an aged, settled
cycle re-locks, so F102's guard still covers what it was built for.

**Test impact swept, not assumed — three specs would have gone red or silently vacuous.**
`15-order-export-ledger.spec.ts:421` and `:1292` both asserted `toBeDisabled()` on an **unfulfilled**
matched code, which the new rule deliberately unlocks; both updated to `toBeEnabled()` with the
reason inline, and the **locked** half is now covered for the first time in the harness (V22/V23,
which backdates `fulfilled_at` — a service-role write spec 15 cannot do — and asserts 2 days
unlocked / 10 days locked). `22-f143-f144-ordering-rejections.spec.ts:239` clicks the reject button:
**Playwright auto-dismisses dialogs**, so without an explicit handler it would have clicked into a
no-op and failed against an unchanged ledger.

**Harness now 22/22**, and it stopped using magic links: three consecutive runs died inside
`supabase.min.js`'s `_getSessionFromURL` with `TypeError: Failed to fetch` and landed on the apex
marketing page — F107 pressure, worsened by the 146-test suite having just run. It now mints a
session with a password grant and injects it via `addInitScript`, which touches that limiter not at
all. **V19/V20/V21 are the ones that matter for the confirm**: the dialog appears with the right
wording, and **Cancel writes nothing and leaves the button usable** — a confirm whose Cancel still
writes is worse than none, because it reads as protection.

**That honest limit is now CLOSED, both environments (2026-09-05, later the same session).** Rick ran
the backfill on staging then production. Staging was verified end-to-end with a real browser
(harness V24): a reservation seeded on `0726DC0016` (LEGION OF SUPER-HEROES #1 CVR I INC 1:25,
`catalog_month` **2026-07** — one of the stale months) rendered **`⚠ 1:25`** in `arrivals.html`'s
"Not in shipment" list, the exact surface and exact missing badge that was reported. Production:
`still_null 67 → 0`, `lunar_with_requirement 488 → 555`, independently re-read — all 555 ratio rows
satisfy `order_requirement === variant_type`, 0 mismatched.

**Two of this session's own artifacts were wrong and were corrected by Rick's real output, not by
review.** (1) The post-check's expected `lunar_with_requirement` quoted the *founding-tenant* count
against a query carrying **no tenant filter**, so staging's correct 718 (554 + `demoshop`'s 164) read
as a failure. (2) The pre-check's per-month breakdown listed 2026-06=5 and 2026-07=58 beside a stated
total of 67 — those sum to **63**; the months had been surveyed by hand (2026-05..09) rather than
derived from the data, and **the stale window actually reaches back to 2026-03**. Both corrected in
the file. The lesson is the cheap one: a total and a breakdown written side by side must be
reconciled against each other, and an expected value must come from the same query it will be
compared against.

**Prior work (2026-09-04): F155 filed + S1 shipped + 15 PRODUCTION date corrections applied** (`8700a65`, `0f4be33`, `2e2feac`, all doc-only on staging, pushed). **⚠️ PRODUCTION DATA
WAS CHANGED** — 15 `catalog.on_sale_date` values, applied by Rick, independently re-verified by a
fresh read afterwards, not taken from the write script's own output. No code, no schema, no deploy.

**Found by Rick from a live symptom, not an audit.** A reserved title (DNX #1 [HIDDEN/DOUBLE COVER],
PRH `75960621519500111`) had quietly stopped being visible to its two customers. Root cause: PRH
revised its in-store date 2026-09-02 → **2026-09-16** and nothing we download carries that.

**Three silent stages, in order — the first is the one that actually hurts.** Once the *stale* date
passes, the title is in **neither** half of My List: it fails `mylist.html:937`'s current-month
table filter *and* `:884`'s future-dated Upcoming Arrivals filter. Then it never matches a bagging
week again. **Only then** does `auto_fulfill_past_on_sale()` mark it fulfilled and F115 surface it
in Never Arrived — after the customer has been told "Order placed" for a book that never shipped.
`classifyReservedDateDrift()` already computes this exact state (`import.js:517`, its `stranded`
list carries a `hidden` flag whose comment reads *"the customer cannot see it at all"*) — it simply
never ran, because nothing re-reads an older month.

**Why no admin panel caught it, and it is two correct behaviours colliding.**
`computeBackorderRisk()` (`admin.html:1749`) clears any code with `ledgerNetQty > 0` *before* every
other test, so an **ordered** title is invisible to Order Follow-Up. And Mark Ordered was correctly
`disabled` — ledger 2 = reserved 2, nothing left to order. Rick reported exactly this: "the title
was in Ordered status which locked the button." Neither is a bug alone; together they leave no
surface at all.

**The finding proper is one sentence in a runbook.** `monthly-catalog-refresh.md` Step 3 item 4 read
*"PRH's export omits withdrawn titles rather than revising dates in place (see F110), so this step
matters most for Lunar."* **Measured false:** freshly-downloaded PRH master data carries **108**
revised in-store dates in 2026-07 alone, plus 27 / 19 / 4 in 2026-06 / 08 / 09. That sentence is why
PRH months had never been re-pulled. **S1 fixed it 2026-09-04** (old text preserved verbatim in the
correction note, per convention).

**⚠️ The larger result, and it is a hard limit, not a gap to close: for a FROZEN PRH catalog no data
channel exists at all.** Measured four ways — (1) two downloads of 2026-05 master data 44 minutes
apart are **byte-identical** (MD5 `438958a0b69b961ab140ab63c9b3f3bf`) and **0 of 1,078** rows differ
from the May import; (2) May's Weekly Change Reports run 2026-04-24 → **2026-07-31 and stop**, and
DNX #1 is absent from the final one; (3) **0 of 5,123** PRH `MainIdentifier`s ever appear in more
than one monthly file, so F122's newest-listing logic cannot rescue one; (4) yet **84 May titles
were still future-dated**. PRH abandons a catalog ~2 months before its last titles ship. Detection
cannot solve this — only F155's S3 guard limits the damage. **Two new runbook items (5 and 6) record
this**, item 6 being the trap that F146's own withdrawal-clearing backfill would silently revert any
hand-correction, which nothing had said anywhere.

**Lunar is the opposite, and better than the plan first assumed.** The *All Products CSV Order Form*
export is **one file, 17,490 rows, every catalog month back to 2025**, with an `In-Store` column —
covering **559 of 568 (98.4%)** codes holding open reservations in a single download. It surfaced
**13** already-stale dates immediately, including `0826DE0733` FIRE AND ICE #5 moved 2026-10-28 →
**2026-09-30**, i.e. a month *earlier* — the direction nothing watches, where a book arrives before
the bagging list expects it. **It is a DIFFERENT schema and cannot be fed to `import.js`** (item 1
now says so).

**The remediation ran ahead of the plan because `auto_fulfill_past_on_sale()` runs WEEKLY** —
measured 2026-08-07 / 08-14 / 08-20 / **08-28**, and the last run was a week overdue. Local one-off
`scripts/fix-stale-dates-f155.js` (untracked, matching `clear-f147-withdrawn.js` and
`f115-s6-backfill-unknown.js`, its two closest siblings): production-only guard, live re-derivation,
before-state JSON written *before* any write, sanity band, single y/n, independent fresh re-read as
the success check. 13 Lunar derived live + 2 PRH from a declared provenance table (PRH site +
invoice, Rick's own read — there is no file). **9 Lunar codes reported and deliberately SKIPPED** —
absent from the export because it lists *available* products (mostly 1:25–1:500 incentives); no
authoritative date, so no guess.

**⚠️ One known residual, not closed: `0726DC0300`** (DC CONNECT #76 bundle, on-sale 2026-09-02) is
still stale and **will be falsely fulfilled at the next weekly run.** No source exists for it. Low
impact (a free promotional bundle), but open rather than fixed.

**S3 APPROVED by Rick, 2026-09-04, and it knowingly revisits a recorded decision.** F115 Option A —
giving `auto_fulfill_past_on_sale()` an arrival check — was **rejected**, and `import.js`'s own
`findUnverifiedFulfillments()` docblock states why: *"REPORTS, NEVER BLOCKS … gating fulfillment on
this would trade a silent miss for a silent stall."* **That objection stands**, so S3 **defers,
bounded** (14 days) rather than blocking, and ships together with the `computeBackorderRisk()`
ordering fix that keeps deferred rows visible in Never Arrived. Without that second half S3 would
recreate the exact stall F115 rejected. **When S3 lands, record the approval in
`f115-arrival-truth-persistence.md` too**, so a reader of its "Option A was rejected" line finds the
follow-up instead of re-deciding it.

**Plan: `docs/f155-catalog-date-revision-detection.md`** (STATUS: IN PROGRESS — S1 done, S2/S3 not
started). **Nothing in it depends on a catalog load; all of it can be built before October's
import.** But the **2026-09-25 October gate already carries F146 and F147's first-ever live
production exercise** — both have fired exactly once each and both fired wrong (519 and 16) — so
**recommended, Rick's call: S1 + S2 to production before 09-25 (S2 actively de-risks it by cleaning
stale dates going in), S3 to staging now with its production promotion held until October is
verified green.** **F155 is the finding this consumed. F156 is the next free ID.**

> ***SUPERSEDED THE NEXT DAY, recorded 2026-09-22.** The recommendation above — "S3 to staging now
> with its production promotion held until October is verified green" — was written 2026-09-04 and
> **did not happen that way. Both S3 halves went to production on 2026-09-05**, PR #150 plus Rick
> applying `docs/sql/auto_fulfill_past_on_sale.sql` immediately after. `f155-catalog-date-revision-detection.md`'s
> STATUS token has read COMPLETE, BOTH ENVIRONMENTS since. **This stale recommendation was read as
> current on 2026-09-18 and 2026-09-22 and produced a false claim in § 13 F158** (since corrected)
> — the F132/F138/F139/F145 pattern again, in the section that warns about it. **The bounded
> deferral IS live on production**: confirmed behaviourally 2026-09-22, 15 past-on-sale
> reservations with no shipment evidence surviving unfulfilled.*

**Prior work (2026-09-04, earlier): F72 S3 — print outputs tier-gated, GREEN on STAGING** (`b1e1445`,
merged `--ff-only`, pushed). Closes the last open item from this session's F72 work — every paper
output a customer or staffer could hold now follows the same rule S1a/S2a already established.

**Seven print surfaces across three files.** `mylist.html`'s personal-list header and
`arrivals.html`'s This Week header were both fully static markup carrying the founding tenant's
name and phone — unlike `print-title`/`print-subtitle`, nothing had ever made them dynamic.
Converted both to an empty `#print-store-info` container, populated via `textContent` (never
`innerHTML`) at print-click time, matching `Branding.apply()`'s own `[data-tenant-name]` convention
so there's no new HTML-escaping surface. `arrivals.html`'s store poster needed **zero new JS** — its
name was already dynamic, and the two static phone spots just needed `data-paid-only`, which
`Branding.apply()` already applies to every nav page at load time. `admin.html` carried three
separate print jobs — Bagging List, Print Catalog, and a staff-only Reserved Report — each now
tier-gated the same way, with the tier computed once per render rather than per row.

**`rjbookstop.com` (the tenant's own website) still has no backing field** — Q2 remains unresolved,
unchanged from the original 2026-09-01 inventory. Kept as a paid-only literal, matching the one
paid tenant's real value; free tier shows nothing for it.

**Verified against DEPLOYED staging bytes, and a real gap surfaced along the way — not the tier
logic, a test-fixture limitation.** `f72-s3-print-verify.mjs` drove both a FREE customer
(`demoshop`) and the PAID founding tenant through `mylist.html`'s print path: free correctly shows
no phone, no founding name, `View Online: pulllist.app`; paid is **unchanged** — phone and name
both still present, `View Online: raysandjudys.pulllist.app`. `arrivals.html`'s free branch first
came back empty, which traced to a **pre-existing, unrelated** early-return: the print handler only
attaches when the customer has a reservation arriving in the current calendar week — confirmed by
checking that even the *pre-existing* title/subtitle population (untouched by this work) also never
fires without one. Verified for real by temporarily shifting one catalog row's `on_sale_date` into
the current week, reserving it, checking, and restoring the original date — confirmed restored by
an independent fresh read afterward, not the harness's own printed claim.

**⚠️ Stated honestly, not glossed over: `arrivals.html`'s paid branch and all three `admin.html`
print surfaces were not independently live-clicked.** Each uses the identical `Tier.isPaid()`/
`Tier.publicUrl()` pattern already proven correct live elsewhere this session, and `node --check`
confirms every file's inline script is syntactically valid — but manufacturing a live "Bagging List
has cards" / "Print Catalog has rows" scenario for each was judged disproportionate to the risk for
simple ternary string construction reusing an already-proven mechanism. Worth a real click-through
before this is treated as fully closed.

**Gates.** `node --check` clean on all three files. Unit suite 279/279 (unchanged). **Full
Playwright suite: 143 passed, 0 failed, exit 0, 22.2 min** — run directly against deployed staging
bytes post-push. Zero regressions from this step.

**This closes F72's session-scoped work.** S1a (web), S2a (`register-customer` email), and now S3
(print) together mean a free-tier prospect walkthrough — signup, browse, reserve, print, my list,
arrivals, subscriptions — carries zero founding-tenant identity anywhere reachable in that flow.
**Still open, deliberately deferred, not forgotten:** the other five mail functions
(`approve-customer`, `invite-customer`, `notify-customers`, `reset-password`, `send-my-list`)
remain unconditionally founding-branded. **Production untouched. No finding ID consumed** — this
advances F72, which already owns the work.

**Last completed work: F72 S1a + S2a — free-tier-first resequence, GREEN on STAGING, 2026-09-03**
(`d7669b0`, `efadbf0`, both merged `--ff-only`, pushed). Rick's direction: *"ship free-tier-only
first — let's focus on this and get something we can leverage with potential customers."* Both
sub-steps are now doc'd byte-exact in `docs/f72-multi-tenant-branding.md` § 4.1a/§ 4.2a.

**A demo tenant exists on staging, reachable today with NO DNS work.** `demoshop` / "Capital City
Comics", `plan = 'free'`, 2,288 real catalog rows copied from the founding tenant's current month.
`TenantContext` already resolves `?t=<slug>` (pre-existing, `app.js:113-127`) — so
**`https://staging.pulllist.pages.dev/?t=demoshop`** reaches it. This means F145's no-wildcard-DNS
finding does **not** block a free-tier demo at all — only the *paid*-tier subdomain link does (§ 0.1
Q9, unchanged). **Decided the same session:** the apex marketing page stays the free-tier front
door — `?t=` does not flip to the branded sign-in — because free tier's own pricing copy already
promises *"the shared `pulllist.app` front door,"* and giving `?t=` a branded door would hand free
tier one of the two things "Branded" currently sells.

**S1a — every screen-flow page a prospect walks through is now clean.** `Branding.apply()` gained a
general `[data-paid-only]` hook (simpler than § 4.1's per-field design — omits entirely rather than
filling a value) applied to: the six nav-page footer localities, `mylist.html`'s pickup-notice
phone, and `index.html`'s tenant-logo block. The three JS-built pending/paused banners
(catalog/mylist/subscriptions) and the welcome modal now branch on `Tier.isPaid()` — free tier shows
the tenant's own resolved name and drops the phone; paid keeps today's exact copy. Two unwrapped
`index.html` literals (invite-banner greeting, trust-signal line) wrapped in the existing
`[data-tenant-name]` pattern.

**A found-during-the-work leak, not in the original inventory: `index.html`'s default tenant logo
IS Ray & Judy's actual logo file**, not a generic PULLLIST mark — and it's reachable *today* via
`comicstore.pulllist.app` (free tier, individually provisioned per F145). Image content, so a text
grep would never have caught it; found by reasoning about what `Tier.isPaid()=false` actually
reaches. Fixed by marking the whole logo wrapper `data-paid-only`.

**A real CSS trap found and fixed in the same mechanism:** `[hidden]` alone would have silently
failed on `index.html`'s logo wrapper, because that element carries its own inline
`style="display:flex"`, and an inline style outranks the UA stylesheet's un-`!important`
`[hidden]{display:none}`. `Branding.apply()`'s paid-only gate now sets `style.display = 'none'`
explicitly, not just `.hidden`.

**Verified against DEPLOYED staging bytes with a real browser, not a source grep — before: 7 of 7
demo-tenant pages leaked; after: 0 of 7.** Local uncommitted harness `f72-demo-leak-audit.mjs`
signed in as a real throwaway customer in both `pending` and `active` states and scanned rendered
`innerText` across catalog/mylist/arrivals/subscriptions for the founding tenant's identity. A
second harness (`f72-s1a-founding-verify.mjs`) confirmed the PAID branch is unaffected — Ray &
Judy's own footer locality and pickup-notice phone are both still **visible**.

**S2a — `register-customer` (the one email a demo prospect actually receives) is now
tenant-aware.** The tenant's own `display_name` now appears in the **from-name, subject and
greeting for every tenant, both tiers** — this was hardcoded to "Ray & Judy's Book Stop" for every
signup regardless of which shop the customer signed up for, which is F72's actual defect, not
merely a missing free/paid split. `isPaid` gates only the phone/address footer. A minimal
`escapeHtml()` was added — `display_name` is admin-set, not user-submitted, but this change is the
first time it reaches an HTML email body via interpolation, and closing that latent injection
surface cost four lines.

**Verification hit a real, documented limit and was rerouted rather than skipped.**
`register-customer` checks Turnstile **before** the tenant lookup, so a scripted signup cannot
reach this logic via HTTP — the same limitation `native-signup-verify.mjs` already records for this
exact function. Built `f72-s2-template-verify.mjs` instead: extracts `buildPendingEmail()` from
both the pre-edit original (`git show HEAD`) and the edited file, strips only the TS type
annotations, and runs both. **Result: the edited PAID-tier output is BYTE-IDENTICAL to the
original's unconditional output — proven by string equality, not eyeballed** (V6). Free-tier output
confirmed to carry the tenant's own name and the magic link, and none of the founding tenant's
name/phone/address/city. A hostile display_name (`Bob's <Comics> & Co`) confirmed HTML-escaped.
Negative-control tested.

**Deployed to staging with `--no-verify-jwt`, F93-preserved and hash-verified** — an unauthenticated
POST returns the function's own body-validation error before and after deploy (`verify_jwt` OFF,
confirmed by behaviour, correct for a public endpoint); deployed source read back via `functions
download --workdir` and hashed identical to committed source (`bb0a3a51599a12f4`).

**⚠️ Honest limit, left open rather than closed out: final delivered-inbox verification did not run
this session.** Every prior F99 email-header check in this project read a real inbox; this session
has none available. What's verified is that the function *constructs and would send* the correct
payload; what's *not* verified is real-client rendering or actual delivery. **Needs Rick** — same
gate every prior instance of this check required.

**Gates, both sub-steps.** `node --check` clean on `app.js` and every inline `<script>` block across
all seven touched HTML files. Unit suite 279/279 (unchanged — no import-script code touched). **Full
Playwright suite: 143 passed, 0 failed, exit 0, 22.0 min** — run directly (not through an agent
PowerShell tool, per the 2026-08-30 note), against deployed staging bytes post-push, after BOTH S1a
and S2a had landed. Zero regressions from either change.

**⚠️ Answering Rick's actual question directly: is the demo ready to show a prospect right now?**
**Yes, for a self-guided or screen-share walkthrough of signup → browse → reserve → my list →
arrivals → subscriptions**, all on `?t=demoshop`, zero founding-tenant leaks. **Not yet safe for:**
(1) the admin **approving** the demo signup — `approve-customer` is still unconditionally
founding-branded, so that email would say "Ray & Judy's Book Stop" to the prospect; (2) any of the
other four mail functions (`invite-customer`, `notify-customers`, `reset-password`,
`send-my-list`); (3) any print output (bagging list, catalog print, pickup slips) — unreachable from
a screen-share demo, but real if a physical handout is ever part of the pitch.

**Two things carried forward, both deliberate deferrals, not gaps found late:** `admin.html`'s print
outputs and the other five Edge Functions remain founding-branded — S1a/S2a intentionally shipped
the narrowest slice that makes a *screen-flow* demo clean, not the full S1/S2. **Production
untouched. No finding ID consumed** — this advances F72, which already owns the work. **F153
remains the next free finding ID.**

**Last completed work: F72 S0 — the tier mechanism, GREEN on STAGING, 2026-09-02** (`cadd35b`,
merged `--ff-only`, pushed). Later the same day as the F99 promotion below, Rick's explicit
direction to move toward *"a unique custom platform for new tenants… onboard new tenants based on
their branding and identify for a paid tier environment."*

**The plan was resequenced first, in the same session** (`9a87b73`, doc-only).
`docs/f72-multi-tenant-branding.md` went from three steps to four: **S0 is new and now first.**
§ 0.1 had named it only as *"implied, not yet written up as steps."* Two decisions were taken and
recorded as **Q10/Q11** — see that doc, which is the live record for all of F72. **Q10:** paid-tier
email means footer identity + a branded "View Online" link over a **flat sender for both tiers** —
no new DNS, no domain slot, F99's addressing decision untouched; its consequence is that
`index.html:247-262`'s *"customer emails from your shop"* pricing claim is now knowingly stale and
is an S4 edit. **Q11:** the tier check ships as six byte-identical Edge Function copies gated by a
grep (V10) rather than a new cross-function import convention — there is no `_shared/` folder and
**zero cross-function imports exist**, and F99 S1 set the precedent by duplicating its
`MAIL_FROM_*` constants six times.

**S0 deliberately changes no rendered byte on any surface**, and that is its headline property, not
a caveat: it makes the system able to *identify* a paid tenant without acting on that identity
anywhere. All 18 Tier-A client sites, 6 Tier-B footers and 6 email templates are untouched. **`Tier`
has zero call sites** — S1/S2/S3 are what consume it. Shipping the branch's *input* first turns
those three into mechanical edits against a proven helper; shipping it last would have meant
reopening every S1 site.

**What landed.** `app.js`: the authenticated tenant read widened to include `plan` (RLS already
permits it — row-level, no policy change, no RPC change), plus a new `Tier` helper (`isPaid`,
`publicUrl`) reusing the existing `TENANT_APEX`. **`resolve_tenant_by_slug` was deliberately NOT
widened**, so `plan` never reaches the anon path and no anon-reachable surface can tier-gate —
5.3 § 1.5's projection boundary preserved, and confirmed live (V12: an anon-resolved tenant's keys
are `id`/`slug`/`display_name`, with no `plan`).

**`Tier` fails CLOSED, and the direction is the whole design.** Unresolved tenant, missing `plan`,
mis-cased `'Pro'`, `'paid'`, `''`, and the anon path all read as **free**. Free is the safe render;
a wrong *paid* render emits `<slug>.pulllist.app`, and **F145 measured there is no wildcard DNS
behind that name** — an unprovisioned paid tenant would put a non-resolving URL on customer paper.

**A real gap found during the work, not previously recorded anywhere:**
`register-tenant/index.ts:148` hardcoded `plan: 'free'` and no runbook step set it afterwards — so
**there was no supported path to create a paid tenant at all.** It now takes an allowlisted `plan`
input (`'free'` default, `'pro'`); **allowlist, not pass-through**, because the column is `NOT NULL`
with **no CHECK constraint**, so a typo like `'Pro'` would persist and read as free forever while
looking paid to an operator inspecting the row.

**`tenant-onboarding-runbook.md` — four edits, one of which is a live bug fix.** `plan` added to
Step 0 inputs and the Step 1 body; Step 3's hostname provisioning marked **REQUIRED for
`plan = 'pro'`** with the consequence stated plainly; a plan-verification line added to the go-live
checklist. **Step 2's SQL was wrong** — it told operators to write `display_name` into the
`branding` jsonb, but `Branding.apply()` reads the `display_name` **column** (`app.js:186`) and
ignores the jsonb key entirely; production's `comicstore` still carries that ignored key today.

**Gates.** `node --check` clean; unit suite **279/279, exit 0** (unchanged — no import-script code
touched); **zero HTML files in the diff**; the only deletion in the entire `app.js` diff is the
select line it replaces. **V9/V11/V12 green — 11/11** in a local, uncommitted harness
(`playwright/f72-s0-tier-verify.mjs`, same convention as `f149-maintenance-verify.mjs`) run against
the **deployed staging bytes**, confirmed served on the plain URL first (not a cache-busted one).
**Three assertions were negative-control tested** by inverting them and observing red, then
reverted.

**V8 — the full suite came back 139 passed / 1 flaky / 3 FAILED (30.1m), and the three were run
down rather than waved through.** All three are **timeouts**, two of them explicitly `while setting
up "authenticatedPage"` — the fixture's own documented signature for magic-link pressure (**F107**)
— not assertion failures: `21-arrival-resolution:225`, `:254`, and
`22-f143-f144-ordering-rejections:203`. **A targeted re-run of both specs passed 10/10 in 1.8m.**

**S0 was exonerated positively, not by assuming it was innocent.** The only mechanism by which S0
could break an authenticated page is the widened `tenants` select — if `plan` were not readable by
the `authenticated` role that query would 400, and `TenantContext` would silently degrade. **The
first verification pass never tested this**: V9/V11/V12 all ran on the **anon** path, which never
selects `plan` — a real gap in the gate design, found only by taking the failures seriously instead
of pattern-matching them to a known-flaky story. A second local harness
(`playwright/f72-s0-authed-verify.mjs`) drove a real magic-link sign-in and measured it: **both
`/rest/v1/tenants` requests returned 200**, the authenticated tenant carries `plan`, zero console
errors, throwaway user torn down clean. **Staging's founding tenant is `plan = 'pro'`**, so
`Tier.publicUrl()` returns `raysandjudys.pulllist.app`.

**⚠️ Worth carrying into S3:** `raysandjudys.pulllist.app` is **not a provisioned hostname** — only
`rjbookstop` and `comicstore` are (F145). Harmless today (zero call sites), but the moment S3 prints
that link, staging's own founding tenant would emit a non-resolving URL. Decide there whether
staging gets a provisioned hostname or is treated as an explicit exception.

**Honest limit on the F107 attribution:** no 429 was observed directly. What is demonstrated is that
the failures are timeouts rather than assertions, that they do not reproduce on a targeted run, and
that S0's only causal mechanism is measured working. The failures are **not attributed to this
change**; the underlying full-suite fragility is test-infra, same bucket as F107/F130/F133.

**⚠️ OPEN, and it gates S1 rather than this step: production's `rjbookstop` is marked
`plan = 'free'` although it is the real paying tenant.** `UPDATE public.tenants SET plan = 'pro'
WHERE slug = 'rjbookstop';` — **Rick's step, not the agent's.** Safe to run now and it should be:
with `plan` read by zero lines on production, the UPDATE is inert until S1 lands, so doing it early
de-risks the sequence instead of making it a launch-day step. **Staging also needs a durable
`free`/`pro` tenant pair** for V3/V4 — the only `free` tenants today are the ephemeral `pw-*`
fixtures (F130). **`register-tenant` has NOT been redeployed** — its `plan` input is code-only until
Rick deploys it, and per F93 discipline its live `verify_jwt` must be **read from the dashboard
first** (the in-file docblock claims OFF; CLAUDE.md's own platform-facts line was wrong about
`verify_jwt` once already).

**S1/S2/S3 remain design-level and must NOT be executed from their current text** — they still owe
the free/paid-content-per-site pass. **Production untouched. No finding ID consumed** — S0 advances
F72, which already owns this work. **F153 remains the next free finding ID.**


**Last completed work: F99 Resend MIGRATION — M6/M7 GREEN on PRODUCTION, 2026-09-02.** Same day as
M1–M5 below, later, **Rick's explicit request** ("start M6/M7"). Promoted via **PR #148** (staging
`85ce9ce`/`162fd40`/`d5e6ea1` → production merge `4a4a475`, `/promote-prod` skill used end to end).

**A real surprise surfaced during the merge, not a formality: production's `main` had never actually
received F99 S1's parameterization.** Every prior promotion since 2026-08-31 (F149's, explicitly
recorded — "F99 S1's Edge Function changes deliberately excluded, confirmed byte-identical to
`main`" — and by the same pattern presumably the others) had deliberately restored the six mail
functions to their pre-S1 hardcoded-literal state after merging, mirroring `config.js`'s own
preservation step. So the merge conflicted on all six files — production still had
`{ email: 'noreply@mrcyberrick.us', name: "..." }` object literals, staging had moved through both
S1 (parameterized secrets) and this migration's M2 (Resend request shape). Resolved by taking
staging's side wholesale (`git checkout --theirs`), verified byte-identical to `origin/staging` by
hash before committing — this promotion is therefore the one that finally carries S1 to production
too, not only the Resend cutover. F125 tree-integrity checks all green: `supabase/migrations/` still
exactly 2 files, `config.js` still the prod ref, PR file list matched intent on GitHub itself (12
files — six functions + `CLAUDE.md` + 5 docs; no `config.js`, no migrations).

**Secrets set by Rick, one deliberate difference from staging:** `RESEND_API_KEY` **reused the same
key as staging** rather than a fresh dedicated one (staging's M1 had used a fresh key; production's
M6 didn't — his explicit call both times, digest-confirmed). `MAIL_FROM_EMAIL` →
`noreply@pulllist.app`, `MAIL_FROM_NAME` unchanged. All six functions deployed with `verify_jwt` read
live pre-deploy and preserved exactly (`approve-customer`/`send-my-list` ON, other four OFF — matches
staging and this doc's own record), re-confirmed identical post-deploy.

**M7 — real production send, authentication fully clean, but a real finding surfaced anyway.** A
`reset-password` send to a real Outlook address: `dkim=pass header.d=pulllist.app` (verified) **+**
`header.d=amazonses.com` (verified), `spf=pass smtp.mailfrom=send.pulllist.app`, `dmarc=pass
action=none`, and Microsoft's own **`compauth=pass reason=100`** — every technical check this gate
asks for passed. **The message landed in spam anyway.** Not a K1–K6 kill-criterion trip and not a
gate failure — filed as **F152** rather than either ignored or treated as blocking: reads as a
cold-start reputation cost specific to `pulllist.app`'s near-zero prior send history with Microsoft
(unlike `mrcyberrick.us`'s years of it), not confirmed as the sole cause. Gmail and a third-party
relay (`jellyfish.systems`/`privateemail.com`) both delivered cleanly earlier this session — only
this one Outlook send has been observed going to spam. Mitigated by `forgot-password.html:194`'s
**pre-existing** "Didn't get it? Check your spam folder, or send again" copy, verified in code, not
assumed — Rick's own read, confirmed accurate before accepting it. **Rick's explicit call: monitor
real customer traffic over the following days/weeks, do not act unless it doesn't self-resolve.**

**Write-smoke deliberately skipped** — this promotion's entire diff is six Edge Functions plus docs,
never `app.js`/HTML, never the customer reserve path; confirmed from the diff itself before deciding,
not assumed. **Both environments now fully cut over, serving from `noreply@pulllist.app` via
Resend.** MailerSend's credentials remain set on both projects, undeleted, as a dormant rollback path
(plan's optional M8, not scoped this session). **No finding ID consumed for the migration itself —
F152 is a separate, related discovery, filed not fixed.** See § 13 F99 and F152.

**Prior work (2026-09-02, earlier the same day): F99 Resend MIGRATION — M1–M5 GREEN on staging.**
`docs/f99-resend-migration.md` executed end to end: `RESEND_API_KEY` set
(fresh dedicated key, Rick's call over reusing the discovery session's key), all six Edge Functions
(`approve-customer`, `invite-customer`, `notify-customers`, `register-customer`, `reset-password`,
`send-my-list`) rewritten to Resend's exact request shape (endpoint, auth header, `from` as a
string, `to` as a plain email string), deployed with `verify_jwt` read live and preserved per
function (`approve-customer`/`send-my-list` ON, the other four OFF — unchanged). Staging's
`MAIL_FROM_EMAIL` flipped to `noreply@pulllist.app`, landed together with the code deploy so the
predicted loud-failure window never occurred; `MAIL_FROM_NAME` unchanged (brand name doesn't depend
on provider). **Two real sends confirmed clean from delivered headers, at two different receiving
MTAs:** `reset-password` (Gmail) and `invite-customer` (`jellyfish.systems`/`privateemail.com`,
triggered by Rick from the live admin panel, substituting for `register-customer` — that path needs
a live Cloudflare Turnstile token this session cannot produce, and staging has no real
tenant-hostname URL to reach its UI at all, confirmed in code: `*.pages.dev` is hard-coded to the
apex bucket in `index.html`'s pre-paint script. Accepted as a residual, Rick's explicit call, same
disposition F149 already established for this exact class of check). Both sends: `dkim=pass
header.i=@pulllist.app header.s=resend` (exact match), `spf=pass` aligned via `send.pulllist.app`,
`dmarc=pass`, correct `From:`, no rewritten links, no tracking pixel. **Magic-link auth path traced
in code, not assumed:** no separate Supabase-native mail path exists anywhere in the app
(`signInWithOtp`/`resetPasswordForEmail`/`inviteUserByEmail` are never called client-side) — this
migration already covers 100% of PULLLIST's outbound mail. Full regression suite green post-push:
279 unit + 143 Playwright, 0 failures, exit 0, 22.1 min. **Production untouched — MailerSend keeps
serving `mrcyberrick.us` unmodified; M6 (production promotion) requires Rick's explicit separate
request**, same as every other production promotion in this project. No finding ID consumed.

**Prior work (2026-09-02, earlier the same day): F99 Resend discovery — GREEN, provider DECIDED.**
Same day as the S3-B session below, later. `docs/f99-resend-discovery.md` executed end to end against a real,
brand-new Resend account: domain verified, real sends made and read from delivered Gmail headers
(never the API's own success response), K1–K6 all evaluated. **Production untouched throughout** —
no MailerSend domain/token/secret was touched, no Edge Function changed; everything ran on a new
Resend account and additive Cloudflare DNS on names MailerSend never consults.

**Phase 1 (no DNS) tripped K1+K3 on the sandbox sender, and that triggered re-verification, not an
immediate remediation.** Sending from Resend's shared `onboarding@resend.dev` came back with links
rewritten through an AWS-SES tracking redirector and an injected open-tracking pixel — on its face a
kill. Traced to `resend.dev` — Resend's own domain — already having a tracking subdomain configured,
something only a domain owner can set up, confirmed three ways: Resend's own API docs state
`open_tracking`/`click_tracking` are "only applied if a `tracking_subdomain` is configured"; the live
Add Domain screen showed that field empty with both tracking checkboxes greyed out; and the real
test — sending from our own verified domain with no tracking subdomain ever configured — came back
completely clean. **K1/K3 do not apply to `pulllist.app`.**

**Phase 2 verified `pulllist.app` (the parent, not a subdomain — deliberately, to test the
free-forever hypothesis) and measured alignment stronger than Brevo achieved.** `dkim=pass
d=pulllist.app` — exact match, not merely aligned — **and** `spf=pass` also aligned via
`send.pulllist.app`'s organizational domain; `dmarc=pass`. Domain verification covers arbitrary local
parts (same as Brevo, unlike MailerSend's `#MS42207`). The apex SPF MailerSend's `spf=pass` depends
on was never touched — every DNS record Resend requested (`resend._domainkey`, `send`) landed on new
names, confirmed via `dns.google` before and after publishing.

**D7 — the pivotal test — came back negative, and it changed the addressing decision immediately
rather than at a deferred tenant-#2 milestone.** Sending as `noreply@rjbookstop.pulllist.app` with
only the parent verified was rejected: `403 validation_error — "The rjbookstop.pulllist.app domain
is not verified."` The opposite of MailerSend's own subdomain-coverage result. Unlike MailerSend's
unresolved `#MS42207`, this error names exactly what's wrong. Consequence: per-tenant subdomains
would cost a second domain slot (Pro, $20/mo) starting **today**, not at some future tenant #2 — so,
per the standing "prioritize the free tier, don't auto-upgrade" rule, **Rick decided flat
`noreply@pulllist.app`** for the migration; per-tenant subdomains remain a future paid choice, not
the default.

**F148 measured, not fixed:** Resend's cap meters emails, not requests (the opposite of MailerSend's
shape) — `notify-customers`' code unchanged keeps the daily ceiling at ~100/day (unchanged from
today), but the monthly ceiling rises 500→3,000. Pay-as-you-go overage ($0.90/1,000) exists, verified
against Resend's own pricing page, but only on paid tiers — not Free.

**Two new doc-only artifacts, no code touched:** `docs/f99-resend-migration.md` — the actual cutover
plan (six Edge Functions, mechanical `from`/`to` shape diff measured from the live code, not
assumed), written and **not started**; and this session's updates to `docs/f99-resend-discovery.md`
(STATUS → COMPLETE), `docs/f99-sender-domain-consolidation.md` § 10 (direction → decision), and
`docs/technical-reference.md` § 13 F99. **No finding ID consumed** — external platform evaluation,
same disposition as every other step in this thread. **F152 remains the next free finding ID.**

**Prior work (2026-09-02, earlier the same day): F99 S3-B — Brevo transactional EVALUATED and
REJECTED; direction set to Resend.** Doc-only session (`1610328`, staging). No code, no DNS, no
MailerSend change — **production untouched throughout, and there is nothing to roll back.** Both of
Rick's alternatives to the failed S3 attempt were explored and closed on evidence.

**(1) Brevo transactional — REJECTED.** Rick's idea, and the reasoning was sound: Brevo already
sends the weekly newsletter, already has `rjbookstop.pulllist.app` authenticated, and moving there
would collapse *both* splits F99 names — domain **and** provider — with no parallel-run problem.
**Three live sends ran against the real Brevo account while MailerSend kept serving production**,
verified from **delivered Gmail headers**, never the API's own `201`. Test A (the newsletter's own
sender) and Test B (`noreply@`, never registered as a sender) both delivered — proving transactional
is active with no support ticket, and that domain authentication covers arbitrary addresses, with
**strict DKIM alignment (`d=rjbookstop.pulllist.app`)**. Two feared blockers were false alarms: no
"Sent with Brevo" free-tier sticker on any send, and no activation ticket required. **Test C killed
it:** Brevo rewrote **every link, password-reset links included**, through its own `sendibt2.com`
click redirector — and explicitly declines to disable it (*"Link tracking enables us to keep the
platform secure"*). **One root cause, not three:** Brevo does not distinguish transactional from
marketing on the API/SMTP interface, so transactional also inherits a one-click `List-Unsubscribe`
(on password resets) and an injected tracking pixel. **Recorded precisely: `reset-password`'s
`hashed_token` design still holds** (consumption is a client-side `verifyOtp`), so this is a
credential-handling and trust problem, not a functional break — still disqualifying, because a
one-time reset credential would transit and be stored by a third-party tracker, and the visible link
in a security email would point at a domain the customer has never seen.

**(2) A second free MailerSend account — CLOSED, an explicit ToS violation.** Terms of Use § 11.1
forbids multiple accounts by a natural person, § 11.2 requires all domains under one account, § 13.1
permits suspension. **The exposure is not the throwaway account — it is the EXISTING one, which
sends every password reset and registration confirmation to real customers.** It also most likely
would not have worked: the one-domain limit forced S3's *rollback* but did not cause the *send
failure*, whose leading hypothesis (token↔domain binding) a fresh single-domain account reproduces
exactly.

**Two durable results kept, worth more than the two options closed:** `<slug>.pulllist.app` sending
authenticates cleanly with **strict DKIM alignment** (SPF unaligned — confirming the plan's own
existing prediction, now measured rather than assumed), and **a swap to a DIFFERENT provider has no
parallel-run problem at all** — the single-domain-slot constraint that cost S3 ~50 minutes of real
outage exists only *within* one provider. That reframes the migration and is why the paid-tier
conclusion recorded below is now superseded.

**DIRECTION SET (Rick, 2026-09-02): pursue Resend**, a MailerSend competitor, as the intended
transactional provider. **A direction, not a commitment** — no account exists, nothing probed live,
no code changed. Resend disables link and open tracking **by default** (explicitly so inbox providers
don't classify transactional mail as marketing) and injects no unsubscribe header on its Send API. It
also beats MailerSend Starter *after* the migration, not only during it: Starter is a one-month
bridge back onto a 500/month, 100-req/day free tier, where Resend's free tier is 3,000/month.
**Honest caveat: Resend free is 100/day, so it does NOT dissolve F148** — only Brevo's 300/day would
have, and Brevo is out. **The next step is the probe, not code:** run the same three-test
send / delivered-headers / link-rewriting check against Resend from `pulllist.app` while MailerSend
keeps serving production. **Nothing is scheduled.** Full record:
`docs/f99-sender-domain-consolidation.md` § 9 (Brevo) and § 10 (provider selection). **No finding ID
consumed** — external platform product design, not a defect in our code, DNS or plan. **F152 remains
the next free finding ID.**

**Prior work (2026-09-01): F99 S3 ATTEMPTED and ROLLED BACK, same day as S2.** A real
production cutover attempt — Maintenance Mode ON, `mrcyberrick.us` removed from MailerSend,
`pulllist.app` added and **fully verified** (all four dashboard checks green) — then blocked by
MailerSend's own platform behavior, not anything in our code or DNS. **Read `docs/f99-sender-domain-consolidation.md`
§ 4 S3 in full before attempting S3 again** — this entry is the short version.

**Two real, unanticipated problems, found live.** (1) API tokens are scoped to a specific domain
("server"), not the account — the existing token died the moment `mrcyberrick.us` was removed
(`Unauthenticated`), fixed by generating a new Sending-access token. (2) **The one that forced the
rollback, and its CAUSE IS UNRESOLVED:** every send returned `#MS42207 — "The from.email domain must
be verified in your account to send emails"`, for **both** the subdomain and the exact bare verified
domain (`noreply@pulllist.app` failed identically), twice each, ~15–20 min past full verification.

***Corrected the same evening — this entry first named "MailerSend send-time activation delay" as
the cause. That was a tidy story stated beyond the evidence, and the rollback contradicts it:
`mrcyberrick.us` was re-added minutes later and sent on the first try.*** **Ruled out with reasons**
(so they aren't re-investigated): **Sender Identities** — read directly at Rick's prompting, it is an
agency feature for sending from *clients'* domains and is explicitly not required for a domain you
verified yourself; and **any subdomain or free-tier restriction** — S0's own probe already sent
successfully from `noreply@probe.mrcyberrick.us` on this same free account. **Live hypotheses, ranked:
(1) token↔domain binding mismatch** — MailerSend's docs say the FROM must match the domain the token
belongs to; never checked during the attempt, and it best fits a failure that persisted unchanged
regardless of waiting; **(2) cold-domain vs. known-domain state** — `pulllist.app` showed `0 Sent` and
had never existed in the account, unlike the instantly-working re-add; **(3) activation delay**,
weakest.

**Rollback executed and independently verified, not just trusted.** `pulllist.app` removed,
`mrcyberrick.us` re-added (its DNS was untouched throughout, so it re-verified instantly), a third
fresh API token generated (same domain-scoping issue applies in reverse), both secrets flipped back.
**Verified via real delivered email headers** (Outlook, `View message source`), not the API's own
unconditional `{"success":true}` (which the plan's own § 2 warns proves nothing): `spf=pass`,
`dkim=pass` (both `mrcyberrick.us` and `mailersend.net` signatures), `dmarc=pass`, `compauth=pass`,
`From:` reading `Ray & Judy's Book Stop <noreply@mrcyberrick.us>` — byte-identical to before the
attempt. **Maintenance Mode confirmed OFF via the direct anon RPC (F149)**, not the toggle's own UI
state, at both the start of the attempt (confirming it was genuinely ON) and the end (confirming it
was genuinely OFF). **Total outage window: ~50–55 minutes**, every transactional path down for real
customers — a deliberate, consented window, not an accident, but a real one, run the evening before
a comic-release day at Rick's explicit call to get it done beforehand rather than during.

**State left behind:** `pulllist.app`'s S2 DNS records (DKIM, Return-Path, merged SPF) are still
live in Cloudflare — untouched by the rollback, so **S2 does not need repeating** next attempt. The
`pulllist.app`-scoped API token is now dead (harmless, safe to delete whenever convenient).

***SUPERSEDED 2026-09-02 — see the 2026-09-02 entry above. The direction is now a DIFFERENT provider
(Resend), which needs no paid tier at all, because the single-domain-slot constraint exists only
within one provider: the incumbent keeps serving while the challenger is probed. Also repriced:
Hobby ($7/mo) is still ONE domain and buys no parallel run; **Starter ($35/mo) is the real price**,
not the "~$6" this paragraph's "still to be priced" implied. The reasoning below remains valid ONLY
if MailerSend is retained.*** **The strategic conclusion, and it changed the plan (Rick, 2026-09-01):
buy one month of MailerSend paid tier before retrying.** The free tier's single domain slot means the only way to test
`pulllist.app` is to remove the working sender first — so *every* diagnostic attempt costs a live
customer-facing outage, and this one bought exactly one error code for ~50 minutes of downtime. Two
simultaneous domains makes it a zero-downtime change with unlimited time to investigate. Rick's
framing: the risk is low at today's ~30 customers and *"as the site grows it can translate to a much
bigger issue."* Promoted from § 6 "out of scope, revisit later" to **§ 8 Q7**, still to be priced
(also worth checking whether paid tier lifts F148's 100/day API cap — same account, possibly two
problems for one month's spend). **Rick may retry later; no date set, nothing scheduled.** Also
recorded: he would accept **root-domain-only** (`noreply@pulllist.app`, deferring subdomains) as a
scope simplification — legitimate, and this plan's own documented fallback, but **it would not have
changed this outcome**, since the bare root domain failed identically.

**No finding ID consumed** — this is an external platform's undocumented behavior, not a defect in
our own code, DNS, or the plan's design; the plan doc's own thorough documentation (§ 4 S3) is the
record, matching how other operational/infra gotchas in this project are captured. **F150 remains
the next free finding ID.**

**Prior work (2026-09-01, earlier the same day): F99 S2 partially executed — DKIM + Return-Path
published in Cloudflare.** No code, no staging/prod distinction — pure DNS infrastructure, prepared
by the agent and added by Rick in Cloudflare's dashboard (the established pattern for anything
touching live infrastructure, matching how DB migrations run).

**A real discovery changed what S2 could actually do today, not just how it was sequenced.** Live DNS
reconnaissance against `mrcyberrick.us`'s own working MailerSend records (the dashboard itself is
unreachable for `pulllist.app` — confirmed earlier the same weekend that a second domain cannot be
added even unverified while the first occupies the one slot) showed the three record types S2 needs
split into two shapes: DKIM CNAMEs and the Return-Path CNAME both resolve to a **generic** target
(`<selector>._domainkey.mailersend.net`, `mailersend.net`) that doesn't depend on which domain is
being verified — safe to pre-publish. MailerSend's SPF include, by contrast, is a **per-domain unique
hash** (`dc-<hash>._spfm.<domain>` — `mrcyberrick.us` carries three), confirmed by reading its live
value, and genuinely cannot be known until `pulllist.app` is actually added to MailerSend at S3. **So
the SPF merge is a hard sequencing constraint the plan hadn't fully surfaced, not a scheduling
preference** — this session's plan-doc update makes that explicit for whoever runs S3.

**Published and independently verified**, all three previously NXDOMAIN (no collision risk):
`ms1._domainkey.pulllist.app` and `ms2._domainkey.pulllist.app` → `ms1`/`ms2._domainkey.mailersend.net`;
`mta.pulllist.app` → `mailersend.net`. Verified via an external resolver (`dns.google`), not the
Cloudflare dashboard — confirms both the value and that the records are genuinely unproxied (a
proxied CNAME would not expose the real target to an outside query). Also confirmed in passing:
`ms1`/`ms2._domainkey.mrcyberrick.us` are true NXDOMAIN, independently corroborating that S-1 really
was skipped as recorded.

**Not done, deliberately:** the SPF merge itself (blocked, see above — happens at S3 when the real
include value exists); MailerSend was not touched at all this step, per S2's own scope. **No finding
ID consumed** — infrastructure step advancing F99, not a feature or defect fix.

**Prior work (2026-09-01, earlier the same day): F149 fully RESOLVED, both environments — promoted to
production (PR #147, `36b79ff`; staging `ca8c481`).** Maintenance Mode now covers `index.html`'s
registration submit and `forgot-password.html`'s reset submit — the two paths an anonymous,
not-yet-authenticated visitor can reach, and exactly the ones F99 S3's future all-mail-down cutover
window exposes.

**Promotion required a real decision, not a mechanical merge.** Staging was 19 commits ahead of
`main`, and most of it was **F99 S1** — the six Edge Function sender-literal changes, which CLAUDE.md
records as staging-only and a separate, not-yet-requested promotion. A plain `git merge origin/staging`
would have carried F99 S1's `supabase/functions/*.ts` changes into `main`'s tree alongside F149.
Caught before committing (nothing had landed yet); Rick's call was to exclude it — the six files were
restored to `origin/main`'s version and confirmed byte-identical before the merge was committed. Doc
files (`CLAUDE.md`, `technical-reference.md`, the new `f99-sender-domain-consolidation.md`) were left
to sync wholesale, same as every promotion — they're inert project journal, not deployed behavior.

**The production RPC (`is_maintenance_mode()`) landed BEFORE the client code, not after.** F105's
unapplied-migration gate caught that the client already calls it; running the client first would have
meant a window where `Settings.isMaintenanceModePublic()` hit a missing function (fails open — nothing
would have broken — but the whole feature would have silently no-op'd until someone noticed). Rick ran
the migration on production via SQL Editor first; independently verified live before any code merged
(anon RPC call, `200/false`, matching staging's own result exactly).

**A real, unrelated surprise surfaced at the migration's own pre-flight, not a formality — filed as
F150, not fixed inline.** The file's pre-flight specifically checks `app_settings`'s grant shape
before creating anything; production came back with `anon` holding full table-level DML
(SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER) — staging grants `anon` nothing at all on
the same table. Verified live before concluding anything: a real anon read against production
returns `200, []` — RLS still filters every row (only SELECT policy is `TO authenticated`), so no
data is actually exposed today, just a thinner defense-in-depth layer than staging. Rick's call:
file it (F150) and keep moving on F149 rather than fix it as part of this promotion. See § 13 F150.

**Post-deploy verified against the bytes `pulllist.app` actually serves, not inferred from the
merge:** `app.js`/`index.html`/`forgot-password.html` all confirmed carrying
`isMaintenanceModePublic`; `config.js` still carries the prod Supabase ref
(`plgegklqtdjxeglvyjte`); the RPC re-confirmed live post-deploy (`200/false`, identical to the
pre-merge read). **Write-smoke deliberately skipped** — same disposition PR #141/#145/#133 record:
this change never touches `preorders` or the customer reserve path. **A live toggle-ON test against
real production traffic was deliberately NOT run by the agent** — the code is byte-identical to what
got 12/12 automated verification on staging (screenshots included), and flipping Maintenance Mode ON
for real, even briefly, shows the holding-page banner to any actual customer on
catalog/mylist/arrivals/subscriptions during that window. Left as Rick's own optional call, not
something to do silently.

**PR file list verified on GitHub itself** (`gh pr diff --name-only`), not just local state — 7
files, `config.js` absent, none of the six Edge Function files present, matching intent exactly.

**A real blocker surfaced during implementation, not planning, and changed the fix's shape.** The
naive approach — call the existing `Settings.isMaintenanceMode()` from either anonymous page —
cannot work: `app_settings`'s only SELECT policy is `TO authenticated`, confirmed live (anon read
returns `42501 permission denied`, not an empty row), so it would have silently always returned
`false` under an anon session regardless of the real value. Fix needed a small anon-callable
SECURITY DEFINER RPC — same pattern as the pre-existing `resolve_tenant_by_slug` /
`get_popular_series()` — which the original filing didn't anticipate. Flagged to Rick before writing
it (a DB change beyond what was scoped), approved, then built.

**Three pieces.** (1) `docs/sql/2026-08-31-f149-maintenance-mode-anon-check.sql` — new
`is_maintenance_mode(p_tenant_id)` function, minimal projection (boolean only), explicit
`anon`+`authenticated` EXECUTE grant, applied to **staging only**. (2) `app.js` gains
`Settings.isMaintenanceModePublic(tenantId)` — additive, does not touch
`isMaintenanceMode()`/`setMaintenanceMode()`/`checkMaintenanceMode()` or the four existing gated
pages; fails **open** (false) on any RPC error. (3) Both pages gate their **submit path**, not the
whole page, per the filing's own fix direction: `index.html`'s `doSignup()` checks first, before
name/email/Turnstile, so a visitor isn't asked to solve a challenge just to hit a blocked message;
`forgot-password.html`'s `sendReset()` checks after the email-present check, and gets the same
friendly inline message as `index.html` rather than a full-page block (the filing's own open UX
question — resolved this session: this page's request-step already has an error slot, and a
four-page-style banner would be disproportionate). `forgot-password.html` never resolved
`TenantContext` before — added, needed only to know which tenant's flag to read; falls back to the
founding tenant like every other unresolvable case.

**Verified with real functional checks, not code review.** Existing Playwright coverage checked
first: zero existing coverage of registration, `forgot-password.html`, or plain sign-in in any
committed spec; magic-link completion is covered extensively but indirectly (nearly the whole
143-test suite drives a real `action_link` through `index.html`'s completion code via the
`authenticatedPage`/`authedUser`/`adminPage` fixtures). A local, uncommitted harness
(`playwright/f149-maintenance-verify.mjs`, same convention as `native-signup-verify.mjs`) drove the
real deployed staging site end to end — toggling the actual `admin.html` `#maint-toggle` via a
throwaway admin session (never a raw DB write), independently re-confirming the resulting state via
the anon RPC on both flips rather than trusting the UI. **12/12 checks green**: OFF-state
`reset-password` genuinely invoked (HTTP 200, real success message shown); OFF-state signup gate
does not misfire (pre-existing Turnstile validation still fires untouched); ON-state signup and
reset both blocked with the friendly message, both underlying Edge Functions confirmed **never**
called (network-observed); **ON-state plain email+password sign-in still completes**; **ON-state
magic-link completion still completes** — the two regressions the filing itself flagged as
highest-risk. Maintenance mode independently confirmed OFF at both start and end via a direct anon
RPC call, not the script's own exit code. **One piece deliberately not automated, matching this
codebase's own established precedent** (`native-signup-verify.mjs`'s documented reasoning that a
real Turnstile pass/fail token is untestable under headless Playwright): a live human click-through
of a genuinely completed registration was not driven by this session — the maintenance gate sits
before Turnstile in `doSignup()`, so what's verified is that the gate gets out of the way correctly
when off, and actual account creation is unchanged code this diff never touches.

**Gates green.** Unit suite 279/279 (unchanged — no import-script code touched). Full Playwright
suite run directly (not through an agent PowerShell tool, per the 2026-08-30 note below) against
deployed staging bytes post-push: **142 passed, 1 skipped, 0 failed**, exit 0, ~21 min — the one
skip is `15-order-export-ledger.spec.ts`'s own pre-existing `test.skip(monthEnd <= todayStr, …)`
(today, 2026-08-31, is the last day of the month), unrelated to this change. Maintenance mode
confirmed OFF on staging at session end.

**Doc updates landed alongside.** `docs/technical-reference.md` § 13 F149 status → RESOLVED on
staging with full fix/verification detail; this table's F149 row updated below.

**Not done, deliberately:** F99 S1's Edge Function changes stayed staging-only, excluded from this
promotion (above); F99 S2/S3 untouched; a genuine live Turnstile-gated registration submit was not
hand-verified by the agent (Rick can do this in ~30 seconds if wanted, not required for the fix
itself since Turnstile is unchanged code the gate runs ahead of); a live toggle-ON test against real
production traffic was left to Rick's own call rather than run by the agent (above). **F149 is the
finding this closes. F150 was consumed during this same promotion** (the `app_settings` anon-grant
divergence, filed not fixed — see § 13 F150). **F151 is the next free finding ID.**

**Prior work (2026-08-31, earlier the same day): F99 S1 — the six Edge Function sender literals are
now secret-driven, STAGING ONLY (`eff9793`).** `approve-customer`, `invite-customer`, `notify-customers`,
`register-customer`, `reset-password`, `send-my-list` no longer hardcode
`noreply@mrcyberrick.us` / "Ray & Judy's Book Stop" as the MailerSend `from:`. Each now reads
module-level `MAIL_FROM_EMAIL` / `MAIL_FROM_NAME` constants via `Deno.env.get()`, with a `??`
fallback to today's literal — deliberately, per the plan's own design: this makes S1 reversible and
lets a future domain cutover (S3) become a secret flip with no code deploy in the risk window.
Deployed to staging (`puoaiyezsreowpwxzxhj`) one function at a time, each preserving its live
`verify_jwt` setting.

**A real surprise surfaced at the verify_jwt read, not a formality.** CLAUDE.md's own § Supabase
platform facts claimed "all six JWT-off"; the live dashboard read (Rick) showed `approve-customer`
and `send-my-list` actually **ON**, the other four OFF. **The deploy preserved exactly what was
found, not what the doc claimed** — S1's whole purpose is zero behavior change, and re-deriving why
two admin/session-gated functions run JWT-on while `invite-customer` (also admin-only) doesn't is a
separate, unresolved question — a plausible but unconfirmed guess is recorded where the doc line was
fixed. **§ Supabase platform facts corrected the same session** (below this entry's date) — the line
no longer claims universal JWT-off.

**Gates green.** V3a: `grep -n "from:" supabase/functions/*/index.ts` — six hits, all reading
`MAIL_FROM_EMAIL`/`MAIL_FROM_NAME`, zero literal addresses; `mrcyberrick` still greps 6× (the
deliberate `??` fallbacks — going to 0 is V3b, S3's gate, not S1's). Staging's two secrets were set
to today's exact values (Rick, via `supabase secrets set`, confirmed present via `supabase secrets
list` — names only, the CLI shows digests not values) specifically so V2 exercises the real
`Deno.env.get()` path rather than only the fallback. **V2 green twice**: two independent live
`reset-password` sends (`test@mrcyberrick.us`, then `rssedivec@gmail.com`), delivered `From` read
directly from each inbox — `Ray & Judy's Book Stop <noreply@mrcyberrick.us>`, byte-identical both
times.

**Doc updates landed in the same commit.** `docs/technical-reference.md` § 11 intro now notes the
sender is secret-driven; § 11.2 gains `MAIL_FROM_EMAIL`/`MAIL_FROM_NAME` rows, plus `APP_BASE_URL`
(pre-existing, five functions, was simply missing from the table); § 11.3's `notify-customers` note
**corrected** — it claimed the catalog link was "hardcoded to production
(`https://mrcyberrick.us/comic-preorder/catalog.html`)", verified false against the actual file: the
code reads `Deno.env.get('APP_BASE_URL') ?? 'https://pulllist.app'`, no `mrcyberrick.us` literal
anywhere in it. `docs/f99-sender-domain-consolidation.md`'s own STATUS line and § 4 S1 updated to
DONE.

**Not done in this step, deliberately:** production untouched (separate, explicitly-requested step
per § Staging Only); no `reply_to` (§ 8 Q6, declined); no DNS (S2); `APP_BASE_URL`'s actual live
value was not read, only that the secret exists. **No new finding ID consumed** — infrastructure
step, not a feature or defect fix. **F149 remains free.**

**Prior work (2026-08-31, earlier the same day): subscriptions top-5 + store-popular fallback, and
admin's Order Follow-Up bounded — live on production (PR #146, `7dae9fc`; staging
`6a2f677`→`0a031da`).** The second half of the F141 CLS work, plus a product change Rick asked for on
its own merits.

**`subscriptions.html`.** The reserved-suggestions block rendered **one row per reserved series** —
**1,760px** for a 25-series customer, nearly two viewports of suggestions above the subscriptions
the page is actually for. Now capped at the **top 5**, ranked by issues reserved (stable sort, so
ties keep recency); block is ~451px. New **store-popular fallback** for a customer with no
qualifying reservations, via `get_popular_series()` — tenant-scoped since F20 and anon-callable
(SECURITY DEFINER), so it shows aggregate counts without RLS leaking anyone's rows; copy switches,
the per-series count is suppressed, and the usage event records `popular_suggestion`. It
deliberately excludes every series the customer has reserved, **which also keeps the section hidden
in exactly the two cases `11-reserved-suggestions` asserts it hidden** — no test was weakened to
fit the feature. The subscriptions table also gained its own heading and note (Rick: the
suggestions block is something you scroll *past*, and the destination had no title at all).

**`admin.html`.** Order Follow-Up measured **1,796px**, revealed from `display:none` **above** the
tab content. **Never Arrived** now renders in a capped scroll region (300px); **Backordered + At
Risk** collapse behind a summary naming what is inside. Never Arrived stays open and scrollable
rather than hidden **on purpose**: it carries the resolve controls (F134 + F143) staff use for
daily arrival triage. A first attempt collapsed the whole panel and turned **3 specs red** on
`toBeVisible()` — those were a real workflow cost, not stale tests. Hiding all but the first N was
also rejected: these rows sort by on-sale date and staging carries ~32, so a seeded title would
land outside the visible N unpredictably and specs 21/22 would go **flaky rather than cleanly red**.

**Verified on Rick's own signed-in account** (a synthetic probe diverged from his real readings
three times, so his DevTools number is the acceptance test): **subscriptions 0.80 → 0.32** with the
page read approved, **admin 0.90 → 0.17**. **Post-deploy, against the bytes `pulllist.app` serves:**
`subscriptions.html` carries `MAX_SUGGESTIONS` ×3, `buildPopularFallback` ×2, "Popular with other
customers" ×1 and the "Your subscriptions" heading ×1; `admin.html` carries `ofu-never-scroll` ×2
and `ofu-details` ×6. **Negative assertions all 0** — `suggestions-reserve` absent from both files
and `LoadingHeight` absent from `app.js` (both reverted attempts stayed reverted), `config.js` still
carrying only the prod ref. **Gate: 143 Playwright passed, 0 failures, exit 0**, and **specs 21/22
pass UNMODIFIED** — no assertion was edited to fit this code.

**Write-smoke deliberately skipped, with Rick's agreement:** neither file touches the customer
reserve path — `subscriptions.html` writes only to `subscriptions`, `admin.html` is staff-only —
the same disposition PR #141 records.

**No new finding ID consumed — this closes F141's Pattern B work.** (A defect fix: the pages were
visibly shifting, which is wrong behaviour, and F141 already owns it.) **F148 remains free.**

**Two residuals, both deliberate.** `analytics.html` (Pattern C, 0.49) is untouched — seven
independently-filling panels need a different design, and it is staff-only. Admin's remaining
height is a **data backlog, not code**: ~17 Never Arrived titles from the F115 S6 backfill await a
Received/Didn't-arrive/Damaged decision, and clearing them shrinks the panel at source.

**Last completed work: CLS first-paint height reservation — live on production 2026-08-30 (PR #145,
`f21cc56`; staging `6a2f677` + the two revert/refine commits on top).** `style.css` gains
`.loading-reserve { min-height: 100vh; }` and three loading placeholders gain the class —
**47 lines of code across four files, no JS, no schema.**

**Verified on a REAL signed-in account, and that distinction is the whole story of this work.**
Rick measured in DevTools as himself: **My List 0.53 → 0.05**, **Arrivals 0.81 → 0.09** (good is
< 0.1), with **Catalog unchanged at 0.02** as a positive control — same browser, same session,
same tool, one page already-fixed reading good while the others read poor, which is what ruled out
instrument bias. A synthetic probe diverged from his real account **three separate times**; do not
trust `lighthouse-auth.mjs` numbers as absolute values, only as a change detector.
**Post-deploy verification, against the bytes `pulllist.app` actually serves** (not inferred from
the merge): `style.css` carries the rule ×1; `mylist.html` ×4, `arrivals.html` ×2,
`subscriptions.html` ×2; and the negative assertions hold — `admin.html` ×0, `analytics.html` ×0,
`app.js` `LoadingHeight` ×0 (the reverted JS attempt), `config.js` still carrying only the prod
project ref. **Write-smoke deliberately skipped, and this is the reason:** the change is CSS plus
two loading placeholders and never touches the customer reserve path — same disposition PR #141
records. **Gate: 143 Playwright passed, 0 failures, exit 0** against deployed staging bytes, plus 9
targeted subscriptions tests.

**No new finding ID consumed — this closes F141's residual** for the two customer-facing pages.
(A defect fix, not a feature build: the pages were visibly shifting, which is wrong behaviour, and
F141 already owns it.) **F148 remains free.**

**Three things shipped in the same PR that are NOT the CLS fix**, recorded so a future reader is not
surprised: `subscriptions.html` took the same class and improved **0.80 → 0.53** — better, still
poor, because it has a *second* cause (`#reserved-suggestions` is revealed above the now-viewport-tall
list); the `register-customer` MailerLite removal, already deployed to both Supabase projects, so
`main` had been holding stale source for code already live; and this session's documentation.
**`admin.html` and `analytics.html` were deliberately excluded** — the pattern was applied there,
measured, and reverted, because their shifts have different causes. See § 13 F141.

**Last completed work: three admin-surface promotions, all live on production 2026-08-29 (PRs #142,
#143, #144).** *(Recorded 2026-08-30, a day late — all three reached production with no `CLAUDE.md`
or § 13 record at all, which is the same drift class as F132/F138/F139/F145 one step earlier, where
no status gets written rather than a written one going stale. `/promote-prod` step 6 was rewritten
the same day from a soft reminder into a required gate so this cannot recur silently.)*

- **PR #142** (staging `56fafc5`) — **This Week bagging list: rejected/withdrawn titles move to a
  separate "Not arriving this week" note.** Previously they were interleaved into the pick list as
  struck-through rows (F117/F108 § 4.5). Now the main list a staffer bags off of contains only books
  to actually bag, with the unavailable ones in an always-visible note below the totals. Deliberately
  **not** a `<details>` disclosure — a closed disclosure would hide, on the printed sheet, exactly
  what a staffer needs when a customer calls. **No finding ID consumed (feature build, not a
  defect):** the old behaviour was correct — the titles were surfaced, never dropped, and the totals
  already computed off `available`, not `items` — so nothing was miscalculated or hidden. This is a
  workflow preference, not a fix, notwithstanding the commit's `fix:` prefix. **F148 remains free.**
- **PR #143** (staging `a60469b`) — **F132's restriction-ratio badge on the admin store shipment
  grid** (`arrivals.html`, Store Manager view). A ratio-allocated title is the one most likely to
  have shipped short of what was reserved, which is the signal an admin scanning the actual shipment
  wants. Reuses `app.js`'s existing `.restriction-badge` class (already styled and positioned for a
  cover-card grid).
- **PR #144** (staging `bcbbfb3`) — **the same badge in the reconciliation exceptions list.** #143
  did not cover the recon panel's "Not in shipment" rows, and those are where the signal matters
  most: a restricted title appearing there is a likely *explanation* for the shortfall, not a
  coincidence. Found by Rick screenshotting the live exceptions list. Uses an inline ratio pill
  matching `admin.html`'s `restrictionBadge()` — the absolutely-positioned `.restriction-badge`
  class does not fit a flex text row.

**Verified 2026-08-30 against the bytes production actually serves** (not inferred from the merge):
`pulllist.app/admin.html` returns `bagging-not-arriving` ×1 and `Not arriving this week` ×1, with
`bagging-row-unavailable` at **×0** confirming the old struck-through row is genuinely gone;
`pulllist.app/arrivals.html` returns `order_requirement` ×8 and `restriction-badge` ×2. *(Fetch with
`curl -L` — `/admin.html` 302s to `/admin`, and without `-L` the empty body reads as a stale build.
That trap is documented in § Standard Deployment Workflow and it still caught a session on
2026-08-30.)* **Spec coverage checked, not assumed:** #142 removed the `.bagging-row-unavailable`
class, and per the "sweep the suite before deleting a classed element" rule
`06-admin-this-week-bagging.spec.ts:206-223` was confirmed already rewritten to assert
`.bagging-not-arriving` instead. No post-deploy write-smoke was run for any of the three — all are
admin-surface reads that never touch the customer reserve path, the same disposition PR #141
records.

**Production's Order Deadline is `2026-09-24`** (Rick, 2026-08-30 — Step 7 of
`docs/monthly-catalog-refresh.md`, confirmed set, closing the last open sub-item of the September
refresh). Worth recording rather than leaving to be re-derived: per F108's
order-deadline-supersedes rule this value decides what the At-Risk / Backorder panels classify, and
it is the ambient value **F133**'s date-dependent Playwright fixtures are measured against.

**F146 fully RESOLVED on staging, 2026-08-29.** A first verification attempt (fresh September
Lunar + PRH CSV pair, confirmed on disk 2026-08-29) ran clean but proved the "fresh re-pull of the
new month" method itself can never clear any of the 16 marks: Lunar's item codes are permanently
scoped to their solicitation month (0 of 1,377 September rows carry an `0826` prefix, confirmed
across three monthly files) and PRH's are issue-scoped. The real (write) run was withheld rather
than spent on a proven no-op. **Corrected re-test, same session:** Rick re-pulled the August files
fresh; all 16 codes confirmed present by direct grep; re-imported them as an older-month backfill
(`--skip-autoreserve`) per `monthly-catalog-refresh.md` § Step 3's Revision Sweep. Dry run and real
run both reported all 16 reappeared and cleared; independently re-verified against the live DB
(`withdrawn_at NOT NULL` count 16→0, `0826AB0593` and two others spot-checked individually).
**Production still holds 0 withdrawn marks** — its first real exercise of this path is October's
import. Full detail: `docs/technical-reference.md` § 13 F146.
**Last completed work:** **F115 fully RESOLVED, both environments — production S6 backfill closed,
2026-08-28 (later session).** The one remaining piece of F115 (see prior-work entry below) was the
production backfill of 859 pre-existing orphaned rows (`fulfilled=true, arrival_outcome IS NULL`).
A planning pass (`docs/pre-phase-6-consolidation.md` § 3.3 C1) caught that the predicate had
drifted between design and staging's execution — staging's V5 wrote `'unknown'` to its *whole*
orphan population (32/32) because on staging's small test dataset that nearly coincided with the
*never-arrived subset* the design actually called for, but production's 975 real `weekly_shipment`
rows and 1,404 real `order_submissions` rows make those two sets very different. **DECISION: narrow
to genuinely-unproven rows only.** Re-measured live immediately before writing: of the 859 orphans,
**771 have real shipment evidence** (they arrived) and **51 have an order-ledger row** (49
net-positive/ordered — F116's case; 2 net≤0 recorded rejections — F143's principle that a ledger
rejection and an arrival judgement are separate statements) — all 822 **deliberately left NULL**.
The remaining **26 reservations across 23 titles** have no shipment evidence and no ledger row at
all — these were set to `arrival_outcome = 'unknown'`. Guard held (26 is within the doc's own
15–45 bound). Ids captured to a local file *before* the write for exact revertibility. Rick ran the
write himself via a new local one-off script (`f115-s6-backfill-unknown.js`, same pattern as
`clear-f147-withdrawn.js` — re-derives the predicate live, refuses outside 15–45, explicit `y/n`).
**Independently re-verified afterward with fresh queries, not the write script's own printed
output:** orphan count dropped by exactly 26 (859→833); `arrival_outcome='not_arrived'` confirmed
still **0** tenant-wide (the V2 invariant); 3 individual ids spot-checked fresh; production's full
tri-state distribution sums correctly (arrived 212, unknown 32, not_arrived 0, damaged 0, NULL
2,404, total 2,648). **One real consequence, not a defect:** all 23 titles now surface in
`admin.html`'s Ordering ▸ Never Arrived panel needing a Received/Didn't arrive/Damaged decision —
checked directly against the panel's actual filter (all 23 catalog rows carry a `foc_date`, none
are withdrawn) rather than assumed. Full detail: `docs/f115-arrival-truth-persistence.md` § 7 and
`docs/technical-reference.md` § 13 F115.

**Prior work (2026-08-28, earlier the same day):** **Production's real September import + F147
(severe) + F146 — both found and fixed same session.** Rick ran `node import.js` for real against production
(`catalog_month` 2026-08 → 2026-09, archived 357 reservations, purged 2,467 stale rows). It
surfaced **F147**, more severe than anything found on staging earlier the same day: F110's
withdrawal detection — its first-ever real run anywhere, staging included — marked **519 of
production's 1,571 open reservations (33%)** "Withdrawn — cannot be ordered," and **every single
one** still had a future `foc_date` (example: BATMAN #14, FOC two weeks out, flagged anyway).
`narrowWithdrawalCandidates()` never checked FOC at all — root cause: a distributor's catalog file
lists a title once, in its solicitation month, so absence from a later month's file is the *normal*
state for anything not yet at its ordering deadline, not evidence of withdrawal. **Caught before it
reached anyone** — Maintenance Mode was on throughout, verified live before and after. Fixed same
day (scripts repo `main` `e4f968d`): `narrowWithdrawalCandidates()` now also requires a passed
`foc_date`; 6 new unit tests including BATMAN #14's real shape and MIDNIGHT X-MEN #2's shape (F110's
own original genuine-withdrawal case) as positive control; negative-control tested; full suite
279/279. **Production's 519 false marks were cleared and independently verified, 2026-08-28.** The
CLI session's own permission classifier blocked a direct write attempt (a bulk PATCH against
production) — correctly, by design. The local one-off script (`clear-f147-withdrawn.js`, ids
captured first for exact revertibility) was handed to Rick, who ran it himself: `519/519` cleared,
confirmed independently afterward with a fresh live query — `withdrawn_at IS NOT NULL` count is `0`
for the tenant, BATMAN #14 specifically confirmed clear. **Maintenance Mode remained ON throughout
— no customer ever saw any of the 519 marks.** Full detail: `docs/technical-reference.md` § 13
F147.
**F146** (found earlier the same day on staging, see "Prior work" below) was also fixed this
session (scripts repo `main` `415bb38`, before F147 was found) — `detectWithdrawals()`'s
clear-on-reappearance half no longer waits for a new-month import. Its own 16 staging false
positives are **not yet cleared** (need a fresh CSV re-pull); production's would-be F146 instances
were subsumed into the much larger F147 batch and cleared together.
See `docs/technical-reference.md` § 13 F146 and F147.

**Prior work (2026-08-28, earlier the same session):** **F115 staging completion + F146 filed.**
September catalog files arrived ~10 days ahead of the ~Sept 7–10 estimate; Rick ran
`import-staging.js` for real on staging first (`catalog_month` 2026-08 → 2026-09). F115's S1/S5/S6
runbook steps and V1/V4/V5 gates all confirmed green **against the live run** — cross-checked
line-by-line against the database (CSV row counts vs. DB counts, the 16 F110 marks vs. the printed
list, the 1 auto-fulfilled row vs. a real `weekly_shipment` match), not just trusted from the
console. S6 backfill (32 reservations / 30 titles, re-measured fresh, not the stale 28/23 figure)
applied and verified: `arrived=3, unknown=32, not_arrived=0`, zero stragglers. **F115 is RESOLVED on
staging; still OPEN overall** — production's own September import happened later this same session
(see "Last completed work" above) but S6's backfill re-measurement for production has not been done
yet. Full detail: `docs/f115-arrival-truth-persistence.md` § status note (2026-08-28) and
`docs/technical-reference.md` § 13 F115.

**Prior work (2026-08-27):** **F143 + F144 — ordering-side rejection handling** — fully RESOLVED both
environments 2026-08-27 (staging `admin.html` `fff78f2` F144 / `54126c8` F143; production **PR #141**
`a1e8a8d`, same day, Rick's explicit `/promote-prod` request; plan
`docs/f143-f144-ordering-side-rejections.md`, STATUS: COMPLETE both environments). One Sonnet CLI
session end to end. `admin.html` only, no schema change. Built F144 (read-only) first, verified
V1-V3 green against deployed staging, **before** F143 (writes `order_submissions`) landed on top —
two separate `--ff-only` merges to `staging`, each pushed and tested independently. Promotion gates
(`/preflight`, F59 merge-result hash check, F125 tree-integrity assertions) all green; PR file list
re-verified on GitHub matching intent exactly, `config.js` confirmed absent from the diff; production
bytes confirmed serving the new code directly off `pulllist.app` post-deploy. **Post-deploy
write-smoke deliberately skipped, Rick's explicit call** — this promotion is `admin.html` only and
never touches the customer reserve path the write-smoke exercises.

**F144** plumbs `catalog.order_requirement` — previously absent from `admin.html` entirely — into
the Order Builder: `fetchAllPreorders()`'s select, both row-object literals
(`makeOrderSheetRows()`/`buildExportRows()`'s `extraRows`, the "easy miss" the proposal itself
named), and a new scoped `restrictionBadge()` helper (deliberately not `app.js`'s customer-facing
`.restriction-badge` class — that one is absolutely positioned for a catalog cover and shares
`style.css` with every page). Badged in the record step (highest value, restricted titles grouped
ahead of the rest, distributor-aware copy — PRH actionable, Lunar advisory-only per its two-phase
rule), the cycle selector (a restricted count per FOC cycle, its own clause since a restricted
title is still included, not excluded), and the already-ordered/held-back panels. Reads the column
directly — does not parse any title string, per the proposal's own trap (two production PRH titles
carry a ratio with none visible in the title text). V3 (the distributor file byte-unchanged) was
confirmed via code-diff rather than a second live deploy cycle: the `order-builder-generate` click
handler's line-building code is byte-identical across the change, and no generic
`Object.keys()`-driven serializer exists anywhere in `admin.html` that could pull the new field
into the exported lines.

**F143** adds a fourth Order Follow-Up resolve-control option, **Rejected by supplier**, alongside
the three F134 buttons — a rejection discovered mid-cycle can now be recorded from the panel where
it surfaces, instead of correcting the ledger in a different tab. Writes a negative
`order_submissions` adjustment (`order_type: 'adjustment'`) netting the code to 0, payload shape
copied from the Mark Ordered insert; deliberately writes **no** `arrival_outcome` — the ledger
rejection and the import's arrival judgement are different statements, and writing both would let
them disagree. **PAUSE → Rick point (plan § 5.1), resolved this session:** before writing any
write-path code, production was measured live (service-role, read-only) for how many current Never
Arrived rows have `ledgerNetQty === 0` (nothing to negate). The answer was **0 of 0** — production's
Never Arrived panel held zero rows that day, both of its only two `fulfilled=true,
arrival_outcome='unknown'` rows already being recorded rejections. Rick's call: ship the
recommended v1 — offer the button only when `ledgerNetQty(distributor, code) > 0`; a title with no
ledger rows has nothing to reject, and "Didn't arrive" stays the honest control there.

**Gates:** V1-V7 all green (new local spec `22-f143-f144-ordering-rejections.spec.ts`, never
committed — 4/4 passing; every new assertion negative-control tested by temporarily inverting it,
observing 3 of 4 tests go red, then reverting and re-confirming 4/4 green). Full `run-smoke.ps1`
green: **269 unit + 143 Playwright, 0 failures**, run against deployed staging bytes post-push
(Playwright count raised from 139 → 143, the four new tests). **V8 — Rick drove the real flow live
on staging 2026-08-27**: ordered a title, clicked Rejected by supplier from Order Follow-Up,
confirmed By Distributor corrected and the customer-facing rejected badge (F120) appeared.

Prior work (2026-08-27): **Print "View Online" CTA** — fully RESOLVED both environments 2026-08-27
(staging `55b9ba8`, production **PR #140** `334b5ad`). Rick's request: paper that lands in a
customer's hands should carry a path back to an account — a short CTA reading "View Online:
rjbookstop.pulllist.app". Scoped with Rick to exactly two reports: **Print Catalog (Paper
Orders)** — added to the page-1 header and to the `@page` bottom-right footer margin box so it
repeats on every printed page — and **Print Bagging List (This Week)** — added as a second line
under the existing store name/phone/website line in the per-customer `bagging-print-header`.
`mylist.html`'s personal print and `arrivals.html`'s two print buttons were explicitly asked
about and confirmed OUT of scope. `rjbookstop.pulllist.app` verified live before any code was
written (curl 200, serves the tenant front door for the production founding-tenant slug
`rjbookstop`) despite `apex-landing-tenant-subdomains.md`'s 2026-07-20 note deprioritizing
dedicated subdomain provisioning. ***(Corrected 2026-08-27 — F145.* This sentence previously
continued "the wildcard `*.pulllist.app` front-door split already covers it, no dedicated work
needed," and **the wildcard half was false.** There is no wildcard record: `foo.pulllist.app` and
`zzz-does-not-exist-9182.pulllist.app` both return **NXDOMAIN**, while `rjbookstop` and
`comicstore` resolve because each is an **individually provisioned Cloudflare Pages custom
hostname**. The *front-door split* is real but is a different mechanism — a pre-paint inline
script setting `data-front-door` from the hostname, i.e. client-side branding, not DNS. This
matters because the CTA puts that hostname on **paper in customers' hands**, so it is now a
durable customer-facing dependency whose provisioning is recorded nowhere; and because **Phase 6's
S0 wildcard gate is therefore genuinely still closed**, not accidentally satisfied. See § 13
F145.)* **A real bug was caught pre-deploy**: the first draft used a CSS
`\00b7` escape inside the JS template literal that builds the print HTML — an illegal legacy-octal
escape inside a JS template string (confirmed via `node -e`; would have been a SyntaxError
breaking all of `admin.html`'s inline script), replaced with a literal `·` character. Full gate
green on both promotions: 269 unit + 139 Playwright, 0 failures, run against deployed bytes
post-push. Prod verified after deploy: `pulllist.app/admin.html` serves the marker string 3× and
`config.js` still carries the prod Supabase ref. **No finding ID consumed** (feature build, not a
defect).

Prior work (2026-08-26): **Customer phone number** — fully RESOLVED both environments 2026-08-26
(staging `627d411`/`00f2594`/`4185e5a`, production **PR #139**, merged and deployed same day).
Rick's request: an editable phone field on customer accounts. New `user_profiles.phone` column
(nullable text, no format constraint; `docs/sql/2026-08-26-user-profiles-phone.sql`, staging
post-check 24 total rows / 0 with_phone, production post-check 30 total / 0 with_phone — both
match the migration's expected POST-CHECK exactly, both applied by Rick before their respective
client-code deploys). No RLS change needed — covered by the existing `admins manage tenant
profiles` ALL policy (F58). Prod verified after deploy: `admin.html`/`app.js` serving the new
bytes (`edit-account-overlay`, `setProfile`) directly off `pulllist.app`, and Rick's post-deploy
write-smoke came back green. Client side:
`admin.html` Customers ▸ Accounts gained a Phone column plus a new **Edit Account** modal (Name +
Phone, styled like the existing Invite Customer modal) that replaces the old
`prompt()`-based rename-only Edit button; `app.js` `Users.setName` → `Users.setProfile(userId, {
fullName, phone })`, one combined write. **No finding ID consumed** (feature build, not a
defect).

**The Edit-button UI change broke an existing spec, and it was caught before merge, not after.**
`17-admin-modes.spec.ts` V6 asserted the old flow via a Playwright `dialog` event handler
(`adminPage.once('dialog', d => d.accept(after))`) — against the new modal, no native dialog ever
fires, so the handler would have silently no-op'd and the assertion would have failed against a
name that never changed. V6 was rewritten to drive the modal directly (fill `#edit-account-name`
/ `#edit-account-phone`, click `#edit-account-save-btn`) and extended to assert the phone value
lands on the row; V7's title and assertions were updated from "name only" to "name + phone" to
match the modal's two fields, while the `is_admin`-absent assertions (Rick 2026-08-09, still not
here) are unchanged. A negative control (temporarily asserting a value that couldn't be present)
confirmed the rewritten V6 assertion genuinely fails, not vacuously passes — same discipline the
F142/single-catalog-print sessions record as necessary whenever a test is edited to match its own
code. Full gate green: 269 unit + 139 Playwright, 0 failures, ~21 min, run against the deployed
staging bytes post-push (not a stale pre-push baseline).

Prior work (2026-08-24): **Single combined catalog print** — fully RESOLVED both environments
2026-08-24 (staging `56c97c9`/`c54cf88`/`d0a5f9d`, production **PR #137** `8ae9b2d`). Ordering ▸
Paper Orders had two per-distributor catalog prints; it now has one **Print Catalog** button
emitting a single banded document covering both distributors. Same rows, same filters, same column
and row geometry — the only addition is a distributor band. Prod verified after deploy: 1,534 rows
(Lunar 1,028 / PRH 506), 35 pages, rendered from the deployed bytes over live prod data; Rick
confirmed the physical print. **No finding ID consumed** (built to request, not a defect — F142 is
still free).

**A barcode variant was built, printed, tested against the shop's real scanner, and deliberately
dropped.** Rick's verdict: *"the scanner is working but resolution limitations make it less
useful."* The symbols were not the problem — they measured **in spec on paper** (145/117/98/89% of
nominal, inside the GS1 80–200% band, verified by decoding all 2,171 rendered SVGs with an
independently-written decoder). The limit is the scanning hardware against a laser print, so
**re-tuning the magnification will not change the outcome** — do not rebuild it on that assumption.
It also cost roughly twice the paper (0.384in/row against 0.219in). The whole UPC-A/EAN-13/Code-128
encoder is recoverable from `56c97c9` if that hardware is ever replaced.

**The measurement trap, which is the part worth carrying forward.** A page count for this sheet
**cannot be inferred from catalog size**, and two wrong numbers were quoted before that was
understood. `getReservedPublishers()`'s `MIN_RESERVED = 7` bar decides the length, and it cuts far
harder than the row count suggests. Both environments held ~2,400 rows across **78 publishers** for
`2026-08` and printed completely differently: **staging 4 publishers → 638 rows → 15 pages**,
**production 14 → 1,534 → 35**, because staging's reserve history is 24 archived + 64 live rows of
test data against production's 485 + 2,623. A count taken on staging says nothing about production,
and a count taken from a raw `normalized_catalog.json` (no publisher filter available offline) says
nothing about either — that last one produced a "49 pages" claim that never described a real print.
Measure against the environment you mean. The builder's own comment now records this.

**Also worth knowing: the publisher bar is self-reinforcing.** A publisher under 7 all-time
reservations never prints, so customers never see it, so it never earns reservations. On production
that excludes **64 of 78** publishers — Oni Press, Viz Media, Yen Press, Seven Seas and Vault among
them. Pre-existing and deliberate, not introduced here; surfaced because nobody had measured which
publishers it actually drops. **No finding filed** — Rick's call whether that trade is right.

**Two process corrections came out of this.** (1) The claim "this change has no spec coverage" was
**wrong** and nearly shipped a regression: the print *windows* have none, but
`17-admin-modes.spec.ts` V1/V5 assert the *buttons*, and deleting them turned the suite red. V1 used
`#btn-print-lunar-order` merely as a witness that the Paper Orders tab was on screen; V5's whole
subject was the two-button pair. Both were repaired to the new single button (V5 now also asserts
the three removed ids are `toHaveCount(0)`, making it stronger than before) and a negative control
confirmed the rewritten assertions can still fail — necessary discipline whenever a test is edited
to match one's own code. **Sweep the suite for references before deleting any element with an id.**
(2) `/promote-prod` steps 1+3 contradict each other — see the skill's own note, fixed same day.

Prior work (2026-08-24): **Lighthouse performance sweep** RESOLVED on staging 2026-08-24 —
triggered by Rick asking why Performance scored consistently below 80 on both mobile and desktop.
Five items, **no finding ID filed** (fixed in-session rather than deferred, Rick's call — **F141 is
still free**). Measured against live production first, which localised three of Lighthouse's four
categories onto specific files instead of generic advice.

**Artwork (items 1, 2, 5).** Three assets were bitmaps in formats that could not compress them, two
of them wrapped in SVG: `favico.svg` was an Inkscape export around a 1254×1254 RGBA PNG — **931 KB
(710 KB brotli'd), linked from all eight pages and refetched on every load**, to be painted into a
16–32px tab slot; `comic-cover-fallback.svg` was 203 KB of SVG around a 300×450 base64 PNG for a
slot CSS renders at 150×225; `assets/hero.jpg` was a 1600×854 JPEG served full-size to phones.
Re-encoded in-session with Pillow (no GIMP/Inkscape round-trip needed) to `icon-192-v2.png`
(3,162 B) + `apple-touch-icon-v2.png` (2,939 B — new; iOS previously had no home-screen icon),
`comic-cover-fallback-v2.webp` (10,764 B), and `hero-v2.webp` (71,166 B) + `hero-mobile-v2.webp`
(31,784 B). Per page: **866,187 B → 13,926 B** on catalog/mylist/arrivals/etc., **845,694 B →
74,328 B** desktop / **34,946 B** mobile on the apex page.

**Fonts (item 4).** `style.css` opened with an `@import` of the Google Fonts CSS. An `@import` is
invisible to the preload scanner, so first paint waited on three strictly serialized round trips
across two cold origins (`style.css` → parse → `fonts.googleapis.com` → parse →
`fonts.gstatic.com`) — Lighthouse's 1,610 ms mobile / 510 ms desktop render-block. Replaced with
`preconnect` + a direct `<link>` in all eight heads; the `_headers` CSP already allowed both
origins, so no policy change was needed. **Do not reintroduce the `@import`** — a comment sits at
its old location in `style.css` saying so.

**Caching (item 3).** `_headers` only ever *shortened* lifetimes (`no-cache` on
`app.js`/`config.js`/vendor, for the F79 skew reason); everything else fell to Cloudflare Pages'
default `max-age=0, must-revalidate`. Added long lifetimes for static artwork in two groups.
**The `-vN` filename suffix is load-bearing:** files served `immutable` for a year carry it, and
re-exporting one REQUIRES bumping N and updating every reference — a year-long immutable cache on a
stable filename is a trap. `style.css` is deliberately in neither group: unfingerprinted and
deploy-variable, so the F79 reasoning that governs `app.js` governs it too.

**Verified 2026-08-24**: `node --check` clean on `app.js`, `shelf-order.js` and all 10 extracted
inline `<script>` blocks; full `run-smoke.ps1` — **269 unit + 139 Playwright, 0 failures, exit 0**,
both stages present in the log; every `_headers` path resolves to a real file; HTML diffs confined
to `<head>`, so the six-page nav/footer sync set is untouched. **Because essentially none of this
is spec-covered** — no spec asserts font rendering, cache headers or favicons — a separate
real-browser check against deployed staging confirmed what a green suite could not:
`document.fonts.check()` true for both families (no silent fallback to `sans-serif`), **exactly one
hero request per viewport** (so the `matchMedia` preload agrees with the stylesheet — no
double-download), and zero requests for the three deleted assets. Standalone perf work, not scoped
to any active sub-deploy. **Promoted to production 2026-08-24 via PR #132.** Prod verified
directly after deploy: all five new assets return 200 with `max-age=31536000, immutable`,
`style.css` no longer carries the `@import`, and every page's live `<link>` tags point at
`icon-192-v2.png` / `apple-touch-icon-v2.png`. *(A `favico.svg` string still greps in each head —
that is the explanatory comment, not a reference; the file is deleted and origin returns the
not-found fallback. Cloudflare's edge kept serving the orphaned object for a while under Pages'
7-day `s-maxage`, harmless since nothing links it.)* Production apex now scores **89 mobile / 98
desktop**, with `cache-insight` at **0 KiB** (was 1,576 KiB desktop / 555 KiB mobile) and
`image-delivery-insight` at **18 KiB** (was 1,223 / 477 KiB).

**The F59 assertion was extended during this promotion, and the extension is worth keeping.**
`.gitattributes` sets `app.js merge=ours`. The documented check compares branch *tips*, so it
reports "ok: differs" even in the exact case the `ours` driver would silently keep `main`'s copy —
it cannot detect the failure it is named for, on the one file carrying that attribute. The merge
*result* and git's index were asserted directly instead. (A first attempt at that assertion falsely
reported three FAILs by combining `[regex]::Escape()` with `-SimpleMatch` in PowerShell, which
searches for literal backslashes — verified with `grep` before concluding anything. A check that
can falsely fail aborts a good promotion just as surely as a check that cannot fail passes a bad
one.)

**Calibration lesson — worth more than the sweep itself.** The opening question was about
Lighthouse **scores**; the three lines quoted were **Insights**. "Use efficient cache lifetimes"
and "Improve image delivery" are **diagnostics that contribute nothing to the Performance score**,
which is only TBT 30% / LCP 25% / CLS 25% / FCP 10% / SI 10%. This sweep closed both diagnostics
almost entirely and the scores barely moved — exactly what that weighting predicts. Two further
mismeasurements cost real time the same day: (1) Lighthouse run against `/catalog` **in a private
window is not signed in**, so `requireAuth()` redirects and it scores the marketing page reached
via a discarded catalog load — 21 requests, ~554 KiB, precisely where the "555 KiB" figure came
from; (2) the raw byte sizes of our own assets were assumed to map onto the audit totals, when on
the **authenticated** catalog every single cache and image item is a third-party
`media.lunardistribution.com` cover. **Measure the authenticated page, and check whether an audit
is actually scored before optimising for it.** `playwright/lighthouse-auth.mjs` (local-only, in the
scripts repo working tree) does the former — it creates a staging user, signs in via magic link,
runs Lighthouse against the live session, and tears the user down.

Prior work (2026-08-24): **F140** fully RESOLVED (both environments) — promoted to
production same day as the staging fix (PR #131, `2acc78d`/`26a2c80`), per Rick's explicit
`/promote-prod` request. New production bytes confirmed served; both high-risk findings
re-verified directly against live production data post-deploy — the current catalog month
(`2026-08`) genuinely had **2,399 rows**, past the old hardcoded 2,000-row ceiling, and the fixed
loop now correctly retrieves all 2,399 (1000/1000/399); the Book Stop admin account's `preorders`
total had grown to **1,345**, and the fixed `Recommendations._getUserSignal()` pagination now
correctly retrieves the full 1,345 across 2 pages, matching the exact DB count. Both were
confirmed genuinely live-broken before this promotion, not just theoretical risk. See
`docs/technical-reference.md` § 13 F140.

An audit follow-up to F139, triggered by Rick asking "do we have other areas where pagination is
causing issues?" Swept every Supabase
query in the app for the same unbounded-select-no-`.range()` shape and found six more live
instances — the third occurrence of this defect class overall (after F82, F113). Two judged
plausibly already live-broken in production: `catalog.html`'s Reserved/Unreserved and
FOC-Expiring-This-Month filters were hardcoded to exactly two 1000-row batches (a fixed 2,000-row
ceiling, re-capped instead of unbounded — the same shape F82 fixed, at a higher threshold); `app.js`
`Recommendations._getUserSignal()` had the identical unbounded shape as F139's `getMyIds()`/`getMy()`
in a different function that fix missed. Also fixed: `Subscriptions.getAllAdmin()`,
`admin.html`'s three `user_profiles` fetches + This Week bagging query, `analytics.html`'s
`user_profiles`/`subscriptions`/current-month-preorders fetches, `mylist.html`'s shelf-copy demand
query — all now paginated, reusing each file's existing helper where one exists (`app.js`'s
`Preorders._fetchAllRows` generalized to a shared top-level `fetchAllRows()`; `admin.html`'s
`fetchPaged()`; `analytics.html`'s `countRows()`/`fetchRanged()`) or a local count-first+loop
matching the file's convention otherwise. Also added `id` tiebreakers to three paginated `ORDER BY`
clauses that sorted on non-unique columns (a page-boundary tie risk with no prior symptom, since it
only matters once a query is paginated at all). **Verified 2026-08-24**: `node --check` clean on
`app.js` and every extracted inline `<script>` block; full `run-smoke.ps1` — 269 unit + 139
Playwright, 0 failures, exit 0, no log-capture ambiguity this run. Standalone audit/fix, not
scoped to any active sub-deploy. Promotion details above.

Prior work (2026-08-23): **F139** fully RESOLVED (both environments) — a live customer-
reported catalog bug (a real reservation showing unreserved, omitted from the Reserved filter, and
hitting a 23505 on re-reserve) traced to `Preorders.getMyIds()`/`getMy()` having no pagination
against PostgREST's default 1000-row cap on unbounded selects. Diagnosed against live production
data (confirmed the row was correct in the DB before touching any code — no RLS gap, no data
corruption), fixed with a new `Preorders._fetchAllRows()` range()-based pagination loop in `app.js`,
no schema change. Verified on staging via full `run-smoke.ps1` (269 unit + 139 Playwright, 0
failures) and a targeted 37/37 rerun of every reserve/My List/subscriptions/arrivals spec; promoted
to production same day (PR #130) and re-verified directly against live prod data post-deploy — the
account that surfaced the bug (1,223 preorders as of the recheck) now correctly returns the
previously-dropped reservation via the fixed pagination. See `docs/technical-reference.md` § 13
F139. Standalone bug fix, not scoped to any active sub-deploy.

Prior work, same day: **F138** RESOLVED on staging 2026-08-22 (reverses F128, Rick's explicit
request) — admin impersonation gets full write access to `subscriptions` (subscribe **and**
unsubscribe on a customer's behalf), matching how `preorders`' admin policy already works. New
`admins manage tenant subscriptions` RLS policy (`docs/sql/2026-08-22-f138-admin-subscription-management-impersonation.sql`)
run on staging and verified via `pg_policies`; three impersonation guards removed from
`subscriptions.html` (reserved-suggestions Subscribe, main-table Unsubscribe, series-search input);
two write-target bugs fixed in the process (reserved-suggestions subscribe + its Undo handler were
writing to the admin's own `user_id`, not the impersonated customer's — harmless only while the
buttons were disabled). **V1–V4 all green**: V1 the live `pg_policies` read, V2/V3 a rewritten
Playwright test in local spec `11-reserved-suggestions.spec.ts` that subscribes and unsubscribes on
a customer's behalf during impersonation and DB-verifies both the correct `user_id` and the actual
row deletion (not F128's silent no-op), V4 the full `run-smoke.ps1` — 269 unit + 139 Playwright, 0
failures. Branch `feature/f138-admin-subscription-management-impersonation` merged to `staging`
`--ff-only` and pushed. **Promoted to production 2026-08-22** — RLS migration applied same day,
client code via PR #129 (`f1364a785`). **F138 fully RESOLVED, both environments.** *(This section
previously read "Not promoted to production" after the promotion had already completed — the same
stale-doc pattern as F132 below; corrected 2026-08-23, found while promoting F139.)* See
`docs/technical-reference.md` § 13 F138.

Prior work, same day: **F136** fully RESOLVED 2026-08-22 — S1, S2, and S3 all shipped the same day
(`docs/f136-catalog-month-integrity.md`). S3 (an earlier session that same day): created
`dedupe_catalog_months()` on **production** (S2's migration was staging-only); added the Part C(2)
revision-sweep runbook step to `docs/monthly-catalog-refresh.md`; re-measured live production fresh
rather than trusting the 2026-08-21 snapshot (2,666 duplicate pairs / 2,667 safe / 29 blocked,
unchanged — of the 29 blocked, only 2 are unfulfilled, matching § 3(d) exactly, the other 27
historical/fulfilled); repointed the 2 unfulfilled reservations (Alex Alvarez / TMNT #40 Variant C,
Brian Moss / Action Comics #1 Facsimile) from `2026-05` to the maintained `2026-06` rows; ran the
production dedupe. **Gates V7–V8 green**, confirmed three independent ways — production catalog
rows **12,087 → 9,418 (delta exactly 2,669)** matching the dry-run preview precisely, preorder
counts unchanged (**2,021/1,049/972** total/unfulfilled/fulfilled), duplicate pairs **2,666 → 27** /
safe-blocked **2,667/29 → 0/27** (the 27 survivors are the historical rows Rick chose to leave
blocked — zero customer risk, permanent minor bloat, accepted). Staging's one residual (Nightmare
Before Christmas #2) confirmed `fulfilled = true`, same accepted category. **Also fixed in-session:**
CLAUDE.md's and `technical-reference.md`'s F132 findings both still read "production not yet run"
when the DB half had actually been `APPLIED` 2026-08-21 — corrected (commit `7d4df83`), found while
confirming F136 S3 wasn't blocked by that gate. **No further F136 sessions planned.**

Prior work, same day: **F136 S2** — the `dedupe_catalog_months()` RPC applied to **staging**, wired
into `refreshCatalog()`'s new-month branch in both `import.js`/`import-staging.js` (scripts repo
`main` `7a8d6a1`, which is why S3 needed no additional code change — the wiring already covered
production). **F136 S1** — Part A (catalog-month entry guards: `inferCatalogMonth()` no longer
silently guesses, requires an explicit typed month; Lunar MMYY-vs-confirmed-month cross-check;
distributor-agnostic cross-month collision pre-check) + Part C(1) (`classifyReservedDateDrift()`
gains a third `unreserved` list) + **F137** (Step 3's month-detection query scoped by `tenant_id`,
**fully RESOLVED**) + `f136-audit.js`. Merged to `main` in the scripts repo (`f1f90be`).
2026-08-22.
**Next free finding ID:** **F189**. **F188 filed 2026-12-11** (the weekly date re-check lets a stale catalog file override a fresh one: `check-dates.js` keeps the last record per code in folder order (`:862`, `:1123`), so an 11-25 copy of `Lunar_Product_Data_1226.csv` overrode Lunar's 12-10 all-months export, and an 11-24 PRH December file was used with no age warning; the 12-10 run moved six reserved titles earlier and the 12-11 import moved them back; Medium; fix planned in `docs/weekly-catalog-step.md`; see § 13 F188.) *(Previously: F188 next free.)* **F187 filed 2026-12-11** (the import writes Lunar's "cancelled" placeholder in-store date, 1/1/1901, into the catalog as a real date: `parseDate()` in `import.js` / `import-staging.js` has no range check, though `check-dates.js` ignores pre-2000 dates since `8e2dae9`; seen on 3 unreserved Archie's variants in the 2026-12-11 Run B; on a reserved row Step 9 would close the reservation in the same run; Medium, latent; filed not fixed, Rick: "file the placeholder"; see § 13 F187.) *(Previously: F187 next free.)* **F186 filed 2026-12-04** (the 90-day `usage_events` purge runs only for the shop in the scripts `.env` (`import.js` Step 8 passes one `TENANT_ID`), so every other shop's activity records stay forever, although `privacy.html` says they are deleted after 90 days; Low today (`comicstore` is a demo shop), must be fixed before a second shop takes real customers; read from code; found writing the F90 retention proposal (P22, PR #200); filed not fixed, at Rick's request; see § 13 F186.) *(Previously: F186 next free.)* **F185 and F184 filed 2026-11-18** (**F185**, Low: an email link to a title the catalog no longer holds, for example one purged by the next month's import, lands on the plain catalog with only a brief message; **F184**, Medium and latent: `notify-customers` reads customer emails from one page of 1,000 users across all shops, so past 1,000 users it silently skips the oldest, production holds 37 profiles and staging 999; both found in Top Picks S5, filed at Rick's request, not fixed; see § 13.) *(Previously: F184 next free.)* **F183 filed 2026-11-17** (the Tuesday arrivals email's schedule failed its first run, 2026-11-17 15:00 UTC, with `schema "net" does not exist`: `pg_net` is not installed on production although the S3b cron file said to install it; 9 eligible customers got no email; the 2026-11-14 verdict read only `cron.job` and the dry run called the function directly, so the job's own call was never exercised. FIXED the same day by a Rick-run SQL file, and this week's email sent by hand: 9 sent, 0 failed; confirm at the Tue 2026-11-24 run; see § 13 F183.) *(Previously: F183 next free.)* **F182 filed 2026-11-13, RESOLVED on both environments the same day** (security-sensitive, details held locally per the F75 pattern; an authorization question on a tenant-scoped table; confirmed and fixed on staging, then confirmed and fixed on production (live probe scoped to the tenant with no real customer data); found building customer engagement S1, which does not depend on it; see § 13 F182.) *(Previously: F182 next free.)* **F181 filed 2026-11-11** (`claim-paper-customer` never checks that the paper account or the target real account belongs to the caller's shop: both profiles are read by id with the service role and no tenant filter, and the final profile and auth deletes have none, so a shop admin holding another shop's UUID could move rows onto that shop's customer or delete its paper account; read from code, not tested; Low today, Medium at tenant N+1; found planning F164 G-I, whose trigger covers only the `preorders` half; filed not fixed, Rick: "Defaults"; see § 13 F181.) *(Previously: F181 next free.)* **F180 filed 2026-11-09** (every import overwrites an admin's Order Follow-Up mark: the Step 9 pre-flight in `import.js` / `import-staging.js` stamps `arrived` / `unknown` on every open past-on-sale reservation without reading the current value, so Received / Didn't arrive / Damaged reset to `unknown` while F155 S3(a)'s 14-day window keeps the row open, and the customer's "No longer coming" notice disappears; Rick's report, `9781603096270`; fixed the same day in the scripts repo, `main` `271e824`, first real exercise Fri 2026-11-13; plan `docs/order-follow-up-redesign.md`; see § 13 F180.) *(Previously: F180 next free.)* **F179 filed 2026-11-08** (the admin Accounts tab cannot delete an active or paused customer account: Decline exists only for pending, active accounts get Pause / Resume only; found deleting the F72 S3 production test account, which needed the service-role auth admin API; Low today, Medium once other shops run their own stores; F126 family; filed not fixed, at Rick's request; see § 13 F179.) *(Previously: F179 next free.)* **F178 filed 2026-10-22** (the desktop nav row is wider than the window between about 641 and 760 px, so the Welcome / Sign Out block does not fit; pre-existing, measured during S2b 2026-09-30 at 761 px needed (was 833 / 930 before S2b), not re-measured since; Low, cosmetic; filed not fixed, at Rick's request ("file"); see § 13 F178.) *(Previously: F178 next free.)* **F177 filed AND fixed 2026-10-19** (`check-dates.js` named its before-state logs by date only, so a staging run and a production run on the same day overwrote each other's revert data; found by gate 3 of the F173 helper; fixed the same day like F175, staging logs now carry `-staging`, scripts repo `main` `e7c35cf`; see § 13 F177.) *(Previously: F177 next free.)* **F176 filed 2026-10-15, RESOLVED on both environments 2026-10-19** (security-sensitive, details held locally per the F75 pattern; an authorization question on a tenant-scoped table, no cross-tenant access; ~~open, not yet verified live~~ confirmed and fixed by a Rick-run SQL change; found planning `docs/promo-banner-settings-analytics.md`; see § 13 F176.) *(Previously: F176 next free.)* **F175 filed 2026-10-12** (`check-dates.js` keeps ONE state file, `check-dates-state.json`, for production and `--staging` runs alike, so any staging run, `--no-write` included, replaces production's F165 S2 first sightings (29, all 2026-10-09) and mixes the frozen-file hash counters. Latent, nothing damaged. Found planning F173 (a); fix decided (per-environment file) and lands first in `docs/f173-recheck-helper.md` S1. **Interim: do not run `check-dates.js --staging`.** See § 13 F175.) *(Previously: F175 next free.)* **F174 filed 2026-10-11** (Mark Ordered does nothing on a row found by By Distributor's cross-month search: the search spans every catalog month and ignores the month selector, but `openMarkOrderedModal()` finds its row with `distributorRows()`, the SELECTED cycle only, so for any other month `if (!match) return;` exits with no dialog, no toast, no error. Low, staff-only, nothing written or lost; found testing F173 and filed at Rick's request ("file bug"). ~~Filed not fixed~~ **FIXED the same day (`8609fd8`) and PROMOTED TO PRODUCTION (PR #174, merge `1ba4cb3`)**; see § 13 F174.) *(Previously: F174 next free.)* **F173 filed 2026-10-11** (nothing corrects a Lunar listing's dates unless it holds a reservation, and no screen can move a reservation to a replacement listing, so carrying a reservation across a product-code change needs the operator's SQL (a store admin can still close the old reservation and handle the copy by hand: `docs/import-sop.md` Run D, Pattern 2). Measured read-only: **468 unreserved Lunar listings disagree with Lunar's export, 64 of them hidden although still orderable** (our FOC passed, Lunar's has not). The customer Catalog page browses only the current month, so a replacement code in an older month cannot be reserved from any screen; both recodes seen (Hyde Street #14 CVR A, W0RLDTR33 #22 CVR B and C) were in older months. Hyde Street was repaired 2026-10-11 by a guarded Rick-run SQL block; `docs/import-sop.md` Run D. Filed not fixed, at Rick's request; see § 13 F173.) *(Previously: F173 next free.)* **F172 filed 2026-10-09** (the Lunar shipment import's promo filter drops only `Retail = 0.00` rows (`import.js:412-415`, identical in `import-staging.js`), so a free giveaway listed at a nominal retail with a 100% discount (`0626DE8669` X FILES #1 ASHCAN PROMO, Retail 3.00, Total 0.00) loads into `weekly_shipment` as an arriving title and prints as "Unmatched Lunar". Found in Rick's 2026-10-09 production shipment import. **Recurs: 6 `(FREE) (NET)` rows in 6 weeks on production**, all `catalog_id` NULL. Low: feeds the admin store grid, Print Store Report and the newsletter source, never a customer's own lists. Filed not fixed; whether the drop belongs at import or only at the feed is a product call (the items ARE in the box); see § 13 F172.) *(Previously: F172 next free.)* **F171 filed 2026-10-07** (an unknown `<slug>.pulllist.app` renders as the FOUNDING tenant: `TenantContext.resolve()` falls through to `FOUNDING_TENANT` on any subdomain lookup miss (`app.js:143-146`), and `lookupTenantBySlug()` returns `null` for both "no such tenant" and "the RPC failed", so the page cannot tell them apart. Found while writing the G-C runbook (§ 2f); filed at Rick's request ("file it"). Low today, **latent**: a random label is NXDOMAIN and Rick's 2026-10-07 zone export shows no wildcard, so nothing reaches it; **Medium the moment any unregistered name resolves** (a wildcard, or a suspended or deleted tenant's hostname), and Phase 6's provisional 6.1 status filtering would widen it. A brand-impersonation and wrong-store hazard, not a data leak. Filed not fixed; a 6.0 precondition; see § 13 F171.) *(Previously: F171 next free.)* **F170 filed 2026-10-06** (the Playwright sign-in fixtures `authenticatedPage`, `authedUser` and `adminPage`, plus the two `pwTest` variants, leak their auth user whenever sign-in throws between `createUser` and `use()`: `deleteUser` sits after `await use()` with no `finally`, and Playwright runs a fixture's remainder only if `use()` was reached. Found 2026-10-06 when a spec 15 first attempt failed on `net::ERR_NAME_NOT_RESOLVED` in the `adminPage` fixture and left one `pw-admin-` user, deleted by hand after classifying it. Low, test-infra and staging only, no product impact. Filed not fixed, at Rick's request ("log leak"); see § 13 F170.) *(Previously: F170 next free.)* **F169 filed 2026-10-04** (the import scripts cannot run for a one-distributor tenant -- two positional catalog files are mandatory, the month is inferred from the Lunar filename, and F157's own zero-row guard aborts on a missing file, so there is no workaround -- and no plan owns the fix. F157 and Phase 6 gate G4 blame `delete_dropped_catalog_items`, but that RPC matches zero rows in its real wiring (F66, F110; re-derived 2026-10-04 against the live body, identical on both projects), so it is not in the path. Low today, High at the first single-distributor tenant or Phase 6 S0. Filed not fixed, at Rick's request; see § 13 F169.) *(Previously: F169 next free.)* **F168 filed 2026-09-30** (the open phone hamburger drawer covers the "Welcome, name" half of the Welcome / Sign Out row, 83-88% of the text, for every signed-in user on a phone; found from Rick's iPhone screenshot while checking S2b and **measured identical on the pre-S2b tree**, so S2b did not cause it. Low, cosmetic, Sign Out stays tappable. ~~Filed, not fixed.~~ **FIXED ON STAGING the same day (`51d4b06`) and ~~NOT promoted~~ PROMOTED TO PRODUCTION that evening (PR #165, merge `a640a8b`) -- RESOLVED on both environments: the phone drawer now carries Welcome first and Sign Out last.** See § 13 F168.) *(Previously: F168 next free.)* **F167 filed AND fixed on STAGING 2026-09-29** (`f314af6`; `arrivals.html`'s reconciliation "Not in shipment" rows crushed the TITLE to ~30 px on a phone -- `.recon-row-title` was `flex: 1` (basis 0) inside a `flex-wrap` row, so it never forced a wrap and its unbreakable words painted over the item code; Rick's iPhone 15 screenshot. Fixed with `flex: 1 1 18rem` + `overflow-wrap: anywhere`, CSS only, desktop geometry identical; harness RED 7 failures before, GREEN 21/21 after. ~~NOT promoted.~~ **PROMOTED TO PRODUCTION the same day (PR #160, merge `bc02f18`).** See § 13 F167.) *(Previously: F167 next free.)* **F166 filed 2026-09-29** (`arrivals.html`'s admin Store Manager view shifts ~400px as `#recon-panel`, which sits ABOVE the shipment grid, reveals and fills after awaited loads: staging Performance **78 desktop / 75 mobile, all of it CLS (0.614 / 0.503)**, against 99 / 97 for a customer; identical for an admin with ZERO reservations, so it is the role's view, not data volume. Found interpreting Rick's production readings (Arrivals as Admin 69). ~~Filed, not fixed.~~ **FIXED ON STAGING the same day (`ee401ed`) and ~~NOT promoted, production still has it~~ PROMOTED TO PRODUCTION that evening (PR #162, merge `74ccb7e`; Rick's production readout CLS 0.001) -- RESOLVED on both environments:** the admin chrome now lives inside `#arrivals-container` and everything is written in one synchronous block, so the container never moves; Lighthouse admin **91 / 86 -> 99 / 97**, CLS independent of the panel's size. The filed 78 / 75 did not reproduce. See § 13 F166.) *(Previously: F166 next free.)* **F165 filed 2026-09-29** (withdrawal detection marks reserved titles "Withdrawn" by IMPORT TIMING: consecutive monthly files share almost no FOC dates, so "absent + FOC passed" is the normal state of a live title. Found confirming the 7 marks Rick's staging October import produced, all CONFIRMED live. On production's data the same predicate marks 0 reservations for a 09-27 import (the actual run, calendar luck), 4 on 09-29, 182 on 10-06, 368 on 10-13; customers could irreversibly self-cancel live, ordered titles. Corrects F147's "verified" claim. ~~Filed not fixed~~ **S1 (retire the automatic mark) landed 2026-10-04, scripts repo `5919130`; S2 (report-only candidates) landed the same day, scripts repo `3ef4b89`, and is soaking; S3 open**; see § 13 F165.) *(Previously: F165 next free.)* **F164 filed 2026-09-29** (two staging `preorders` rows in the founding tenant reference `demoshop` catalog rows; found by Admin Settings gate V2, whose snippet printed `V2 FAIL`: the S1 RPC is `SECURITY DEFINER` and counts them while the RLS-bound old code cannot see them, so `marvel` reads 25 vs 24 and `boom entertainment` 19 vs 18. Threshold-7 sets are identical. **Production: 0 of 3,495 preorders**, so nothing is affected today. How the rows were created is NOT traced. Filed not fixed; see § 13 F164.) *(Previously: F164 next free.)* **F163 filed 2026-09-29** (a reservation that genuinely never arrived appears in neither My List section — main table is current-month only, Upcoming Arrivals is future-dated only — so no arrival status can reach the customer. Measured on production: 42 customer-relevant rows / 36 titles among 1,602 stranded-shape rows, breakdown reconciled. Filed not fixed; see § 13 F163.) *(Previously: F163 next free.)* **F162 filed 2026-09-27, FULLY RESOLVED both environments
2026-09-28 (PR #158, merge `9c9629c`; companion SQL applied staging + production) — nothing left
open** (a customer's My List could show a
genuinely-ordered title as NOT ordered — `mylist.html`'s "Order placed" badge, plus the qty-lock and
Remove-button guard it drives, depends on `app.js`'s `getOrderedCodes()`, which called the
`get_ordered_codes()` RPC with **zero pagination**. Found from a real Rick screenshot: DICK TRACY #20
CVR B LEE WEEKS VAR showed "✓ Ordered (3)" on admin's Order Builder but no "Order placed" badge on a
customer's My List, despite a genuine, correctly-recorded net-3 order. Root cause measured live on
production: 1,895 distinct `(distributor, order_code)` pairs in `order_submissions` against
PostgREST's 1000-row cap — the sixth instance of the F82/F113/F139/F140/F156 unbounded-query defect
class, in a code path none of those audits touched. **Consequence is not cosmetic**: a falsely
"not ordered" code leaves the quantity stepper and Remove button live, letting a customer self-cancel
stock the shop already ordered. Fixed in `app.js` by routing through the existing `fetchAllRows()`
helper; **verified live on staging by reproducing the exact truncation and confirming the fix
recovers it** (`playwright/f162-verify.mjs` — seeded 1,050 throwaway ledger rows, watched the
unpatched call cap at 1,000, watched the paginated call recover all 1,913, teardown confirmed by
fresh read). A companion migration adding `ORDER BY` for pagination determinism is **APPLIED on BOTH
environments** (staging's first run tripped a `regprocedure` syntax error in a verification query
which, absent an explicit transaction, risked rolling back the real fix too — caught, fixed with
`BEGIN`/`COMMIT`, re-run and confirmed via `pg_get_functiondef` on staging 2026-09-27 and production
2026-09-28):
`docs/sql/2026-09-27-f162-get-ordered-codes-order-by.sql`. See § 13 F162.) **F161 filed 2026-09-24** (production's `mylist.html` scores **78** Lighthouse Performance against staging's **98** on identical code — found as a CONTROL while checking whether the catalog's staging-88-vs-prod-95 gap was an S4 regression. It is not: on My List the direction **reverses by 20 points**, so the environments are not comparable in one direction. Leading hypothesis is the account's data volume (F140 measured 1,345 preorders on the Book Stop admin account); probably NOT the pagination shape, since F140 already paginated this page. Filed not fixed, Rick's call. See § 13 F161.) **F160 filed 2026-09-23** (a tenant with **no reservation history** gets a **blank Print Catalog** — `getReservedPublishers()` keeps only publishers with `>= MIN_RESERVED` (7), so an empty reserve history yields an empty set and `admin.html:5329` filters out every row, with no fallback and no warning. Low today because both founding tenants have history; **High the moment a second tenant onboards**, since the printed sheet is the paper artifact customers write orders on. Found during the admin-settings planning session and **CONFIRMED LIVE on staging the same day**: `demoshop` — the tenant F72 S1a built to show prospects — holds 2,288 catalog rows across 72 publishers, 0 with reserve history, and prints **0 rows**. The prediction model was validated against the real 2026-08-24 print first (15 pages, matched exactly), so that zero is trustworthy. Production's half is still owed; `comicstore` is its only candidate. Deliberately distinguished from the self-reinforcement trade the 2026-08-24 session left unfiled: this is its degenerate case, where the surface renders nothing at all. Fix is a fail-open floor; superseded in full by `docs/admin-settings-catalog-visibility.md` § 2. See § 13 F160.) **F159 + F158 filed 2026-09-18** (both in `check-dates.js`, both found from one question about one Lunar code, different root causes so filed separately. **F159** — a FROZEN PRH catalog is treated as authoritative: the 09-18 run's 9th correction reverted a hand-corrected date to a value that file can never stop reporting; 8 of 9 were genuine; **reverted and independently verified the same day**, frozen files quarantined out of the recheck folder as an interim mitigation. **F158** — the drift query only watches `fulfilled=eq.false`, so the checker abandons a row at the exact moment the F155 harm completes; live instance `0526AZ0505` had two customers shown a collected state since July for a book with zero shipment rows and a distributor date twelve days out. See § 13 F158/F159.)  **F157 filed 2026-09-07** (a catalog file that normalises to zero rows is accepted silently, aiming the new-month `delete_dropped_catalog_items` and withdrawal-marking set-differences at the distributor that is missing; found by design review, not a live incident; fix designed — a fail-closed zero-row guard — and sequenced to land BEFORE the 2026-09-25 October import. See § 13 F157.) **F156 filed 2026-09-05** (Lunar restricted-variant ratios never reached `catalog.order_requirement` on rows imported before F132 added the derivation 2026-08-20 — the ratio stays in `variant_type`, the derived column stays NULL forever because an older catalog month is never re-pulled, and **every** restriction surface therefore renders nothing: the customer's catalog badge (`app.js:1906`) and modal notice (`catalog.html:1261`), the Order Builder's restricted count (`admin.html:1126`), and both arrivals badges (`:1278`/`:1339`). Measured live: **67 production rows** (58 in `2026-07`, 5 in `2026-06`; staging 66), **6 with live unfulfilled reservations** — the exact unbadged rows Rick screenshotted. The reverse direction is clean (**0** Lunar rows carry `order_requirement` without a ratio), so the backfill replays the import's own rule rather than guessing. Backfill written, **not yet applied**: `docs/sql/2026-09-05-f156-lunar-order-requirement-backfill.sql`. See § 13 F156.) **F155 filed 2026-09-04** (the monthly-refresh runbook tells the operator PRH does not revise in-store dates in place, so PRH catalogs are never re-pulled and a revised date is never detected — measured false: **108** PRH 2026-07 titles carry a different `OnSaleDate` than the DB, plus 27/19/4 in 06/08/09. Found live by Rick: DNX #1 `75960621519500111`, in-store revised 2026-09-02 → **2026-09-16**, invisible to its two customers on every surface and about to be falsely fulfilled. **The larger result: for a FROZEN PRH catalog no data channel exists at all** — May master data is byte-identical across downloads, its change reports stop 2026-07-31, and 0 of 5,123 ids ever re-list. Lunar is the opposite: **one** All-Products file (17,490 rows) covers 98.4% of open codes and found 13 stale dates immediately. Filed not fixed — plan doc `docs/f155-catalog-date-revision-detection.md`, NOT STARTED. See § 13 F155.) **F154 filed AND RESOLVED, same session, 2026-09-03**
(`mylist.html`'s print header read *"Catalog for null"* for a tenant with zero catalog rows —
`Catalog.getLatestMonth()` correctly returns `null` pre-first-import, but the print handler
interpolated it unguarded while the normal page, six lines away, already guarded the identical
value. Found live by Rick, printing My List for `riverside-comics` — the first tenant created
through this session's newly-fixed invite flow, moments after creation. Not a branding leak; would
hit any tenant printing before their first import. Fixed with the same `||`-fallback shape
`getLatestMonth()` itself uses. See § 13 F154.) **F153 filed AND RESOLVED, same session, 2026-09-03**
(`register-tenant` created a new tenant's admin account with no password, no invite, no email of
any kind — zero automated way in, ever, despite `tenant-onboarding-runbook.md` Step 5 claiming
otherwise. Found while answering a plain question about first login, not a scoping session. Fixed
same session: the function now generates a GoTrue `recovery`-type link and sends a branded,
platform-identity ("PULLLIST", not the founding-tenant literal) invite via Resend, gated correctly
by `plan` for the link it prints — always the apex `?t=<slug>` URL, never an unprovisioned
`<slug>.pulllist.app` guess. A first attempt used `type: 'invite'`, matching `invite-customer`'s own
pattern; live-verified WRONG for this case (`422 email_exists`, since the admin user already exists
here) before landing on `recovery`. Response gained `invite_sent: boolean`. Runbook Step 5 corrected
in the same commit. See § 13 F153.) **F152 filed 2026-09-02** (a real production `reset-password`
send to an Outlook recipient landed in spam despite fully clean `dkim`/`spf`/`dmarc`/`compauth` —
found during F99 M7's post-cutover verification, right after production's Resend cutover. Not a
K1–K6 trip; likely a cold-start reputation cost for the brand-new `pulllist.app` sender identity with
Microsoft specifically, not confirmed as the sole cause. Gmail and a third-party relay both delivered
cleanly in this session; only this one Outlook send has been observed going to spam. Mitigated by
`forgot-password.html`'s pre-existing "check your spam folder" copy. Low severity — **Rick's call:
monitor, don't act.** See § 13 F152). **F151 filed 2026-09-01** (`tenants.settings` still stores
`mailerlite_webhook_secret` on **all three real tenant rows** — staging `raysandjudys`, production
`rjbookstop` and `comicstore`; only the four `pw-*` Playwright fixture tenants are clean. Measured
service-role, key names only — the value was never read. The secret is **inert** (the `?secret=`
path was removed from `register-customer` platform-wide 2026-08-30) and the read is **tenant-scoped**
— worst case is a customer reading their *own* shop's dead secret, never another tenant's — so
severity is Low. The gap is that `resolve_tenant_by_slug`'s careful "never return `settings`"
projection (5.3 § 1.5) is **bypassed** by the authenticated path, which reads `tenants` directly
(`app.js:82-86`); RLS filters rows, not columns, so that `select()` list is a client convention, not
a boundary. **Unconfirmed:** no probe was run with a real user JWT, and a column-level GRANT — if one
exists — would flip the conclusion. Fix direction: delete the dead key, no rotation needed. Found
while planning F72, filed per Rick's call rather than fixed inline. See § 13 F151). **F150 filed
2026-09-01** (production's `app_settings` grants
`anon` full table-level DML — staging grants none on the same table; RLS confirmed still blocking
real reads live, so no active exposure, but an unexplained prod/staging divergence. Found by F149's
own migration pre-flight during its production promotion, filed per Rick's call rather than fixed
inline. See § 13 F150). **F149 filed AND RESOLVED on staging, 2026-08-31** (Maintenance
Mode now covers `index.html`'s registration submit and `forgot-password.html`'s reset submit —
found while planning F99 S3's cutover risk, fixed the same session via a new anon-callable
`is_maintenance_mode()` RPC the naive fix turned out to need. Production untouched; S2/S3 themselves
untouched. See § 13 F149). **F148 filed 2026-08-31** (`notify-customers` sends one MailerSend API request **per recipient**, so the monthly blast is bounded by the free tier's **100 daily API requests**, not its 500/month email cap — the commonly-quoted number is the wrong one to plan against. ~30 customers today so there is real headroom, but it binds at ~100 on one tenant, and sooner across tenants since quotas are per-account and monthly imports cluster. Not a defect; a structural scaling limit no test can surface, same class as F131. See § 13 F148). **F147 filed AND fixed 2026-08-28** (withdrawal detection's
first-ever real run, on production, marked **519 of 1,571 open reservations (33%) "Withdrawn —
cannot be ordered"** — every single one still inside its own ordering window, `foc_date` not yet
passed. Example: BATMAN #14, FOC two weeks out, flagged anyway. Root cause:
`narrowWithdrawalCandidates()` never checked whether FOC had passed — a distributor's catalog file
lists a title once, in its solicitation month, so absence from a later month's file is the NORMAL
state for anything not yet at its ordering deadline, not evidence of withdrawal. Fixed same day
(scripts repo `main` `e4f968d`) — the check now requires `foc_date` present and passed; 6 new unit
tests including BATMAN #14's exact shape, negative-control tested, 279/279 green. Production's 519
false marks cleared (0 had a passed FOC, so 0 were withheld) via a local one-off script;
**Maintenance Mode was on throughout, no customer ever saw this.** See § 13 F147). **F146 filed AND
fixed 2026-08-28** (same-month catalog refreshes never
re-run withdrawal detection, so a title dropped mid-month from the distributor's export — but
still live on their site — stays incorrectly marked "Withdrawn — cannot be ordered" until the next
new-month import, if then; found live on staging, 16 false-positive titles including item code
`0826AB0593`, confirmed still active against the distributor's own site. The false flag lets a
customer irreversibly self-cancel a title the store is still getting, via the same `isWithdrawn`
override that legitimately unlocks cancellation on a real withdrawal — see table below and
`docs/technical-reference.md` § 13). **F145 filed 2026-08-27** (documentation defect + untracked
operational dependency — **there is no wildcard DNS on `pulllist.app`**; an arbitrary subdomain
returns NXDOMAIN, and `rjbookstop`/`comicstore` resolve only because each is an individually
provisioned Cloudflare Pages custom hostname. Two docs said otherwise. The print CTA now puts one
of those hostnames on customer paper; Phase 6's S0 wildcard gate is confirmed **still closed** —
see table below and `docs/technical-reference.md` § 13). **F144 filed 2026-08-26 and RESOLVED on
staging 2026-08-27 and promoted to production the same day (PR #141)** (restriction ratios reach
the Order Builder — see § Current Migration Phase above and `docs/technical-reference.md` § 13).
**F143 filed 2026-08-26, RESOLVED on staging 2026-08-27 and promoted to production the same day
(PR #141)** (Order Follow-Up's resolve control gains a fourth "Rejected by supplier" option —
order-invoice compare-and-report considered and **declined** at filing, not re-proposed — see
§ Current Migration Phase above and `docs/technical-reference.md` § 13). **F142 filed 2026-08-24 and fully
RESOLVED on both environments 2026-08-26** (Order Builder's own Held Back
panel never checked the ledger for a rejection, so a title an admin recorded
as rejected kept reappearing as "Backordered... never ordered" every time the
modal reopened — found live on production during Rick's first real Order
Builder reconciliation; staging fix `9e41e52`, promoted to production via
**PR #138** `ebcdbee1`, write-smoke and an F142-specific real-browser check
both green on production 2026-08-26 — see `docs/technical-reference.md`
§ 13). **F141 filed 2026-08-24** (desktop CLS
0.636 — the catalog grid fills after first paint with no reserved space;
found re-measuring Lighthouse against *authenticated* staging after the
performance sweep, which itself consumed no ID — see table below and
`docs/technical-reference.md` § 13). **F140 filed
2026-08-24 and RESOLVED on both environments the same day** (six more
unbounded-query pagination gaps, found auditing F139 — see table below and
`docs/technical-reference.md` § 13). *(This pointer read "RESOLVED on staging"
for a few hours after the prod promotion had already landed — corrected
2026-08-24.)* **F139 filed and
RESOLVED on both environments 2026-08-23** (`Preorders.getMyIds()`/`getMy()`
silently truncated at PostgREST's 1000-row cap — see table below and
`docs/technical-reference.md` § 13). **F138 filed 2026-08-22** (reverses F128
at Rick's request — see table below and `docs/technical-reference.md` § 13).

Every `docs/*.md` plan doc carries a machine-readable `**STATUS:**` token (state · staging/prod
dates · PR · findings) as the first line after its title. Trust that token — not narrative
elsewhere, including this section — for whether a specific piece of work has shipped.
`/preflight` cross-checks these tokens (and every `docs/sql/*.sql` `-- STATUS:` line) against git
and flags any doc claiming NOT STARTED / IN PROGRESS whose branch is already merged to `main`.

**Open findings — full detail lives ONLY in `docs/technical-reference.md` § 13. This table is a
pointer, not a record; do not duplicate finding narrative here or let it drift from § 13.**
When re-deriving this table from § 13, **do not grep for the word "open"**: F115 went missing from
every open-work surface for a week because its status reads *"Mitigated"*, and F127 sat listed as
*"PARTLY RESOLVED"* for a week after both halves shipped (both corrected 2026-08-18). Read each
status line's **last clause**, not its first word — and treat any finding that delegates its
residual to another finding as open until that other finding demonstrably absorbed it.

| ID | One line | Next step |
|---|---|---|
| F188 | **✅ RESOLVED 2026-12-30 (V7, the first production run, was clean; `docs/weekly-catalog-step.md` § 8).** *(As written before:)* **Medium; filed 2026-12-11, OPEN: S1 and S2 DONE 2026-12-11 (scripts `main` `e054d3a`: the file choice is fixed, stale files are refused; `main` `28862de`: the import no longer writes dates on existing rows, the date step is the only writer and also corrects unreserved PRH dates); stays OPEN until V7, Rick's next real Run B then Run C on production (`docs/weekly-catalog-step.md`).** *(Was "OPEN: S1 DONE ... stays OPEN until S2 fixes the two writers", and before that "OPEN (fix planned)".)* The weekly date re-check lets a stale file override a fresh one: `check-dates.js` keeps the **last** record per code in folder order (`:862`, `:1123`), so a monthly Lunar file from 11-25 beat Lunar's 12-10 all-months export, and an 11-24 PRH December file was used with no age check. On 12-10 it moved six reserved titles earlier; the 12-11 import moved them back. Underneath: two weekly writers of the same dates (the re-check and the import's catalog refresh), last one wins | Owner: § 13 F188 + the plan. **Interim, no code:** before the next Run C, replace the two December files in `..\recheck\` with the 12-11 copies. Plan S1 fixes the file choice, S2 makes the date step the only writer of dates on existing rows, S3 merges the weekly import and the re-check into one command |
| F187 | **✅ RESOLVED 2026-12-30 (V7; the import changed no date. No new 1901-dated listing appeared, so the refusal itself was not exercised).** *(As written before:)* **Medium, latent; filed 2026-12-11, OPEN: FIXED 2026-12-11 in the scripts repo (S2, `main` `28862de`): a new Lunar listing with an in-store date before 2000 is listed and not inserted, and the import no longer writes dates on existing rows; D7's read-only production count found exactly the three known rows, none reserved; stays OPEN until V7, Rick's next real Run B.** *(Was "OPEN (filed not fixed; Rick: "file the placeholder")".)* The import writes Lunar's "cancelled" placeholder date into the catalog as a real date: `parseDate()` (`import.js` 141-150, same in `import-staging.js`) has no range check, so In-Store 1/1/1901 becomes `on_sale_date` 1901-01-01. `check-dates.js` ignores pre-2000 dates since `8e2dae9`; the import never got that guard. Seen 2026-12-11 on 3 unreserved Archie's Spring Spectacular #1 variants (`1226AC0580`-`0582`, "Cancelled by publisher"), harmless there | Owner: § 13 F187. **Risk is a reserved title:** Step 9 would close it in the same run (more than 14 days past, F155) with `arrival_outcome` `unknown`, and the recheck never restores the date. Existing pre-2000 rows on production: counted read-only 2026-12-11 in S2 (3, the ones above, none reserved; the earlier read had been refused). Fix direction, nothing decided: treat a pre-2000 date as "no date" in both import scripts (keep the stored date or NULL) and list reserved hits for Order Follow-Up; unit test in each |
| F186 | **Low today, must be fixed before a second shop takes real customers; filed 2026-12-04, OPEN (filed not fixed; Rick: "Yes file F186").** The 90-day `usage_events` purge runs only for the shop in the scripts `.env`: `import.js` Step 8 (2392-2396) and `import-staging.js` pass that one `TENANT_ID`, and `purge_old_usage_events` deletes only that tenant's rows. Nothing else purges them. `privacy.html:35` tells customers activity records "are deleted after 90 days", untrue for any other shop (production `comicstore`, a demo shop today) | Owner: § 13 F186. Read from code, not measured. Fix direction, nothing decided: the import purges every tenant, or a monthly `pg_cron` job does (the F90 proposal's A3, PR #200); decide with F90. Scripts frozen until the shipment soak ends |
| F185 | **✅ RESOLVED on BOTH environments 2026-12-09: PROMOTED TO PRODUCTION (PR #205); served `catalog.html` byte-identical to `origin/main` on both hostnames (`F185` x2, `pick-notice` x6). Not verified: a real email link opened on production.** *(Was: "Low, filed 2026-11-18, FIXED ON STAGING 2026-12-03 (`3db6434`), NOT PROMOTED (production still shows the old pop-up)", and before that "OPEN (filed not fixed)".)* A `?pick=` email link that cannot open its title showed only a 3.5 s toast. It now leaves a notice under the page header until closed, and a failed lookup says it could not load instead of "no longer in the catalog" | Owner: § 13 F185, which also corrects the filing: a title is purged only if it is from an earlier month, past on-sale and unreserved, and `reservation_history` cannot drive a same-series offer (not built). Harness 14/14 on the deployed bytes (9 red before), suite 170 passed / 1 skipped / 0 failed. **Next: Rick's `/promote-prod`** (`catalog.html` only, no SQL) |
| F184 | **✅ 2026-12-09 (later): DEPLOYED ON BOTH ENVIRONMENTS (`notify-customers` staging v38, production v47; `verify_jwt` OFF unchanged, deployed artifact `4f8e4ed61f47ba2c` == `main`). FIXED; FIRST REAL SEND PENDING (the next catalog email, expected about 22 sent, `skipped_no_email` 0). Not exercised at volume: production has about 37 profiles, so the 1,000-user cut-off itself cannot be hit there yet. Scripts-repo follow-up after the 12-11 soak: `import.js` Step 7 prints `skipped_no_email`.** *(Earlier the same day: "FIX MERGED INTO `staging` (PR #195) AND ON `main` (promotion PR #205) AS SOURCE ONLY; `notify-customers` is NOT DEPLOYED on either project, so the defect is still live on production until it is deployed. Still OPEN.")* *(Was: "Medium, latent, filed 2026-11-18, OPEN (filed not fixed; Rick: "file this")".)* **Medium, latent, filed 2026-11-18.** `notify-customers` builds its `user id → email` map from ONE `auth/v1/admin/users?per_page=1000` read of every user across ALL shops, with no paging; a customer not on that page is dropped by `.filter(r => r.email ...)` with no count and no warning. The limit is platform-wide, so it arrives with the Nth shop, not with one large one | Owner: § 13 F184. **Measured 2026-11-18:** staging 999 auth users, production 37 profiles. Not reproduced (needs 1,000+ users); read from the code. `notify-arrivals` reads each user by id and is not affected. Fix direction, nothing decided: read each recipient by id (as `notify-arrivals` does) or page to the end, and return a count of recipients dropped for a missing email. Seventh instance of the unbounded-read class (F82, F113, F139, F140, F156, F162) |
| F183 | **✅ RESOLVED 2026-11-24: the first unattended run worked (cron `succeeded`; the job's call read 200, `sent` 10, `with_picks` 10, `failed` 0; 10 `arrival_notices`).** *(Was: "Medium, filed 2026-11-17, FIXED ON PRODUCTION THE SAME DAY ... Confirm at the first unattended run".)* **Medium, filed 2026-11-17, FIXED ON PRODUCTION THE SAME DAY (Rick ran `docs/sql/2026-11-17-f183-pg-net-arrivals-cron-fix.sql`: `pg_net` installed; dry run through the job's own command 200, would_email 9; this week's send by hand: 9 sent, 0 failed, 9 notices). VERDICT confirms the 60 s timeout landed and the job is active. Confirm at the first unattended run, Tue 2026-11-24 15:00 UTC.** *(Was: OPEN.)* The `notify-arrivals` schedule (pg_cron job 1, Tue 15:00 UTC) failed its first run with `schema "net" does not exist`: `pg_net` is not installed on production, so the job never called the function. 0 `arrival_notices` ever; 9 eligible customers matched this week's 113-row shipment and got nothing. Fails the same way every Tuesday; nothing alerts | Owner: § 13 F183. Fix: install `pg_net`, give the job's call an explicit timeout (`cron.alter_job`, no secret retyped), run the job's own command once with `dry_run` and read `net._http_response`, then Rick decides whether to send this week's email by hand (no double send possible: no email went out). **Why it was missed:** the set-up verdict read only `cron.job`, and the dry run called the function directly |
| F182 | **Security-sensitive, filed AND RESOLVED on both environments 2026-11-13.** Details held locally (F75 pattern), not in this public repo. An authorization question on a tenant-scoped table; confirmed and fixed on staging by a live probe before and after a Rick-run SQL change, then confirmed and fixed the same way on production (a second live probe, scoped to the tenant with no real customer data) | Owner: § 13 F182 + the local security notes, which hold the fix, its gate script and the full verification record. Found building customer engagement S1, which does not depend on it |
| F181 | **Low today, Medium at tenant N+1, filed 2026-11-11, RESOLVED ON BOTH ENVIRONMENTS 2026-11-14 (customer engagement S2, `948d575`, promoted PR #187, merge `cd10a2d`).** *(This cell read "OPEN (filed not fixed)" then "RESOLVED ON STAGING ... NOT YET PROMOTED" until the fix shipped.)* Both profile reads and the profile delete now carry `tenant_id=eq.<callerTenantId>`; a cross-shop id reads 404 on either side, same as an unknown id. Deployed to staging, then production, with `verify_jwt` read first both times (ON, preserved — a surprise, since its five siblings are all OFF) | Owner: § 13 F181. **Verified live on staging** (`s2-verify.mjs`, scripts repo, local-only): a read-only pre-fix-shape query is shown to match shop B's account (the vulnerability existed), then the deployed function refuses both the cross-shop-paper-id and cross-shop-real-id attempts with both accounts confirmed untouched afterward; the same-shop path is unaffected. **On production:** `verify_jwt` re-confirmed ON by the same live probe before and after redeploy, deployed artifact hashed equal to committed source; not re-probed with a cross-shop production account (no second real shop exists there). The auth-user delete stays unfiltered (GoTrue's `users` has no `tenant_id`; safe because the profile read above already proved shop ownership) |
| F180 | **Medium, filed 2026-11-09. FIXED the same day in the scripts repo (`main` `271e824`, plan S1; unit 449/449, staging V2 9/9); OPEN until its first real import, Rick's Fri 2026-11-13 run (V3).** *(Was: "OPEN (filed not fixed).")* Every import overwrites an admin's Order Follow-Up mark with `unknown`: `reportUnverifiedFulfillments()` (`import.js:1517-1589`, same in `import-staging.js`) PATCHes every open past-on-sale reservation without reading `arrival_outcome`. F155 S3(a) keeps a no-invoice title open 14 days, so the mark is undone at one or two weekly imports; Didn't arrive / Damaged lose the customer's "No longer coming" notice too | Owner: § 13 F180 + plan `docs/order-follow-up-redesign.md` (S1 = the import fix, before the next weekly import). **Confirmed on production 2026-11-09 by Rick's read-only query:** the example reads `unknown`, still open, ordered (monthly 1), no invoice line; the ISBN second cause is ruled out for it. **Interim, no code:** a mark on a title less than 14 days past on-sale can be undone by the next import; re-check the list after each import. Possible second cause (no ISBN key in the arrival match) is unconfirmed and unfiled, plan § 4 S0 |
| F179 | **Low today, Medium at other shops, filed 2026-11-08, OPEN (filed not fixed; Rick: "log the finding").** Customers ▸ Accounts cannot delete an active or paused account: Decline is pending-only (`admin.html:5156`), active accounts get Pause / Resume only. Found deleting the F72 G-F S3 production test account, done through the service-role auth admin API with Rick's go | Owner: § 13 F179. Needs an Edge Function (service role), admin-only and tenant-scoped; decide what happens to reservations (F109), subscriptions, `reservation_history` (F13) and `usage_events`; likely the same function as F126's profile editing |
| F178 | **✅ RESOLVED on BOTH environments 2026-12-09: PROMOTED TO PRODUCTION (PR #205); served `style.css` byte-identical to `origin/main` on both hostnames (`F178` x2). Not verified: the nav at about 700 px on a real production page (Rick's staging look is his report), WebKit.** *(Was: "2026-12-08: FIXED ON STAGING (PR #199 merged; `style.css` only; full suite 170 passed / 1 skipped / 0 failed after the merge), NOT promoted", and before that "OPEN (filed not fixed)".)* **Low (cosmetic), filed 2026-10-22, OPEN (filed not fixed; Rick: "file").** The desktop nav row needs about 761 px, so between about 641 and 760 px the Welcome / Sign Out block overflows the bar. Pre-existing (the flat row before S2b needed 833 / 930 px); opening `Admin ▾` adds none | Owner: § 13 F178. Measured during S2b (2026-09-30), not re-measured since; F168 changed only the phone layout. Fix direction, nothing decided: raise the nav's phone breakpoint to about 760 px, or drop the "Welcome," text in that band; check 641 / 700 / 760 px for a customer and an admin |
| F176 | **Security-sensitive, filed 2026-10-15, RESOLVED on BOTH environments 2026-10-19.** *(This cell read "OPEN, not verified live" until then.)* Details held locally (F75 pattern), not in this public repo. An authorization question on a tenant-scoped table; no cross-tenant read or write | Owner: § 13 F176 + local security notes. Confirmed 2026-10-19 by a read-only check on both projects, then fixed by a Rick-run SQL change (staging, then production); the post-fix check matched on both and the public tenant lookup still answers. Not run: a live write probe after the fix |
| F175 | **RESOLVED 2026-10-19 (scripts repo `main` merge `ef3c90b`): `--staging` uses `check-dates-state.staging.json`; gate 3 proved a real staging dry run leaves production's state file byte-identical. The interim "do not run `--staging`" rule is RETIRED.** *(Was: "Low-Medium, filed 2026-10-12, OPEN (latent, nothing damaged).")* Original: `check-dates.js` uses one state file for production and `--staging` runs (`check-dates.js:109`); every run, `--no-write` included, saves its own `absent` map, so a staging run wipes production's F165 S2 first sightings (29, dated 2026-10-09) and the soak slips a week | Owner: § 13 F175. Fix decided (Rick: fix in this work): per-environment state file, production name unchanged, as S1 of `docs/f173-recheck-helper.md`. **Interim: do not run `check-dates.js --staging` until it lands.** |
| F174 | **Low, filed 2026-10-11, RESOLVED on BOTH environments 2026-10-11: fixed on staging (`8609fd8`; harness red on the old bytes then 12/12, full suite 161/0) and PROMOTED TO PRODUCTION (PR #174, merge `1ba4cb3`).** *(This cell read "OPEN (filed not fixed; Rick: file bug)" until the fix.)* **Mark Ordered does nothing on a row found by By Distributor's cross-month search.** The search spans every catalog month (F121 5b) and ignores the month selector, but `openMarkOrderedModal()` (`admin.html:3582`) finds its row with `distributorRows()`, which is the SELECTED cycle only (`:977`), so for any other month the click reaches `if (!match) return;` with no dialog, no toast and no error. Staff-only; nothing is written or lost | Owner: § 13 F174. Found testing F173 (harness check U3, staging, 2026-10-11: a 2026-06 listing, the selector on 2026-10, the dialog stayed hidden). **Not clicked on production, but the function and the line are identical there.** Of `distributorRows()`'s three callers only this one is wrong (the table render is right, the print report follows the selected cycle on purpose). **Fixed (`8609fd8`):** the row is now looked up in `allPreordersAllMonths` (the month-selector path is unchanged) and an error toast replaces the silent return; the F174 harness was red on the old bytes (A1) then 12/12 on the fixed ones, the F173 harness is still 50/50, the full suite is 161 passed / 0 failed. The no-match toast was forced by the harness, not run red against old code. **Not verified:** which account Rick's production click used (no order-record row exists for the DC CONNECT #79 codes, so he cancelled; his 2026-10-11 report, DC CONNECT #79 PAID, a 2026-10 row, search box filled, drop-down on June, July and August, dialog opened each time, IS the discriminating check), any wider sweep for the same lookup, whether anyone ever hit it |
| F173 | **2026-10-19: direction (a) BUILT (scripts repo `main` merge `ef3c90b`), first production dry run is Rick's Fri 10-23 run (compare 468 / 64; the F159 hand-fix guard should read more than 0 logs).** Low today with a recurring operator cost, filed 2026-10-11, OPEN. **Direction (a) PLANNED 2026-10-12, NOT STARTED: `docs/f173-recheck-helper.md` (Rick approved D1-D5: correct unreserved Lunar dates in any month behind a second prompt, hidden-but-orderable listed first, recodes report-only, one tenant per run; execution after the Fri 2026-10-16 weekly run).** Fix direction (b) BUILT AND VERIFIED ON STAGING 2026-10-11 (see the entry at the top of § Current Migration Phase); ~~client NOT promoted~~ **PROMOTED TO PRODUCTION 2026-10-11 (PR #173, merge `093e36e`)**, production SQL applied (the control was run once on production 2026-10-11: a move-and-back read back from the database).** *(This cell read "OPEN (filed not fixed)" until the build.)* `check-dates.js` corrects dates only on listings that hold a reservation (`--include-unreserved` is off by default and covers one month, `:414`), and no screen can repoint a reservation to a replacement listing. The customer Catalog page browses only the current catalog month (`catalog.html:994/1177/1260`), so a replacement code in an older month cannot be reserved from anywhere. Both recodes seen landed in older months | Owner: § 13 F173 + `docs/import-sop.md` Run D. **Measured read-only 2026-10-11:** 5,617 non-withdrawn Lunar listings, 4,416 comparable with Lunar's 10-09 export, **468 disagree and all are unreserved** (the reserved ones were corrected on 10-09); by month 07:143, 08:135, 05:65, 06:56, 09:53, 04:14, 03:2, current month none. **64 are hidden but still orderable** (our FOC passed, Lunar's not), e.g. WARBIRD #3, LANCER #1, LILO & STITCH 626 TP. Recodes are rare (12 of 6,615 UPCs under more than one code; Hyde Street #14 CVR A and W0RLDTR33 #22 CVR B and C are the clear ones). **Hyde Street was repaired 2026-10-11** by a Rick-run guarded `DO` block (dates, repoint, ledger -1/+1), verified by fresh read; Run D's UI path was first committed as the normal route and corrected the same day. Fix directions, nothing decided: (a) let the recheck correct unreserved Lunar listings in any month (keeps y/n, before-state log, F159 rule); (b) **PREFERRED (Rick, 2026-10-11): a manual admin control on the Ordering tab, "Move these reservations to another listing"** (search every month by title or UPC, one confirm, repoint plus the order-record -N/+N, a note stamped on `preorders.notes`), because recodes are low volume and the user is a store admin on another tenant who cannot run scripts or SQL; not scoped or built, no go given; (c) admin access to older catalog months (product call). **Nothing maps old code to new automatically (Gap 3), and no screen writes `preorders.notes`.** The order-record half of a repair CAN be done in the Ordering tab; only the reservation move and stale dates need the operator's SQL. **Not verified:** each of the 468 as a genuine revision, PRH rows, the Reserve lock having no admin exception (read from code), Run D's UI path (never rehearsed) |
| F172 | **2026-10-22: FIXED AT IMPORT (Rick: "drop at import"), scripts repo `main` `6de0c5f`; first real run Fri 10-23.** `isLunarShipmentPromo()` in both scripts also drops a row whose `Total` or `Discounted Price` is exactly 0; 16 tests, 2 red with the new clause disabled, suite 413/413. The six earlier rows in production `weekly_shipment` are untouched (past weeks). *(Was: "Low, filed 2026-10-09, OPEN (filed not fixed)".)* The Lunar shipment import filters promos with `parsePrice(Retail) === 0` only (`import.js:412-415`, same in `import-staging.js:411-414`). A giveaway priced at a nominal retail and discounted 100% (`0626DE8669` X FILES (2026) #1 ASHCAN PROMO (FREE) (NET): Retail 3.00, Total 0.0000, qty 2) passes, is written to `weekly_shipment` with no `catalog_id`, and prints as `Unmatched Lunar`. It then feeds the admin store grid, the Print Store Report and `build-pull-feed.js`'s newsletter/RSS source. A customer cannot reserve it, so it never reaches their own lists | Owner: § 13 F172. **Recurring, measured read-only 2026-10-09:** 6 rows titled `(FREE) (NET)` in production `weekly_shipment`, one in each of 6 weeks (05-13, 08-05, 09-02, 09-09, 10-07, 10-14), all `price_usd` 3 and `catalog_id` NULL; on this week's 64-row invoice exactly 1 row has Retail > 0 and Total = 0 (the ashcan), 5 posters were filtered. Breaks the `weekly-pipeline-consolidation-plan.md` § 5 item 4 claim that the Retail filter makes `weekly_shipment` exactly match the old hand-stripped sheet. **Product call before any fix:** these items are physically in the box, so dropping them at import also drops them from the receiving checklist; the old Sheet path never listed promos, so "excluded everywhere" is the established intent, but "exclude only from the feed" is the alternative. Fix direction, nothing decided: also treat `Total` (or `Discounted Price`) = 0 as a promo in both scripts, with a test in each; Format A (PRH) has no Total column. **This week's row (`0626DE8669`, 2026-10-14) was DELETED 2026-10-09 (Rick-run guarded `DELETE`, 1 row returned; week re-counted at 119) and the feed republished clean; the six earlier rows are untouched and a re-run of that week's import would bring it back.** **Not verified:** whether any past newsletter or RSS issue printed one of the six; other weeks' invoice files |
| F171 | **RESOLVED on BOTH environments 2026-10-20 (PR #179, merge `7380fab`; real hosts `rjbookstop` / `comicstore` re-checked signed out on production).** *(Was "2026-10-19: FIXED ON STAGING, NOT promoted".)* Staging record: an unknown store name shows a neutral page, a failed lookup a Retry page; harness 30/30 on the deployed bytes; full suite 160 + 1 stale spec-12 test (it relied on the defect), rewritten and 5/5. Promotion needs Rick's `/promote-prod` (`app.js` `merge=ours`, § 2g Step 5).** Low today (latent), Medium the moment any unregistered name resolves; filed 2026-10-07, OPEN (Rick: "file it").** An unknown `<slug>.pulllist.app` renders as the FOUNDING tenant. The pre-paint script (`index.html:37-46`) sets `data-front-door="tenant"` for any single label; `TenantContext.resolve()` (`app.js:99-111`) logs `unknown tenant subdomain` on a miss and falls through `?t=`, `sessionStorage` and then `FOUNDING_TENANT` (`app.js:143-146`); `lookupTenantBySlug()` (`app.js:53-62`) returns `null` for both "no tenant" and "the RPC failed". `index.html:563-578` knows this and guards only the "Create one" link | Owner: § 13 F171. **Latent, measured:** a random `zzz-probe-*.pulllist.app` is NXDOMAIN (`dns.google`, 2026-10-06 and 10-07) and Rick's 2026-10-07 zone export shows no wildcard record, so nothing reaches it today. Once reachable (a wildcard, or a suspended or deleted tenant's hostname) every typo and unclaimed name shows Ray & Judy's branded sign-in under `pulllist.app`; brand impersonation, not a data leak (RLS still decides what a session reads). **Phase 6's provisional 6.1 (status filtering in `resolve_tenant_by_slug`) does not cover it and would widen it** (more misses fall to founding). Found writing the G-C runbook (`pre-phase-6-gate-closure.md` § 2f). Fix direction, nothing decided: a miss on a tenant hostname never becomes `FOUNDING_TENANT`; tell "no tenant" from "RPC failed"; render a neutral not-found page or the apex marketing page (a product call 6.0 must make). **Not verified:** a live render on an unknown name (no wildcard exists), the transient-failure path. A **6.0 precondition**; also why the G-C spike was never to route a wildcard name to the real app |
| F170 | **Low, filed 2026-10-06, OPEN (test-infra, staging only; no product impact).** The Playwright sign-in fixtures (`authenticatedPage`, `authedUser`, `adminPage`, and the two `pwTest` variants in `fixtures/auth.ts`) leak their auth user whenever sign-in throws between `createUser` and `use()`: `deleteUser` sits after `await use()` with no `finally`, and Playwright runs a fixture's remainder only if `use()` was reached. Observed 2026-10-06: spec 15's first attempt failed on `net::ERR_NAME_NOT_RESOLVED` in the `adminPage` fixture and left one `pw-admin-` user (deleted by hand after classifying it) | Owner: § 13 F170. Filed not fixed, at Rick's request ("log leak"). **Distinct from F130** (a backlog, mostly users created inside test bodies; it records that teardown DOES run after a test timeout) **and F95** (profile-side, fixed): this is the setup window, where the test body never starts. The retry hides it (the summary shows one flaky line). Fix direction: `try/finally` around sign-in and `use()` through one shared helper, with a `deleteUser` failure not masking the original error; one file. **Not measured:** how often it fires; whether it explains part of F130's one-off long tail; whether the 2026-09-30 DNS failures or the F72 S0 setup timeouts leaked. The suite is local-only, so § 13 is its only record |
| F169 | **Low today, High at the first single-distributor tenant or Phase 6 S0, filed 2026-10-04, OPEN (structural gap, F131/F148 class; not a shipped defect).** The import scripts cannot run for a tenant with one distributor, and no plan owns that work. Obstacles in `import.js`: two mandatory positional catalog files (`:1876`, `:1893`), month inferred from the **Lunar** filename (`:1914`), the month-mismatch and Lunar item-code checks assume both/Lunar (`:1942-1993`), `normalized_catalog.json` written beside the Lunar file (`:2034`), and **F157's own zero-row guard aborts on a missing file (`:2008-2032`), so there is no supported workaround** | Owner: § 13 F169 + `docs/f157-distributor-scoping.md` § 4.4. **Corrects a misattribution:** F157 ("relevant to Phase 6"), Phase 6 gate G4 and `next-work-sequencing` § 5 say distributor-scoping `delete_dropped_catalog_items` is what makes a one-distributor tenant possible. **It is not in the path:** the RPC matches zero rows in its real wiring (F66, F110; re-derived 2026-10-04 against the live definition; production's read was outstanding when filed and arrived the same day, identical to staging's). Filed not fixed, at Rick's request. **Fix direction (nothing decided):** a per-run `--only=Lunar\|PRH` declaration (default unchanged), month from the declared file, guard over declared sources only, Lunar-only checks skipped when Lunar is not declared; longer term the declaration lives on the tenant. The F157 scoped delete rides along. **Not verified:** F157's "shipment path likewise requires both invoices" may be stale since `f5fb6f0`. Trigger = F157's: first single-distributor tenant or Phase 6 S0; nothing scheduled (Phase 6 NOT READY, Shape D stands) |
| F168 | **Low (cosmetic), filed 2026-09-30, RESOLVED on BOTH environments 2026-09-30: fixed on staging (`51d4b06`), PROMOTED TO PRODUCTION (PR #165, merge `a640a8b`), PRE-EXISTING.** ~~OPEN.~~ *(This cell read "NOT promoted (production still has it)" until the promotion.)* The open phone hamburger drawer covers the "Welcome, name" half of the Welcome / Sign Out row (**83% at 390 px, 88% at 360 px**); only Sign Out stays visible, and it stays tappable. The wrapped `.nav-user.open` row overflows the fixed 60 px `.nav-inner` (it hangs 57-74 px below the bar) and the absolutely positioned drawer (`top: 100%`) lands on it. **Every signed-in user on a phone, customers included** | Owner: § 13 F168. Found from Rick's iPhone screenshot while checking S2b. **Measured IDENTICAL on the pre-S2b tree (`49c3bb0`) and after (`eccac6c`), customer and admin, at 390 and 360 px**, so S2b did not cause it; it only made the admin drawer taller (384 -> 455 px). **Fixed on staging as direction (b), after Rick pointed at the Amazon mobile menu: the drawer carries the greeting as its first row and Sign Out as its last; the bar's own Welcome block is hidden on a phone, so the bar never changes height and the page is never pushed.** A first fix, (a) `5ca4eb9` (bar grows to hold the row), closed the defect but pushed the page down 67 px on every open, so it was backed out before promotion. Harness `f168-drawer-verify.mjs` 533/533 on the working tree AND the deployed bytes, red on the pre-fix tree (322 fail) and on (a)'s tree (299 fail); **a landscape check caught a defect in my own design (the tab bar covered Sign Out on a 320 px-tall screen), fixed before the push.** **Chromium emulation only: a real-phone check is still owed.** **Promoted; production served bytes verified 10/10 byte-identical to `origin/main` on both hostnames; Rick confirmed the layout on his phone (Sign Out from the production drawer is not independently confirmed).** Beside it, the **unfiled** 641-760 px desktop nav overflow, untouched |
| F167 | **Medium-Low (staff-only), filed AND fixed 2026-09-29 (`f314af6`); PROMOTED TO PRODUCTION 2026-09-29 (PR #160, merge `bc02f18`) -- RESOLVED, both environments.** *(This cell read "NOT promoted" until the promotion.)* `arrivals.html` reconciliation exception rows: `.recon-row-title` was `flex: 1` (basis 0) inside `flex-wrap: wrap`, so a wrap never triggered and the title was crushed to **31 px of 311 (10%) at 393 px, 2 px at 320 px**, its unbreakable words printing over the item code. Worst case is a long PRH code with a short status | Owner: § 13 F167. Fixed: `flex: 1 1 18rem; min-width: 0; overflow-wrap: anywhere` (+16/-2, CSS only); F156's false 'wraps rather than squeezing' comment corrected in place. Harness `f167-recon-row-mobile-verify.mjs` RED (7) then GREEN (21/21); screenshots inspected. **Promoted** (served bytes on both production hostnames == `origin/main`; positive and negative markers checked). Nothing left open on F167 except Rick's own look at production. The panel's layout SHIFT is F166 and is not fixed |
| F166 | **Medium (staff-only), filed 2026-09-29; RESOLVED on BOTH environments 2026-09-29: fixed on staging (`ee401ed`), PROMOTED TO PRODUCTION (PR #162, merge `74ccb7e`).** *(This cell read "NOT promoted -- production still has it" until the promotion.)* `arrivals.html`'s admin Store Manager view: `#recon-panel` sits ABOVE `#arrivals-container`, starts `display:none`, and is revealed and filled after awaited loads, pushing the grid down ~400px in three shifts. **Staging Performance 78 desktop (CLS 0.614) / 75 mobile (CLS 0.503) vs 99 / 97 for a customer; CLS is the whole loss; identical with ZERO reservations.** Impersonation adds none (banner is `position:fixed`) | Owner: § 13 F166. **Fixed on staging (`ee401ed`, `arrivals.html` only, +68/-12).** None of the three filed directions was used: the toolbar + week nav were also above the container (0.088 of the 0.208), and Chrome scores a moving container by its own box, so batching alone makes one bigger shift. The admin chrome now lives INSIDE `#arrivals-container`, all awaits (customer names included) happen first, and toolbar + week nav + panel + grid are written in one synchronous block: **CLS 0.003 desktop / 0.018 mobile at every panel size (was 0.16-0.44 / 0.30-0.57); Lighthouse admin 91 / 86 -> 99 / 97; 151 passed, 0 failed, 21.4 min.** **The filed 78 / 75 did not reproduce** (today's baseline 91 / 86; CLS scales with panel height, so it was a larger panel). **Promoted; production served bytes verified on both hostnames, and Rick's own production Lighthouse readout after the merge was CLS 0.001 (page and form factor not stated, no score given, no production "before" taken -- consistent with the fix, not a like-for-like comparison).** **Print Store Report confirmed on production by Rick the same evening -- nothing left open on F166.** Residuals in § 13 (a 23 px mobile shift from the wrapping subtitle, 0.018; week-nav shift unchanged). F141 Pattern B family. **Also measured, NOT filed:** catalog/Arrivals customer views are LCP-bound (first cover is `loading="lazy"`, JS-built, no `fetchpriority`); Rick's 75 is NOT production-specific (staging scores the same 75 from his machine) and NOT a PR #159 regression |
| F165 | **✅ RESOLVED 2026-11-22 (close-out: plan `docs/f165-withdrawal-detection-redesign.md` § 11).** S3 and both V5 false-positive fixes were already built (2026-10-19) and had already run on production: **four Lunar marks on 2026-10-30**, read back 2026-11-22 (three corroborated by a recorded supplier rejection and no shipment, one unexplained). **V6 ran 2026-11-22 on staging, 19/19, two negative controls red.** V5 recounted to 9 true / 6 false of 15. Not verified: the 10-16 live replay, My List on production, whether the fourth mark was right. *(Earlier text of this row follows, as written.)* **2026-10-19: S3 BUILT (scripts repo `main` merge `ef3c90b`) with both V5 false-alarm fixes and the Lunar hand-check list; ran end to end in the gate-3 staging dry run (no writes); V6 not run; production first exercise is Rick's Fri 10-23 run.** High, filed 2026-09-29, OPEN. S1 LANDED 2026-10-04 (scripts repo `5919130`): the automatic mark is retired from both import scripts, so no import can mark a title withdrawn and the November-import exposure is gone; S2 LANDED the same day (scripts `3ef4b89`, report-only, soaking); S3 not built, so the finding stays open.** *(An intermediate wording read "S2/S3 not built" until S2 landed.)* *(Description below is as filed, in the present tense.)* Withdrawal detection marks a reserved title "Withdrawn - cannot be ordered" when it is absent from the new month's file, its FOC has passed and a reservation is pending. Consecutive monthly files share almost no FOC dates (Lunar Sept 09-14..12-14, Oct starts 10-12), so absence is guaranteed and the rule just picks whichever batch has closed when the import runs. **7 staging marks CONFIRMED false positives.** Production data, same predicate: **0 / 4 / 182 / 368** reservations for an October import on 09-27 (actual) / 09-29 / 10-06 / 10-13 | Owner: § 13 F165 + **plan `docs/f165-withdrawal-detection-redesign.md` (2026-09-29; IN PROGRESS: S1 and S2 DONE 2026-10-04 (S2 soaking), S3 not started): ~~S1 retires the automatic mark before the November import~~ *(done)*; S2 weekly report-only candidates from each title's own source; S3 confirm-to-mark in the terminal. Rick decided 2026-09-29: retire outright, terminal confirm, S4 (admin "Not withdrawn") declined for now, two-run rule accepted.** ~~Filed, not fixed. **Next exposure: the November new-month import.** Interim, no code: run it first with `--no-write` and read the candidate list; do not run the mark step unattended.~~ **S1 landed: no mark step exists any more, so the November import has no F165 exposure and the interim rule is retired. First real exercise (the November import, expected to print the "marking is retired" line and no `Checking for withdrawn titles` header) is still ahead. S2 landed the same day: `check-dates.js` lists withdrawal candidates (report only) from each title's own source after two runs on different dates; V3 and V4 green (V4 on staging with a positive control), never run on production. Next: Rick's next two real weekly runs are the soak, then V5 (each candidate checked by hand on the distributor's site) decides S3.** Fix direction: use Lunar's Available Products export as the signal (`check-dates.js` already fetches it weekly), a confirm-first gate, and a PRH-specific signal |
| F164 | **✅ RESOLVED on BOTH environments 2026-11-28; Phase 6 gate G8 CLOSED.** The import reads only its own shop (scripts `main` `e437c4f`, 2026-11-14) and a same-shop trigger on `preorders` (`trg_preorders_require_same_tenant`, `technical-reference.md` § 7.1) is live on staging and production since 2026-11-22. T9 read from production 2026-11-28: the December new-month import's 31 auto-reserves landed through the trigger in one request (2026-11-25T01:35:21Z), and all 4,761 preorders read 0 cross-shop. Not verified: a production refusal by a real customer JWT. Record: `docs/f164-g-i-same-shop-guard.md` § 9. *(Earlier text of this row follows, as written.)* **MEDIUM (raised 2026-10-06 by session G-D; filed 2026-09-29 as Low-tentative), OPEN: creation path TRACED, the two stale staging rows DELETED, the database guard DESIGNED but NOT built (session G-I).** **2026-11-11: G-I plan approved (`docs/f164-g-i-same-shop-guard.md`); S1 (the import's tenant reads, both scripts) is BUILT AND VERIFIED ON STAGING, NOT MERGED: scripts repo branch `feature/f164-import-tenant-reads` (`124b59b` + `f226552` + `e73e2ef`, the last a `(series_name, id)` sort on the paged catalog read, Rick's call) is pushed, scripts `main` still `271e824`, and the merge waits for Rick's read of the Fri 2026-11-13 import. A second branch built on it, `feature/import-paged-read-order` (`e437c4f`, Rick: "do the fix"; the import's other seven paged reads sorted on `id`; not F164, no ID; suite 477/477, all seven checked read-only on staging), merges right after it on Saturday (plan § 9). Unit suite 471/471 (473/473 with `e73e2ef`), three negative controls red, staging harness shows old code crossing shops and the fix not (teardown re-read 0). S2, the `preorders` trigger (with an owner-shop check), is not started; the finding and gate G8 stay OPEN. Nothing ran on production. No finding ID consumed (F182 next free).** **2026-11-21: S1 MERGED to scripts `main` on 2026-11-14 (`e437c4f`, both branches; read from the reflog) and the first production import on it (2026-11-20) read NORMAL per plan § 5 (`Found 69`, no "other shops" or "without tenant_id" line, `Matched 36 / Already reserved 35 / To insert 1`), so the § 2e interim pre-import queries are RETIRED (`docs/import-sop.md`). 69 is founding-only by the code's filtered read; a read-only production count was refused by the permission check and not worked around. S2a has not started, so S2b waits.** *(This cell read "Low (tentative), filed 2026-09-29, OPEN." until the trace; the text below is as filed unless marked.)* Two staging `preorders` rows carry the founding `tenant_id` but reference `demoshop` catalog rows (test accounts, 2026-09-11). Found by Admin Settings V2: the S1 RPC counts them (`SECURITY DEFINER`, join has no tenant test), the RLS-bound code it replaces cannot see them. Sets at threshold 7 identical; `marvel` 25 vs 24, `boom entertainment` 19 vs 18, reconciled for all 72 keys. **Production: 0 of 3,495** | Owner: § 13 F164. Filed, not fixed. **Creation path NOT traced**; if a client path can produce it, it is a cross-tenant integrity gap (Medium). **Predicate DECIDED (Rick, 2026-09-29) and WRITTEN** as RPC **v2** (`7c31e5c`, `AND c.tenant_id = current_tenant_id()` in the `live` CTE), **APPLIED and VERIFIED on both environments 2026-09-29** (staging: V2 flipped from FAIL to a plain PASS; production: the definition check prints the F164 verdict, after a first run that did not land). The finding stays OPEN for the creation-path trace **[TRACED 2026-10-06, session G-D, Rick: "defaults"]: REACHABLE through the API and written by the IMPORT SCRIPT. A founding-tenant customer's own JWT cannot see a foreign catalog row but can `POST preorders` with its id (201) and `PATCH catalog_id` on its own row (200; staging test, torn down; foreign `tenant_id` refused 403; negative control 201). The policies check only `tenant_id = current_tenant_id()` (profile-derived) and the only `preorders` trigger is F109's `BEFORE DELETE`: identical on staging and production (Rick-run). The two staging rows came from `autoReserveSubscriptions()`, which reads every tenant's subscriptions and catalog rows with no `tenant_id` filter (`import-staging.js` 981 / 1004; production `import.js` 983 / 1005 is identical), one second before a 77-row shipment import; strong inference, not proof. Production sweep 0 (and 0 owner-tenant mismatches); production is latent, not zero (63 subscriptions all `rjbookstop`, no other tenant catalog for 2026-09 onward). The two staging rows were deleted by exact id (82 to 80, fresh read 0). Guard designed in `pre-phase-6-gate-closure.md` § 2e: fix the import reads FIRST, then a `BEFORE INSERT OR UPDATE OF catalog_id, tenant_id` trigger, no service-role exemption. Interim, no code: before any import, read `subscriptions` and `catalog` grouped by tenant and stop if a second tenant appears. Not verified: production never written, no admin JWT test, the FK-blocks-other-tenant inference is untested. G8 stays open until G-I ships; no new ID consumed (F171 next free)** **2026-11-11: no blockers (November import done); execution plan `docs/f164-g-i-same-shop-guard.md`, APPROVED (Rick: "Defaults"), NOT STARTED. D1 = the trigger also checks the customer's shop; F181 filed. Date gates apply to production steps only (Rick): S1 (import reads) and S2a (staging trigger) run any time; S1's merge to scripts `main` waits for the Fri 11-13 import read (Sat 11-14), S2b (production trigger) for a normal Fri 11-20 import (Sat 11-21). Reminders set for 11-14, 11-20, 11-21 (plan § 9).** |
| F163 | **Medium, filed 2026-09-29, FIXED AND PROMOTED TO PRODUCTION 2026-10-05 (PR #168, merge `fcba6ba`; code `9fbb71b` plus the admin Clear `6583a6c`, `mylist.html` only). Rick's own production My List count was reported 2026-10-06 as 11, matching that day's replay (14 on 10-05, before three rows aged out), so no human check is open.** *(This cell read "BUILT AND VERIFIED ON STAGING ... NOT promoted, pending Rick's validation including the copy" until the promotion, and "DESIGN WRITTEN 2026-10-04, build not scheduled" before the build.)* ⚠️ The filing's premise was half wrong: a "No longer coming" section ALREADY EXISTS on production (`c514c79`, 2026-09-21, shipped inside PR #159 and recorded nowhere until now) and shows OPEN confirmed rows.** What is really missing: it is a **~14-day transient**, because its deliberate `if (i.fulfilled) return false` guard drops each row when auto-fulfil closes it (~2 weeks after on-sale). Re-measured 2026-10-04 on production: 1,740 stranded rows; **5 shown, 45 confirmed rows hidden** (30 supplier-rejected, 15 admin-marked did-not-arrive, aged 15 to 151 days); **0** `unknown` rows lack a confirmed signal. *(This cell read "A reservation that genuinely never arrived is in NEITHER My List section ... no row to render on ... 42 customer-relevant rows / 36 titles ... within 1,602 stranded-shape rows" until the design session; that is true only of fulfilled rows.)* | Owner: § 13 F163 + **plan `docs/f163-never-arrived-customer-surface.md` (STATUS IN PROGRESS; build record § 15).** **Rick decided 2026-10-04: extend the existing section, do not add a bucket** — drop the open-only guard for confirmed rows, 180-day window from on-sale, `unknown` stays staff-only, section moves BELOW the main list (F161), off the printed list, still shown when impersonating, no Remove on fulfilled rows (`Preorders.cancel` refuses them). One code file (`mylist.html`), no query, schema or `app.js` change. Day one: 0 customers newly see the section, 4 of the 5 who do get more cards (+19 rows, worst 9), Rick's own account 0 -> 14. **Rick answered the two open items 2026-10-04: NO to waiting for / adding a confirm or undo on Order Follow-Up's resolve buttons (so after this ships a mis-click is customer-visible for up to 180 days, accepted knowingly, unfiled), and NO to telling the 3 real customers with did-not-arrive rows in person.** **BUILT 2026-10-05:** harness red on the old bytes (20 named failures) then 65/65 on the deployed bytes, six negative controls red-then-reverted, full suite 156 passed (151 + 5 new local-spec tests); layout shift 0.006 / 0.005 with the section (the old position cost 0.131 / 0.202). **Rick decided at build: for an empty-main-list customer the section lands 2.4 screens down on desktop and 4.2 on a phone; accept, always below the list.** Not verified: WebKit or a real phone, production. **DONE: Rick validated on staging, approved the copy, and requested the promotion; V12 ran (served bytes on both hostnames byte-identical to `origin/main`; the old guard's STATEMENT form x0; a read-only replay gave 48 eligible rows, Rick's own account 14).** **2026-10-05, ADMIN "CLEAR" BUILT ON STAGING (`6583a6c`, plan § 16; Rick's option 2, a hide flag that keeps the reservation): admins get a confirm-gated Clear on cards with no Remove; fails open; harness 80/80 on the deployed bytes, full suite 158 passed. Its SQL `docs/sql/2026-10-05-preorders-unavailable-dismissed.sql` is APPLIED on BOTH environments (staging and production, 2026-10-05; production verified independently: column readable, 3,574 preorders, 0 cleared), so step 0 no longer blocks on it. It rides in the same `mylist.html` as the F163 build, so the two promote together. Not tested: a silent zero-row RLS update. The dashboard's 'Withdrawn by Distributor' panel having no close action is F110's read-only design; Rick: leave it.** **FOLLOW-UPS PROMOTED TO PRODUCTION 2026-10-06 (PR #169, merge `95ff4d2`; staging `57cc20a` + `483f843` + `a601283`; plan § 18): a CLOSED supplier-rejected card is now removable by the customer (`Preorders.cancel()` in `app.js`; `canRemove = isWithdrawn || isRejected`), and did-not-arrive / damaged items say the store already knows and handles it ('Store is handling this' chip, reworded note, the main table's and mobile cards' 8 spots) instead of 'contact the store'; served bytes verified on both hostnames; replay: 30 supplier-rejected cards all with Remove (25 newly), 15 did-not-arrive keep the chip. ONE MORE FOLLOW-UP PROMOTED TO PRODUCTION 2026-10-06 (PR #170, merge `b5be5d7`; staging `4e2b0ea`, plan § 19; Rick, from a production screenshot): an EMPTY main list shows the section inside the empty-state block, directly under the message (desktop 2.39 -> 0.80 screens, phone 4.22 -> 1.07, impersonated 0.76; layout shift unchanged), `mylist.html` only; harness 108/108 on the deployed bytes, full suite 160 passed + 1 flaky (a DNS error in the sign-in fixture, passed on retry). Served bytes verified on both hostnames (`mylist.html` `2c0e97400f3c491a`).** No finding ID consumed (F170 next free) |
| F162 | **Medium-High, filed 2026-09-27, FULLY RESOLVED both environments 2026-09-28 (PR #158, merge `9c9629c`; companion SQL applied staging + production) — nothing left open.** `mylist.html`'s "Order placed" badge (and the qty-lock/Remove-button guard it drives) could read a genuinely-ordered title as unordered, and `Preorders.cancel()`'s own copy of the same call was the actual guard that could let a customer cancel already-ordered stock. `app.js`'s `getOrderedCodes()` called `get_ordered_codes()` with zero pagination — sixth instance of the F82/F113/F139/F140/F156 unbounded-query cap, in a path none of those audits touched. Production measured at 1,895 distinct ordered codes against PostgREST's 1000-row cap | Owner: § 13 F162. Found from Rick's screenshot of DICK TRACY #20 CVR B LEE WEEKS VAR — "Ordered (3)" on admin, no badge on the customer's My List. Fixed via the existing `fetchAllRows()` helper at both call sites; **reproduced and closed live on staging** before promoting (`playwright/f162-verify.mjs`: seeded 1,050 throwaway ledger rows, watched the unpatched call cap at 1,000/1,913, watched the paginated call recover all 1,913). **Two reusable traps caught along the way**: this vendored supabase-js's `.range()` is query-string `offset`/`limit`, not HTTP `Range` headers (a header-based verification attempt hung indefinitely); and the companion SQL file's first live run tripped a `regprocedure` syntax error in a verification query which, absent an explicit transaction, risked rolling back the real `ORDER BY` fix along with it — both fixed. **Promoted to production NOT as a cherry-pick** (staging was 110 commits ahead; `app.js` carries `merge=ours`, which has silently dropped this exact file on prior cherry-pick promotions) — applied directly to `main`'s copy instead, verified byte-identical pre-fix at both call sites first. Verified post-deploy against served bytes (`fetchAllRows(() => db.rpc('get_ordered_codes')` ×2, bare unwrapped call ×0) and by Rick's own live smoke test. **Companion `ORDER BY` migration applied on BOTH environments 2026-09-28**, verified via `pg_get_functiondef` on each — nothing left open |
| F161 | **✅ RESOLVED on BOTH environments 2026-12-09: PROMOTED TO PRODUCTION (PR #205); served `mylist.html` byte-identical to `origin/main` on both hostnames (`F161` x4). Not verified: production Lighthouse or layout shift (the probe refuses production), My List with a 1-row list on production (Rick's staging look is his report).** *(Was: "2026-12-08: FIXED ON STAGING (PR #201 merged; `mylist.html` only; full suite 170 passed / 1 skipped / 0 failed after the merge), NOT promoted; production still has it", and before that "OPEN — production only".)* **Medium, filed 2026-09-24, OPEN — production only.** `mylist.html` scores **78 / 78 / 77** Lighthouse Performance on production against **98 / 97 / 98** on staging, **on identical code** — the page was untouched by the settings work apart from a one-line nav `<li>` and does not load `CatalogFilters`. Three consistent runs each side, so a reading rather than lab noise | Owner: § 13 F161. **Found as a CONTROL, not by hunting:** Rick compared the catalog after S4 (staging 88 / prod 95) and asked if that was fair; `mylist.html` was picked as an untouched page to test whether staging simply trails production. **It does not — on My List the direction reverses by 20 points**, which settled the catalog question (environments are not comparable in one direction, so the catalog gap is not an S4 regression) and surfaced a worse number than the one under investigation. **Leading hypothesis, unconfirmed: account data volume** — F140 recorded the Book Stop admin account at **1,345 preorders** against a handful on staging. **⚠️ Probably NOT the pagination shape** (F82/F113/F139/F140/F156): F140 already paginated this page (`mylist.html:1876`), so a truncated read would show as missing data, not slowness — render/DOM cost for ~1,345 rows is likelier. **⚠️ F141 hit the mirror image** — its first mylist measurement was invalidated for measuring an empty-list new user; this is the heaviest real account, so name the account being measured. **Next step:** identify WHICH metric is down (TBT 30 / LCP 25 / CLS 25 / FCP 10 / SI 10) before looking for a fix — the 2026-08-24 sweep's lesson is that closing unscored diagnostics moves the score barely at all **SESSION D 2026-09-29: ROOT CAUSE FOUND, NOT DATA VOLUME (hypothesis refuted).** One metric, CLS, on DESKTOP only: a **1-3-row current-month main table** makes the F141 100vh placeholder collapse while Upcoming Arrivals pops in above it (dose-response, desktop: 0 rows 100, 1 row 78, 2 rows 79, 3 rows 89-90, 4 rows 99, 5 rows 99). A 2-row account with 36 cards scores 79; a 5-row account with 1,185 cards scores 98. **6 of production's 24 reserving accounts are in that range today.** A residual of F141's fix, not a volume problem; mobile is unaffected (CLS 0.022). Not fixed. Fix directions in § 13 F161. Rick's own DevTools per-metric reading is still owed |
| F160 | **Low today, High at second-tenant onboarding, filed 2026-09-23, OPEN.** A tenant with **no reservation history** gets a **blank Print Catalog**. `getReservedPublishers()` (`admin.html:5251`) builds its publisher set from `reservation_history` + `preorders` and keeps only those with `>= MIN_RESERVED` (7, `:5249`); with no history the Map is empty, so the set is empty, so `:5329`'s `reserved.has(...)` filter drops **every** row. No fallback, no floor, no warning — the print window just opens empty. The existing gradient points straight at it: production 14 of 78 publishers pass → 1,534 rows → 34 pages; staging 4 of 78 → 638 → 15; **zero history → 0 → 0 → 0** | Owner: § 13 F160. **⚠️ CONFIRMED LIVE ON STAGING 2026-09-23, same day as filing** — S0 Q1 (`docs/sql/2026-09-23-s0-catalog-visibility-baseline.sql`), Rick: **`demoshop` holds 2,288 catalog rows across 72 publishers, 0 with any reserve history, 0 passing the bar, and therefore 0 predicted print rows — a completely blank sheet.** The prediction model was validated first, so that zero is trustworthy: against the real 2026-08-24 print (4 publishers → 638 rows → 15 pages) staging now returns 5 → 688 → **15 pages**, matching exactly, the delta being one publisher crossing the bar on a month of added history. **⚠️ The affected tenant is the DEMO one** — `demoshop` is what F72 S1a built to show prospects, and its own closeout called print "unreachable from a screen-share demo, but real if a physical handout is ever part of the pitch"; it is not unreachable, it is blank. **Staging is worse than production: 67 of 72 publishers (93%) hidden, vs 64 of 78 (82%)**, with 12 sitting between 1 and 6 reservations. **✅ PRODUCTION CONFIRMED 2026-09-23 too, and the finding's DEFINITION was corrected in the process.** `comicstore` holds 2 catalog rows, 1 publisher, 1 reservation, **0 passing the bar → 0 print rows**; production's founding tenant validated the model beside it (**14 passing, matching the 2026-08-24 print's 14 exactly**; 1,507 rows / 33 pages on a later month). **⚠️ The trigger is NOT "zero reserve history" — it is "no publisher clears MIN_RESERVED".** S0's Q8 tested zero-history, so `comicstore`'s single reservation excluded it and Q8 returned **no rows on production**, reading as "no live instance" — false, caught only by cross-reading Q1's `publishers_passing_bar`. Correct test: `month_rows > 0 AND publishers_passing_bar = 0`. Q8 kept with the lesson recorded, being a clean instance of the § Smoke Test Suite rule it broke. Practical production impact is nil (2-row demo tenant); the meaningful instance stays staging's `demoshop`, but the widened definition means **any tenant whose reservations are spread thinly is exposed, not only a brand-new one**. **NOT a re-opening of the self-reinforcement trade** the 2026-08-24 print-consolidation session deliberately left unfiled (64 of 78 publishers excluded, Rick's call whether that trade is right) — F160 is the *degenerate* case of the same mechanism, where the surface renders nothing at all, which is wrong behaviour wherever the trade sits. **FIX DECIDED 2026-09-23 (Rick): DELETE THE BAR** — `MIN_RESERVED` (`:5249`), `getReservedPublishers()` (`:5251`) and the `reserved.has(...)` clause (`:5329`) all go, so a blank sheet becomes impossible rather than guarded. *(This row previously proposed "a floor, not a redesign — empty `counts` falls through to ALL publishers"; that was a patch on a heuristic now being removed, and the wording is kept so the change of direction is visible.)* **The bar only ever existed on the print, so customers are unaffected** — they have always seen every publisher. Cost is paper: production **33 → 45 pages** (2,068 FOC-eligible rows ÷ 46). Trimming returns as admin-set publisher **exclusions** (never an allowlist — a stored allowlist breaks silently on a distributor re-spelling, and `Titan`/`Titan Comics` already coexist), with "Reserved ≥ 7" as a one-click preset reproducing today's 1,507/33 exactly. Carried by `docs/admin-settings-catalog-visibility.md` § 4 S4(a); **gate V2 must compare the new RPC against `getReservedPublishers()` BEFORE S4 deletes it**, and the page-count change must stay clear of the 2026-09-25 October import window*(**Status corrected 2026-09-29:** FIXED ON STAGING by S4(a) (`886cab0`), not promoted. The figures above are September's and the page arithmetic was wrong: measured on the real print, October production goes from about **35 to about 46 pages** (1,546 → 2,038 rows), at 44.0-44.3 rows per page (**50 pages, 2,215 rows, under the default Rick chose later that day: Q8**). The "Reserved ≥ 7" preset was removed 2026-09-24. See `admin-settings-catalog-visibility.md` § 5.2.)* **✅ PROMOTED TO PRODUCTION 2026-09-29 (PR #159, merge `5b661ff`): fully RESOLVED on BOTH environments.** The blank-print defect is gone on production: the bar is deleted (served `admin.html` carries no `getReservedPublishers`/`MIN_RESERVED` in code), the RPC v2 is applied and verified there, and Rick confirmed the live Print Catalog is 50 pages at 100% |
| F159 | **Medium–High, filed 2026-09-18, OPEN — but one production row was wrongly written and REVERTED the same day.** `check-dates.js` treats a **frozen** PRH catalog as authoritative. Its 2026-09-18 run applied 9 corrections; 8 were genuine (PRH 2026-06/07/08, live), the 9th pushed `75960621519500122` (DNX #1 JIM LEE HIDDEN GEM VARIANT, PRH **2026-05**) from its 2026-09-04 hand-corrected `2026-09-16` back to the stale `2026-09-02`. PRH 2026-05 is frozen — F155 measured it four ways — so that file reports the original solicitation date and **cannot ever report anything else**. No frozen-month check, no awareness a value was set by hand, and **no prompt separating the frozen-source change from the eight good ones** | Owner: § 13 F159. **Reverted 2026-09-18** (`revert-frozen-prh-overwrite-2026-09-18.js`, before-state logged), **independently verified by fresh read**: both 2026-09-04 hand-corrections back at `2026-09-16`, **all 8 genuine corrections confirmed intact**. **⚠️ `unchanged ×N` is NOT the guard** — only previously-seen files carry a hash (5 of 7 were first-seen that run), and it cannot tell *"the distributor stopped publishing"* from *"the operator re-supplied the same file"*. **Interim mitigation live, no code:** frozen PRH files moved (not deleted — `import.js` may still need them) to `catalogs/recheck/_frozen-do-not-use/` with a README; 2026-04 and 2026-05 quarantined, **2026-06 deliberately kept** (it produced a genuine correction that day). Fix: refuse a change sourced from a catalog >~3 months past its catalog date, and check the correction logs before overwriting a human-set value |
| F158 | **Medium, filed 2026-09-18 · systemic DETECTION fix landed 2026-09-22 (scripts repo `e267233`) · both known live instances repaired · orphaned-duplicate-row decision RESOLVED 2026-09-29 (Albert Abaunza's reservation repointed onto the live row before the 09-30 arrival; only the 60-row triage stays parked)** — `check-dates.js`'s drift query is scoped `preorders?...&fulfilled=eq.false` (~line 245). **The F155 harm sequence ENDS in auto-fulfilment**, so a row leaves the watch set at exactly the moment the harm completes — the checker protects a row right up until it breaks, then stops looking. Live instance `0526AZ0505` (CIMMERIAN XUTHAL #1 CVR B, Lunar 2026-05): both reservations auto-fulfilled `2026-07-25T14:29:12` (identical stamp = one batch write), **zero shipment rows ever**, our date `2026-09-23` against Lunar's own **`9/30/2026`**, genuinely ordered (ledger `monthly` qty 2). Two customers shown a collected state since July for a book not yet on sale — **never once reported, and by construction never can be** | Owner: § 13 F158. **The same scope over-reports in the other direction:** the *"PAST on-sale with NO shipment evidence"* block listed the **identical six titles** on 09-14 and 09-18 — verified live, all six already resolved (five SPAWN 77 covers carry supplier rejections from 2026-09-05 netting to 0; `0726AC0632` carries `arrival_outcome='not_arrived'`). It reads neither `order_submissions` nor `arrival_outcome`, so those six re-report **every week indefinitely**. **⚠️ It also caused a near-miss worth reading as luck, not safety:** F159's overwrite spared `75960621519500111` *only* because its reservations are fulfilled, so this filter dropped it first. **Live instance repaired 2026-09-18** (`fix-cimmerian-false-fulfil-2026-09-18.js`) — the defect is untouched. Fix must be BOUNDED: production held **859** such orphans at F115 S6, so include only fulfilled rows with no shipment evidence within N days, and suppress rows whose ledger nets ≤ 0 or carry an `arrival_outcome`. **⚠️ SECOND LIVE INSTANCE FOUND 2026-09-22, REPAIRED THE SAME SESSION:** `0526AZ0504` — `0505`'s own sibling cover, same batch `fulfilled_at` stamp, never checked on 09-18 — carried the identical shape and was also invisible to `neverArrivedFromFulfilled()` (`admin.html:1861` excludes NULL `arrival_outcome`), not just this checker; genuinely no admin surface for it existed anywhere. Fixed via `fix-cimmerian-cvr-a-2026-09-22.js` (local-only, same convention as the 09-18 fix): `on_sale_date` `2026-09-23` → `2026-09-30`, un-fulfilled, `arrival_outcome` left NULL — independently re-verified. Also surfaced a pre-F136 orphaned duplicate catalog row on the same item_code holding a second customer's (Albert Abaunza) reservation in the identical shape — **that row is deliberately NOT touched, confirmed byte-identical post-fix; still Rick's decision (repoint vs. correct independently).** ***RESOLVED 2026-09-29: repointed** — the book arrives Wed 09-30 on the 09-27 Lunar invoice, and the orphan row's dead 2026-07-22 date kept Albert off This Week's bagging list. Rick ran one guarded UPDATE (1 row returned); a fresh read confirms 2 reservations on the live row, 0 on the orphan, and both customers in the week's bagging query. See § 13 F158.* **Systemic fix landed 2026-09-22** — `shouldWatchFulfilledRow()` widens the weekly watch to bounded (14-day) fulfilled-but-unverified rows, report-only, 26 tests green; correctly found nothing that day since both known instances were 59+ days stale (F115 S6's territory, not this check's job). A one-time unbounded sweep found **60 tenant-wide rows** matching this shape, mostly likely benign data gaps rather than confirmed defects — **triage explicitly parked, Rick's call**. Full detail: § 13 F158 |
| F157 | **Medium–High, filed AND the zero-row guard FIXED 2026-09-07, same session** (scripts repo `main` `9d9aa40`, pushed and verified on `origin/main`); **the distributor-scoping half remains OPEN and is deliberately held until after the 2026-09-25 October import.** Nothing asserts that a supplied catalog file produced any records, so a wrong / empty / re-formatted distributor export becomes an empty contribution to the new-month set-difference steps and is read as "the distributor dropped everything." `args.length < 2` only checks a file was **named**; the printed `Lunar catalog: N rows` / `PRH catalog: N rows` are **raw** counts taken *before* normalisation (`import.js:1903-1904`), so a header-changed file shows a plausible number and still normalises to zero — and **no per-distributor normalised count is ever printed**. Two effects: `delete_dropped_catalog_items` (no distributor parameter) deletes the absent distributor's just-imported month, and `computeWithdrawalCandidates()` falsely marks its prior-month **reserved** titles withdrawn — F120's customer badge plus irreversible self-cancellation, i.e. **F147's damage shape from a different cause** | Owner: § 13 F157. **Found by design review, not a live incident** — while working out what the two-catalog-argument rule actually guarantees. **Reservations are NOT at risk from the delete half**, and that is recorded deliberately so nobody re-derives a worse conclusion: `preorders.catalog_id` is `ON DELETE CASCADE`, but the delete is scoped to the month *just imported*, where no reservation exists yet (auto-reserve is Step 5, `refreshCatalog()` is Step 4) — recoverable by re-importing the correct file. **The withdrawal half is the durable harm.** Also **blocks single-distributor tenants outright** (one catalog file is their *complete* import, not a partial one) — Phase 6 relevant, tracked separately. **Fix: refuse to proceed when a supplied catalog file normalises to zero records**, and print the normalised per-distributor count beside the raw one. Fail-closed, no override flag — a legitimate zero-record catalog does not exist. **Landed 2026-09-07, ahead of the 2026-09-25 October import as planned** — unit suite 295/295 (was 279), negative-control tested, and wiring proven by two live `--no-write` dry runs (a re-formatted PRH file with 3 raw / 0 normalised rows aborts with exit 1; the genuine 2026-05 pair passes clean at 1202/1202 and 1078/1078, i.e. **no false positive**). Soak across the 09-08 and 09-15 weekly runs still wanted before the gate. **Sequencing rationale:** (parse-time code, touches no withdrawal logic, can only ever stop an import — so it does not blur that gate's purpose as F146/F147's first live exercise) with soak across the 09-08 and 09-15 weekly runs; it also protects Step 3's revision sweep. **Distributor-scoping must wait until AFTER 09-25** — it modifies the code the gate exists to observe **October import 2026-09-27 (production): guard printed matching raw/normalised counts, no false positive — first live exercise clean (§ 13 F157). Distributor-scoping half's October hold is lifted; still Rick's call to schedule** **2026-10-04: the scoping is DESIGNED, not built (`docs/f157-distributor-scoping.md`, STATUS NOT STARTED; Step 0 identical on both projects; migration text written and NOT run). The withdrawal half is closed by F165 S1 (`5919130`) / S2 (`3ef4b89`). ⚠️ Effect 1 CORRECTED: `delete_dropped_catalog_items` matches zero rows in its real wiring (F66, F110), so the scoping is defence in depth and a precondition for any new call site, and is NOT what blocks a one-distributor tenant (that is F169). Build trigger: first single-distributor tenant or Phase 6 S0; standing rule: never call the RPC from any path but the new-month branch until it is scoped.** |
| F156 | **Medium, filed AND fully RESOLVED both environments 2026-09-05** — Lunar stores its allocation ratio in `variant_type`; `parseLunarVariantRestriction()` (`import.js:272`) derives `order_requirement` from it, but only since **2026-08-20**. Rows imported before that keep the ratio and carry a NULL derived column **permanently** — older months are never re-pulled (F155's own assumption, different column). So no restriction signal renders anywhere: not the customer's badge (`app.js:1906`) or modal notice (`catalog.html:1261`), not the Order Builder count (`admin.html:1126`), not either arrivals badge (`:1278`/`:1339`). **`arrivals.html` is not the defect** — it reads the column and never parses the title, exactly as F144 requires | Owner: § 13 F156 + `docs/sql/2026-09-05-f156-lunar-order-requirement-backfill.sql`. **Measured live 2026-09-05:** prod **67** rows (2026-07=58, 2026-06=5, 2026-04=3, 2026-03=1), staging **66**; **6 carry live unfulfilled reservations** — `0626DE0825` plus SPAWN 77 CVR F–J (`0726IM0315`–`0319`), i.e. every unbadged row in Rick's screenshot. `0726AC0632` is unbadged **correctly** (`variant_type` null — no ratio anywhere). **Safe because the reverse direction is empty:** 0 Lunar rows hold `order_requirement` without a `^[0-9]+:[0-9]+$` match, so the UPDATE replays the import's own predicate. Every consumer is read-only display — no schema, no RLS, no deploy. **Staging APPLIED 2026-09-05 by Rick and verified end-to-end** — founding tenant 488 → 554 (**+66, exactly as predicted**); a live browser check read **`⚠ 1:25`** off `0726DC0016` (`catalog_month` 2026-07) in the very panel that was reported. **The post-check's own expected value was wrong and is corrected:** it quoted the founding-tenant count against a query with no tenant filter, so staging returned **718** (554 + `demoshop`'s 164) and looked like a failure. Production is unaffected by that ambiguity — `comicstore` holds no Lunar ratio rows, so expect `still_null 0 / lunar_with_requirement 555` there. **PRODUCTION APPLIED 2026-09-05 by Rick: `still_null 67 → 0`, `lunar_with_requirement 488 → 555`**, matching the prediction exactly. Independently re-read afterwards rather than trusting the post-check: **all 555 ratio rows now satisfy `order_requirement === variant_type` (0 mismatched)**, all six reserved titles carry their ratio, PRH unchanged at 724. **Nothing further owed on this finding** |
| F155 | **Medium, filed 2026-09-04, fully RESOLVED both environments 2026-09-05 (PR #150, merge `787b0ee`)** — `monthly-catalog-refresh.md:130-132` states PRH "omits withdrawn titles rather than revising dates in place… this step matters most for Lunar." **Measured false** (108 PRH 2026-07 titles differ from the DB), so the Revision Sweep has never run for PRH and a revised in-store date is never detected. Found live: DNX #1 `75960621519500111` revised 09-02 → **09-16**; once the stale date passed it left BOTH `mylist.html`'s current-month table (`:937`) and its future-dated Upcoming Arrivals (`:884`) — invisible to its two customers — and the next import marks it fulfilled. No panel caught it because `computeBackorderRisk()` (`admin.html:1749`) clears any code with `ledgerNetQty > 0` first, so an **ordered** title is invisible, and Mark Ordered was correctly `disabled` | Owner: `docs/f155-catalog-date-revision-detection.md` (STATUS: NOT STARTED) + § 13 F155. **The pivot: for a FROZEN PRH catalog there is NO channel** — May master data byte-identical across two downloads (MD5 `438958a0…`), 0 of 1,078 rows differ from the May import, change reports stop **2026-07-31**, **0 of 5,123** ids ever re-list (so F122 cannot help), yet **84 May titles are still future-dated**. Lunar inverts this: **one** All-Products file (17,490 rows, back to 2025) covers **559/568 (98.4%)** open codes and surfaced **13** stale dates at once — incl. `FIRE AND ICE #5` moved a month *earlier*, the direction nothing watches. Plan: S1 fix the doc, S2 weekly `check-dates.js` (2 files, 3 actions, Fri/Sat) reusing `classifyReservedDateDrift()`, S3 **bounded deferral** in `auto_fulfill_past_on_sale()` + panel-ordering fix. **S3 revisits F115 Option A** (rejected as "a silent miss for a silent stall") — hence *defer*, never block; needs Rick's explicit sign-off. **RESOLVED.** S1 runbook corrected; S2 `check-dates.js` built + **30 production date corrections**
applied and independently re-verified; S3 shipped both halves — SQL verified **live 3/3** (the RPC
returned **2, not 3**) and V9 **observed RED** against pre-fix code via a CF Pages preview branch, so
staging never carried the revert. **Two promotion gates caught real problems:** step 0 returned CLEAN
while wrong (the STATUS line said `prod=APPLIED` with the caveat in prose the regex cannot see — the
F105 failure, reproduced by the file documenting it), and the cherry-pick's **stat lines did not
match** (the PR #149 tell; investigated, benign — the SQL body was already on `main` from #149's doc
sync). **The case was observed live 2026-09-04**, the day before it shipped: the weekly import
fulfilled 131 rows on the old body, 7 with no evidence; F115's net held (6 `unknown` in Never
Arrived). That weekly cadence is why the October hold was reversed. **FOLLOW-ON SHIPPED 2026-09-05 (staging), no new ID:** the "no surface" half now has controls — F143's write, split into one `recordSupplierRejection()`, is reachable from the admin distributor-table Status column and from `arrivals.html`'s recon exceptions list, guarded on `ledgerNetQty > 0` and (for the table) `!hasShipmentEvidence()`. S3(b) fixes the panel *ordering* but only 14 days past on-sale; the recon panel sees it on invoice day. 18/18 targeted, 146/0 full suite |
| F154 | **Low, fully RESOLVED, staging, 2026-09-03** — `mylist.html`'s print header read literal *"Catalog for null"* for a tenant with zero catalog rows (a normal pre-first-import state). `Catalog.getLatestMonth()` correctly returns `null`; the print handler interpolated it unguarded while the same file's normal-page code, six lines away, already guarded the identical value. Found live by Rick printing `riverside-comics`' My List moments after creating it | Owner: § 13 F154. **Fixed same session**: `` `Catalog for ${currentMonth \|\| 'no catalog imported yet'}` `` — same fallback shape `getLatestMonth()` itself uses. `node --check` clean. **Not yet re-verified against a live print post-deploy** *(2026-09-29: the client fix is PROMOTED to production, PR #159; `mylist.html` served == `origin/main`.)* |
| F153 | **Medium, fully RESOLVED, staging, 2026-09-03** — `register-tenant` created a new tenant's admin auth user with `email_confirm:true` and **no password, no invite, no email of any kind** — zero automated first-login path ever existed, despite the onboarding runbook's Step 5 claiming an invite sent automatically. Found by answering a plain question, not a scoped audit | Owner: § 13 F153. **Fixed same session**: generates a GoTrue `recovery`-type link (a first attempt used `type:'invite'`, live-verified WRONG — `422 email_exists`, since the admin already exists here — before landing on `recovery`, matching `reset-password`'s own proven type) and sends a branded, platform-identity ("PULLLIST") invite via Resend. Response gained `invite_sent`. Link always points at the apex `?t=<slug>`, never an unprovisioned subdomain. Runbook Step 5 corrected in the same commit. Verified live end-to-end (7/7, zero orphaned auth users) and mechanically (template harness, 10/10) *(2026-09-29: the SOURCE is promoted (PR #159) but the `register-tenant` Edge Function is NOT deployed on production, which still runs the 2026-09-02 S0 deploy, so a tenant created on production today still gets no invite email. Deploy is Rick's call; read the live `verify_jwt` first, F93.)* **✅ DEPLOYED TO PRODUCTION 2026-10-06 (session G-B): `register-tenant` v11, so F153 is RESOLVED on BOTH environments; verified with a real throwaway tenant (`invite_sent` true, delivered from `PULLLIST <noreply@pulllist.app>` with `dkim`/`spf`/`dmarc` pass, torn down and re-read 0). Not verified: the link was not clicked, and inbox versus spam is not established. See the PR #171 entry.** |
| F152 | **Low** — a real production `reset-password` send to an Outlook recipient landed in spam despite fully clean `dkim=pass d=pulllist.app`/`spf=pass`/`dmarc=pass`/`compauth=pass reason=100` — found during F99 M7's post-cutover production verification, right after the Resend cutover. Not a K1–K6 trip (link rewriting/tracking/alignment all clean); reads as a cold-start reputation cost for the brand-new `pulllist.app` sender identity specifically with Microsoft, not confirmed as the sole cause. Gmail and a third-party relay both delivered cleanly in this same session — only this one Outlook send has gone to spam so far | Owner: § 13 F152. **Open — Rick's explicit call: monitor, don't act.** Mitigated by `forgot-password.html:194`'s pre-existing "Didn't get it? Check your spam folder, or send again" copy — not added because of this finding. Watch real customer traffic (not test sends) over the following days/weeks as `pulllist.app` builds reputation with Microsoft; escalate only if it doesn't self-resolve |
| F151 | **Low, both environments — ✅ RESOLVED on BOTH environments 2026-10-06 (session G-B: rows cleaned in G-A, writer fixed and deployed to production in G-B, PR #171, `register-tenant` v11; a real production tenant read back `settings` `{}`). Nothing left open except the long-standing unprobed authenticated-read claim, which matters little now.** *(This cell began "Low, both environments" and read OPEN until then.)* `tenants.settings` still stores `mailerlite_webhook_secret` on all three **real** tenant rows (staging `raysandjudys`, prod `rjbookstop` + `comicstore`; the four `pw-*` fixture tenants are clean). Inert since 2026-08-30 (the `?secret=` path was removed platform-wide) and the read is **tenant-scoped** — a customer could read their *own* shop's dead secret, never another tenant's. The real point: `resolve_tenant_by_slug`'s deliberate "never return `settings`" projection (5.3 § 1.5) is **bypassed** by the authenticated path, which reads `tenants` directly at `app.js:82-86` — RLS filters rows, not columns | Owner: § 13 F151. **OPEN, HALF DONE 2026-10-06 (session G-A): the existing rows are CLEAN on both environments (every `tenants.settings` is `{}` on all 9 tenants, re-read through the service role; `docs/sql/2026-10-06-pre-phase-6-tenant-hygiene.sql`, both `APPLIED`), but `register-tenant/index.ts` still generates (177), stores (196) and returns (347) the secret, so every new tenant re-adds it. The writer fix is session G-B (`docs/pre-phase-6-gate-closure.md`), which also deploys `register-tenant` to production.** *(Previously: "Open, not started — Rick's call (F72 plan § 8 Q5): file now, fix later.")* **Verify first:** no probe was run with a real user JWT; a column-level GRANT on `tenants`, if one exists, flips the conclusion entirely. Fix direction: `UPDATE public.tenants SET settings = settings - 'mailerlite_webhook_secret';` on both environments — **no rotation needed**, the value authorizes nothing. Found while planning **F72** |
| F150 | **Low today, confirmed by a live test not inferred.** Production's `app_settings` grants `anon` full table-level DML (SELECT/INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER) — staging grants `anon` nothing on the same table (hard 401). Found by F149's own migration pre-flight, which halted exactly as designed. A live anon read against production returns `200, []` — RLS still filters every row (only SELECT policy is `TO authenticated`), so no data is actually exposed today, just a thinner defense-in-depth layer than staging | Owner: § 13 F150. **✅ RESOLVED on BOTH environments 2026-10-22 (session G-J, Rick-run SQL `docs/sql/2026-10-22-g-j-f150-anon-revoke.sql`): anon holds no table or sequence privilege in `public` and `postgres` defaults no longer grant it; verdict OK on both (48 / 78 authenticated grants untouched); agent anon probe PASS on both (401 on all 11 tables, the four anon RPCs 200); staging full suite 162 passed / 0 failed after the revoke; production signed-out pages (`rjbookstop`, apex, forgot-password) load with 0 page errors and 0 failed REST calls. Gate G7b CLOSED. Not run: an anon write probe (moot now: no privilege remains); function EXECUTE grants deliberately untouched.** *(Was: "OPEN, SWEPT AND WIDENED ...", below.)* **OPEN, SWEPT AND WIDENED 2026-10-06 (session G-A), fix DEFERRED by Rick, no new ID.** The "other tables?" sweep ran on both projects: **production anon holds all seven table privileges on ALL 11 `public` tables; staging holds none on 9 and the full set on `order_submissions` and `settings`** (so staging was not clean, and production is at the Supabase platform default; default ACLs are identical on both). **RLS is enabled on all 11 on both, `app_settings` has four policies all `TO authenticated`, and no policy on either project (28 each) applies to `anon` or `public`; anon sees 0 rows everywhere. So severity stays Low, no active exposure.** The runbook's rule applied (other tables differ), so the `app_settings`-only REVOKE was **NOT run**; production anon `GET app_settings` still reads 200. Fix direction (nothing decided): a platform-wide revoke plus `ALTER DEFAULT PRIVILEGES`, its own session; still the open half of Phase 6 gate G7. **Not established:** that nothing reads `order_submissions` or `settings` as anon; no anon write probe was ever run. *(The three questions below were answered by that sweep: RLS is enabled; other tables do share it; the cause of the divergence is still untraced.)* Was: **"Open, not started — Rick's call: file now, fix later."** Still unconfirmed: whether RLS is actually *enabled* (`pg_class.relrowsecurity`) on this table vs. merely having zero anon-applicable policies (both give the same empty-read symptom); writes were not probed against production. Not investigated: how the divergence arose, or whether other tables share it |
| F149 | **Low today, directly relevant at F99 S3 — fully RESOLVED, BOTH ENVIRONMENTS, 2026-09-01.** Maintenance Mode (`checkMaintenanceMode()`) is still only called from `catalog.html`/`mylist.html`/`arrivals.html`/`subscriptions.html` — all four already-authenticated, untouched by this fix. `index.html`'s registration submit and `forgot-password.html`'s reset submit are now gated by a separate mechanism: a new anon-callable `is_maintenance_mode()` RPC (the naive "just call the existing method" fix couldn't work — `app_settings` returns a hard permission-denied to an anon read, confirmed live) plus `app.js Settings.isMaintenanceModePublic()`, additive, not touching the existing four-page pattern | Owner: § 13 F149. **Fixed:** `docs/sql/2026-08-31-f149-maintenance-mode-anon-check.sql`, `app.js`, `index.html` `doSignup()`, `forgot-password.html` `sendReset()` — staging `ca8c481`, **production PR #147 `36b79ff`**. **Verified staging**: 12/12 checks in a local Playwright harness — both submit paths blocked with their Edge Function confirmed never called while ON, plain sign-in and magic-link completion both confirmed still working while ON, full suite 142 passed/1 skipped (unrelated)/0 failed. **Verified production post-deploy**: served bytes confirmed carrying the fix, RPC re-confirmed live (`200/false`), `config.js` still prod ref, PR file list matched intent on GitHub itself (F99 S1's Edge Function changes deliberately excluded, confirmed byte-identical to `main`). Write-smoke skipped (doesn't touch the reserve path, same disposition as PR #141/#145/#133). Surfaced **F150** during the promotion's own pre-flight (filed, not fixed) |
| F148 | **Low today, Medium at ~100 customers, High at 2+ tenants** — `notify-customers` sends **one API request per recipient** in a serial loop, so a monthly blast costs N requests for N customers. MailerSend free allows **100 daily API requests** / 500 emails-per-month / **no overage** — so the *daily* cap binds first, and quotas are **per-account**, shared across tenants whose imports all land in the same window. Not a defect; works as designed and is ~3x under cap today | Owner: § 13 F148. **Open, not started.** Fix direction: MailerSend's bulk endpoint (many messages, one request) — **free-tier availability unverified, confirm against the live account first**. Cheaper mitigation regardless: make `import.js` Step 7 *prompt* on a non-zero `failed` count instead of logging it behind a green check. Sequence with **F99**/**F72** — same MailerSend account. **⚠️ 2026-09-02: the bulk-endpoint fix direction assumes MailerSend is RETAINED.** F99's direction is now **Resend** (its plan doc § 10), whose free tier is 3,000/month but still **100/day** — so a provider move raises the monthly ceiling and does **not** dissolve this finding. Re-derive the fix against whichever provider is actually chosen |
| F147 | **High, fully RESOLVED 2026-08-28** — F110's first-ever real run, on production, marked **519 of 1,571 open reservations (33%)** withdrawn — every one still inside its own ordering window (`foc_date` not yet passed; example BATMAN #14, FOC two weeks out). `narrowWithdrawalCandidates()` never checked FOC at all | **Fixed, scripts repo `main` `e4f968d`** — now requires `foc_date` present and passed; 6 new tests incl. BATMAN #14's real shape, negative-control tested, 279/279 green. **Production data corrected and independently re-verified** — Rick ran `clear-f147-withdrawn.js`, 519/519 cleared, confirmed via a fresh live query afterward (count 0, BATMAN #14 spot-checked). **Maintenance Mode was ON throughout — no customer ever saw it.** See § 13 F147 **2026-09-27 October import: 0 marks, clean — but no candidate reached the FOC check, so the mark half is still not proven against a live candidate (§ 13 F147)** *(2026-09-29, STAGING: the mark half DID meet live candidates and discriminated: 17 reservations on 2026-09 titles absent from 2026-10, 7 marked all with passed FOC, 10 held back all with unpassed FOC, 0 violations. Production is still unproven. **CORRECTION: that verified the implementation, not the rule: the 7 marks are CONFIRMED false positives (fresh Lunar export lists all 6 Lunar codes; PRH title confirmed by Rick) and the rule fires by import timing (production data: 0 marks on 09-27, 4 reservations on 09-29, 182 on 10-06). See `admin-settings-catalog-visibility.md` § 5.2.**)* |
| F146 | **Medium–High, fix shipped 2026-08-28, fully RESOLVED on staging 2026-08-29** — same-month catalog refreshes never re-ran withdrawal detection's clear half, so a title dropped mid-month from the distributor's export but still live on their site stayed incorrectly marked "Withdrawn — cannot be ordered" until the next new-month import, if ever. **16 false positives found on staging's September import** (e.g. `0826AB0593`, confirmed live on the distributor's site); the false flag let a customer **irreversibly** self-cancel via the override that legitimately unlocks cancellation on a real withdrawal | **Code fixed, scripts repo `main` `415bb38`**, unit tested + negative-control tested, 273/273 green. **A first verification attempt (fresh September re-pull) was correctly halted**: Lunar item codes are permanently scoped to their solicitation month and PRH's are issue-scoped, so none of the 16 marks could ever clear that way, at any freshness. **Corrected re-test, same day: re-imported August's own files (fresh re-pull) as an older-month backfill (`--skip-autoreserve`)** — dry run and real run both reported all 16 reappeared and cleared; independently re-verified against the live DB (`withdrawn_at NOT NULL` count 16→0, 3 titles spot-checked including `0826AB0593`). **Staging: RESOLVED, 16/16 cleared.** Production still holds 0 withdrawn marks; its first real exercise of this path is October's import. See § 13 F146 **2026-09-27 October import: NOT exercised — production held 0 marks going in, nothing to clear (§ 13 F146)** *(2026-09-29: staging now holds 7 marks after its own October import, so the clear half is testable there; still unexercised.)* *(Later that day: those 7 marks were FALSE (F165), and Rick's older-month backfill re-import cleared 7 of 7, verified by read-back, so the clear half is now proven live on STAGING. Production's is still unexercised: 0 marks there.)* |
| F145 | **Low today, Medium if acted on** — **there is no wildcard DNS on `pulllist.app`.** `foo.pulllist.app` and `zzz-does-not-exist-9182.pulllist.app` both return **NXDOMAIN**; `rjbookstop` and `comicstore` resolve only because each is an individually provisioned Cloudflare Pages custom hostname. `CLAUDE.md` claimed a wildcard covered it, and `apex-landing-tenant-subdomains.md` S4 still calls that hostname "deferred" — while the print CTA now puts it on **paper in customers' hands** | **Doc + one operational record, no code.** CLAUDE.md **and** `apex-landing-tenant-subdomains.md` S4 both corrected 2026-08-27 at filing. **✅ RESOLVED 2026-10-22 (Rick: "go"): the "still owed" item was already done on 2026-08-30 (`tenant-onboarding-runbook.md` Step 3a, from the Pages Custom domains list and a zone export); only the status lagged. Re-measured 2026-10-22: three hostnames, still no wildcard.** ~~**Still owed (one item):** record both hostnames in `tenant-onboarding-runbook.md` as durable infra, noting `rjbookstop.pulllist.app` appears on printed material — held for Rick's Cloudflare-side inventory rather than inferred from two `curl` results.~~ Provisioning date unrecovered (Cloudflare audit log). **Leave Phase 6 S0 as-is — it is correct, and this measurement confirms that gate is still closed** |
| F141 | **Medium** — the catalog grid under-reserved its own height: `renderSkeletons(10, …)` against `PAGE_SIZE = 50`, and a skeleton shorter than a real card. **Desktop CLS 0.636** (good is < 0.1) — essentially the whole gap between the authenticated catalog's desktop score of **75** and a passing one | Owner: `docs/technical-reference.md` § 13 F141. **Fully RESOLVED 2026-08-24, both environments** (staging `a2a2583`, prod **PR #133**) — desktop **75 → 98** (CLS 0.636 → 0.02), mobile **86 → 93** (CLS 0.097 → 0.008), full `run-smoke.ps1` green, prod verified post-deploy. **Pattern A LIVE ON PRODUCTION (PR #145); Patterns B/C on staging or open. The residual was APP-WIDE and is THREE defects, not one.** Rick measured all six shared-nav pages on his own account; catalog **0.02** (already fixed) was the positive control. **A — placeholder replaced by taller content:** `.loading-reserve{min-height:100vh}` on the placeholder, in **static CSS** (it must exist at first paint — CLS sums per shift, so a JS reservation splits one shift into two; reserving *more* scored *worse*, reverted `979eb7d`). mylist **0.53→0.05**, arrivals **0.81→0.09**, LIVE. **B — a `display:none` section revealed ABOVE content:** subscriptions **0.80→0.32** (capped the suggestions block to top 5 — it was 1,760px; a slot reservation on top made it *worse*, 0.33→0.55, reverted), admin **0.90→0.17** (Never Arrived open in a capped scroll region since it carries the resolve controls; Backordered + At Risk collapsed — specs pass **unmodified**). **C — analytics** (seven independently-filling panels) 0.49, untouched. **(2026-10-15 UPDATE, ~~STAGING ONLY~~ **PROMOTED TO PRODUCTION 2026-10-16, PR #176** `8224ab0`: Analytics' layout shift is FIXED by a different technique from the reverted one (panels laid out but unpainted until the first render, because a hidden element that moves is not a shift): live Lighthouse mobile 39 to 79, desktop 67 to 98-99, CLS 0.29 / 0.85 to about 0.003; see the 2026-10-15 "Analytics slow to load" entry and `docs/promo-banner-settings-analytics.md` § 8.6. ~~Production is unchanged.~~ Production now serves it (served bytes verified); its own Lighthouse and CLS are NOT measured, because the probe refuses production.)** **Admin's residual is a DATA backlog, not code:** ~17 Never Arrived titles from the F115 backfill; triaging them should take it under 0.1. **Staging-only, not promoted:** the subscriptions and admin work. Old note: RESOLVED on staging 2026-08-30 for the three customer-facing pages; the residual was APP-WIDE.** Rick measured all six shared-nav pages on his own account: catalog **0.02** (already fixed — the positive control) vs mylist 0.53, arrivals 0.81, subscriptions 0.80, admin 0.90, analytics 0.49. Fix = `.loading-reserve{min-height:100vh}` on each **loading placeholder** in **static CSS** — it must exist at first paint, because **CLS sums an impact fraction per shift** and a JS-applied reservation splits one shift into two (reserving *more* scored *worse*: 620px→0.347 vs viewport→0.578; reverted `979eb7d`). Results: mylist 0.969→0.038, arrivals 0.966→0.003, subscriptions →0.003, empty-account mylist 0.613→0.013. **143 Playwright passed, 0 failures.** **admin.html and analytics.html were tried, measured and REVERTED** — admin's shifts are `display:none` panels being revealed and pushing content down; analytics has seven independently-filling panels. Both staff-only, both need different designs. **LIVE ON PRODUCTION 2026-08-30, PR #145** — accepted on Rick's own account (mylist 0.53→0.05, arrivals 0.81→0.09, catalog 0.02 control) and re-verified against the served prod bytes. **Still open:** `subscriptions.html` 0.80→0.53 (a second cause — `#reserved-suggestions` revealed above the list), plus `admin.html` and `analytics.html`, all scoped as separate work. Old note: measurement INVALIDATED 2026-08-30 — the My List numbers describe a brand-new user's empty-list discovery grid (`first-issues` present, `list-table` absent in the Lighthouse JSON), not a customer's pull list. A fix was built, measured 620px→0.347 / viewport→0.578 (reserving *more* scored *worse*), found to also break the empty-state branch, and **reverted** (`979eb7d`; files byte-identical to pre-change). Same class as the 2026-08-24 wrong-page measurement, one step further in — authenticated, but not a *representative* user. `arrivals.html`'s 0.966 is likely closer to real (the store grid renders regardless of reservations) but unconfirmed. **Open question is now “is there a problem on a real customer's page at all”, not “how do we fix it”.** Two mechanical facts kept: Lighthouse runs a cold profile so any per-viewer memory is unmeasurable by it, and an unthrottled Playwright load reads CLS 0.000 — measure under throttling. Old text: it is real on both — `arrivals.html` desktop CLS **0.966** (score 75) and `mylist.html` **0.613** (score 78), against authenticated staging.** For scale, the defect this finding fixed on `catalog.html` was 0.636, so **arrivals is worse than the original**. Mobile is fine on both. **Not fixed — new work item, Rick's call.** Read each page's shift culprits before assuming catalog's fix transfers |
| F115 | **Medium, fully RESOLVED, both environments, 2026-08-28.** A never-arrived title used to auto-fulfil on schedule, so My List told the customer "✓ Order placed" for a book that never came — now `arrival_outcome` persists what actually happened. Staging: S1/S5/S6 ran for real, V1/V4/V5 all green, 32/30 backfilled. Production: real Sept import ran (`arrived=212, unknown=6, not_arrived=0`), then **S6 backfill closed 2026-08-28** — 859 orphans re-measured, narrowed to 26 genuinely-unproven rows (771 shipment-evidenced + 51 ledgered correctly left NULL), written and independently re-verified (859→833, `not_arrived` still 0) | Owner: `docs/f115-arrival-truth-persistence.md` (STATUS: COMPLETE). **Not open work.** One residual, not a defect: writing `'unknown'` surfaced all 23 backfilled titles in `admin.html`'s Never Arrived panel — real triage, staff-only, expected. See § 13 |
| F135 | **Medium** — the pull-feed publish is welded to shipment import and fires unconditionally, so an **ad-hoc** shipment import republishes a *past* newsletter week, purges the current week's thumbnails, and the next Brevo cron mails the stale issue — the measured 2026-08-11 incident, reproduced deliberately | **✅ RESOLVED 2026-10-21 (S5 read from the logs): Mon 10-19 preflight green (133 rows); no `mrcyberrick` commit after the Fri 10-16 import; Tue 10-20 send run `39516136199` (`schedule`, both jobs green) made ONE bot commit `17eaf1f2` for 10-19..25, `55/55 served`, `Campaign 38 confirmed SENT`. Plan § 11.7. Rick-only hygiene DONE 2026-10-21: the `GITHUB_TOKEN_PULL_FEED` line is gone from the scripts `.env` (checked: 0 matches); all three fine-grained PATs (`pulllist-pull-feed`, `Weekly-Feed-Consolidation` (already expired), `weekly-pull-feed-script`) deleted on GitHub and Brevo draft campaign 34 deleted (Rick's report; before deleting, the `weekly-pull-feed` repo was checked to hold no PAT secret and no `.env` under `BookStop` held a GitHub token).** *(Before the close:)* **STATUS 2026-10-13 (later the same day): S0-S3 DONE; S4's CODE DONE (scripts repo `fc044f9`: the import publishes nothing and the scripts-repo builder is deleted; the two-copies warning below is now moot); S5 OPEN until the Tue 10-20 cron is read.** The cutover is observed working (first unattended cron, Tue 10-06: run `37551468895`, green end to end, 72 titles, commit `cd1412bb`, 32/32 served, Brevo campaign 35 confirmed SENT to list 7). The old import-time path was still live on 2026-10-10 (`faf6feaf`, 119 titles, published by `import.js` with Rick's PAT) and was removed from the scripts repo later the same day as S4. **Remaining = read one Tuesday without it (S5, the Tue 10-20 cron); F135 closes at S5.** Plan for that and for making the newsletter multi-tenant: `docs/weekly-newsletter-architecture.md` (W1 = S4 + a Monday preflight). **The builder now exists only at `weekly-pull-feed/scripts/build-pull-feed.js`; edit it there.** *(This row read "Direction settled ... Interim, no code" and then "first unattended run not yet observed" until 2026-10-13; the record of the cutover sat on a local-only branch and never reached `staging`.)* Owner: `docs/f135-decouple-feed-publish.md` — **RE-ACTIVATED 2026-09-30; S0 DONE 2026-10-01 (V0 green); CUTOVER LANDED 2026-10-01 (Rick's call, plan § 11): the RPC `get_pull_feed_week` is APPLIED on both environments (`docs/sql/2026-10-01-f135-pull-feed-week-rpc.sql`) and the build-then-send workflow is LIVE on `weekly-pull-feed` `main` (`ca8a7ed9`), rehearsed (3 guards observed red, 1 full green chain) and run once on `main` (R1: a `GITHUB_TOKEN` push starts the Pages build). The newsletter no longer depends on `import.js`. ~~**Tue 2026-10-06 21:00Z is the first unattended cron run and the one thing not yet observed**~~ *(observed: green, see STATUS above)*; S4 (remove the import-time publish, from BOTH `import.js` and `import-staging.js`) and S5 follow it.** Tue 09-29 send run #30 **failed closed** on its stale guard (`age 12.0 days`): no feed published since 09-18. **S0 classified it (a): the shipment import RAN (71 rows, 09-27) and the publish did not** — token line absent from `.env` is the inferred cause, unconfirmed. Plan: build moves into the `weekly-pull-feed` send workflow (DB-resolved week via a narrow anon RPC — **D2 = A decided**), Monday preflight alert (Rick's call whether it stays, plan § 10.4 item 7), dispatch recovery; delete `resolveFeedWeek()` from **both** `import.js` and `import-staging.js`. ~~**Interim:** comment out `GITHUB_TOKEN_PULL_FEED` for an **ad-hoc** shipment import~~ **(RETIRED 2026-10-13 with S4: the import no longer reads that variable or publishes anything, so an ad-hoc import cannot republish a past week and there is nothing to comment out or restore).** ~~⏰ **The PAT expires 2026-10-07 15:43 UTC — renew it before the 10-14 week's import, or the same silent no-publish recurs.**~~ *(superseded: a publish with a token succeeded on 2026-10-10, so a valid token exists; the Tuesday build does not depend on it. S4 retires it, and Rick deletes the `.env` line and revokes the PAT.)* **Recovery 2026-10-01 (Rick's call): publish only, no send** (`weekly-pull-feed` `d7263702`). ~~⚠️ **Its 2026-10-01 stamp lets the Tue 10-06 21:00Z send pass the stale guard — confirm the 10-07 week's feed is published before then, or disable the workflow (plan § 10.6)**~~ *(closed: the workflow builds its own feed and `check-stamp.js` refuses an email not stamped today)* |
| F131 | **Medium scaling / High continuity** — catalog import is a single-operator dependency: no self-service path exists (service-role key makes the script undistributable), and **every tenant's catalog is sourced from one person's Lunar/PRH portal access**, so losing that access stales every tenant at once. Not a defect — a structural SPOF no test can surface | open. **2026-12-13: the first slice is LIVE ON PRODUCTION (S3, S4 and the S5 cutover; PR #208, merge `30e81c9`); the first real upload, V11, is still ahead; `docs/import-sop.md` Run B is rewritten around it.** *(Earlier:)* **2026-12-01: the first slice is IN PROGRESS: S1 (the preview-only `import-shipment` function) and S2 (the read-only Import shipment dialog on `arrivals.html`) are PROMOTED TO PRODUCTION (PR #194; the function was deployed there 2026-12-01 and the two-Friday soak is running), S3 to S5 not started: `docs/self-service-shipment-upload.md`** (shipment upload on `arrivals.html`, Edge Function `import-shipment`, read-only first, two-Friday production soak before the write path; the weekly catalog load stays, plan D4). *(This cell read "the first slice is PLANNED, NOT STARTED" until S1 ran, and "open, no plan doc" before that.)* **2026-10-14: first slice named, a self-service weekly SHIPMENT upload** (roughly 60-120 rows, so the volume question does not apply); the multi-shop newsletter waits on it (`docs/weekly-newsletter-architecture.md` § 4 D9), and Rick is moving toward self-service import later. Blocks nothing today; becomes load-bearing the moment the Founding Partner cohort onboards. **Interim, no code:** document the runbook for a second operator + make `.env`/portal access recoverable. Fix shape = authed upload → EF → tenant-scoped write (volume, not architecture, is the open question) |
| F130 | **✅ BACKLOG CLEARED ON STAGING 2026-12-04 (P9): 827 orphaned test users deleted, staging 1,006 to 179 auth users, re-read 0 left; 153 intended `pw-pending` users kept. Specs 10/11 fixed in the local suite (`makeUser`), F170's fixtures fixed; `pw-iso`'s cause still unknown, so watch for a new build-up. Record: § 13 F130.** **2026-12-08 (PW-ISO): `pw-iso` diagnosed and its live leak path closed in the local suite: the 207 were historical (no growth 08-30 to 12-03), and a dropped connection inside spec 07's cleanup (seen 2026-10-16) can no longer strand a user (`deleteUser` retries; spec 07's `afterAll` attempts every step). Probe with a red control; spec 07 6/6; 0 `pw-iso` left.** *(The rest of this cell is the earlier record.)* **Low, but the number was wrong — re-measured 2026-08-30 as 893, not 197**, with explicit pagination (the 197 was taken by an unrecorded method; GoTrue's admin list defaults to a small page size, the same unpaginated-read class as F82/F113/F139/F140 — five times now). **Classification done**, which is what the finding asked for: 5 prefixes hold 737/893, and `10-post-reserve-prompt` + `11-reserved-suggestions` each call `createUser` 9× against `deleteUser` 2× — users made *inside* tests are never torn down (383 orphans, the fix target). `pw-iso` (207) is balanced 2×/2× and is a **different, undiagnosed** cause. `pw-pending` (70) must NOT be bulk-deleted — those survivors are intended (F64 item 5 Option A). Read-only pass; nothing deleted. Old text follows: 197 orphaned GoTrue **auth users** in staging from Playwright fixtures. **Measured 2026-08-24: the auth DELETE works (6/6 deleted, 0 remained) — these are deletes never *attempted*, not failed ones**, and 7 of 11 same-day orphans are `pw-pending-*` where a surviving auth row is *intended* (F64 item 5 Option A). Test-infra only, no live app impact | deferred — dedicated test-infra session. **The bulk-delete-after-date-bucketing plan is invalid as stated**: bucketing cannot tell an intended decline survivor from a teardown miss. Classify by originating spec/prefix first, fix the teardowns that skip the auth call, then delete only what remains. See § 13 F130 |
| F133 | **Low — variant (a) RESOLVED 2026-08-30; variant (b) re-dispositioned, its diagnosis does not match the code.** (a) fixed by `ensureDeadlineCovers()`/`restoreDeadline()` in the Playwright fixtures — the describe block that depends on the At-risk classification now **owns** `order_deadline` instead of hoping the ambient value cooperates. Reproduced **deterministically** first (forced past deadline → `06:148 toContainText(atRiskTitle)` fails), then negative-control tested (guard removed → 1 failed; restored → 9 passed). (b) **does not reproduce**: spec 21 passes targeted 6/6, its assertions all target unique stamped titles, and the panel has no row cap — so “assumes the panel holds only its fixture” is not what they do. **Its claim that targeted runs are untrustworthy is not currently demonstrable.** Needs a real captured failure before anyone “fixes” it. Original entry retained — the date-dependence was real | Owner: § 13 F133. Old text follows: date-dependent specs flip red with zero code involved, via the live `order_deadline` (2026-08-21). **Two variants, not one:** (a) a fixture FOC crossing *past* the deadline (2026-08-20, three specs); (b) **the deadline having LAPSED** re-admits *real* catalog rows into `#backorder-risk-panel`, breaking any spec that assumes the panel holds only its fixture — **recurred 2026-08-24 in a fourth spec** (`21-arrival-resolution:136`) — **but only in a TARGETED run; it passes in the full suite**, because spec 15 runs first and leaves the state it needs. Test-infra only | deferred — no plan doc. **The entry's prediction that a lapse would end this was wrong — a lapse started variant (b).** Also exposes an **undeclared spec-order dependency**: spec 21 is green by ordering luck, so **targeted runs of these specs are not trustworthy**. Fix: deadline-aware helper closes (a) only; (b) needs panel assertions scoped to the seeded row. See § 13 F133 |
| F72 | `register-customer` email template stays founding-branded post-un-pin | **✅ RESOLVED on BOTH environments 2026-11-07: S3 promoted (PR #183) and a real production `comicstore` sign-up delivered pending, reset and approval emails as The Comic Store (plan § 11). Not live-tested: invite / notify / send-my-list, the paid branch.** design together with F99 — needs a scoping interview *(2026-09-29: S0 tier mechanism, S1a web gating and S3 print gating are PROMOTED to production, PR #159. S2a's SOURCE is promoted but `register-customer` is NOT deployed on production; the other five mail functions remain founding-branded.)* **2026-10-06 (session G-B): S2a IS NOW DEPLOYED TO PRODUCTION (`register-customer` v34) and verified live with a real free-tier signup on `comicstore` (email from `The Comic Store`, no phone or address, no Ray & Judy's identity). Still open: the five other mail functions (session G-F), the paid branch's live test, and the client signup gate (`index.html:573`, founding hostname only).** **2026-11-04: G-F execution plan written, NOT STARTED: `docs/f72-g-f-mail-and-signup-gate.md` (three sessions: five functions on staging, production deploy, then the gate). Decisions Q12-Q16 ANSWERED (Rick: "defaults"). **S1 DEPLOYED TO STAGING 2026-11-04 (`6bda474`), V5 green; S2 DEPLOYED TO PRODUCTION 2026-11-05 (PR #182), deployed == main, `verify_jwt` preserved. Still open: S3, the signup gate (waits on D1). A real production reset email was read 2026-11-05 and is correct.** |
| F99 | transactional (MailerSend/GoDaddy) and marketing (Brevo/Cloudflare) mail split across two sender domains | **Plan doc: `docs/f99-sender-domain-consolidation.md`. S0 ANSWERED 2026-08-31** — MailerSend signs a subdomain `From` under its one verified parent domain, so `pulllist.app` verified once covers every `<slug>.pulllist.app`; F99's per-tenant-subdomain direction is viable on the free tier. **S1 DONE on staging 2026-08-31 (`eff9793`)** — the six sender-email `from:` literals are now `MAIL_FROM_EMAIL`/`MAIL_FROM_NAME` secrets with a `??` fallback to today's values (zero behavior change); staging's secrets set to those same values and proven via two live `reset-password` sends, `From` byte-identical both times. **Surfaced during S1, code left as-is, doc corrected:** `approve-customer` and `send-my-list` actually run `verify_jwt` **ON** on staging — CLAUDE.md § Supabase platform facts claimed universal JWT-off and was wrong; the deploy preserved the live setting rather than matching the doc (S1's job is no behavior change), and the platform-facts line itself was corrected the same session (2026-08-31) to state the real, non-universal pattern. **S2 (DNS) DONE 2026-09-01** — DKIM + Return-Path CNAMEs published in Cloudflare and externally verified; SPF merged at cutover time with the real MailerSend value (`include:_spf.mailersend.net`, generic — not the per-domain hash originally expected), confirmed 2 DNS lookups, well under the 10-lookup ceiling. **S3 (cutover) ATTEMPTED 2026-09-01, ROLLED BACK — full production cutover run for real** (Maintenance Mode ON, domain swapped, fully verified in MailerSend's dashboard) but blocked by two MailerSend platform behaviors neither the plan nor MailerSend's own docs anticipated: API tokens are domain-scoped (fixed, generated a new one) and `#MS42207` rejected every send — for the bare verified domain as well as the subdomain — **cause UNRESOLVED**. Ruled out with reasons: Sender Identities (agency feature, not required for your own verified domain) and any subdomain/free-tier restriction (S0's probe already sent from a subdomain on this same free account). Top live hypothesis: **token↔domain binding, never checked**. Rolled back cleanly, verified via real delivered headers — production unchanged, back to `noreply@mrcyberrick.us`. **Total real outage: ~50–55 min.** No finding ID consumed — external platform behavior, not a defect in our code/DNS/plan. ~~**Next attempt should buy one month of paid tier first (§ 8 Q7)**~~ — **SUPERSEDED 2026-09-02.** **S3-B: Brevo transactional EVALUATED and REJECTED 2026-09-02 (§ 9)** — three live sends, zero downtime, production untouched. Transactional is active and domain auth covers arbitrary addresses with **strict DKIM alignment**, but Brevo rewrites **every link, password-reset links included**, through its own `sendibt2.com` click redirector and declines to disable it (one root cause: it does not separate transactional from marketing on the API, so it also injects a one-click `List-Unsubscribe` and a tracking pixel). `reset-password`'s `hashed_token` design still holds — a trust/credential-handling problem, not a functional break, still disqualifying. **A second free MailerSend account is CLOSED — an explicit ToS violation** (§ 11.1/11.2; the exposure is the *existing* account). **Key reframe: a swap to a DIFFERENT provider needs no paid tier at all** — the single-domain-slot constraint exists only within one provider. **DIRECTION SET (Rick, 2026-09-02): Resend** — a direction, not a commitment; nothing probed live, no code changed (§ 10). **Repriced:** Hobby ($7) is still ONE domain; Starter ($35) is the real parallel-run price. **Next step is the probe, not code** — **discovery session PLANNED 2026-09-02, not started: `docs/f99-resend-discovery.md`.** Kill criteria (K1–K6) stated up front; sequenced so Resend's sandbox sender tests the disqualifiers — link rewriting, unsubscribe injection, tracking pixel — **before any DNS is published**, so Phase 1 can disqualify it in ~10 min with nothing to roll back. Production untouched at every step; **Maintenance Mode is NOT needed** (S3 needed it because the cutover removed the working sender; this adds a second, unused provider alongside). **S4 not started.** Read `docs/f99-sender-domain-consolidation.md` § 4 S3, § 9 and § 10 before retrying. Design together with F72. **✅ RESEND DISCOVERY COMPLETE — GREEN, 2026-09-02, same day.** `docs/f99-resend-discovery.md` ran both phases against a real account: `pulllist.app` verified, K1–K6 all clear on our own domain (an early sandbox K1/K3 trip traced to `resend.dev`'s own pre-configured tracking subdomain, confirmed clean on ours before concluding anything), alignment **stronger than Brevo** (DKIM exact-match + SPF aligned, not DKIM-only), apex SPF confirmed untouched throughout. **D7 (parent-covers-subdomain) came back negative** — opposite of MailerSend's S0 — forcing the addressing decision immediately: **flat `noreply@pulllist.app` DECIDED** (not per-tenant subdomains), per "prioritize the free tier." **Provider selection is now DECIDED, not a direction** — see `docs/f99-sender-domain-consolidation.md` § 10. **Migration plan written, not started: `docs/f99-resend-migration.md`** — six Edge Functions, mechanical `from`/`to` shape diff measured from live code. F148 measured (D8): not dissolved (~100/day unchanged), monthly ceiling improves 500→3,000; paid-tier pay-as-you-go overage ($0.90/1,000) confirmed real but Free-tier-inapplicable. No finding ID consumed. **✅ MIGRATION M1–M5 COMPLETE ON STAGING, GREEN, 2026-09-02, same day.** `docs/f99-resend-migration.md` executed end to end: `RESEND_API_KEY` set (fresh key), all six functions cut to Resend's exact request shape, `verify_jwt` preserved per function, `MAIL_FROM_EMAIL` flipped to `noreply@pulllist.app` on staging (landed with M1, before the code deploy). Two real sends (`reset-password`, `invite-customer`) confirmed clean from delivered headers at two different receiving MTAs — `dkim=pass d=pulllist.app` exact match, `spf=pass` aligned, `dmarc=pass`, no rewritten links, no tracking pixel. `register-customer`'s live check is an accepted residual (Turnstile-gated, no real tenant-hostname URL exists on staging). Magic-link auth confirmed fully covered by this migration (no separate Supabase-native mail path exists in the app). Full suite green: 279 unit + 143 Playwright. **✅ MIGRATION PROMOTED TO PRODUCTION, GREEN, 2026-09-02, same day, Rick's explicit request.** PR #148 (merge `4a4a475`) — conflicted on all six functions because production had never received S1 (every prior promotion restored them to hardcoded literals, matching `config.js`'s preservation pattern), resolved by taking staging's tested code wholesale, verified byte-identical by hash; F125 checks green. Secrets set (Rick reused staging's `RESEND_API_KEY` rather than a fresh one), `verify_jwt` preserved and reconfirmed. Real production send: authentication fully clean (`dkim=pass d=pulllist.app` + `amazonses.com`, `spf=pass` aligned, `dmarc=pass`, `compauth=pass reason=100`) but landed in spam — filed **F152** (cold-start Microsoft reputation, not a defect; mitigated by an existing spam-folder prompt; Rick's call: monitor, don't act). Write-smoke skipped (never touches the reserve path). **Both environments now serving from `noreply@pulllist.app` via Resend.** No finding ID consumed for the migration itself |
| F89 | paper→app conversion is unmeasurable — claim deletes the paper rows, nothing logs it | **RESOLVED ON BOTH ENVIRONMENTS 2026-11-14** (customer engagement S2, promoted PR #187, merge `cd10a2d`): `claim-paper-customer` logs `paper_claimed`, `invite-customer` logs `invite_sent`, both attributed to the admin; a new Analytics "Paper to App" card reads `converted_from_paper_at` (survives the 90-day purge) plus `signup_source` by entry point. Verified live on staging, 25/25 (`s2-verify.mjs`), full suite 169/0; on production, both functions redeployed with `verify_jwt` confirmed OFF and artifacts hash-equal to source, served bytes carry the card's markers on both hostnames. No real production customer's claim/invite yet observed through this code |
| F90 | `usage_events` 90-day purge forecloses adoption-trend analytics | deferred — future schema + import-script session |
| F126 | profile email-editing unreachable outside the Supabase console (needs an Edge Function, F25); paused-customer reservation handling undecided | deferred — Rick's call to schedule |
| F132 | **Medium** — a title restricted to a distributor allocation ratio (e.g. `1:10`) carries no signal at reservation time; customer only learns via the retrospective F117/F120 rejected badge. **Both distributors** — corrected same-day, Lunar carries the ratio in `variant_type` (562 rows, staging), not absent as first measured | Owner: `docs/order-restriction-alert-badge.md` (staging V1-V7 all GREEN 2026-08-21 — migration, real import, hover-stacking fix, mobile Learn More via the detail modal, 210/210 unit + 6/6 Playwright. **Gate V8 — DB half APPLIED to production 2026-08-21** (verified 0 non-null/11,726, Rick). **Client code half also LIVE on production — measured 2026-08-24 against the served bytes**, not inferred: `order_requirement` present in `app.js` (×3), `catalog.html` (×2) and `style.css` (×1), `restriction-badge` in `app.js`/`style.css`, the hover `z-index: 2` fix (×6) and the mobile "Learn more" disclosure all returned by `pulllist.app`. **F132 is fully RESOLVED, both halves, both environments.** This row read "still not promoted, in progress" for three days after it had shipped — found while scoping a promotion that would have carried the stale line onto `main`) |

Before proposing any work, read the active phase docs and confirm the proposed change is in
scope. **If something seems related but isn't on the IN scope list in the active sub-deploy plan,
stop and ask** rather than fixing it inline.

---

## 🚨 CRITICAL RULES — READ FIRST

### Staging Only
**All code changes, file generation, and deployment guidance target staging ONLY,**
except inside an explicitly-named Phase 4 cutover-window sub-deploy.
- Never suggest pushing directly to `origin main` outside a cutover sub-deploy
- Never open PRs to production unless the user explicitly requests a production
  promotion AND confirms staging tests have passed
- Every session assumes work starts on the `staging` branch
- Always remind the user to smoke test on staging before promoting to production

### Credential Safety
**`config.js` is tracked per-branch with different values on each branch.**
This is intentional: production `main` holds the prod anon key; `staging` holds
the staging anon key. The deployment workflow uses `git checkout main -- config.js`
during a staging→main merge to preserve the prod-branch values.

- The Supabase anon key is **public by design** and safe in committed client code.
  RLS is the security boundary, not key secrecy. Do not treat a committed anon
  key as a credential leak or propose `git rm --cached` on it.
- The agent never edits `config.js` and never proposes credential values.
- Service-role keys are different — they bypass RLS and **must** stay local-only,
  in the scripts folder, never in any repo.
- If a feature needs a new key in `config.js`, add it manually to both branches
  before any merge. The `git checkout` step preserves existing prod values; it
  does not propagate new keys.

### Document Integrity (the rule that prevents the most rediscovery)
**Planning artifacts (sub-deploy plans, runbooks, baseline docs) are committed
to the repo immediately on creation, before the next session begins.**
Uncommitted planning files in the working tree are a known drift source — they
get overwritten, reverted, or accidentally clobbered between sessions. Treat any
uncommitted planning doc as not-yet-real until it lands in git.

- Doc-only commits go to `staging` directly, never bundled into a feature branch
  for sub-deploy work
- Reference docs that describe live state (schema baselines, function inventories,
  finding statuses) include a "last verified against live: DATE" line. If that
  date is stale or absent, **re-audit against live before relying on the doc** —
  for production-touching work especially, the live database is authoritative,
  the doc is a snapshot
- Contradictions discovered in this file or any reference doc are surfaced as
  findings, not worked around silently

### File Drift Prevention
**Always work from actual current files, not from memory or earlier sessions.**
- In chat sessions: ask the user to upload any files that will be modified
- In agentic sessions: re-read files from disk at session start; `Select-String`
  or `view` the target range before any `str_replace`; halt if `old_str` does not
  match byte-exactly
- Never assume outputs from a previous session match what's currently in the repo
- After generating updated files, remind the user to copy them to the repo before
  committing — and to verify any live status cells haven't been advanced by a
  CLI session since the chat output was generated

### Definition of Done — Merge Gate
A sub-deploy is mergeable to `staging` **only when all of these are true**:
- Its plan's Completion Criteria checkboxes are all ticked
- Any soak period is fully elapsed (a 3-day soak means three calendar days, not
  "checks green so far at day 2")
- Verification gates (V1, V2, … V*N*) are all green
- Any canary tenant or test fixture is torn down (verify with a live SELECT
  returning zero rows — not "we ran the teardown SQL")
- The parent-plan status cell is updated to **Complete** with the date
- `CLAUDE.md` § Current Migration Phase active-sub-deploy pointer is advanced

**"Most of the work looks done" is not done.** Never merge a sub-deploy whose
plan still has unchecked completion boxes. Merges to `staging` use `--ff-only`
(clean linear history; no merge commits).

---

## 🚨 Environment Facts (stated once, never rediscovered)

### Shell
- **PowerShell is the primary shell; Claude Code also provides a separate Bash
  tool.** Use each tool with its own native syntax — never run PowerShell
  cmdlets through the Bash tool, and never invoke `powershell -Command` from
  Bash. Prefer PowerShell for Windows/git/deploy mechanics; Bash only for
  genuinely POSIX one-liners.
- In PowerShell use `Select-String` (not `grep`), `Measure-Object` (not `wc`),
  `Get-Content | Select-Object -Skip N -First M` (not `sed`)
- Quote paths containing parentheses: `cd "C:\Users\richa\OneDrive\Documents\(Work)\BookStop\..."`
- PowerShell does not support `&&` — run git commands on separate lines

### What's tracked vs local-only

| File / location | Tracked? | How edits happen | How edits verify |
|---|---|---|---|
| `app.js`, `*.html`, `style.css`, `config.js`, `docs/**`, `supabase/functions/**`, `CLAUDE.md`, `README.md` | Tracked per branch | `str_replace` + commit | `git diff` + smoke test |
| `import.js`, `import-staging.js` | **Private scripts repo** (`github.com/mrcyberrick/comic-preorder-scripts`; the `scripts/` folder is its working tree — since 2026-07-08) | `str_replace` + commit | `node --check` + `--no-write` dry run + `git diff` |
| `test-magic-link.ps1`, `test-this-week.ps1`, playwright suite, `.env`, canary scratch files, `phase-4-prod-tenant-uuid.txt`, `security-findings-local.md` | Local-only (allowlist `.gitignore` in the scripts repo enforces this) | Direct edit | Run-test |

The import scripts are credential-free as of 2026-07-08: service keys and
tenant UUIDs load from the scripts folder's gitignored `.env`
(`IMPORT_SERVICE_KEY[_PROD]`, `IMPORT_TENANT_ID[_PROD]`, `SUPABASE_URL[_PROD]`
— see `.env.example`), and each script hard-fails on a missing var or a URL
pointing at the wrong project. The `.env` and all scratch/schema/test files
remain local-only and must never be committed to any repo.

### Supabase platform facts
- **Anon key is public by design.** RLS is the security boundary. A committed
  anon key in `config.js` is not a finding.
- **Service-role key bypasses RLS.** Lives only in local scripts; never in
  client code or any committed file.
- **Edge Functions follow off-plus-in-body-auth — MOST of them.** JWT
  verification disabled at the platform level is the recommended pattern for a
  function that must also accept a non-user caller (a service-role key, e.g.
  `notify-customers` invoked by the import script) or no caller at all (a public
  endpoint like `register-customer`); in-body `Authorization` header
  verification (`/auth/v1/user` → profile lookup, or Turnstile/honeypot for the
  public case) is the actual gate there. JWT-off is not a misconfiguration.
  **This is not universal, corrected 2026-08-31 (F99 S1)** — the previous
  wording implied all Edge Functions are JWT-off; measured live against the
  staging dashboard, `approve-customer` and `send-my-list` actually run
  `verify_jwt = ON`. Both already forward the caller's own bearer token to
  `/auth/v1/user` themselves (in-body check, same as the off functions), so the
  platform-level check is additive, not their only gate — and a plausible
  reason they can afford it is that neither ever needs to accept a
  non-user-JWT caller the way `notify-customers` (service-role) or
  `register-customer` (anonymous) do. **That reasoning is inference, not
  independently confirmed** — no one has audited why these two specifically
  differ from `invite-customer` (also admin-only, but OFF). Read each
  function's live `verify_jwt` setting before assuming either state; do not
  deploy any of the six without explicitly preserving whatever the dashboard
  shows, per F93 discipline (`docs/f99-sender-domain-consolidation.md` § 4 S1).
- **Supabase SQL Editor runs as `postgres` superuser** — it bypasses RLS. To
  test RLS isolation, simulate an authenticated user with `SET LOCAL role
  authenticated` and `SET LOCAL "request.jwt.claims"` inside a transaction.

### Database project URLs
| Environment | URL | Project ref |
|---|---|---|
| Production | `https://plgegklqtdjxeglvyjte.supabase.co` | `plgegklqtdjxeglvyjte` |
| Staging | `https://puoaiyezsreowpwxzxhj.supabase.co` | `puoaiyezsreowpwxzxhj` |

**Founding tenant UUID (staging):** `72e29f67-39f7-42bc-a4d5-d6f992f9d790`
**Production founding tenant UUID:** generated during 4.2; lives in scratch file
`scripts/phase-4-prod-tenant-uuid.txt` (gitignored).

### SQL authoring rules (added 2026-07-15 after repeated schema-guess errors)
Before writing ANY SQL or PostgREST query, read `docs/technical-reference.md`
for every table touched — never write column names from memory. Traps that have
each cost a failed iteration: `catalog` uses `price_usd` (not `price`) and
requires `catalog_month`; the distributor enum is exact-case `Lunar` / `PRH`;
admin views match titles on `item_code` (`upc` is null for some titles); every
INSERT passes `tenant_id` explicitly. For multi-row seeds, dry-fit ONE row and
verify it before running the rest. (Local skill: `/sql-check`.)

---

## 🚨 Anti-Drift Rules for Agentic Sessions

These rules apply to any agentic session (Claude Code CLI, Claude in VS Code, etc.).

### One sub-deploy per session
A session targets exactly one sub-deploy from the active phase plan. Do not bundle
changes from multiple sub-deploys, even if they look related.

### Stop and ask, don't fix inline
If you discover a real bug out of scope for the active sub-deploy:
1. Stop work
2. Describe the bug
3. Ask whether to (a) fix it now as a separate commit, (b) file it for later, or (c) ignore it
4. Wait for explicit answer before proceeding

This applies even when the bug blocks your testing. The user decides scope expansion,
not the agent.

### Verify before escalating
Distinguish "I observe X" from "X is a problem requiring remediation."
- For platform-behavior or security claims, verify against the live system or
  official docs before proposing action
- For findings filed in `technical-reference.md` § 13, use the next-available
  finding ID — never guess or reuse. Check the highest existing ID first
- A surprising query result triggers re-verification, not immediate remediation

### Runbook construction standards
- `old_str`/`new_str` blocks must match the actual file content byte-exactly.
  Verify the target range via `view` or `Select-String` before applying
- Verification grep counts are derived by counting occurrences in the `new_str`
  literally, never estimated from memory
- Each finding fix is a separate commit with the finding ID(s) in the message
- A failed pre-check or verification is a halt-and-report, never an improvise

### Status update — end every session
Before the session closes, produce:
- What was changed (files + line ranges, or SQL run)
- What was verified (queries run, smoke tests passed)
- What is left for the next session
- Any out-of-scope discoveries that were filed rather than fixed
- New finding IDs assigned, if any

### Never assume previous-session state matches current state
At session start, re-read the relevant files from disk. Do not infer file contents
from earlier sessions, from this `CLAUDE.md`, or from any reference doc.

---

## Response Discipline (chat sessions)

These guide the planning-side agent (chat), not the CLI runbook execution.

- Lead with the decision or action. Rationale follows and is bounded. Full detail
  belongs in artifacts (plans, runbooks) and explicit requests, not every turn
- Edit documents in place with targeted changes. Never regenerate a full document
  to alter a few lines; surface changed sections plus a one-line summary of what
  changed
- Offer one recommended next step, not a menu of options, unless the user asks
  to choose
- Do not restate settled context or re-litigate settled decisions; point to where
  a decision was logged instead
- Only runbooks instruct the CLI. Chat content is for planning and exploration;
  chat speculation is never a directive. When uncertain, say so and give a
  verification step rather than a confident wrong direction

---

## Session Opening Protocol

At the start of every session:
1. Read this file in full
2. Read the active phase plan referenced in § Current Migration Phase
3. Read the active sub-deploy plan
4. State which sub-deploy is being executed and confirm with the user
5. List files that will be modified and read them from disk before proposing changes
6. Confirm staging target

If any step 2–5 cannot be completed (file missing, plan not yet written, ambiguous
scope), stop and ask before proceeding.

At the end of each session:
- Remind the user to copy output files to the repo
- Remind the user to push to staging and smoke test before promoting to production
- Note any production database changes needed
- Note any local script updates needed (`import.js`)
- Produce the status update described in Anti-Drift Rules

---

## Project Overview

**App:** PULLLIST — comic pre-order system for Ray & Judy's Book Stop
**Phone:** 973-586-9182
**Location:** Rockaway, NJ
**Production URL:** https://pulllist.app/
**Staging URL:** https://staging.pulllist.pages.dev/
**Legacy prod URL:** https://mrcyberrick.us/comic-preorder/ — **kept warm, decision closed 2026-08-29 (Rick): "keep warm if there is no cost, otherwise close." Measured: it is free**, because `mrcyberrick/comic-preorder` is a **public** repo (GitHub Pages hosting and bandwidth cost nothing there), and `mrcyberrick.us` is a pre-existing registration independent of this. `mrcyberrick.github.io/comic-preorder/` **301**s here; here returns **200**. This closes the retirement question left open at 5.5 S6 (2026-07-15) and again in Phase 5's completion criteria.
> **⚠️ What is kept warm is NOT a frozen rollback snapshot — measured 2026-08-29, not assumed.** It **auto-deploys from `main`** and currently serves the 2026-08-24 Lighthouse-sweep build with the **production** `config.js` (prod Supabase ref `plgegklqtdjxeglvyjte`, prod founding-tenant UUID). And because `tenantSlugFromHostname()` finds no tenant slug in `mrcyberrick.us`, the pre-paint script sets `data-front-door="apex"` — so this URL renders the **platform marketing page**, not Ray & Judy's branded sign-in.
> **Why that is a caveat and not a defect:** the apex carries universal login, and the same script's `token_hash`/`access_token` handling still opens the sign-in panel, so **a magic link landing here works**. Nothing is broken and no customer is routed here — the print CTA points at `rjbookstop.pulllist.app`. What a rollback would cost is the *branded* first impression, not access. **No finding filed.** Treat this as a live auto-deploying mirror of production on the apex front door, not as a point-in-time rollback target — and if a genuine frozen rollback is ever wanted, that is different work.

---

## Repository Structure

```
comic-preorder/                    ← production repo (github.com/mrcyberrick/comic-preorder)
  index.html                       ← sign-in / landing
  catalog.html                     ← ┐
  mylist.html                      ← │ the SIX nav+footer pages that must
  arrivals.html                    ← │ stay in sync (see § Files That Must
  subscriptions.html               ← │ Stay in Sync)
  admin.html                       ← │
  analytics.html                   ← │ admin-gated nav link — but it DOES
                                   ← │ carry the shared nav+footer blocks
  settings.html                    ← │ admin-gated; added 2026-09-23 (S2),
                                   ← │ the SEVENTH member of the sync set
  account.html                     ← ┘ every signed-in user; added 2026-11-17
                                   ←   (top-picks S3), the EIGHTH member
  forgot-password.html             ← linked from the index.html sign-in footer
  app.js
  style.css
  config.js                        ← tracked per branch; never edited by agent
  CLAUDE.md                        ← this file
  README.md
  supabase/functions/              ← all 9 Edge Functions (8 post-4.1 Session 1; register-tenant added 5.4 S3)
  docs/
    technical-reference.md         ← canonical schema + findings index § 13
    pre-multitenancy-state.md      ← § 1, § 3, § 5 still valid; § 2/§ 4 superseded
    production-baseline-2026-05-28.md  ← live audit; supersedes stale snapshot
    phase-*.md                     ← phase parent plans + sub-deploy plans
```

**Git remotes:**
- `origin` → production repo (`github.com/mrcyberrick/comic-preorder`)
- ~~`staging` → staging repo (`github.com/mrcyberrick/comic-preorder-staging`)~~ **RETIRED 2026-10-15** (Rick): GitHub Pages unpublished (old URL `mrcyberrick.us/comic-preorder-staging/` measured 404), the repo archived, and the `staging` remote removed from this clone (`origin` is the only remote). The links were never shared. Undo = unarchive + re-enable Pages. *(Was: "no longer a deploy target as of 5.1; kept warm as rollback ... revisit retirement in a future session" (Rick, 2026-07-15).)*

### ⚠️ `main` is NOT simply "staging + prod config.js" (F125)

**`supabase/migrations/` exists only on `main` and has never existed on `staging`.**
Two files, both committed directly to `main` during the Phase 4 cutover window
(which § Staging Only expressly permits for a named cutover sub-deploy):

| File | Commit | Sub-deploy |
|---|---|---|
| `20260531030927_phase_4_3_prod_constraints.sql` | `9111412` | Phase 4.3 |
| `20260531150558_phase_4_4_prod_rls_functions.sql` | `3ecb6b0` | Phase 4.4 |

Nothing else differs structurally — verified 2026-08-10, these are the only two
paths present on `main` and absent from `staging`.

**Why this matters when designing a promotion flow.** The documented
`git merge staging --no-ff` flow is immune: staging never held these paths, so
there is no deletion in its history to replay, and both files have survived
every promotion to date. But **any promotion that rebuilds `main`'s tree *from*
`staging` rather than merging into it** — a squash promotion, a rebase-based
flow, `git checkout staging -- .`, or a `git reset --hard staging` used to
tidy a messy `main` — would silently delete the only in-repo copies of that
production DDL. The knowledge survives in `docs/phase-4.3-*.md` / `4.4-*.md`
(on both branches) and the DDL is live in production, so a loss is
repo-history only. That is why this is a documented trap, not a defect.

**Do not "fix" this by deleting them from `main`**, and **do not copy them onto
`staging`** — that would put prod-cutover DDL on a branch that must never run
it. Every migration since has gone to `docs/sql/` instead, which is the correct
convention and is already followed; these two are pre-convention residue.
(`docs/sql/` tracks forward normally — staging runs ahead of main between
promotions, which is expected and is not this asymmetry.)

**A fifth trigger, hit for real on 2026-08-24 and caught one step before the
merge button: a promotion branch accidentally cut from `staging` instead of
`main`.** The listed triggers above are all deliberate acts (squash, rebase,
`checkout staging -- .`, `reset --hard`). This one is an accident, which makes
it more dangerous. A cherry-pick promotion was branched with
`git checkout -b <branch>` from *ambient HEAD* while a second person was
committing in the same working tree; HEAD had moved to `staging` in between, so
the branch inherited staging's tree. The resulting PR would have **deleted both
`supabase/migrations/` files AND overwritten `config.js` with the staging anon
key**, pointing production at the staging Supabase project. PR closed unmerged,
branch deleted, `main` never touched.

**Why the usual checks did not catch it.** Per-file checks all *passed* —
`ls supabase/migrations/` showed two files, `grep` found no barcode markers,
`config.js` was not in `git status`. They were reading a working tree that was
correct at that instant, on a branch that was not. **The check that caught it
was `git diff --stat origin/main <branch>`** — scope of the whole diff against
the *remote* base, not spot-checks against local state.

**So, for any promotion branch:** create it from an explicit ref
(`git checkout -B <branch> origin/main`), never from ambient HEAD, and assert
the full diff before pushing — exactly one expected scope, `supabase/migrations/`
still at 2 files, and `config.js` still carrying the prod project ref
`plgegklqtdjxeglvyjte`. Assume HEAD can move under you: this repo has more than
one actor in it.

**Local scripts folder** (working tree of the **private scripts repo**
`github.com/mrcyberrick/comic-preorder-scripts` since 2026-07-08 — only the
import scripts, credential-free tests, and repo metadata are tracked; `.env`,
scratch state, and the Playwright suite stay local-only via the allowlist
`.gitignore`):
```
C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\scripts\
  import.js                       ← production import script (tracked)
  import-staging.js               ← staging import script (tracked)
  test/                           ← credential-free unit suite (tracked; run: npm test)
  test-magic-link.ps1
  test-this-week.ps1
  phase-4-prod-tenant-uuid.txt    ← generated at 4.2 pre-flight
  phase-4.1-canary-uuids.txt      ← canary tenant identifiers (Session 2)
  phase-4.1-canary-teardown.sql   ← FK-ordered teardown for Session 3
  .env                            ← script credentials
  package.json
  playwright/                     ← local smoke suite
```

**Catalog CSV files:**
```
C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\
  Lunar_Product_Data_MMYY.csv
  YYYY_MM_PRH_metadata_full_active.csv
  normalized_catalog.json
```

---

## Tech Stack

- **Frontend:** Vanilla HTML/CSS/JS — no build step, no npm for the web app
- **Backend:** Supabase (PostgreSQL + Auth + Edge Functions + RLS)
- **Hosting:** Cloudflare Pages (static files only; migrated from GitHub Pages in 5.1)
- **Email:** Resend, both environments (F99 migration M1–M7, 2026-09-02 — see § Current Migration
  Phase), via Supabase Edge Functions. MailerSend and MailerLite are fully retired (2026-10-15):
  the dormant MailerSend key and the dead MailerLite webhook secret are unset on both projects, the
  MailerLite and MailerSend DNS is gone from `mrcyberrick.us`, the MailerSend domain is removed, and
  the MailerLite account is deleted. The weekly
  newsletter sends through Brevo (`mrcyberrick/weekly-pull-feed`)
- **Import:** Node.js script run locally each month

Cloudflare Pages serves static files only — no SSR. All dynamic behavior is client-side
JS calling Supabase directly.

---

## Standard Deployment Workflow

Local skills `/deploy-staging` and `/promote-prod` encode this section's gates
step-by-step (plus `/preflight` for session-start checks) — prefer invoking
them over re-typing the flow.

```powershell
# Start a new feature
git checkout staging
git pull origin staging
git checkout -b feature/<description>

# Make changes, then commit
git add <files>
git commit -m "<type>: <description>"

# Merge to staging (fast-forward only — clean linear history)
git checkout staging
git pull origin staging
git merge --ff-only feature/<description>

# Optional pre-push baseline — see "Smoke-test ordering" below for why full
# Playwright here does NOT test your change. -SkipPlaywright (added 2026-08-29)
# runs just stage [1/2] (npm test, against local files, ~3s) and skips the
# ~16min Playwright stage, which would only exercise the OLD deployed build.
cd C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\scripts\playwright
.\run-smoke.ps1 -SkipPlaywright

git push origin staging
# CF Pages auto-deploys the staging preview at https://staging.pulllist.pages.dev/
# (Do NOT run: git push staging staging:main — retired as of 5.1)

# Wait for the build, then CONFIRM the new bytes are actually served before
# trusting any test result (~30-60s; note -L, without it the redirect yields
# an empty body that looks like a stale build):
#   curl.exe -s -L "https://staging.pulllist.pages.dev/style.css"
# and match a marker string your change introduced.
#
# CHECK THE PLAIN URL, NOT A CACHE-BUSTED ONE (corrected 2026-08-07). This
# line previously appended "?cb=$(Get-Random)". A query string is a DIFFERENT
# Cloudflare cache key, so it can fetch the new build while the plain URL a
# browser (and Playwright) actually requests is still serving the old one —
# a green "new bytes served" check followed by a test failing against stale
# bytes. That happened on 2026-08-06: a spec asserting a brand-new CSS class
# failed with 0 elements, looked like a code defect, and was neither. Verify
# what the browser will get. Cache-busting is for forcing a fresh read when
# you WANT to bypass the edge, which is the opposite of this check's purpose.

# THEN run the authoritative smoke pass — this one exercises your change:
.\run-smoke.ps1
# Stop and fix (or revert the push) if anything fails.

# Test at: https://staging.pulllist.pages.dev/
# When staging tests pass, promote to production:
git checkout main
git pull origin main
git merge staging --no-commit --no-ff
git checkout main -- config.js   # preserve prod credentials (config.js is tracked per-branch)
# Assert critical app files actually changed (catches merge-base regression — see F59):
foreach ($f in @('app.js', 'mylist.html', 'arrivals.html', 'admin.html')) {
    $diff = git diff "main:$f" "staging:$f" 2>$null
    if ($diff) { Write-Host "ok: $f differs from main (will update)" }
    else { Write-Host "WARN: $f identical to main — verify this is expected, NOT a merge-base regression" }
}
git commit -m "<type>: <description>"
git checkout -b feat/<description>-prod
git push origin feat/<description>-prod
# Open PR: feat/<description>-prod → main
# Verify config.js is NOT in the diff before merging
# CF Pages auto-deploys production from main at https://pulllist.app/
# Post-deploy write-smoke: reserve one item through the live app as a test user, confirm
# the row lands in prod preorders with correct tenant_id, then cancel it.
```

### Smoke-test ordering (corrected 2026-07-28)

**`run-smoke.ps1`'s two stages test different things, and only one of them can
see unpushed work:**

- **[1/2] `npm test`** — the scripts repo's import-script unit suite, run against
  **local files**. Genuinely pre-push, and the stage that matters when the change
  is to `import.js` / `import-staging.js`.
- **[2/2] Playwright** — `baseURL` is `https://staging.pulllist.pages.dev/`
  (`playwright.config.ts`), i.e. the **deployed** site. It loads the web app over
  HTTP and **cannot see the working tree at all.**

So for any change to `app.js` / `*.html` / `style.css`, a pre-push run exercises
the **previous** build. This section previously read "Run smoke tests before
deploying / Stop if anything fails — do not push", which cannot work as written
for app changes: a green pre-push result says nothing about the code being pushed.

Push first, confirm the new bytes are served, then run the suite. Keep the
pre-push run if you want a baseline — knowing staging was already green makes a
post-push failure attributable — but it is a baseline, not a gate. Use
`run-smoke.ps1 -SkipPlaywright` for it (added 2026-08-29): stage [2/2] there
would only exercise the old deployed build anyway, so running it pre-push cost
~16 minutes for zero evidentiary value. `-SkipPlaywright` keeps stage [1/2]'s
real signal (~3s) and drops the part that couldn't tell you anything yet.

**This is the second time this was found.** `docs/subscription-promotion.md`
§ "Deploy sequencing note (2026-07-17)" records the same discovery and Rick
confirming the same resolution — push to staging first, then run the suite as
the real gate. That note stayed in a feature plan doc and CLAUDE.md was never
corrected, so the stale ordering survived here and in `/deploy-staging` and cost
the rediscovery on 2026-07-27. The 2026-07-17 framing was also narrower than the
truth: it read as applying to *genuinely new UI* whose specs did not exist yet.
It applies to **every** web-app change, because the suite always loads the
deployed build over HTTP — new specs or old.

**Green is not the same as verified.** The suite only covers what has specs.
The catalog **info-card** reserve path had **no coverage at all**, which is how
four defects shipped there unnoticed in July 2026 — closed by spec 14
(2026-08-02, see F103). The **order-export / order-ledger** path shipped to
production the same way on 2026-08-03 and was closed by spec 15 the same day.
Both are cautionary: in each case the gap was noticed only *after* the code was
live, and in both cases the fix was cheap once someone looked. Check whether
your change is actually covered before treating a pass as verification; if it
isn't, a real-browser check is the only evidence you have — and adding the spec
is usually an hour, not a project.

---

## Database Schema

The full current schema lives in `docs/technical-reference.md` — canonical source
of truth. Read it before making any schema-related claim.

**Do not infer schema details from this file or from earlier sessions.** The
schema changed materially in Phase 1 (multi-tenancy) and continues to evolve.

Quick orientation only:
- Multi-tenant via `tenants` table; every tenant-scoped table has `tenant_id`
  (staging post-Phase-1; production after 4.2 lands)
- RLS enforces tenant isolation via `current_tenant_id()` + `current_user_is_admin()`
- Import script uses service-role key (bypasses RLS); web app uses anon key
- Founding tenant UUIDs documented in § Environment Facts above

**Post-Phase-3.3 (staging):** `tenant_id` column defaults removed. Every INSERT
must pass `tenant_id` explicitly. The only exception is the defensive try/catch
in `UsageEvents._log()` which falls back to `FOUNDING_TENANT.id` if
`TenantContext.current()` is called before `resolve()` completes.

---

## app.js Structure

Source of truth: read `app.js` directly. Major API objects on `window`:
`Auth`, `Catalog`, `Preorders`, `Subscriptions`, `Settings`, `AdminContext`,
`NavBubble`, `TenantContext`, `Maintenance`. Read the file before making claims
about specific method signatures — this file deliberately does not duplicate
the API surface to avoid drift.

**Post-Phase-3.1:** `TenantContext` resolves the active tenant on page load.
`initNav()` calls `TenantContext.resolve()` before any other init.

**Post-Phase-3.2:** All `app.js` writes pass `tenant_id` explicitly using
`TenantContext.current().id`.

**Maintenance mode:** `Settings.isMaintenanceMode()` reads `app_settings.maintenance_mode`
on every authenticated page load. When true, `checkMaintenanceMode()` replaces
`document.body` with a holding-page banner and throws to halt page init for
non-admins. Write-blocking by construction. Admins always get through.

---

## Key Business Logic

### Catalog Month Scoping
- **My List table:** current catalog month reservations only
- **Upcoming Arrivals section:** all future reservations across all months
- **Admin dashboard:** stats + tabs scoped to current catalog month
- **This Week** (nav badge, arrivals page, admin bagging tab): Mon-Sun calendar
  week containing today's local date. Shared helper `DateUtils.weekRange()` in
  `app.js` is the single source of truth. Wednesday is not special; do not
  introduce Wednesday-anchored logic.

### Local Date Pattern
Always use local date parts (not `toISOString()`) to avoid UTC timezone shift.
Use `DateUtils.todayLocal()` for today's date and `DateUtils.weekRange()` for
the Mon-Sun window. Never reintroduce `toISOString()` for date comparisons or
date display — see F28 in `technical-reference.md` § 13.

### Past Item Auto-Hide
Items from previous months where `on_sale_date < today` are hidden from My List
(client-side filter in `mylist.html`).

### Series Subscriptions
- Subscribe button appears only on standard covers (`variant_type` null,
  `'Standard'`, or `'Primary Title'`)
- **Full admin write access during impersonation (F138, 2026-08-22, reverses
  F128/§ 4c's earlier disabled-button design).** On `subscriptions.html`,
  admins can subscribe and unsubscribe on the impersonated customer's behalf
  — reserved-suggestions list, series search, and the main subscriptions
  table all write through `AdminContext.resolveUserId(user.id)`, backed by a
  new `admins manage tenant subscriptions` RLS policy mirroring `preorders`'.
  **Fully RESOLVED, both environments, 2026-08-22** (staging V1–V4 green;
  production RLS migration same day + client code via PR #129 `f1364a785`).
  Re-verified 2026-08-24 against the served bytes: `pulllist.app`'s
  `subscriptions.html` calls `resolveUserId` ×6 and carries **zero**
  impersonation guards, and § 4.x records the `admins manage tenant
  subscriptions` policy as verified live on both environments.
  *(This line read "not yet promoted to production" until 2026-08-24 — the
  2026-08-23 correction fixed § Current Migration Phase and § 13 but missed
  this copy in § Key Business Logic. Same defect, third surface.)*
- Import script auto-reserves standard covers for subscribers each month
- `subscriptions.html` shows an always-on "Series you're already reading"
  one-click subscribe list built from the customer's own reservations; the
  hand-curated "Popular at Book Stop" section was removed 2026-07-19 and
  `app_settings.popular_series` is no longer read by the app

### Variant Type Handling
- Lunar standard: `variant_type = 'Standard'` or null
- PRH standard: `variant_type = 'Primary Title'` or null
- All others are variants — no subscribe button

---

## Monthly Import Script Behavior

The import script (`import.js` / `import-staging.js`) runs locally each month:

1. Reads Lunar + PRH CSV files
2. Normalizes records (post-Phase-1 includes `tenant_id`)
3. Detects new vs same vs older catalog month (post-4.0 staging)
4. On new month: archives reservation history, purges stale unreserved rows
5. **Upserts** catalog records (preserving UUIDs — critical for preorder integrity)
6. On new month: removes items dropped from distributor catalog since last import
7. Auto-reserves standard covers for subscribers (skipped on older-month backfills
   or with `--skip-autoreserve`)
8. Optionally imports weekly shipment invoices into `weekly_shipment`
9. Prompts to send customer notification emails

**Both scripts pass `tenant_id` everywhere** (upsert key, normalized records,
auto-reserve inserts, `p_tenant_id` to all RPC calls) and are tenant-aware and
credential-free (`.env`-driven since 2026-07-08; production was patched in
sub-deploy 4.5). Both are versioned in the private scripts repo, which carries
a credential-free unit suite (`npm test` in the scripts folder — shipment row
builders + prod↔staging parity; see `test/README.md` there).

Re-running either script on the same month is safe — upsert in place;
auto-reserve detects existing reservations and skips.

---

## Edge Functions

All **9** functions are in the repo at `supabase/functions/*` (8 landed post-4.1
Session 1; `register-tenant` was added at 5.4 S3, commit `0bdc55c`, whose own message
reads *"EF inventory -> 9"*). *(This line and § Repository Structure both read "8" until
2026-09-01 — a miscount, not a missing function: `register-tenant` is fully documented in
`docs/phase-5.4-tenant-signup.md`. Found while planning F72; corrected as a doc fix, no
finding consumed, per that plan's § 8 Q4.)*
Tenant-aware as of Phase 2 + 4.1 hardening:
- `notify-customers` — in-body admin auth (F47); recipient list scoped to caller's tenant
- `create-paper-customer` — in-body auth; JWT-off platform setting (post-4.1 C13)
- `invite-customer` — in-body auth; explicit `tenant_id` + inline HTML template
- `register-customer` — **public by design**; `tenant_id` resolved from the posted
  `slug` (F34 residual closed 5.4 S2 — no longer founding-pinned). Abuse gate:
  honeypot + server-verified Turnstile + `already_exists` dedup. **The MailerLite
  `?secret=` webhook path was removed 2026-08-30** (native-signup § S5) —
  platform-wide, so no tenant has it; `?secret=` is now inert and
  `tenants.settings->>'mailerlite_webhook_secret'` is dead config. **F72 is still
  open**: its confirmation email stays founding-branded for every tenant, which is
  the real gate on a second tenant taking real customers
- `send-my-list` — in-body auth + caller identity check (F51, F54); tenant-scoped queries
- `claim-paper-customer` — in-body auth; PATCHes tenant-scoped (F50)
- `approve-customer` — PATCH-only on existing rows; tenant inherited from row
- `reset-password` — public endpoint by design. **Holds no tenant reference at all** —
  the only one of the six mail-sending functions that does not (relevant to F72; see
  `docs/f72-multi-tenant-branding.md` § 4.2.2)
- `register-tenant` — **gated operator provisioning EF** (added 5.4 S3); service-role
  tenant creation behind an operator secret. Phase 6 reuses this engine unchanged in its
  core and layers public self-serve on top. See `docs/tenant-onboarding-runbook.md` Step 1
- `email-preferences` — **public by design, `--no-verify-jwt`** (added 2026-11-17, Top Picks
  S4; staging only until S6): a customer's three email switches from the link in an email,
  without signing in. The gate is an HMAC token over `v1|<user_id>` with the secret
  `EMAIL_PREFS_SECRET` (a DIFFERENT value per project); it authorizes those three
  `user_profiles` columns and nothing else. Also answers a mail client's RFC 8058 one-click
  POST. Plan `docs/top-picks-emails-and-notification-settings.md` § 3.4 and § 6.
  *(The count above predates `convert-paper-customer`, `notify-arrivals` and this function;
  there are 12 function folders as of 2026-11-17.)*

`FOUNDING_TENANT_ID` secret must be set in Supabase staging → Edge Functions →
Secrets for tenant-aware functions to work.

---

## Known Out-of-Scope Items

Do NOT touch any of the below in agentic sessions without explicit approval.

**Genuinely still open or deferred:** Partial fulfillment is not representable (product decision,
deferred until product scoping — no finding ID). Everything else currently open is F72, F89, F90,
F99, and F126's residual — see the open-findings table in § Current Migration Phase; full
detail lives only in `docs/technical-reference.md` § 13. **F92 closed 2026-08-18, F136+F137 closed
2026-08-22** — see § 13.

**Closed work — kept here as a "don't re-open without asking" index only. Each doc's own
`**STATUS:**` token and `docs/technical-reference.md` § 13 are the evidence; this table is not:**

| Work | Doc | Key findings closed |
|---|---|---|
| Order-export FOC window + order state | `order-export-foc-window-and-order-state.md` | F101, F102 |
| Order-export follow-through (withdrawals, cross-month FOC, distributor model) | `order-export-followthrough-f110-f111-f112.md` | F110–F114 |
| Closing the ad-hoc order loop | `order-loop-closure-f108.md` | F108, F117–F120 |
| Order Builder record/download split | `order-builder-record-split.md` | — |
| Admin restructure — Sessions 1–6 | `admin-dashboard-process-map.md` + per-session docs | F121, F122, F124 |
| Admin Accounts tab + account lifecycle | `admin-accounts-tab.md`, `admin-account-lifecycle-f126.md` | F126 (partial — residual open), F127 |
| `auto_fulfill_past_on_sale()` current-schedule fix | `f122-auto-fulfill-current-schedule.md` | F122, F124 |
| `preorders` authorization boundary (status gate + ordered-cancel trigger) | `preorders-authorization-boundary-f127-f109.md` | F127, F109 |
| Phase 5 — second-tenant onboarding (all sub-deploys) | `phase-5-second-tenant-onboarding.md` | F105 |
| Test-infrastructure maintenance | `test-infra-maintenance-f91-f95-f103.md` | F91, F95, F103, F107 |
| Catalog-month integrity — stale-date detection + duplicate-row cleanup (S1-S3) | `f136-catalog-month-integrity.md` | F136, F137 |
| Ordering-side rejection handling | `f143-f144-ordering-side-rejections.md` | F143, F144 |
| `import.js` maintenance (key rotation, historical dedup, cross-month fix) | `import-js-maintenance-f75-f78-f85.md` | F75, F78, F85 |
| F86 prod legacy API key retirement | `f86-anon-key-migration.md` | F86, F88 |
| Mobile thumb-reach tab bar + live-review follow-up | `mobile-nav-tab-bar.md` | — |
| Analytics cycle-alignment | `analytics-cycle-alignment.md` | — |
| Analytics v2 engagement dashboard | `analytics-v2-engagement-dashboard.md` | — |
| Catalog info-card reserve-sync fix (no plan doc — direct bug fix, PR #99) | — | F103 (coverage gap it exposed) |
| `Preorders` pagination past PostgREST's 1000-row cap (no plan doc — direct bug fix, PR #130) | — | F139 |
| Six more unbounded-query pagination gaps, app-wide audit (no plan doc — direct bug fix, PR #131) | — | F140 |
| Admin write access to `subscriptions` during impersonation (no plan doc — direct fix, PR #129) | — | F138 (reverses F128) |
| Subscription reserved-suggestions | `subscription-reserved-suggestions.md` | — |
| Subscription promotion | `subscription-promotion.md` | — |
| Apex marketing page + universal login | `apex-landing-tenant-subdomains.md`, `apex-marketing-page-design.md` | — |
| Native in-app customer self-registration | `native-customer-signup.md` | F94 |
| Weekly pipeline hardening (Brevo send verification, single-commit publish) | `weekly-pipeline-hardening.md` | F96, F98, F100, F106 |

All doc paths above are relative to `docs/`. If a session needs to touch any of the above, **stop
and confirm**.

*(Rewritten 2026-08-18 in the doc-status truth pass — this section was 375 lines of narrative that
duplicated each closed feature's own plan doc and `technical-reference.md` § 13, the same drift
source the pass exists to remove. The removed narrative is not lost: it is in git history on this
branch, and in fuller, more current form in the docs this table points to.)*

---

## Known Issues & Gotchas

- **`staging` is BOTH a local branch and a git remote name, so the bare refname is ambiguous**
  *(Resolved in this clone 2026-10-15: the `staging` remote was removed when the old staging repo was
  retired, so `staging` now means only the branch. A clone that still has the remote keeps the trap.)*
  (`warning: refname 'staging' is ambiguous`, seen 2026-09-29). `git checkout -B <new> staging`
  warned and did NOT switch; `git checkout refs/heads/staging` **detaches HEAD**, so a following
  `git merge --ff-only` moves HEAD and not the `staging` branch (nothing is lost, the commit stays on
  the feature branch, but `staging` has not moved and a push would push nothing). Return to the
  branch with `git switch staging`, branch from it with
  `git checkout -B <new> refs/heads/staging`, and confirm with `git branch --show-current` (empty
  output means detached) before merging.
- **PowerShell:** does not support `&&` — separate lines
- **PowerShell + Supabase:** `Invoke-RestMethod` mangles JSON quotes in argv and
  triggers 401s with `sb_secret_` keys. Use `curl.exe` with `--data-binary @file`
  for tenant-aware Supabase calls. See `test-magic-link.ps1`
- **OneDrive + PowerShell scripts:** OneDrive flags synced `.ps1` files as
  "downloaded from internet," blocking execution. Run `Unblock-File .\<script>.ps1`
  after each sync
- **Agent edits strip the UTF-8 BOM from `.ps1` files** — PowerShell 5.1 then
  reads the file as CP1252, and an em dash inside a double-quoted string decodes
  to `â€”` whose trailing `”` is a legal PS quote char: string boundaries silently
  shift and later code is swallowed into string literals with NO parse error
  (run-smoke.ps1 skipped its entire Playwright stage and exited 0, 2026-07-16).
  After ANY agent edit to a `.ps1`, restore the BOM and verify the script still
  reaches its last stage:
  `[IO.File]::WriteAllText($p, [IO.File]::ReadAllText($p, [Text.Encoding]::UTF8), [Text.UTF8Encoding]::new($true))`
- **Supabase `range()`:** returns 416 on empty result sets — use count-first approach
- **UTC timezone shift:** never use `toISOString()` for date display — use local parts
- **Import script service key:** must be `service_role` (or `sb_secret_`), NOT
  anon — RLS blocks anon
- **`nav-hamburger`:** must be present in every HTML file's nav
- **RLS recursion:** admin policies referencing `user_profiles` via `EXISTS (SELECT
  ... FROM user_profiles)` cause infinite recursion → 500 errors. Use
  `current_user_is_admin()` SECURITY DEFINER. Already in place post-Phase-1
- **Supabase Auth admin `?email=` filter:** intermittent 500 ("Database error
  finding users"). Query `user_profiles` via PostgREST instead
- **`import-staging.js` was hot-patched 2026-05-08** for a `weekly_shipment`
  tenant_id NOT NULL violation — re-syncing from an earlier backup reintroduces
  the bug. See `phase-3-tenant-resolution.md` § Discovered During Soak

---

## Files That Must Stay in Sync

The nav block must be identical across **eight** pages: `catalog.html`,
`mylist.html`, `arrivals.html`, `subscriptions.html`, `admin.html`,
**`analytics.html`**, **`settings.html`**, and **`account.html`**. When updating
nav, copy from the most recently-updated file — the canonical version is
whichever HTML file was last touched.

**`account.html` ("My Account", the customer's own page with the three email
switches) joined the set 2026-11-17** (top-picks plan S3), in the same commit as
the page. It is why the nav greeting's name is now a link (`a.nav-user-link` in
the bar, `a.nav-drawer-name-link` in the phone drawer): that was the one nav
change, made identically on all seven existing pages. `initNav()` keeps the
drawer's name link out of the active-page loop (it is not a page link) and marks
both name links `aria-current` on `account.html`.

**`settings.html` joined the set 2026-09-23** (S2 of
`docs/admin-settings-catalog-visibility.md`), added in the same commit as the
page itself, deliberately: this list going stale is the documented drift source,
and `analytics.html` sat missing from it for months. Verify with a hash, not by
reading — all eight nav blocks and all eight footers must match:

```powershell
foreach ($f in 'catalog','mylist','arrivals','subscriptions','admin','analytics','settings','account') {
  $nav = (Get-Content "$f.html" -Raw) -replace '(?s)^.*?(<nav class="nav" id="main-nav">.*?</nav>).*$','$1'
  "{0,-16} {1}" -f $f, (Get-FileHash -InputStream ([IO.MemoryStream]::new([Text.Encoding]::UTF8.GetBytes($nav)))).Hash.Substring(0,12)
}
```

**A seventh member was a real cost, weighed and accepted** — see that plan's
§ 3.1. `settings.html` is its own page rather than a fourth `admin.html` mode
because 264 KB of `admin.html`'s 318 KB is inline script, `_headers` names no
`.html` file (so HTML is uncacheable across deploys and every settings tweak
would re-download the lot), and `runInitialTabLoad()` carries a documented
silent-failure ordering hazard. The trade was made on performance, knowing it
puts one more file on this list.

**`analytics.html` was omitted from this list until 2026-08-15**, and this
section plus § Repository Structure both described it as having no shared nav
block. That was wrong — measured, not assumed: all six nav blocks hash
identically (`66C5139EF8AD97147227FB7A7EB38F56`), all six footer blocks hash
identically (`EB2513E8ED474B3CE5251F2540A69852`), all six load
`vendor/supabase.min.js` → `config.js` → `app.js`, and all six call
`initNav()`. `analytics.html` is a full member of the sync set on every
contract in this section. Found while planning `docs/mobile-nav-tab-bar.md`,
where a five-file nav edit would have silently skipped it.

The footer block must be identical across all eight pages, placed immediately
before `<div id="toast-container"></div>`.

The `<script>` load order must be the same on every page: Supabase UMD bundle
→ `config.js` → `app.js` → page-specific code.

**The mobile gear is part of this contract now.** `NavSettingsLink.mount()`
(`app.js`) self-gates on `#search` being **absent**, so it renders on exactly
the pages that have no search box — `admin.html`, `analytics.html` and
`settings.html` — and never beside the search magnifier. Adding a `#search` to
one of those three silently removes its gear; removing `#search` from one of the
other four silently adds one. Either is a nav change, not a page-local one.
**`account.html` has no `#search` either, and opts out explicitly with
`<body data-nav-gear="none">`:** the slot then holds an empty 44px spacer for
everyone, admins included (a gear on the customer's own account page would be an
inert icon for a customer and a store-settings link for an admin). The spacer is
what keeps the logo centred on a phone; a page that opts out must not delete it.

---

## Smoke Test Suite (local)

**Location:** `C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\scripts\playwright\`
(local-only; never committed)

```powershell
cd C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\scripts\playwright
.\run-smoke.ps1                              # full suite (the real gate — run once, post-push)
.\run-smoke.ps1 -SkipPlaywright               # unit suite only, ~3s — pre-push baseline (added 2026-08-29)
.\run-smoke.ps1 -Headed                       # browser visible
npx playwright test 04-arrivals-this-week     # single spec
```

**Coverage:** magic-link auth, catalog reserve → mylist, cancel guards, arrivals
orphan-reserved rendering, subscriptions, admin bagging + week nav, tenant
isolation (F15, F20), per-tenant branding unit spec, catalog info-card reserve
(spec 14, added after F103), and the **order-export / order-ledger path**
(spec 15, added 2026-08-03 — see below). `run-smoke.ps1` runs the scripts
repo's committed unit suite (`npm test`, step [1/2]) before Playwright; the old
local `node-tests/` copy was retired 2026-07-16.

**Current counts, measured 2026-09-23: 321 unit + 147 Playwright (20.0 min),
23 spec files.** *(This line read "**56 Playwright tests as of 2026-08-03**" —
correct when written and then left for seven weeks while the suite roughly
tripled. The unit figure had also drifted: entries below record 269 and then
295, and it is now 321. **Both numbers are baselines a session compares its own
run against, so a stale one invites "close enough" on a genuinely short run** —
re-measure rather than trusting this line if the date above is old.)*

**Spec 15 — `15-order-export-ledger.spec.ts` (F101/F102).** Covers the path
that shipped to production on 2026-08-03: the Order Builder opens with a
multi-select FOC-cycle list rather than downloading instantly; a title outside
the selected cycle is excluded **and** surfaced in the held-back panel (V3); an
already-ordered code is flagged with its prior quantity and defaulted to the
remainder, never auto-suppressed (V4); the Status-column button reflects
ordered-vs-reserved (`Mark Ordered` / `Add (n of m)` / `Over (n of m)` /
`Ordered (n)` — *disabled unconditionally until 2026-09-05; now disabled only once the 7-day
correction window has closed, see § 13 F143*); the backorder-risk panel separates At risk,
Backordered and cleared-by-ledger (V7); and My List shows "Order placed" driven
by the ledger with `fulfilled` still false.
**Writing specs against this path: staging carries 857 real backfilled ledger
rows**, so seeded rows share every panel with production-shaped data. Assert on
a seeded title or `data-catalog-id` — never `.first()` and never an exact
count. A `.first()` assertion in the initial draft failed against a real
staging title, which is how this got caught.

### How to run it — targeted while iterating, full suite once as the gate

**Do NOT run the full suite after every change.** It is `workers: 1`,
`fullyParallel: false` (specs share staging state — spec 15 mutates
`app_settings.order_deadline` globally), so a full pass is **~16 minutes**. A
single spec is **~17 seconds**.

```powershell
# While iterating — run only what you touched
npx playwright test 17-admin-modes --grep "V1 — get_account_activity"
npx playwright test 15-order-export-ledger

# Once, before promotion — this is the gate
.
un-smoke.ps1
```

**Measured, 2026-08-09** (Rick asked whether the suite was earning its keep —
a fair question, and the numbers said *barely*). Seven full runs, ~100 minutes
of wall clock, which caught **2 real feature defects**, **4 of the agent's own
broken tests**, and **1 unexplained flake**. Five of those seven runs should
have been targeted; doing so would have saved ~70 minutes and caught the
identical two defects.

### What this suite is actually good at — and what it is not

Calibrate expectations before deciding a green run means anything:

- **Good at regression.** Did a change break something that already worked.
  Every UI restructure this year was caught this way.
- **Good at invariants you state explicitly.** The Accounts partition
  assertion (`the parts sum to the whole`) caught two defects **on a build
  whose real-browser check had already passed** — admins visible in one view
  and absent from another, and a filter matching a *type* while rows displayed
  a *state*. Neither was visible on screen. Four lines of assertion.
- **Bad at brand-new paths**, because a test written alongside the code
  inherits the code's wrong assumption. On 2026-08-09 the two defects that
  mattered most — an open SQL gate and a filter keyed on a column that
  defaults to `true` — were both found by **probing the deployed thing and
  reading what came back**, not by the suite. Purpose-built fixtures passed
  under both the wrong predicate and the right one.

**So: a green suite says the assertions hold, not that the feature is right.**
For new work, the cheap high-yield checks are (a) call the deployed endpoint
and read the response, and (b) look at what a new query or filter *returns on
real data* — not merely whether it runs.

### A verification step that cannot fail is not a verification step

Filed the same day, from a SQL file whose final statement reported the
function's **return signature** — identical before and after the fix it was
meant to confirm. The Supabase SQL Editor shows the last statement's result, so
the operator pasted the same meaningless output three times while the gate was
still open. **Before asking anyone to run a check, ask what its output looks
like when the thing has FAILED.** If that is the same, it is decoration.

### ⚠️ Do not run `run-smoke.ps1` through an agent's PowerShell tool (2026-08-30)

**Run Playwright directly, capturing output yourself:**

```bash
npx playwright test --reporter=line > /tmp/pw.log 2>&1; echo "EXIT=$?" >> /tmp/pw.log
```

**Why.** `npx` writes a `NO_COLOR`/`FORCE_COLOR` warning to **stderr**. PowerShell 5.1 wraps any
native command's stderr line as a `NativeCommandError`, and under an agent tool that surfaces as
**exit 1 with 15 lines of output and not a single test result** — no pass count, no failure list,
nothing attributable. The script's own logic is fine: line 62 uses `$LASTEXITCODE`, not `$?`. The
failure is in the wrapper, not the runner, and it is indistinguishable from a real red suite
unless you notice the output is too short to contain any tests.

**This is the third time this script has produced an untrustworthy result, and it has now failed
in both directions:**

| Date | Symptom | Verdict it gave |
|---|---|---|
| 2026-07-16 | BOM stripped by an agent edit → PowerShell swallowed later code into a string literal, Playwright stage never ran | **exit 0** — false GREEN |
| 2026-08-30 | stderr warning wrapped as `NativeCommandError` | **exit 1** — false RED |

**So: a `run-smoke.ps1` result is only trustworthy if the output actually contains a test count.**
Check for `N passed` before believing either colour. A green with no test lines is the 2026-07-16
shape; a red with no test lines is this one.

**Rick's call, 2026-08-30: doc note, not a finding — F148 stays free.** It is agent-environment
friction rather than a product defect; running it from a normal terminal is unaffected.

**Rules:**
- Local-only. Never committed. Never runs against production.
- `SUPABASE_URL` in `.env` must be staging; runner aborts if it's prod
- All `goto()` calls use paths without a leading slash

Canonical detail: `docs/phase-3.7-playwright-smoke-tests.md`
