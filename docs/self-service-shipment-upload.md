# Self-service weekly shipment upload (F131, first slice)

**STATUS:** IN PROGRESS · **S1 DONE ON STAGING 2026-12-01** (`import-shipment`, preview only; V1-V4 green; this repo `f0282b1`, scripts `main` `1e7a5aa`) · **S2 BUILT, VERIFIED ON STAGING AND PROMOTED TO PRODUCTION 2026-12-01** (the read-only dialog, `arrivals.html` `0a32268`; V9 green; PR #194 merge `4950c13`; the `import-shipment` function deployed to production the same day); **V10 soak COMPLETE, GREEN 2026-12-11** (Friday 1, 2026-12-04: PRH matched on the day, Lunar on a re-preview of the loaded files, 2026-12-06, "all 107 already loaded, unchanged"; Friday 2, 2026-12-11: both distributors matched on every fact, previewed before the load; § 10 "V10 Friday 1" and "V10 Friday 2"); **S3 BUILT AND VERIFIED ON STAGING 2026-12-12, PROMOTED TO PRODUCTION 2026-12-13 (S5)** (the write path: `docs/sql/2026-12-12-apply-weekly-shipment.sql` applied on staging by Rick, the function's apply mode with the plan-hash check, the Apply / confirm / result dialog, the two V12 additions and a preview refusal for a line whose title cleans to nothing (Rick's call); V5, V6, V7, V9, V12 green; full suite 171 passed, 1 skipped, 0 failed; staging tip `d6d7d17`; § 10 "S3"); **S4 BUILT AND VERIFIED ON STAGING 2026-12-12, PROMOTED TO PRODUCTION 2026-12-13 (S5)** (Step 9 on apply: after the week is written the function runs the import script's arrival pre-flight with F180's keep rule and then closes the reservations, and answers with counts only; the dialog's result says what it did; V8 green against the import script's own Step 9; no SQL; staging code `11e2c8e`; § 10 "S4"); **S5 CUTOVER DONE 2026-12-13, V11 NOT YET** (the production SQL applied by Rick, VERDICT OK; PR #208, merge `30e81c9`, put the write path on production; `import-shipment` redeployed to production, version 2, artifact `a51ccbdd9e6ede0f` equal to the source; Rick: "Keep the stricter behavior; start S5"; `docs/import-sop.md` Run B rewritten; the first real upload, V11, is Rick's next real Friday or midweek delivery; § 10 "S5") · staging=2026-12-01 (S1, S2), 2026-12-12 (S3, S4) · prod=2026-12-01 (S1 function, S2 dialog), 2026-12-13 (the S3 SQL and apply mode, the S4 Step 9 and the dialog's write path; PR #208; function version 2) · plan written 2026-12-01 · D1-D8 answered 2026-12-01 (§ 4, all at the recommended defaults) · SQL applied on staging 2026-12-12 and on production 2026-12-13 (S3; S4 and S5 add none) · findings=F131 (advances; stays open)

Owner finding: `docs/technical-reference.md` § 13 **F131** (catalog import is a single-operator dependency). This plan is
the **first slice** named there on 2026-10-14 (`docs/weekly-newsletter-architecture.md` § 4 D9): a store admin loads the
week's shipment invoices in the browser instead of Rick running `import.js`.

Design source: the mockup **"The Weekly Import"** (artifact `https://claude.ai/artifact/HfCG4gK8MgRCsFjZHrjjg4`,
2026-09-07). This plan takes its shipment screens and its "read-only first" rule, and drops its catalog and date-check
parts (§ 8).

---

## 0. Why this, and why now

- **The next Phase 6 decision waits on this work** (Rick, 2026-12-03: it was dependent on shipping the
  self-service items). When S5 is done, put D1 (`docs/pre-phase-6-gate-closure.md` § 3) to Rick.
- **Shape D stands.** Rick kept "small features for one store" on 2026-08-29, 2026-10-07 and 2026-11-05
  (`docs/pre-phase-6-consolidation-wave-2.md` § 0 Q3; `docs/pre-phase-6-gate-closure.md` § 3 D1). This is a Shape D
  feature: it serves Ray & Judy's. It does **not** open Phase 6. It is the first slice of Phase 6 gate **G5** (F131),
  so it shrinks one of the three gates left (G1, G4, G5) without opening the phase.
- **What it removes:**
  1. The command line for the weekly shipment step, and with it the `.env` and the service-role key.
  2. Rick as the only person who can load a shipment. Anyone with an admin account at the store can do it, so This
     Week, the bagging list, the Tuesday arrivals email and the newsletter no longer wait on him.
  3. A hazard in today's Run B: there is no shipment-only mode, so every weekly run also re-upserts the month's catalog,
     which can put back a date that Run C corrected (`docs/import-sop.md` Run B, "Late file").
  4. The porting debt keeps growing while the import stays local (F172, F180 and F164 all landed in `import.js`).
     This moves the shipment half before more piles on.
- **What it does not remove** (said plainly so nobody expects it): the monthly catalog (Run A), the weekly date
  re-check (Run C), and two steps that ride on the weekly CLI run today, the subscriber catch-up (Step 5) and the
  `usage_events` purge (Step 8). See D4.
- **Email intake is parked.** Rick confirmed 2026-12-01 that the distributor emails match the shipping invoice, so a
  later email feed can call the same importer. It is not in this plan; D5 is its prerequisite.
- **Read-only first** (the mockup's own rule): the preview ships and runs on production for two real Fridays next to
  Rick's normal Run B before any write path exists.

---

## 1. Scope

**IN**
- A new Edge Function `import-shipment` with two modes: `preview` (reads only) and `apply` (writes).
- A new SQL function `apply_weekly_shipment(...)` that writes a week's rows in one transaction.
- An **Import shipment** button and dialog on `arrivals.html`'s Store Manager view (admin, own view, not impersonating).
- After a successful apply: the arrival pre-flight (F115, with F180's keep rule) and `auto_fulfill_past_on_sale()`, the
  same work as the CLI's Step 9 (D3).
- A parity harness that proves the function and the CLI produce the same rows from the same files.
- Two exports added to both import scripts (scripts repo) so the harness can call the CLI's real parser (S1).
- `docs/import-sop.md` Run B rewritten for the upload at cutover (S5).

**OUT (not in this plan)**
- Catalog upload (Run A), the date re-check (Run C), single-distributor import (F169), a shared catalog, distributor
  terms research.
- Email intake, and the `source` column it needs (D5).
- Moving the subscriber catch-up and the `usage_events` purge to a schedule (D4, a follow-up plan).
- Mockup screens 0, 4, 5 and 6 (the weekly checklist, store closing, the deadline gate, the done page): all are catalog
  weeks or need per-shop distributor settings.
- Any change to `app.js` (it carries `merge=ours`; keep the UI inside `arrivals.html`).
- Any nav change (the nav sync set stays at eight pages).

---

## 2. What exists today (read 2026-12-01)

**The CLI shipment path, production `import.js` (scripts repo `main` `e437c4f`; `import-staging.js` mirrors it):**

| Piece | Where | What it does |
|---|---|---|
| `normalizeShipment(filePath)` | `import.js:382` | Detects the format from the first line. **Format A** (PRH delivery-detail, first line `Delivery Number`): data from line 10, `distributor 'PRH'`, `upc` from ISBN, `item_code` null, `price_usd` null. **Format B** (code invoice, first line all digits): data from line 6, `distributor 'Lunar'`, `item_code` from Code. Reads the file as UTF-8 and strips a BOM. Unknown format returns `[]` with a warning. **Not exported.** |
| `isLunarShipmentPromo(r)` | `:376` | F172: drops a Format B row whose Retail is not above 0, or whose Total or Discounted Price parses to exactly 0. |
| `shipmentIdFromFirstLine`, `findDuplicateShipmentFiles` | `:465`, `:477` | A file repeated by path or by delivery/shipment number is refused, because quantities are summed across files in one run. |
| `buildCatalogIdMap(upcStream, codeStream)` | `:1698` | Matches Format A rows on `catalog.upc` OR `catalog.isbn`, Format B rows on `item_code` with `distributor=Lunar`; both reads filtered to the tenant. **Not exported** (uses module globals). |
| `buildLunarShipmentRows`, `buildPrhShipmentRows` | `:1798`, `:1827` | Collapse duplicate lines (F83) and attach `catalog_id`. ⚠️ Their names are inverted relative to the `distributor` they carry (pre-F84 naming, F9). Do not rename. |
| `upsertShipment` | `:1858` | Format A: upsert on `(tenant_id, distributor, upc, on_sale_date)`. Format B: **delete every Lunar row for each on-sale date in the file, then insert.** Two separate requests, **not atomic**. |
| Step 6 in `main()` | `:2254` | All-or-nothing: a missing or repeated file skips the whole shipment import. |
| Step 9, `reportUnverifiedFulfillments()` | `:1611` | Reads open past-on-sale reservations and the tenant's shipment rows, classifies `arrived` / `unknown` (`classifyArrivalOutcomes`, `:1225`), writes only where the value is NULL or `unknown` (`planArrivalOutcomeWrites`, `:1281`, F180), with the same rule in the PATCH filter (`arrivalOutcomePatchUrl`, `:1298`). Never fatal. |
| Step 9, auto-fulfil | `:2408` | `rpc/auto_fulfill_past_on_sale` with `p_tenant_id`. |

**`weekly_shipment`** (`technical-reference.md` § 4.10): `distributor`, `item_code`, `upc`, `catalog_id`, `title`,
`price_usd`, `quantity` (default 1), `on_sale_date`, `cover_url`, `tenant_id` (NOT NULL), `created_at`. Unique index
`weekly_shipment_tenant_unique (tenant_id, distributor, upc, on_sale_date)`. `catalog_id` is `ON DELETE SET NULL`.
**The only RLS policy is SELECT for `authenticated`, scoped to the tenant** (§ 7.1). So no browser can write this table;
every write goes through the service role, which is why this plan needs a function.

**Who reads `weekly_shipment`** (so an upload's effect reaches them): `arrivals.html` (This Week, the Store Manager
grid, the reconciliation panel, Print Store Report), Order Follow-Up's shipment evidence in `admin.html`,
`auto_fulfill_past_on_sale()`, the `notify-arrivals` digest (cron **Tue 15:00 UTC**), the newsletter's
`get_pull_feed_week` (cron **Tue 21:00 UTC**) and its Monday preflight. **A shipment loaded after Tuesday 15:00 UTC
misses that week's arrivals email.**

**The page it goes on:** `arrivals.html` (83 KB; `admin.html` is 406 KB). The Store Manager view shows for
`profile.is_admin && !AdminContext.isActive()` (`:676`). `#arrivals-toolbar` (`:486`) already holds Print Store
Report. `loadStoreWeek(refDate)` (`:1244`) fetches the week's shipment and reservations together and renders the grid
and the reconciliation panel in one synchronous block (F166). After an apply, calling `loadStoreWeek()` shows the
result, including "Not in shipment", with no new code.

**The Edge Function auth pattern to copy:** `convert-paper-customer/index.ts:148-197`: the caller's token to
`/auth/v1/user`, then `user_profiles?id=eq.<id>&select=is_admin,tenant_id` with the service role; 403 unless
`is_admin`; **the tenant comes from that profile, never from the request.**

---

## 3. Design

### 3.1 The flow, from the mockup

One button, one dialog, four steps. Mockup screen numbers in brackets.

1. **Add files** [1]. A drop zone and a "Choose files" button, `.csv` only, several files at once. Files are read in the
   browser with `File.text()` (UTF-8, the same decoding as the CLI's `readFileSync(p, 'utf8')`) and sent as text.
2. **Recognised** [2]. One row per file: name, distributor pill, the delivery or shipment number, row count, promos
   dropped. A file that is unrecognised, yields 0 rows, or repeats another is a red row with the reason, and **Apply
   stays disabled** (the CLI's all-or-nothing rule).
3. **Preview** [3, 7]. What the apply would change in `weekly_shipment` (§ 3.4), the on-sale dates, unmatched titles,
   and a line about Tuesday: "Load before Tuesday 10:00 AM ET so Tuesday's arrivals email includes it" (computed from
   15:00 UTC in the viewer's local time).
4. **Apply** (S3 on). The result counts, then the dialog closes and the page reloads the week (`loadStoreWeek`), so the
   grid and "Not in shipment" show what landed.

Until S3, step 4 reads: "Preview only. Load this week with the import script as usual." The Apply button is not
rendered at all, rather than rendered disabled, so nothing on the page can reach a write.

**Deliberate deviation from mockup screen 3:** the preview does not list "reserved but not in this shipment". That
needs the reservation matching a third time. The reconciliation panel already shows it right after an apply, from
the database.

### 3.2 The Edge Function `import-shipment` (new)

- `POST { mode: 'preview' | 'apply', files: [{ name, text }], plan_hash? }`.
- **Auth:** the `convert-paper-customer` pattern (§ 2). Anonymous 401, non-admin 403, tenant from the caller's
  profile. A `tenant_id` in the body is ignored, and a test proves it.
- **`verify_jwt` OFF, deployed `--no-verify-jwt`** (D6), with the in-body check as the gate. Read it back by behaviour
  after every deploy: an unauthenticated POST returns the function's own `{"error":"Unauthorized"}`, not the gateway's
  message (CLAUDE.md § Supabase platform facts).
- **Limits:** at most 20 files and 2 MB in total; otherwise 413 with a plain message.
- **Parsing:** a port of `normalizeShipment`, `isLunarShipmentPromo`, `cleanText`, `parsePrice`, `parseDate`, the
  duplicate guard, the matching (`buildCatalogIdMap`, service-role reads with `tenant_id=eq.<caller tenant>`) and the
  two builders. **Use the same CSV library and options as the CLI**: `npm:csv-parse@5.6.0/sync` with `columns: true,
  skip_empty_lines: true, bom: false, relax_quotes: true`. S1 confirms the `npm:` import works in the Supabase runtime
  first; if it does not, use another parser and let the parity gate (V1) prove it equal.
- **Preview** never writes. It returns the per-file report (§ 3.1 step 2), the built rows' summary (§ 3.4) and a
  `plan_hash`: SHA-256 of the canonical JSON of the built rows plus the `(id, quantity)` of every existing row the
  apply would touch.
- **Apply** (S3) re-parses the same text, recomputes the plan and refuses with 409 "The shipment data changed since your
  preview. Preview again." if the hash differs. Then it calls `apply_weekly_shipment` (§ 3.3), then Step 9 (§ 3.5).
- **Privacy:** invoices carry the store's costs (Lunar's Total and Discounted Price). The function never logs file
  text, row contents or prices. It stores only what the CLI stores today (`price_usd` from Lunar's Retail; nothing
  from Total or Discounted Price). Errors name the file and line number, not the row.

### 3.3 The write: `apply_weekly_shipment` (new SQL, S3)

One transaction, so a closed tab or a failed insert can never leave a date half-loaded (today's CLI deletes, then
inserts, in two requests).

```sql
-- Shape only. S3 writes the real file under docs/sql/ with /sql-check, a STATUS line and a VERDICT query.
CREATE OR REPLACE FUNCTION public.apply_weekly_shipment(
  p_tenant_id uuid, p_prh_rows jsonb, p_lunar_rows jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$ ... $$;
REVOKE ALL ON FUNCTION public.apply_weekly_shipment(uuid, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_weekly_shipment(uuid, jsonb, jsonb) TO service_role;
```

- Every row's `tenant_id` is set from `p_tenant_id`; one in the JSON is ignored.
- **PRH rows:** `INSERT ... ON CONFLICT (tenant_id, distributor, upc, on_sale_date) DO UPDATE` setting **the same
  columns the CLI's upsert sends** (PostgREST `merge-duplicates` updates every column present in the row). V5 proves it.
- **Lunar rows:** `DELETE` the tenant's `distributor = 'Lunar'` rows for each on-sale date present in `p_lunar_rows`,
  then `INSERT`. Same semantics as the CLI (D5).
- Returns `{ prh_upserted, lunar_deleted, lunar_inserted, dates }`.
- **New functions are executable by `anon` and `authenticated` until revoked** (F124). The VERDICT query reads the grants.

### 3.4 What the preview shows

Computed by the function against the current `weekly_shipment` rows for the upload's dates (tenant-scoped):

| Line | Meaning |
|---|---|
| **N books will be loaded** | built rows, split PRH and Lunar, with the on-sale dates |
| **N already loaded, quantity changes** | a PRH row with the same UPC and date exists; shows old and new quantity |
| **N already loaded, unchanged** | same key, same quantity (re-uploading a loaded file is safe and says so) |
| **⚠ N Lunar rows will be replaced** | Lunar rows already loaded for one of the upload's dates that are **not** in this upload. Names them. This is the "late Lunar file" trap from SOP Run B made visible |
| **N not matched to the catalog** | will still load (as today) and print with the invoice title; lists them |
| **N free promos left out** | F172, by file |

### 3.5 After the apply: Step 9 (D3, S4)

Port `classifyArrivalOutcomes` and `planArrivalOutcomeWrites`, and keep the F180 filter in the PATCH
(`or=(arrival_outcome.is.null,arrival_outcome.eq.unknown)`). Then call `auto_fulfill_past_on_sale(p_tenant_id)`.
Return the counts the CLI prints: rows about to be fulfilled, how many have no shipment record, kept marks, and the
number fulfilled. A failure here is reported and is **not** fatal, as in the CLI: the shipment rows are already written.
Running it again (CLI or upload) is idempotent.

**As built (S4, 2026-12-12).** The answer carries `step9`, counts only: `checked`, `open_past_on_sale`,
`no_shipment_record`, `titles_without_record`, `marked` (`arrived`, `unknown`), `kept`, `kept_by_value`,
`changed_since_read`, `closed` and `problem`. The script prints the titles and customers; the browser never receives
them. **One deliberate difference from the CLI:** if the arrival check cannot finish (a failed read, or a refused
write), the function does **not** close the reservations (`problem: 'check'`). Closing is what makes a title nothing
shows arrived look as if it did, so the check must come first; the CLI calls auto-fulfil after its report whatever the
report did. The reservations are simply closed at the next load (here or by the script), which costs a delay and loses
nothing. A failed close is reported (`problem: 'close'`) and the marks already written stay. Neither undoes the week.
The ported code sits between `STEP 9` markers in the function, with its own two-copies rule in the header (a second
copy to keep equal to the import scripts; § 3.6's rule applies to it, and `shipment-upload-s4-logic.mjs` is its gate).

### 3.6 Two parsers, one answer (D7)

The project's convention for shared logic across deploy units is copies plus a gate (the F72 tier block, the Top Picks
token block). Here the two copies are in different languages (CommonJS and Deno), so the gate compares **output**, not
bytes:

- S1 adds `normalizeShipment` and `buildCatalogIdMap` to `module.exports` in **both** import scripts (the unit suite
  asserts the two scripts export the same names; `normalizeShipment` already takes a path, keep it that way).
- The local harness `playwright/shipment-upload-parity.mjs` runs both on every fixture week (§ 5 S1) against staging,
  and requires identical normalized rows and identical built rows.
- Rule for later: **any change to shipment parsing is made in both places in the same session, and the harness is run.**
  Write that rule into `import.js`'s header comment and the function's header comment in S1.

---

## 4. Decisions (defaults recommended; Rick answers before S1)

| # | Question | Recommended default | Why |
|---|---|---|---|
| D1 | Where does the upload live? | **`arrivals.html` Store Manager view, a toolbar button and a dialog** | The result shows on the same page (grid and "Not in shipment"). No new page, so the nav sync set stays at eight. 83 KB against `admin.html`'s 406 KB. A dialog moves no layout (F166). |
| D2 | Who can use it? | **Any admin of the shop** | Same as every other admin tool. Ray & Judy's staff need admin accounts to use it; nothing else changes. |
| D3 | Does an apply also run Step 9? | **Yes** | The shipment and its consequences land together, as in a CLI run. Idempotent if the CLI also runs. |
| D4 | What happens to the rest of the weekly CLI run? | **Keep running it weekly with only the two catalog files until a follow-up plan moves the subscriber catch-up (Step 5) and the `usage_events` purge (Step 8) to a schedule.** Skipping it for a week costs a week's delay for new subscribers' auto-reserves and nothing else. | Honest about what is saved: the shop no longer needs Rick for the shipment, but Rick's weekly run is not gone yet. |
| D5 | A Lunar invoice replaces that on-sale date's Lunar rows (CLI behaviour). Keep it? | **Keep it, and show it in the preview (§ 3.4)** | Changing it needs a new column on `weekly_shipment` recording each row's source invoice. That column is the prerequisite for email intake, where files arrive one at a time. Not needed while a person uploads the week together. |
| D6 | `verify_jwt` on the new function | **OFF, in-body admin check** | Matches `convert-paper-customer` and leaves room for a later service-role caller (the CLI, or an email feed). |
| D7 | One parser or two? | **Two, with the parity gate (§ 3.6)** | The project's convention. Making the CLI call the function instead is possible after cutover; decide then. |
| D8 | Where do the test fixture files live? | **Local only** (the scripts folder), never in this public repo | Invoices carry the store's costs. |

**Answered 2026-12-01 (Rick, in the S1 session's question dialog; the quoted text is the option chosen):**

- **D6: "JWT OFF, own check (Recommended)"**
- **D7: "Two + parity check (Recommended)"**
- **D8: "Local only (Recommended)"**
- Fixtures (not a numbered decision; no file on disk had a repeated line): **"Derive from real (Recommended)"**, that is,
  copy a real file locally and repeat one line, and make the zero-byte file.

**D1 to D5 answered 2026-12-01 (Rick, after S1's wrap-up listed them): "defaults".** All five stand as recommended in
the table above: the dialog on `arrivals.html`'s Store Manager view; any admin of the shop; an apply also runs Step 9;
the weekly CLI run continues with the two catalog files until a follow-up plan; a Lunar invoice keeps replacing its
date's Lunar rows, named in the preview.

D4 was accepted after this consequence was pointed out: while the weekly run still passes the catalog files, it still
re-upserts the month's catalog, so the hazard in § 0 item 3 (a date Run C corrected being put back) is **not** removed
by this plan. It goes when the follow-up plan ends the weekly catalog run.

**D4 reaffirmed 2026-12-01, after Rick asked whether the weekly catalog load could become monthly, with `check-dates.js`
covering the dates.** Rick: *"You convinced me that adding the catalog as a weekly load is a better way to go for now."*
So the weekly run keeps passing the catalog files, and nothing changes in `check-dates.js` or in this plan's scope.
**Correction to the D4 row above:** its "Skipping it for a week costs a week's delay for new subscribers' auto-reserves
and nothing else" is wrong. Measured from the distributors' files on disk (read only, using the import script's own
normalizers):

- `check-dates.js` only ever changes dates on listings already in the app; it cannot add one. The customer Catalog page
  shows only the current month, so a listing not loaded while its month is current cannot be reserved there, and a
  later re-import of that month does not change that.
- After the first load of the 2026-11 month: PRH gained 27 listings between 10/30 and 11/25 (12 standard covers) and its
  order cutoff changed on 54 of 771 listings (31 earlier); Lunar gained 40 codes after 10/28 (34 of them between 11/22
  and 11/25). For 2026-10, Lunar gained 14 codes while October was current and 153 after it stopped being current.
- A weekly load also does what `check-dates.js` does not: date changes on unreserved **PRH** titles, cover, description,
  title and price fixes, the subscriber auto-reserve for anyone who subscribed mid-month, and the 90-day usage-log purge.
- Not measured: how many of those late listings customers actually reserved (needs a read-only look at production).
- Option left on the table, not built: go monthly after `check-dates.js` reports new current-month listings and corrects
  unreserved PRH dates for the current (live) month; the subscriber catch-up would still need its own schedule.

**D4's follow-up is now planned (2026-12-11): `docs/weekly-catalog-step.md`.** Measured that day (F188): the weekly
date re-check, not only the import, can put a date back. On 12-10 it moved six reserved titles earlier from two-week-old
catalog copies in its folder; the 12-11 import moved them back. That plan keeps a weekly catalog run (this D4 stands),
but makes one step the only writer of dates on existing rows, fixes which file wins, and merges the import's weekly
catalog refresh and the re-check into one command. This plan's S3 to S5 do not depend on it.

---

## 5. Sessions (one concern each)

**S1. The function, preview only, on staging** (comic-preorder `supabase/functions/import-shipment/`, scripts repo exports)
1. Read `convert-paper-customer/index.ts` and how `app.js` calls it (`:2513-2560`, a plain `fetch` to `/functions/v1/` with the session token). Confirm `npm:csv-parse@5.6.0/sync` loads in
   the Supabase runtime (deploy, call, read).
2. Gather fixtures (local only, D8) from `catalogs/`: at least a normal week (one Lunar + one PRH), a multi-delivery PRH
   week, a week with an F172 promo row, a file with a duplicated line (F83), an unrecognised file, an empty file.
   Ask Rick for past weeks' files if `catalogs/` holds only the latest pair (`Shipment-detail-LUNAR.csv`,
   `Shipment-detail-PRH.csv` were there on 2026-12-01).
3. Scripts repo: export `normalizeShipment` and `buildCatalogIdMap` from both scripts; unit suite green (it was
   477/477); commit to a branch and merge to `main` (scripts repo convention).
4. Write the function with **no write code at all** (grep proves it: no `POST`/`PATCH`/`DELETE` to `rest/v1/` and no
   `rpc/` call). Deploy to staging `--no-verify-jwt`; read `verify_jwt` by behaviour; download the artifact and hash it
   against the source.
5. Harness `shipment-upload-parity.mjs` (local): V1, V2, V3, V4.

**S2. The dialog, read-only, on staging, then a production soak**
1. `arrivals.html` only: the button under the Store Manager gate, the dialog (§ 3.1 steps 1-3), no Apply button.
2. Check at 1350 and 390 px in a real browser (inspect screenshots), keyboard and Escape close, the F166 CLS harness on
   the admin view unchanged, full suite green on the deployed bytes (V9).
3. Stop for Rick's `/promote-prod` (it deploys the function to production from a worktree of `origin/main`, reading
   live `verify_jwt` first). No SQL. Write-smoke not needed (read-only; confirm from the diff).
4. **Soak (V10): two real Fridays.** Rick previews his week's files in the dialog, then runs Run B as usual, and
   compares the preview's counts with the CLI's printed counts. Set the reminders with `/schedule-gate`.

**S3. The write path, on staging** (may start during the soak; nothing is promoted until V10 is green)
1. `docs/sql/<date>-apply-weekly-shipment.sql` with `/sql-check`, a STATUS line (`staging=PENDING | prod=PENDING`) and a
   VERDICT query that reads the grants. Rick runs it on staging.
2. The function's `apply` mode with the plan-hash check; the dialog's Apply button, result and week reload; a
   `usage_events` row `shipment_imported` attributed to the admin, metadata counts and invoice numbers only, no prices
   (check Analytics' staff toggle hides it; if it counts as customer activity, split it out at load like the promo
   banner events).
   - **The Apply button renders only when the preview response carries `apply_available: true`** (added 2026-12-11).
     Only a function with the apply mode returns it. Any unrelated `/promote-prod` merges all of `staging`, so
     `arrivals.html` can reach production before S5; with this rule production's preview-only function (version 1)
     shows no Apply button there. Test it: against a response without the field, no Apply button exists in the DOM.
   - Deploy the function to **staging only**, `--no-verify-jwt`; read `verify_jwt` by behaviour after the deploy and
     hash the downloaded artifact against the source (as in S1). Apply does **not** run Step 9 yet (that is S4).
3. V5, V6, V7.
4. **Two dialog additions (Rick, 2026-12-11: "I agree with the approach"), both in `arrivals.html` and the function's
   response, no new SQL:**
   - **A file that is all already loaded says so on its own row.** When every built row from one file matches an
     existing row with the same quantity, that file's row reads "All N lines are already loaded. Is this last week's
     file?" (Friday 1's mistake, § 10). Apply stays allowed (it changes nothing), but the headline must not count those
     lines as "will be loaded" without saying so.
   - **A load after that week's arrivals email has gone says so before and after Apply.** The preview already words
     this ("That week's arrivals email was due …", S2 record). Carry the same sentence into the confirm step and the
     result: "Customers will not get an arrivals email for these books this week." Offering the manual send is S4's
     product call (§ 10, the 12-02 observation), not S3's.
   - V12 (below) covers both.

**S4. Step 9 on apply, on staging** *(DONE 2026-12-12; § 10 "S4")*
1. § 3.5. V8.

**S5. Cutover** *(steps 1 and 2 DONE 2026-12-13; step 3, V11, waits for Rick's first real upload; § 10 "S5")*
1. The production SQL **before** the client (step 0 of `/promote-prod` blocks on `prod=PENDING`), then Rick's
   `/promote-prod`, then the function redeployed to production.
2. Rewrite `docs/import-sop.md` Run B: the upload is the normal path; the CLI shipment arguments become the fallback;
   the "Late file" recipe for PRH becomes "upload the file"; the Lunar warning stays (D5).
3. V11: Rick's first real upload; read the rows back; a `--no-write` CLI run of the same files must want to change
   nothing.

---

## 6. Verification gates

| Gate | What must hold | Session |
|---|---|---|
| V1 | Parser parity: on every fixture, the function's normalized rows equal the CLI's `normalizeShipment` output field for field, and its built rows (after matching against the same staging catalog) equal the CLI builders' output. A broken copy (one field changed in the port) turns it red. | S1 |
| V2 | Refusals: unrecognised file, 0-row file, repeated file (by name and by invoice number), over the size cap. Each gives its own message and a preview that cannot be applied. | S1 |
| V3 | Auth: anonymous 401, signed-in customer 403, an admin of another shop sees only their own shop's matches and existing rows, a `tenant_id` in the body changes nothing. | S1 |
| V4 | Preview truth: every § 3.4 count equals an independent service-role read of the same dates. | S1 |
| V5 | Apply parity: from the same starting snapshot on staging, `weekly_shipment` after the function's apply equals the rows after the CLI's run of the same files (all columns except `id` and `created_at`). | S3 |
| V6 | Atomicity: a forced failure inside `apply_weekly_shipment` leaves `weekly_shipment` exactly as it was (read back). The grants read service_role only. | S3 |
| V7 | Plan hash: change a shipment row between preview and apply; apply returns 409 and writes nothing. | S3 |
| V8 | Step 9 parity: from the same state, the arrival writes and the fulfilled count equal the CLI's Step 9; rows already marked `arrived`, `not_arrived`, `damaged` or `not_available` are untouched (F180). | S4 |
| V9 | UI: real browser at 1350 and 390 px, admin-only (a customer and an impersonating admin see no button), the arrivals admin view's layout shift unchanged, full Playwright suite green on the deployed bytes. | S2, S3 |
| V10 | Production soak: two real Fridays, preview counts match the CLI's printed counts (Rick reads both). | after S2 |
| V11 | First real write on production: rows read back; a `--no-write` CLI run of the same files plans no change. *(Read 2026-12-13: the script's dry run only prints counts and does not compare with the database, so "plans no change" is checked by dropping the same files into the dialog again and reading "already loaded, unchanged"; optionally the dry run's counts equal the preview's. `docs/import-sop.md` Run B, "First upload".)* | S5 |
| V12 | Dialog additions (S3 step 4): an already-loaded file shows "All N lines are already loaded" on its own row and the headline does not count it as new; with the clock past that week's Tuesday 15:00 UTC (a fixed time injected by the harness, never the real clock), the confirm step and the result both carry the no-email sentence. Each seen red against the S2 bytes first. | S3 |

Teardown after every staging check: rows created by a check are deleted and re-read (0 left). Fixture invoices are never
committed.

### 6a. Completion criteria by session

A session is done only when every box in its list is ticked (CLAUDE.md § Definition of Done).

**S1** (all ticked 2026-12-01; evidence in § 10)
- [x] Rick's answers to D6, D7 and D8 recorded in § 4 (his word "defaults" counts; quote it).
- [x] `npm:csv-parse@5.6.0/sync` confirmed loading in the staging Edge runtime, or the replacement parser named here.
- [x] Fixture weeks gathered in the scripts folder (local only) and listed in § 10 by file name and what each covers; none committed to either repo.
- [x] Scripts repo: `normalizeShipment` and `buildCatalogIdMap` exported from both `import.js` and `import-staging.js`; the two-copies rule (§ 3.6) in both header comments; unit suite green; merged to scripts `main` and pushed.
- [x] `supabase/functions/import-shipment/index.ts` on `staging` (feature branch, `--ff-only`), with the two-copies rule in its header and **no write code** (the grep in S1 step 4 recorded with its result).
- [x] Deployed to staging `--no-verify-jwt`; `verify_jwt` read OFF by behaviour after the deploy; the downloaded artifact's hash equals the committed source.
- [x] Harness `playwright/shipment-upload-parity.mjs` (local only): V1, V2, V3, V4 green, and V1's broken-copy control seen red.
- [x] Teardown re-read 0 for anything the harness created (users, rows).
- [x] § 10 Record filled; this doc's STATUS line and CLAUDE.md's planned entry updated.

**S2** (the first two ticked 2026-12-01, evidence in § 10; the rest wait for Rick's `/promote-prod` and the two Fridays)
- [x] The dialog on `arrivals.html` only (§ 3.1 steps 1-3), no Apply button rendered, no `app.js` change, no nav change.
- [x] V9 green (screenshots at 1350 and 390 px inspected; F166 layout-shift harness unchanged; full suite green on the deployed bytes, read from its own summary line).
- [x] Promoted by Rick's `/promote-prod`; the function deployed to production from a worktree of `origin/main`, `verify_jwt` read before and after, artifact hash equal. *(2026-12-01: PR #194; the function did not exist on production before, so "before" was a 404; after, OFF by behaviour; hash `07e55d5019712cc0` equal. § 10.)*
- [x] Soak reminders set with `/schedule-gate` for the two Fridays. *(2026-12-01, § 10.)*
- [x] V10 green (Rick's two comparisons recorded in § 10). *(Friday 1, 2026-12-04: green; Lunar via a re-preview on 2026-12-06. Friday 2, 2026-12-11: green on every fact, previewed before the load.)*

**S3**
- [x] The SQL file under `docs/sql/` with a STATUS line and a VERDICT query; applied on staging by Rick; grants read service_role only. *(2026-12-12: VERDICT `OK`, anon refused 401 / `42501` by behaviour; production stays `PENDING` until S5. § 10.)*
- [x] Apply mode and the Apply button on staging; V5, V6, V7 green. *(2026-12-12: V5 30, V6 8, V7 17, with the empty-title refusal 16 and teardown 2: 73 of 73; § 10.)*
- [x] The two dialog additions (S3 step 4) on staging; V12 green; full Playwright suite green on the deployed bytes (V9's rule), read from its own summary line. *(2026-12-12: V12 red on the S2 bytes, then 56 of 56; suite 171 passed, 1 skipped, 0 failed, 28.5 min; § 10.)*

**S4** *(2026-12-12)*
- [x] Step 9 on apply; V8 green. *(Function deployed to staging `--no-verify-jwt`, artifact `a51ccbdd9e6ede0f` equal to the commit; V8 32 checks against two identical throwaway shops, the import script's own Step 9 on one and the function on the other, the control seen red; the offline logic harness 37 checks with 13 broken copies each seen red; the dialog harness 80/80 on the deployed page; full suite on the deployed bytes: § 10.)*

**S5**
- [x] Production SQL applied first, then `/promote-prod`, then the function redeployed (same checks as S2). *(2026-12-13: SQL VERDICT `OK` and an anonymous call refused 401 / `42501`; PR #208 merge `30e81c9`; served bytes equal to `origin/main` on both hostnames; function version 2, `verify_jwt` OFF by behaviour before and after, artifact `a51ccbdd9e6ede0f` equal to the source; § 10 "S5".)*
- [x] `docs/import-sop.md` Run B rewritten. *(2026-12-13: the upload first, the script with the two catalog files only, the script's shipment arguments and the "Late file" recipe as the fallback, and a "First upload" check for V11.)*
- [ ] V11 green; this doc's STATUS set to COMPLETE; CLAUDE.md and § 13 F131 updated. *(CLAUDE.md and § 13 F131 are updated for the cutover, 2026-12-13; V11 and COMPLETE wait for Rick's first real upload on production.)*

---

## 7. Risks, and how each is handled

| Risk | Handling |
|---|---|
| A browser can now write arrival data, and mistakes reach customers (This Week, the bagging list, auto-fulfil, Tuesday's emails) | Read-only first (S1, S2, two-Friday soak); preview before every apply; plan hash; one-transaction write; Step 9 keeps F180's keep rule |
| The function's parser drifts from the CLI's | V1 on every change; the rule in both header comments (§ 3.6) |
| A Lunar invoice quietly replaces a date's earlier Lunar rows | The preview names every row it would replace (§ 3.4); D5 for the real fix later |
| A shop writes into another shop's data | Tenant from the caller's profile only; reads and the SQL function scoped to it; V3 |
| Loading the same week twice | Idempotent (upsert, and delete-then-insert of the same rows); the preview says "already loaded, unchanged"; repeated files refused |
| Half a week (some files missing) | The preview lists files and dates; the CLI's all-or-nothing refusal rules carry over; the reconciliation panel shows what did not arrive |
| A late upload misses Tuesday's emails | The dialog states the Tuesday 15:00 UTC cutoff in local time |
| Invoice cost data leaks through logs or the repo | No content logging (§ 3.2); fixtures local only (D8) |
| Rick still has to run the CLI weekly | Stated in D4; a follow-up plan moves Steps 5 and 8 to a schedule |

---

## 8. Mockup reuse map ("The Weekly Import", 2026-09-07)

| Mockup | Here |
|---|---|
| 0 This week (download checklist) | Not built. Needs a per-shop distributor setting and frozen-catalog tracking that lives in a local file today (F175) |
| 1 Add files | § 3.1 step 1, shipment files only |
| 2 Recognised | § 3.1 step 2 |
| 3 Preview | § 3.4, shipment card only, no "reserved but not in this shipment" (§ 3.1 deviation) |
| 4 Importing (store closes) | Not needed: a shipment never closes the store |
| 5 Deadline | Catalog weeks only, not here |
| 6 Done (newsletter status) | Not built; the newsletter is already automatic (F135, closed 2026-10-21) |
| 7 Quiet week | This is the whole slice |
| "How to start" pieces 1-4 | 1 (zero-row guard, F157) and 3 (newsletter decoupling, F135) are done; 2 is now F169 and matters only for catalogs; 4 (upload and preview, read-only) is this plan |

**Stale in the mockup:** import day is Friday, not Wednesday; the newsletter builds itself on Tuesday from the database.

---

## 9. After this plan (not scheduled)

- Move the subscriber catch-up and the `usage_events` purge to a schedule (D4), so the weekly CLI run is no longer needed.
- A `source` column on `weekly_shipment` (D5), then email intake feeding this same function.
- Let the CLI call this function for shipments (D7), leaving one parser.
- Catalog upload (Run A), after the distributor terms check and F169.

---

## 10. Record

*(Filled in by each session: what changed, what was verified and how, what was not verified.)*

### S1: the function, preview only, on staging (2026-12-01)

**What changed**
- Scripts repo `main` `1e7a5aa` (branch `feature/import-shipment-s1-exports`, fast-forward, pushed; `origin/main` read
  back equal): `normalizeShipment` and `buildCatalogIdMap` added to `module.exports` in `import.js` and
  `import-staging.js`, and the two-copies rule in both header comments. 24 lines added, no behaviour change.
- This repo, `staging`: `d69550b` (the § 4 answers) and `f0282b1` (new `supabase/functions/import-shipment/index.ts`,
  fast-forward from `feature/import-shipment-s1`). No page, `app.js`, `style.css`, `config.js` or SQL change.
- Staging Supabase: `import-shipment` deployed (new function, version 1) with `--no-verify-jwt`. No secret set.
  Production was not read or written.
- Local only, never committed (scripts folder, ignored by that repo's allowlist): `playwright/shipment-fixtures/`,
  `playwright/shipment-fixtures-build.mjs`, `playwright/shipment-upload-parity.mjs`.

**Checks**

| Check | How | Result |
|---|---|---|
| Preflight | `/preflight` | clean |
| Unit suite | `npm test`, on the branch and again on `main` | 477 passed, 0 failed, export-parity tests included |
| No write code | `grep -n "method:" supabase/functions/import-shipment/index.ts` | no match (exit 1) |
| | `grep -c "/rpc/" supabase/functions/import-shipment/index.ts` | `0` |
| | `grep -nE "PATCH\|PUT\|DELETE\|\.rpc\(\|Prefer"` on the same file | no match; its two `fetch` calls (the auth user lookup and the shared reader) are plain GETs |
| `verify_jwt` OFF, by behaviour | `curl -X POST …/functions/v1/import-shipment`, no header and a garbage bearer | `{"error":"Unauthorized"}`, 401, both. Control: `approve-customer` (ON) answered the gateway's own "Missing authorization header" / "Invalid JWT" |
| Deployed = committed | `supabase functions download import-shipment --project-ref puoaiyezsreowpwxzxhj --workdir <scratch>`, CR-stripped sha256 | `07e55d5019712cc0` for the download, `git show HEAD:` and the working tree |
| `npm:csv-parse@5.6.0/sync` loads | `shipment-upload-parity.mjs --smoke` | 3 passed: HTTP 200, 1 row from a one-line PRH delivery. Same version the CLI has installed. No replacement parser |
| V1 to V4 | `node playwright/shipment-upload-parity.mjs` | 83 passed, 0 failed (V1 23, V2 26, V3 13, V4 17, teardown 4); three full runs, the last on the final harness |
| V1 control | `--control=normalized`, `--control=built` | each 24 passed, 1 failed, naming the altered field (`quantity`; `catalog_id`); the unaltered run after was green |
| V1, broken port | `--mutants`: the function's parser block loaded into Node, one change at a time | the unbroken block equals the CLI on all 5 weeks; 9 of 9 broken copies turned red |
| Teardown | the harness's re-read, then a separate read-only script | 0 seeded rows, 0 `pw-shipup` profiles, 0 such users among 1003 auth users; `weekly_shipment` back to its starting counts (founding 1396, `demoshop` 0) |

**Gates**
- **V1:** five fixture weeks, each sent as the CLI reads the file and as a browser would (BOM removed). Normalized rows
  equal `normalizeShipment` field for field; built rows equal the CLI builders' after matching the same staging catalog.
  Across the weeks: 129 matched and 55 unmatched built rows, 6 collapsed lines, 11 promos.
- **V2:** unrecognised, empty, header only (both formats), promos only, unreadable line, unreadable date (both formats),
  repeated by name, repeated by number: each with its own code and message, `can_apply: false`, no summary or hash.
  20 files and exactly 2 MB accepted; 21 files, 2 MB plus one byte and a 9 MB request got 413. `mode: 'apply'` or no
  mode got 400. The `weekly_shipment` row count did not move.
- **V3:** no token, the public key and a garbage token 401; a customer 403, also when claiming admin in the body. The
  founding and `demoshop` admins each saw only their own loaded rows; every matched listing belonged to the caller's
  shop (62 of 62, 19 of 19) and none was shared; a `tenant_id` in the body left the whole response identical, both ways.
  Codes carrying filter syntax were read as text (200, unmatched, real matches unaffected).
- **V4:** every summary line equals an independent service-role read, for all five weeks against staging's rows as they
  were and for a seeded w1 (2 unchanged, 3 changed, 2 replaced; a row on another date and an unrelated PRH row ignored).
  Re-uploading a loaded week reads all unchanged; a PRH-only upload replaces nothing; 1,050 rows on one date were all
  read. Extra, ahead of V7: the plan hash repeats in either file order, changes when a touched row changes and not
  otherwise.

**Fixtures** (`playwright/shipment-fixtures/`; rebuilt by `shipment-fixtures-build.mjs <folder holding the April pair>`)

| Set | Files | Covers |
|---|---|---|
| `w1-2026-12-02` | `Shipment-detail-LUNAR.csv` (918142), `Shipment-detail-PRH.csv` (0076167266) | a normal week; a free promo and an F172 100%-discount promo |
| `w2-2026-04-15` | `delivery-detail-LUNAR.csv` (782030), `delivery-detail-PRH.csv` (0086495540), from `catalogs/docs/delivery-detail-x.zip` | a second normal week |
| `w3-2026-10-06-multi-prh` | `delivery-detail-0075141168-0599580000.csv`, `delivery-detail-0089569702-0599580000.csv`, `derived-delivery-0000000001.csv` | a multi-delivery PRH week; the derived file repeats one title so its quantity sums. That week's carton (0075015432) is not on disk |
| `w4-derived-duplicate-line` | `derived-lunar-dup-line.csv`, `derived-prh-dup-line.csv` | F83: one line repeated in each format |
| `w5-derived-edge` | `derived-lunar-edge.csv`, `derived-prh-edge.csv` | made-up rows: entities, quotes, a stray quote, blank, zero and non-numeric quantity, each promo shape, blank date, code, title and ISBN, a shared barcode, padded values, two dates |
| `x-refusals` | `unrecognised-NO-LUNAR-INVOICE-THIS-RUN.csv`, `empty.csv`, `derived-lunar-header-only.csv`, `derived-prh-header-only.csv`, `derived-lunar-promos-only.csv`, `derived-lunar-bad-date.csv`, `derived-prh-bad-date.csv`, `derived-lunar-short-line.csv` | V2 |
| `x-security` | `derived-lunar-injection.csv`, `derived-prh-injection.csv` | filter syntax inside codes and barcodes |

**Choices made while building (S2 and S3 start from these)**
- Response: `{ mode, can_apply, files[], summary, plan_hash }`. Each file: `{ name, distributor, number, rows, promos,
  without_date, problem }`, where `problem` is `null` or `{ code, message, line? }`. A refused file is a 200 with
  `can_apply: false` and `summary: null`. The size cap is 413. A 4xx or 5xx carries `error` in plain words.
- `include_rows: true` also returns the normalized and built rows. Added for the parity harness; not in § 3.2.
- `summary` also carries `new_rows` and `without_date` (lines with no in-store date, which neither importer loads).
- "Unchanged" and "quantity changes" cover Lunar rows too, matched on `(item_code, on_sale_date)`; PRH on
  `(upc, on_sale_date)`.
- "Replaced" counts only dates that this upload's **Lunar** rows carry, which is what § 3.3 deletes.
- Stricter than the CLI on purpose: any refused file (a 0-row file included) stops the whole preview; an on-sale date
  that is not a real `YYYY-MM-DD` stops it; a failed database read is an error; a value holding anything but letters,
  digits, `-` and `_` is quoted in the query.
- "Repeated by name" can only compare file names, so two different files with one name, picked from different folders,
  would be refused. The CLI compares full paths.
- The caller's profile is read with the service role, as § 2 words it. `convert-paper-customer` itself reads it with the
  caller's token; either way the user id comes from the verified token.

**CLI quirks seen while porting, copied faithfully** (Rick, 2026-12-01: "Record in plan only (Recommended)"; no finding ID)
1. A line with quantity `0` loads as `1` (`parseInt(…) || 1`). None of the six real files checked has such a line.
2. A PRH line that matches a listing only by ISBN stays unmatched when that listing has a different barcode (the map is
   keyed `upc || isbn`). No founding listing on staging has the two differ.
3. When two listings share a barcode (23 on staging's founding catalog), which one a PRH line links to depends on the
   database's return order (no `ORDER BY`). Every parity run here agreed; nothing guarantees it.

**Observed:** staging's `weekly_shipment` rows for 2026-04-15 still carry the pre-F84 inverted distributor labels, so a
preview of the April files reports 30 Lunar rows to be replaced, which is what a CLI run would do. Production not read.

**Not verified**
- Production, in any way.
- A real browser. `File.text()` was only imitated (BOM removed). That is S2.
- A real file with a naturally repeated line, and the full three-delivery week of 2026-10-05.
- Large real uploads against the Edge runtime's limits: only 2 MB of padding was tried (real files are a few KB).
- The function's logs were not read. "No file content is logged" rests on the code: three log lines (missing
  configuration, a failed read's status, an unexpected error's name).
- The full Playwright suite was not run (no page, script or style changed).

### S2: the read-only dialog on This Week, on staging (2026-12-01)

**What changed**
- `arrivals.html` only, `0a32268` on `staging` (fast-forward from `feature/import-shipment-s2`, pushed; +423, 0 removed).
  No `app.js`, `style.css`, `config.js`, nav, SQL or function change. CSS is inline in the page (`.ship-*`), and the
  dialog is a native `<dialog>`.
- An **Import shipment** button in the Store Manager toolbar and its dialog are built by `setupShipmentImport()`, which
  only `runStoreManagerView()` calls, so neither exists for a customer or an impersonating admin. The button is added to
  the still-hidden toolbar before the first render (F166).
- Flow: drop zone and **Choose files** (`.csv`, several at once, a drop anywhere on the dialog works) → the whole set is
  sent to `import-shipment` in `preview` mode on every change → a row per file (distributor pill, shipment or delivery
  number, lines, free promos left out, lines with no in-store date) and the § 3.4 lines: books to load (PRH / Lunar /
  copies / on-sale dates), quantity changes (old → new), unchanged, ⚠ Lunar rows that would be replaced (named), not
  matched to the catalog, free promos by file, lines with no date, and the Tuesday line. A red file shows its reason and
  there is no preview until it is removed. The footer reads "Preview only. Load this week with the import script as
  usual." There is no Apply button anywhere.
- Local only, never committed: `playwright/shipment-upload-ui-verify.mjs` (the dialog harness) and
  `playwright/shipment-upload-cls-wrap.mjs` (runs the F166 harness with three temporary shipment rows for this week).

**Checks**

| Check | How | Result |
|---|---|---|
| Harness can fail | `shipment-upload-ui-verify.mjs` on the staging bytes before the push | red: no button for the store admin |
| Working tree | same harness, `--local` (page served into the staging origin) | 50 passed, 0 failed. It first failed once, on **"Start over" showing when it should be hidden** (`.btn`'s `display` beat the `hidden` attribute); fixed with `.ship-dialog [hidden] { display: none; }` |
| Deployed bytes | served `arrivals.html` hash vs the commit, then the harness against staging | `d32efcbdb38c8b4d` equal, 5 of 5 samples; harness 50 passed, 0 failed |
| Who sees it | harness | customer: no button, no dialog; impersonating admin: none; store admin: one button, in the toolbar |
| Preview truth | harness, real function, three seeded rows (1 changed, 1 unchanged, 1 replaced) | every number in the dialog equals the function's answer; the replaced row is named; changes read old → new |
| Refusals | harness | empty file, a non-`.csv` file (no request is made) and a repeated file each give a red row and no preview; Remove brings it back; Start over clears |
| Failures | harness, intercepted function | a 500 is shown once with Try again; no network says so; an answer arriving after Start over is ignored |
| Keyboard | harness | Escape closes and focus returns to the button; Enter reopens it empty; Tab never reaches the page behind |
| Safety | harness | a hostile file name is shown as text; the dialog does not print; the page's only calls beyond reads are its own visit log and the function; `weekly_shipment` changed only by the three seeds |
| Widths | harness at 1350, 390 and 320 px, screenshots inspected | the dialog and footer fit; nothing overflows sideways; a long preview scrolls inside the dialog. Two details fixed after looking: dates read "Tue, Dec 1 and Wed, Dec 2", and the Remove button and line count share one row on a phone |
| Layout shift (F166) | `shipment-upload-cls-wrap.mjs`, 0 / 2 / 12 exception rows, desktop and mobile profiles | before and after both read **0.001 desktop, 0.018 mobile** at every size; toolbar height 31 px at both |
| Full suite | `npx playwright test --reporter=line`, run on the deployed bytes with the working tree on `staging` | **170 passed, 1 skipped, 0 failed, 0 flaky, 29.1 min**, read from the log's own summary line |
| Teardown | a separate read-only script | 0 rows, profiles or auth users left from either harness; `weekly_shipment` back to 1397 |

**Choices made while building**
- The preview runs by itself whenever the file set changes (no separate "Preview" step); closing the dialog clears it, so
  a preview always describes the database as it was when it was made.
- It closes on Escape or Close, not on a click outside, so a stray click does not lose a preview.
- Per-file counts are labelled "lines"; "books" is the plan's term for built rows and is used in the preview line, with
  the copies beside it.
- The Tuesday line is computed from the on-sale date's Monday-Sunday week and 15:00 UTC, on the viewer's clock. When
  that time has passed it says so ("That week's arrivals email was due …"), because "load before" would then be false.
- A client-side cap refuses a single file over 2 MB; the function's own limits decide everything else.

**For Rick's `/promote-prod`** (this is the plan's S2 step 3): the PR against `main` carries `arrivals.html`, the
`import-shipment` source and docs (staging also differs by `config.js` and the F125 migrations asymmetry, as always).
No SQL. `app.js` is untouched, so `merge=ours` has nothing to drop. **Deploy `import-shipment` to production right after
the merge, from a worktree of `origin/main`, with `--no-verify-jwt` (D6); it is a new function, so there is no live
`verify_jwt` to preserve, but read the unauthenticated behaviour after, and hash the downloaded artifact against the
source.** Until it is deployed the button answers with an error. A write-smoke is not needed (read-only, nothing touches
`Preorders`).

**For the soak (V10, Rick):** preview the week's files in the dialog, then run Run B as usual, and compare. The dialog's
numbers map to the CLI's lines like this: per-file lines = `N rows`; free promos = `N promos filtered`; "books will be
loaded" with its PRH / Lunar split = `Upserting N shipment rows (x PRH via UPC/delivery, y Lunar via item_code)`; "not
matched to the catalog" = the `Unmatched` lines. The CLI counts matches before repeated lines are merged and the preview
counts built rows, so a week with repeated lines can differ by exactly those lines.

**Not verified**
- Production, in any way. The function is not deployed there yet. *(Superseded the same day: see the promotion record below.)*
- Safari or iOS (WebKit), and a real phone. Chromium only, with Playwright's touch emulation.
- The operating system's file picker and a real drag from a folder: files were set on the input and dropped as synthetic
  events.
- Rick's own look at it. The soak (V10) has not started and no reminders are set yet; they are set after the promotion,
  for the two Fridays that follow it. *(Reminders set after the promotion; see below.)*
- The 15:00 UTC Tuesday time is the cron's schedule as recorded in CLAUDE.md; the production cron was not read.

### S2: promotion and the soak (2026-12-01)

**Promoted.** Rick's `/promote-prod`: PR #194, merge `4950c13` (merged 19:39:46Z), promotion commit `cf0c874`, parents
`cca911e` (main) and `1ab45db` (staging tip). 10 files: `arrivals.html`, the `import-shipment` source and docs. Gates
and evidence are in CLAUDE.md's "PROMOTED TO PRODUCTION 2026-12-01" entry.

**Function deployed to production** at 19:40:46Z (version 1), from a worktree of `origin/main`, `--no-verify-jwt`. It did
not exist there (a 404 before), so there was no live `verify_jwt` to preserve.

| Check | Result |
|---|---|
| `verify_jwt` OFF, by behaviour | no header and a garbage bearer both get the function's own `{"error":"Unauthorized"}` (401); the control `approve-customer` (ON) gets the gateway's "Missing authorization header" and "Invalid JWT"; GET 405, OPTIONS 200 |
| Deployed = source | the downloaded artifact hashes `07e55d5019712cc0`, equal to `origin/main` and to the staging copy |
| Served pages | `arrivals.html` (`d32efcbdb38c8b4d`) equals `origin/main` on both `pulllist.app` and `rjbookstop.pulllist.app` (3 of 3); `app.js`, `config.js`, `style.css`, `admin.html`, `mylist.html` equal `origin/main`; `setupShipmentImport` x1, `btn-import-shipment` x1, no Apply control; `config.js` prod ref x1, staging ref x0 |

**Not verified on production:** a signed-in preview. The agent has no production session, so the first real check is
Rick's first Friday (below).

**Gate scheduled (2026-12-01):** the V10 soak is two Fridays, 2026-12-04 and 2026-12-11. Reminders at 8:00 AM ET on each:
one-time routines `trig_01DDdMpkTDt6i7ZYZh5NK2tg` (12-04) and `trig_01F9Uqury3r6kxt6GjpnTfWx` (12-11), created with no
connectors (the server attaches the account's by default; they were cleared), and a calendar event for each. They
only remind. The soak is for Rick: preview the week's files in the dialog, then run Run B and compare (the mapping is in
the S2 record above), and tell Claude what matched or differed. S3 may start on staging during the soak; nothing is
promoted until V10 is green.

### Extra observation: a midweek PRH delivery, preview against the dry run (2026-12-02, Wed)

**This is not one of the two soak Fridays and does not count toward V10.** It is one extra, PRH-only data point, taken the
first time the production dialog was used (Rick's own look, signed in as himself). It does not cover the Lunar path.

Rick had a midweek Random House delivery. He previewed it in the production **Import shipment** dialog, then ran
`node .\import.js ... --no-write` (the dry run) with the same file and pasted both. **The real run had not been reported
when this was written**, so what the real run wrote is not recorded here.

| What | Preview (dialog) | Dry run (`import.js --no-write`) |
|---|---|---|
| Delivery | 0076442434 | 0076442434 |
| Rows | 20 books to load | 20 rows |
| Split | 20 PRH, 0 Lunar | 20 PRH, 0 Lunar |
| On-sale date | Wed 2026-12-02 | 2026-12-02 |
| Matched to catalog | no unmatched titles shown | 20 of 20 |
| Copies | 75 | not printed |
| Existing rows replaced / quantity changes | none shown | not reported by an upsert |

**Result: they agree on every fact both report.** The one thing the CLI cannot confirm is the 75 copies. The check after
the real run: `weekly_shipment` rows for PRH and on-sale 2026-12-02 should rise by 20 rows and 75 copies (count them before
and after). The file was renamed (`Shipment-detail-PRH.csv`), so the delivery number was the identity check.

**Real run confirmed 2026-12-06, read from production (GET only, service role):** PRH rows on 2026-12-02 created at
2026-12-02 15:10Z are **20 rows, 75 copies, all matched**, exactly the preview. (The other 16 PRH rows on that date were
loaded 2026-11-28 16:56Z, 2 of them unmatched.) So the 75 copies the CLI could not confirm are now confirmed.

**What the preview did not show, and the dry run did: seven in-store-date changes.** The real run also re-upserts the
catalog (plan D4), and the dry run listed two reserved titles (KING SPAWN #64 CVR A, 2027-02-24 to 2027-03-03; SPAWN #384
CVR A, 2027-02-17 to 2027-03-17) and five unreserved titles, all moving later from February to March 2027. Read from the
scripts folder, not from Lunar: no Run C log or unreserved-log names either Spawn title, the last Run C was 2026-11-25,
and the day's Lunar and PRH catalog files were downloaded the morning of 2026-12-02 (about 09:57 to 10:02). So the reading is
a fresher file correcting the database, **not** an older file undoing a Run C correction. **Which date is right was not
checked against Lunar's site.** This is exactly the D4 consequence plan § 4 already records (the weekly catalog re-upsert
stays, and can move dates); a late-file load with brand-new catalog CSVs makes it visible in a way the preview, which reads
only the shipment files, cannot.

**The email gap, which the preview warned about and the CLI did not.** The Tuesday arrivals email (cron, Tuesday 15:00 UTC)
had already run, so a customer whose only title this week is in this midweek delivery was not emailed; This Week will show
the shipment once it is loaded, with no email. The function that sends it (`notify-arrivals`) skips anyone already emailed
for the week, so a manual run after the load would reach only customers not yet emailed (its `dry_run` shows the count
first). **Not run, and not decided: whether to send.** Read from the source, not tested for this case.

**For S3 to S5 (a question, nothing decided):** a midweek load is a normal event, so the apply step may want to say, in the
same words as the preview's warning, that no email will go for this week's late shipment, and offer the manual send. That is a
product call for Rick before S4.

Other dry-run lines read as expected: 76 subscriptions, 31 already reserved, 0 to insert; 3 withdrawn titles, none
reappearing; 4 reservations to auto-fulfil, all with an arrival record. "9 incoming items already exist under a different
catalog_month" has no baseline here, so it is recorded, not judged.

### V10 Friday 1 (2026-12-04): PRH matches; Lunar not compared, because the dialog read last week's file

Rick previewed the week's files in the production dialog (screenshot), then ran Run B (`node .\import.js` with the 2026-12
catalog files and both shipment files) and pasted the console. A first CLI attempt failed at "Reading catalog files"
(below); the second completed. Checked against production afterwards, read-only (GET, service role, 2026-12-06).

| What | Preview (dialog) | CLI (`import.js`) | Production |
|---|---|---|---|
| PRH delivery | 0076309976, 36 lines | 0076309976, 36 rows, 36/36 matched | 2026-12-09: 36 rows, 148 copies, 0 unmatched, loaded 12-04 17:45Z |
| PRH on-sale | Wed, Dec 9 among the dates | 2026-12-09 | 2026-12-09 |
| PRH copies | 148 (the 246 total less the 98 Lunar copies below) | not printed | 148 (the file's own header also says 148 units) |
| Lunar file | **shipment 918142**, 46 lines, 2 free promos | **shipment 921201**, 71 rows, 1 promo filtered | 2026-12-09: 71 rows, 157 copies, 0 unmatched, loaded 12-04 17:45Z |
| Already loaded | 46 already loaded, unchanged | n/a | 918142's dates hold exactly 46 Lunar rows (3 on Dec 1, 43 on Dec 2), 98 copies, loaded 2026-11-28 16:56Z |

**Result.** **PRH: they agree on every fact both report** (delivery, rows, matches, date; copies agree with production).
**Lunar: not compared.** The dialog was given the previous week's Lunar invoice (918142, already loaded by the 11-28 run);
the CLI loaded this week's (921201). The `Shipment-detail-LUNAR.csv` in the catalogs folder was written 12-04 12:43:15 EST,
so the new file most likely replaced the old one after the preview. **The preview of the old file was itself correct:**
production holds exactly 46 Lunar rows and 98 copies on its two dates, all from the 11-28 load, so "46 already loaded,
unchanged", the 246 copies and the "email was due Tuesday, Dec 1" warning were all true. That is the § 3.4 promise
("re-uploading a loaded file is safe and says so") working on real data.

**Friday 1 counts for PRH only.** A like-for-like Lunar check is still possible without waiting a week: preview the two
files now in the catalogs folder (already loaded). If the function parses as the CLI does, the dialog should read: Lunar
shipment 921201, 71 lines, 1 free promo; PRH 0076309976, 36 lines; **107 books (36 PRH, 71 Lunar), 305 copies, on sale
Wed, Dec 9; 107 already loaded, unchanged**; no quantity changes, no Lunar rows replaced, nothing unmatched. Any new row,
quantity change or replaced row would be a parity difference.

**Re-preview done (Rick, 2026-12-06): "all 107 already loaded, unchanged."** So the dialog read this week's two files
into the same 107 rows, with the same quantities, that the CLI wrote. That is his report; his words do not restate the
per-file lines, the promo count or the 305 copies. **Friday 1 is complete for both distributors.** It is a stronger check
than count matching, because "unchanged" compares each row's key and quantity with what the CLI actually stored.

**A question for S3 (nothing decided):** the headline counted the 46 no-op Lunar rows into "82 books will be loaded", and
only the second line said they were already loaded. When every line of a file is already loaded, the dialog could say so
on that file's row ("all 46 lines already loaded; is this last week's file?"). Rick's call.

**The first CLI attempt.** It stopped at "Reading catalog files" with `Invalid Record Length: columns length is 1, got 12
on line 5`, before any write. Neither catalog file has that shape now (59 and 62 fields on line 1); the Lunar shipment
file does (one field on line 1, a 12-field header on line 5). So a Lunar shipment file was most likely in a catalog file's
place at that moment. Inference, not checked; the guard failed closed.

**Seen in the same paste, not part of V10:**
- The new-catalog email was sent (22 sent, 0 failed). **Intended (Rick, 2026-12-06):** the weekly email reminds
  customers to review My List and the order deadline; a new month is loaded about a week early with `n` and announced
  on the next weekly run. The SOP said `n` on shipment runs, which never matched practice; corrected the same day.
- IRON MAN #12 COVER D TAURIN CLARKE HELMET VARIANT (PRH `75960621491401241`, on sale 12-02, 1 customer) has no shipment
  record; 125 were due to auto-fulfil and 124 were, so F155's 14-day hold kept it open and it stays on Order Follow-Up.
- The stale Step 4b line ("until check-dates.js gains the candidate report (S2)") printed again; the scripts are frozen
  for the soak.

### V10 Friday 2 (2026-12-11): both distributors match on every fact; V10 is GREEN

Rick previewed the week's two files in the production dialog **before** running Run B (the preview read "116 books will
be loaded", none already loaded), then ran `node .\import.js` with the 2026-12 catalog files and both shipment files, and
pasted both. Unlike Friday 1's first try, the preview and the CLI read the same files, before anything was loaded.

| What | Preview (dialog) | CLI (`import.js`) |
|---|---|---|
| Lunar file | shipment 924328, 60 lines, 4 free promos left out | Format B, 60 rows, shipment 924328 (4 promos filtered) |
| PRH file | delivery 0076484239, 56 lines | Format A, 56 rows, delivery 0076484239, shipped 2026-12-11 |
| Books to load | 116 (56 PRH, 60 Lunar) | `Upserting 116 shipment rows (56 PRH ..., 60 Lunar ...)`, 116 upserted |
| Not matched to the catalog | none shown | PRH 56/56, Lunar 60/60 matched, no `Unmatched` line |
| On-sale date | Wed, Dec 16 | 2026-12-16 |
| Copies | 330 | not printed |

**Result: they agree on every fact both report.** No repeated lines (60 + 56 = 116 on both sides), so the "can differ by
the repeated lines" allowance was not needed.

**The 330 copies, checked against the files, not the database.** The import script's own `normalizeShipment` (scripts
`main` `1e7a5aa`) on the same two files gives 60 Lunar rows with 139 copies and 56 PRH rows with 191 copies, all on
2026-12-16: 330. **A read of the stored rows was refused by the session's permission check and not worked around**, so
that the database holds 330 copies on 2026-12-16 is inferred from the upsert line, not read.

**V10 is green:** Friday 1 (2026-12-04, PRH on the day, Lunar on the 12-06 re-preview, "all 107 already loaded,
unchanged") and Friday 2 (above). The S2 completion box is ticked. S3 to S5 may be promoted once their own staging gates
(V5-V8) are green; none has started.

**The arrivals-email deadline was met:** loaded Friday, the preview's deadline was Tue 2026-12-15 10:00 AM ET.

**Seen in the same paste, not part of V10:**
- **The import writes Lunar's "cancelled" placeholder date into the catalog.** Three unreserved December variants
  (`1226AC0580`-`0582`, ARCHIES SPRING SPECTACULAR #1 CVR D, E, F) moved 2027-02-24 to **1901-01-01**: the December Lunar
  file lists them with In-Store 1/1/1901, FOC 1/1/1900 and the note "Cancelled by publisher" (the only 3 such rows of
  1,316). `check-dates.js` has ignored any date before 2000 since scripts `8e2dae9` (2026-10-11; `import-sop.md` § Run C
  "Cancelled titles"), but `import.js` has no such guard (no match for a placeholder check in it). Unreserved today, so no
  customer sees a change (an FOC of 1900 is past, so the default catalog rule hides them; inferred, not read). **Not yet
  filed; raised with Rick.** The case that matters is a reserved title: the import would write 1901-01-01 and, since
  that is more than 14 days past, Step 9 would close the reservation in the same run with nothing showing it arrived
  (read from the code, not tested).
- `n` was answered to the catalog email, so no weekly reminder went out this week (Friday 1 records Rick's intent that
  the weekly run sends one), and `notify-customers`' first live send since F184's deploy (2026-12-09) is still ahead.
- Three titles with no shipment record are past on-sale and held by F155's 14 days (Auto-fulfilled 0): TMNT Holiday
  Special RI 25 and Starship Godzilla #3 RI 10 (PRH, on sale 12-09), and IRON MAN #12 CVR D (12-02, first seen Friday 1).
- Same-month refresh: 6 reserved and 9 unreserved in-store-date changes (D4's weekly re-upsert, as on 12-02); 8 incoming
  items already exist under another catalog month; subscriptions 75, 30 already reserved, 0 to insert; 68 old
  `usage_events` purged; the stale Step 4b line printed again.

### S3: the write path, on staging (2026-12-12)

Built and verified on staging; **production untouched** (its `import-shipment` is still version 1, preview only, and the
SQL function does not exist there: `docs/sql/2026-12-12-apply-weekly-shipment.sql` reads `staging=APPLIED | prod=PENDING`
on purpose, so `/promote-prod` step 0 blocks until S5). Branch `feature/shipment-upload-s3`, merged `--ff-only` into
`staging`; staging tip `d6d7d17`.

**What was built.**
- **The SQL function** `apply_weekly_shipment(p_tenant_id, p_prh_rows, p_lunar_rows)`: one transaction, `SECURITY
  DEFINER`, `search_path = public`, an advisory lock per shop, `service_role` only (EXECUTE revoked from `PUBLIC`, `anon`
  and `authenticated`, F124). PRH rows upsert on `(tenant_id, distributor, upc, on_sale_date)` and **replace** the
  quantity, as the CLI's merge does; Lunar rows are deleted for each on-sale date in the upload and then inserted (the
  CLI does these as two requests, here they are one transaction). It never reads a tenant from the rows.
- **The function's apply mode.** `mode: "apply"` needs the `plan_hash` the preview returned (a missing or malformed one is
  400). The plan is built again from the same files and the database as it is now; a different hash is 409
  `plan_changed`, a plan with a refused file is 422, and the write is one call to the SQL function. The shop is the
  caller's, never the body's. The preview now says `apply_available: true` and a per-file `already_loaded`.
- **A `shipment_imported` usage event** per successful apply, attributed to the admin: counts, dates and invoice numbers
  only (no title, no price); a refused apply logs nothing.
- **The dialog.** The Apply button ("Load N books") exists only when the answer says `apply_available` and `can_apply`;
  a confirm step ("Load N books (X copies) on sale ...?", the replaced-Lunar warning, the quantity-change line) with Back
  and "Yes, load"; a result view ("N books loaded", removed Lunar rows, unmatched) with Done; Escape and Close are blocked
  while it saves; the week behind the dialog reloads to the week that was loaded.
- **The two V12 additions.** (a) A file whose every line is already loaded says so on its own row ("All N lines are
  already loaded. Is this last week's file?"), and the headline counts only the books that add or change something
  ("nothing new to load" when there are none; "Load anyway" stays allowed). (b) When a week's arrivals email has gone
  (Tuesday 15:00 UTC), the confirm step and the result say "Customers will not get an arrivals email for these books this
  week."; an upload that spans two weeks names only the late dates.

**Rick's decision during the session (2026-12-12).** A line whose title is only markup or whitespace (`&nbsp;`, `<br>`,
`<i></i>`) passes the parser's raw-title test and cleans to nothing, and `weekly_shipment.title` is NOT NULL, so one such
line would make the whole apply fail and roll back with no way to see which line. The CLI's batch of 100 fails the same
way (and for Lunar has already deleted that date's rows). **Rick chose to refuse it at preview ("Add the preview refusal
(option 2)")**: code `empty_title`, "Line N: the title is empty once formatting codes are removed.", line number only.
Only a line that would be loaded counts (one with no in-store date never reaches the table). The parser is not changed,
so the two-copies rule (§ 3.6) is not triggered. Measured first: 0 of 317 lines across 25 files (the real files on disk,
two old PRH deliveries and every fixture set) clean to nothing, and the real files hold no markup at all.

**The SQL gate.**
- Tested before Rick ran it in PGlite 0.6.3 (Postgres in WebAssembly, a stand-in schema from § 4.10 and Supabase's default
  function grants simulated): 29/29, including a forced failure rolling the whole table back and a VERDICT that reads
  FAIL when `anon` or `PUBLIC` is re-granted. **PGlite is not Supabase's Postgres.**
- Rick ran it on staging; the VERDICT row read `function_exists` true, `overloads` 1, `security_definer` true, `config`
  `{search_path=public}`, `anon_can_execute` false, `authenticated_can_execute` false, `service_role_can_execute` true,
  `public_grants` 0, `tenants_here` `demoshop,raysandjudys,riverside-comics`, `verdict` **OK**.
- Confirmed by behaviour: an anonymous POST to `rest/v1/rpc/apply_weekly_shipment` returns **401, `42501`, permission
  denied for function**.

**The function on staging.** Deployed `--no-verify-jwt` from the committed source. `verify_jwt` read by behaviour before and
after: both an unauthenticated and a garbage-bearer POST return the function's own `{"error":"Unauthorized"}`, while
`approve-customer` (control, ON) returns the gateway's `UNAUTHORIZED_INVALID_JWT_FORMAT`. The downloaded artifact's
CR-stripped sha256 equals the committed source (`5054e9b699c49c45`).

**Gates (local harness `playwright/shipment-upload-s3-verify.mjs`, never committed, fixtures local only; every row it
writes is dated 2099 and the whole range is cleared and re-read 0).**
- **V5, apply parity with the CLI: 30 checks, green.** The CLI's own `upsertShipment` (cut out of `import-staging.js` as
  written and run with its globals) and the function's apply start from the same rows, over the five fixture weeks
  (199 rows compared): the tables are identical on every column but `id` and `created_at`; a PRH line already loaded is
  updated in place (same row, quantity replaced, not added); Lunar rows on an upload date are replaced and a Lunar row on
  another date, an unrelated PRH row and the other shop's row are untouched; the function's counts equal the plan's.
  **Negative control seen red:** with the function path skipping the apply the same checks fail in every week.
- **V6, forced failure and grants: 8 checks, green.** A last Lunar row with no title fails the database (`23502`) and the
  table is **exactly** as before (same rows, same ids, read back); the same call without that row applies, so the failure
  was that row. `anon`, a customer and a shop admin calling the SQL function directly get 401/403 `42501`; the service
  role may.
- **V7, changed between preview and apply: 17 checks, green.** A touched row changed, a Lunar row added on an upload date,
  and a different set of files each give 409 `plan_changed` and nothing written (read back); a fresh preview with no
  change applies (control); the same request sent again after it landed is 409, so a double click cannot load twice. No
  sign-in is 401, a garbage token 401, a customer 403; another shop's admin writes only to its own shop and a `tenant_id`
  in the body is ignored. Exactly one `shipment_imported` event was logged for the apply that landed and none for the
  four refusals; it holds only the planned counts and no title.
- **The empty-title refusal: 16 checks.** **Seen red on the previously deployed function** (accepted the file,
  `can_apply` true) and green after the deploy; each of five title shapes is refused; an untitled line with no date is
  not refused (control); apply on the refused file is 422 and writes nothing.
- **Together: 73 passed, 0 failed** (title 16, V5 30, V6 8, V7 17, teardown 2). Teardown re-read 0 for every row, user and
  usage event.
- **Regression:** the S1 parity harness is **85/85** (83 before; its V2 mode checks now assert the S3 wording: a missing or
  malformed hash is "Preview the files first", a missing or unknown mode is "Say whether to preview or apply"; both 400,
  nothing changed). V1's parser parity is unchanged, so no parser block moved. Unit suite **541/541**.

**V9 and V12, the dialog (`playwright/shipment-upload-s3-ui.mjs`, never committed; sandbox rows dated 2020, the clock
injected and always earlier than real time so the stored sign-in stays valid).**
- **V12 seen RED on the S2 bytes first** (what staging served before the push; no `already-loaded`, `no-email` or
  `apply_available` in the served page): no Apply button at all; an all-loaded file showed no note and its 46 books were
  counted as new ("46 books will be loaded"). The no-email sentence could not even be reached, because the S2 page has no
  confirm step or result view. The two controls (a plain preview and a preview-only footer) behaved as on S3.
- **Green on the S3 page, 56/56, on the working tree and again on the deployed bytes:** Apply exists only when the
  function says it can (a response without `apply_available` leaves no Apply button in the DOM; a plan it cannot apply, a
  refused file likewise); confirm, Back, apply, result, Done; Escape and Close blocked while saving; the week reloads;
  409, 500 and a lost connection each worded correctly (a lost connection does **not** claim nothing changed); V12 (a) and
  (b) as above, with the control (same files, clock before the email time: no sentence) and the two-week case.
- **S2's dialog harness is 50/50** on the S3 page (three expectations updated to the S3 contract: preview-only footer, no
  Apply anywhere, the headline now counts only new books).
- **F166 layout shift unchanged: 0.001 desktop, 0.018 mobile at 0, 2 and 12 exception rows**, store-view behaviour checks
  all passing.
- **Screenshots at 1350, 390 and 320 px inspected.** **Two defects of mine, found by looking, not by the overflow
  checks:** at 390 px Back sat beside the confirm text and "Yes, load" alone on the line below it (now one wrapping
  group, `.ship-foot-actions`); at 320 px the no-email sentence in the result view sat at the end of the scrolling body,
  behind the footer (now in the footer beside Done, as in the confirm step). Both fixed (`d6d7d17`) and re-inspected.

**Faults in my own harnesses, stated plainly.** A route handler answered a request Playwright had already handled and
the dialog harness crashed, skipping its teardown and leaving one throwaway admin; found, removed, re-read 0, and the
handlers are now guarded, with a backstop so a stray rejection cannot skip teardown. V7's "one event" check ignored that
V5 had already logged events for the same admin (it passed alone, failed combined); it now counts from a baseline.

**Full Playwright suite on the deployed bytes (V9's rule): 171 passed, 1 skipped, 0 failed, 28.5 min**, read from its own
summary line (the launcher's "exit 0" notice is not the evidence), run directly with `npx playwright test --reporter=line`
with the working tree on `staging`, after the served `arrivals.html` (`84c2d51a7a04eeb8`) matched the commit on three
consecutive reads of the plain URL. No flaky test. The same count as the last full run before this work (171 passed, 1
skipped, 2026-12-09, store contact S4), as expected: S3 changed no page the suite loads except `arrivals.html`. Afterwards: no `pw-shipup*` / `pw-shipui*` user, 0 rows in either sandbox year, 0
`shipment_imported` events, the founding shop's `catalog_filters` row present. Five `pw-*` tenants exist, all older than
this session (four from August, F130's, and `pw-1a27cace` from 2026-12-03); none is from these harnesses, left alone.

**Not verified.**
- **PGlite is not Supabase's Postgres**; the SQL's real proof on staging is the VERDICT, the anon refusal and V5-V7.
- **No type check of the function** (no Deno or `tsc` here; `node --check` on the type-stripped source only); the staging
  deploy and every gate ran the real runtime.
- **Chromium only**: not WebKit, not a real phone, not the OS file picker.
- **Never run on production** and not meant to be yet (S5). **Not run with a real week's real invoices**: the gates use
  the fixture weeks (real invoices with dates moved), not a live Friday.
- **Only the title is guarded at preview.** Another value the database could refuse (a quantity beyond 2,147,483,647)
  would make the apply fail whole and say "Could not save the shipment. Nothing was changed."; it is not in any real
  file and was not built against. Not filed.
- Analytics' staff toggle hiding `shipment_imported` is read from the code (`filteredEvents()` hides admin-user events by
  default), not observed in a browser.

### S4: Step 9 on apply, on staging (2026-12-12)

Built and verified on staging; **production untouched** (its `import-shipment` is still version 1, preview only; S4 adds no
SQL). Branch `feature/shipment-upload-s4`, merged `--ff-only` into `staging`; staging code `11e2c8e`, which was the staging
tip when it was verified (`11e2c8e`).

**What was built.**
- **The function** (`supabase/functions/import-shipment/index.ts`, +211 / -4): after a successful apply, `runStep9()` runs
  for the caller's shop. (1) The arrival check: it reads every open reservation whose title is past its on-sale date
  (paged, the UTC date as the CLI) and the shop's shipment rows (paged), classifies each `arrived` or `unknown` by the F76
  three-key match (never `not_arrived`), plans the writes with F180's keep rule (only NULL or `unknown` may change, and
  `unknown` only rises to `arrived`), and writes in batches of 100 with the same rule in the database filter
  (`or=(arrival_outcome.is.null,arrival_outcome.eq.unknown)`), so a mark an admin makes between the read and the write
  survives (counted as `changed_since_read`). (2) `auto_fulfill_past_on_sale(p_tenant_id)`. The answer gains `step9`, counts
  only (§ 3.5).
- **One deliberate difference from the CLI, mine, for Rick to confirm:** if the arrival check cannot finish, the
  reservations are **not** closed (§ 3.5). Cheap to reverse (one early `return`).
- **The dialog** (`arrivals.html`, +32): the result view says "N reservations closed" (only when N is above 0), "N
  reservations past their on-sale date have no shipment record" (a warning, with the number of titles and "check them on
  Order Follow-Up"), and, when Step 9 could not finish, a red note saying so and that the reservations will be closed the
  next time a shipment is loaded. An answer with no `step9` (an older function) says nothing, so the page is safe against
  production's version 1 until S5.
- No SQL, `app.js`, nav, `config.js` or import-script change. The parser is untouched, so § 3.6's rule for the parser is not
  triggered; the new Step 9 copy has its own rule in the function header.

**An exposure found before any test applied, and how the tests handle it.** Step 9 acts on every open past-on-sale
reservation of the caller's shop, not only on the titles in the uploaded files. Read only on 2026-12-13 UTC, staging's
founding shop held 34 of them (30 unmarked, 4 `unknown`; no other shop held any), so a test apply as that shop's admin
would mark and close real staging reservations. The two S3 harnesses that apply as the founding admin now take a
before-state of both shops' reservations (80 rows, every column) before their first apply, write it to a file, and put
back exactly `arrival_outcome`, `fulfilled` and `fulfilled_at` in teardown, reading every row equal afterwards
(`playwright/s4-guard.mjs`; `--restore` undoes an interrupted run from the file). Its line read "Step 9 changed 34" on the
function gates and on the deployed dialog run (a real apply), each time followed by "back exactly as found". V8 itself
uses two throwaway shops and never writes to the founding shop (every column of its reservations read before and after,
equal).

**Gates.**
- **Type check, for the first time.** `tsc` 5.6 under `strict`, with stubs for `Deno` and the `npm:` import, over the whole
  function file: clean. A deliberate type error in a copy turned it red (control). This closes S3's "no type check" gap
  for the file as it now stands.
- **Deploy.** Staging only, `--no-verify-jwt`; `verify_jwt` read by behaviour before and after (the function's own
  `{"error":"Unauthorized"}` both times; the `approve-customer` control returns the gateway's
  `UNAUTHORIZED_INVALID_JWT_FORMAT`); GET 405, OPTIONS 200; the downloaded artifact's CR-stripped sha256 equals the commit
  (`a51ccbdd9e6ede0f`).
- **The logic, offline (`playwright/shipment-upload-s4-logic.mjs`, 37 checks; 38 with `--real`).** The real Step 9 source is
  cut out of the function and run (a) against the import script's own `classifyArrivalOutcomes`,
  `planArrivalOutcomeWrites`, `findUnverifiedFulfillments` and `arrivalOutcomePatchUrl` on 20,000 random states, every
  answer identical; (b) against an in-memory PostgREST: both pages of more than 1,000 reservations, write batches never
  over 100, marks already set never written, the F180 filter in every write, a mark landing between the read and the
  write left alone and counted, a failed read or a refused write batch leaves the reservations **not** closed, a refused
  close is reported with the marks kept, an unreadable close answer invents no count, and no code, barcode, id or
  upstream error body reaches the answer or the logs. **13 broken copies each seen red** (the evidence match without the
  catalog id, `not_arrived`, no keep rule, unknown over unknown, no F180 filter in the write, kept rows counted as
  missing, batches of 1000, only the first page, closing after a failed check, no date filter, no tenant on the shipment
  read, an error body logged, a title returned). **Real data, read only (`--real`):** on staging's 34 open past-on-sale
  reservations and 1,396 shipment rows the function's classification and write plan equal the CLI's (would write 30,
  keep 0).
- **V8, live (`playwright/shipment-upload-s4-verify.mjs`, 32 checks, green).** Two throwaway shops, A and B, get identical
  catalogs, 36 reservations and the same shipment rows (the real w1 week, dates moved; shop A's rows are the ones B's
  preview builds). The covered kinds: linked by catalog id (PRH and Lunar), covered only by barcode, covered only by item
  code, and not covered at all. Shop A is run through the import script's own Step 9 (its source cut out of
  `import-staging.js` and run as written, then the auto-fulfil call `main()` makes); shop B through the deployed
  function's apply. They end with every reservation in the same state (arrival mark and open/closed), the same open
  count (28), the same count with no shipment record (4), the same count kept (16) and the same number closed (22), and a
  second run agrees too (apply: nothing marked, nothing closed). Read off shop B, so two wrong answers cannot agree:
  every reservation a person had already marked stays as marked **even where the invoice now covers it** (8 of those),
  covered unmarked ones become `arrived` for each covered kind, an uncovered unmarked one becomes `unknown` and never
  `not_arrived`, one released three days ago with no record stays open (F155's 14-day deferral), one released years ago
  is closed whether or not anything shows it arrived, and one not yet on sale is untouched. The answer carries exactly the
  ten documented fields and nothing about a title, code, barcode or person. Shop A is unchanged by B's apply, and so is
  the founding shop. **Negative control seen red:** with shop A deliberately nudged by one reservation, four checks fail.
  Teardown re-read 0 for both shops, their catalogs, reservations and shipment rows, the users and their events.
- **Regression.** S1's parity harness **85/85**; the S3 function gates **74/74** (73 plus the guard's check; V5's table
  parity and V7's one-event count unchanged); the S2 dialog harness **50/50**; unit suite **541/541**.
- **The dialog, `shipment-upload-s3-ui.mjs`: 80/80 on the deployed page** (56 before; 24 new: the guard's check, four in
  section B on the real apply, whose result view shows the real counts, and a new section G with the apply answer faked from
  a real preview: a normal Step 9, the singular wording, nothing to say adds nothing, the check failing, the close
  failing, no `step9` at all, a null count never shown as a count, and the result at 1350, 390 and 320 px with every line
  fitting and the last one reachable). Section G was first run on the working tree and gave 22 of 23: the one failure
  was my regex for the singular line (the line's text also holds its note), fixed in the test, not the page.
- **Screenshots at 1350, 390 and 320 px inspected**; the result is legible at 320 px and Done stays on screen.
- **F166 layout shift unchanged: 0.001 desktop, 0.018 mobile at 0, 2 and 12 exception rows** (through
  `shipment-upload-cls-wrap.mjs`, which seeds the week's shipment; my first run used the raw harness, whose panel has no
  shipment to list, so it read 0.035 and 0 exception rows: a wrong entry point of mine, not a page change).
- **Full Playwright suite on the deployed bytes: **171 passed, 1 skipped, 0 failed, 27.1 min**, read from its own summary line (the launcher's "completed, exit 0" notice arrived seconds after the start and is not the evidence), run directly with `npx playwright test --reporter=line` with the working tree on `staging`, after the served `arrivals.html` (`fb4e207957cfe40a`) matched the commit on three consecutive reads of the plain URL. No flaky test; the same count as the last full run (S3, 171 passed, 1 skipped), as expected: S4 changed no page the suite loads except `arrivals.html`. Afterwards: no `pw-shipup*` / `pw-shipui*` user, no `zzs4*` shop, 0 rows in the 2020 and 2099 sandbox years and in this week, 0 `shipment_imported` events, the founding shop's `catalog_filters` row present, no harness state file. The five `pw-*` tenants are the ones that predate this session (F130's); none is from these harnesses**

**Faults in my own work, stated plainly.** (1) My first V8 fixture made only the PRH kinds decisive, so "covered by item
code" never decided anything while a check's label claimed it did; found by reading the counts (4 rows became `arrived`,
all PRH), and fixed so every covered kind has two rows that must become `arrived` and rows that must be kept despite
the invoice, with each kind checked on its own. (2) The logic harness's privacy control first used a fixture that never
reached the logging line, so "an error body is never logged" could not go red; its fixture now refuses a write batch whose
error body carries a private value, and the control is seen red. (3) The raw F166 harness run above.

**What a Friday will look like now.** The "no shipment record" warning counts open reservations past their on-sale date
that nothing has ever matched, **including ones an earlier week already marked `unknown`**, so it repeats on every apply
until staff resolve them on Order Follow-Up. That is the CLI's own count (parity is what V8 checks) and V8's second run
shows it (2 stay counted).

**Not verified.**
- **The function's failure paths on a real database.** A failed read, a refused write batch and a failed close are proven
  against the function's own source with a fake database; the live database cannot be made to refuse them without
  changing the schema, which this session does not do. A mark made between the read and the write is proven the same
  way (the fake database and the filter in the request), not raced live.
- **Never run on production** and not meant to be yet (S5); not run on a real Friday's data. Staging's reservations were
  restored after the test applies, and V8's shops are synthetic.
- **The dialog does not list titles** (the CLI prints one line per title); it shows counts and "check them on Order
  Follow-Up". A product call if Rick wants the list.
- **The scripts' own header comments do not yet point at the new second copy** (scripts repo, not touched this session);
  the rule is in the function header and here.
- Chromium only.

### S5: the cutover to production (2026-12-13)

The write path went live on production in the plan's order: the SQL first, then the client, then the function.
Rick's answer to the one open design question, quoted: **"Keep the stricter behavior; start S5"** (the function does not
close reservations when the arrival check cannot finish, unlike the script). **V11, the first real upload, has not
happened yet**, so this plan stays IN PROGRESS.

**1. Production SQL (Rick, then checked from outside).** Rick ran `docs/sql/2026-12-12-apply-weekly-shipment.sql` on
production and pasted the VERDICT: `function_exists` true, `overloads` 1, `security_definer` true,
`config` `{search_path=public}`, `anon_can_execute` false, `authenticated_can_execute` false, `service_role_can_execute`
true, `public_grants` 0, `tenants_here` `comicstore,rjbookstop` (so it was production), `verdict` `OK`. Checked by
behaviour the same day: an anonymous call to the production RPC returns **401 / `42501` "permission denied for function
apply_weekly_shipment"**, which also shows the function exists (a missing one would read `PGRST202`). The file's STATUS
line was set to `prod=APPLIED 2026-12-13` (commit `a489494`) so `/promote-prod` step 0 stopped listing it; step 0 then
listed only the two files whose `prod=APPLIED` sits on a continuation line (the same two as earlier promotions). Step 0b:
the client never names `apply_weekly_shipment` (only the Edge Function does), so no hard blocker.

**2. The promotion (PR #208).** Branch `feat/shipment-upload-s5-prod`, cut from `origin/main` with `origin/staging`
merged in (commit `fa13573`, parents `b21a790` and `a489494`). **Scope: nine files, two of them code** (`arrivals.html`
and `supabase/functions/import-shipment/index.ts`), seven docs; **no `app.js`, `config.js`, `style.css` or migration**.
Asserted per file on the merge result: `arrivals.html` and the function equal staging's copy; `app.js`, `mylist.html`
and `admin.html` are identical on both branches, so `merge=ours` had nothing to discard. `config.js` equal to
`origin/main` (production ref x1, staging ref x0); `supabase/migrations/` still 2 files; the PR file list re-read **on
GitHub itself** matched, MERGEABLE, the Cloudflare check passed. **Rick merged it as a merge commit, 2026-12-13
16:31:57Z, `30e81c9`.** *(His first "PR merged" message came before he had merged it; GitHub still showed it OPEN and
`main` unmoved, so nothing was deployed until `main` carried the merge. The state was read from GitHub, not taken from
the message.)*

**3. Served bytes, both production hostnames.** On `pulllist.app` and `rjbookstop.pulllist.app`, `arrivals.html`
(`fb4e207957cfe40a`, **the bytes the staging suite ran on**), `app.js`, `config.js`, `style.css`, `catalog`, `mylist`,
`admin`, `subscriptions`, `settings`, `analytics` and `account` are byte-identical to `origin/main` (CR-stripped
sha256/16, plain URLs, found on the second poll). Markers in the served `arrivals.html` on both: `apply_available` x3,
`Yes, load` x2, `step9` x3; `config.js` production ref x1, staging ref x0.

**4. The function.** Before: version 1 (deployed 2026-12-01), `verify_jwt` read **OFF by behaviour** (an unauthenticated
POST and a POST with a malformed bearer both return the function's own `{"error":"Unauthorized"}`, while the control
`approve-customer`, which has it ON, returns the gateway's `UNAUTHORIZED_INVALID_JWT_FORMAT`). A copy of what production
ran was downloaded first: `07e55d5019712cc0`, equal to the source at `b21a790`, so **rollback is a redeploy of that source
with `--no-verify-jwt`**. The deploy source was `git archive origin/main supabase` exported to a scratch folder
(`a51ccbdd9e6ede0f`, equal to `origin/main` and to `origin/staging`), and `supabase functions deploy import-shipment
--project-ref <production> --no-verify-jwt --use-api` ran from it. After: **version 2 ACTIVE (2026-12-13 16:33:40 UTC)**,
the same probes unchanged (`Unauthorized` x2, control still the gateway's message), GET 405, OPTIONS 200, and the
downloaded artifact hashes **`a51ccbdd9e6ede0f`, equal to the source**.

**5. Write-smoke deliberately skipped, and why.** The promoted code diff (`arrivals.html` and the function) has no added
or removed line naming `Preorders.`, `toggleReserve` or a `preorders` insert or delete, so it does not touch the customer
reserve path (read from the diff, not assumed). **The agent has no production account, so the production dialog and its
new Load button have not been seen by the agent, and the apply has never been run on production.** That is V11.

**6. Documents.** `docs/import-sop.md` Run B is rewritten (the upload is the normal path; the script runs with the two
catalog files only; the script's shipment arguments and the old "Late file" recipe are the fallback; a "First upload" box
and check for V11). `technical-reference.md` gains § 6.12 (`apply_weekly_shipment`) and a row in the § 6 index, and
F131's entry a 2026-12-13 bullet.

**A slip of mine, stated plainly.** After the merge I ran `git merge --ff-only origin/main` on local `staging`, which
moved it onto `main`'s history and brought the two prod-only `supabase/migrations/` files (and production's `config.js`)
onto it, which this repo's rule says never to do. I saw it in the command's own output, checked that there was no
uncommitted work and that **no commit existed on local `staging` that was on neither `origin/main` nor `origin/staging`**,
and reset local `staging` to `origin/staging` (`a489494`). Nothing was pushed. The rule going forward: a promotion flows
into `main` only; local `staging` is never fast-forwarded to it.

**V11 as read for production (2026-12-13).** The gate says "rows read back; a `--no-write` CLI run of the same files plans
no change". The script's dry run only prints counts and does not compare with the database (read from `import.js`), so
the check that can show "no change" is the dialog's own preview. V11 is therefore: (1) the week's rows read back on This
Week; (2) the same files dropped into the dialog again preview as **already loaded, unchanged**; (3) optionally, the
script's `--no-write` counts equal the preview's, as in V10. `docs/import-sop.md` Run B, "First upload", says this.

**Gate scheduled (2026-12-13):** V11 needs real new invoices, so it cannot be earlier than Friday 2026-12-18 (weekday checked from the system); reminder: one-time routine `trig_01VXxFxfDEtz6w5MCuwD6svP` (13:00 UTC = 8:00 AM Eastern) and Google Calendar event `cquurcn79kdvs91hd95obiap5o` (popup at 8:00, email an hour before). Both only remind; neither acts.

**Not verified.**
- **Production has never run the apply or Step 9 through the function.** The first real upload is V11 and is Rick's: the
  next Friday's files (2026-12-18) or a midweek PRH delivery. Step 9 acts on every open past-on-sale reservation of the
  shop, so that first apply will also mark and close reservations (as Friday's script run does).
- The function's failure paths on a real database (proven against its own source with a fake one), WebKit or a real phone.
- That Analytics' staff toggle hides `shipment_imported` (read from the code, not observed); it will first be visible
  after the first production apply.
