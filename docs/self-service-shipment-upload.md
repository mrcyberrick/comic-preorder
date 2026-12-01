# Self-service weekly shipment upload (F131, first slice)

**STATUS:** NOT STARTED · plan written 2026-12-01 (planning session) · D6-D8 answered 2026-12-01 (§ 4, recommended defaults); D1-D5 have recommended defaults, not answered yet · no SQL applied · no finding ID consumed (F186 is the next free ID)

Owner finding: `docs/technical-reference.md` § 13 **F131** (catalog import is a single-operator dependency). This plan is
the **first slice** named there on 2026-10-14 (`docs/weekly-newsletter-architecture.md` § 4 D9): a store admin loads the
week's shipment invoices in the browser instead of Rick running `import.js`.

Design source: the mockup **"The Weekly Import"** (artifact `https://claude.ai/artifact/HfCG4gK8MgRCsFjZHrjjg4`,
2026-09-07). This plan takes its shipment screens and its "read-only first" rule, and drops its catalog and date-check
parts (§ 8).

---

## 0. Why this, and why now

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

D1 to D5 were not asked in that session and are still unanswered.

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
3. V5, V6, V7.

**S4. Step 9 on apply, on staging**
1. § 3.5. V8.

**S5. Cutover**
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
| V11 | First real write on production: rows read back; a `--no-write` CLI run of the same files plans no change. | S5 |

Teardown after every staging check: rows created by a check are deleted and re-read (0 left). Fixture invoices are never
committed.

### 6a. Completion criteria by session

A session is done only when every box in its list is ticked (CLAUDE.md § Definition of Done).

**S1**
- [ ] Rick's answers to D6, D7 and D8 recorded in § 4 (his word "defaults" counts; quote it).
- [ ] `npm:csv-parse@5.6.0/sync` confirmed loading in the staging Edge runtime, or the replacement parser named here.
- [ ] Fixture weeks gathered in the scripts folder (local only) and listed in § 10 by file name and what each covers; none committed to either repo.
- [ ] Scripts repo: `normalizeShipment` and `buildCatalogIdMap` exported from both `import.js` and `import-staging.js`; the two-copies rule (§ 3.6) in both header comments; unit suite green; merged to scripts `main` and pushed.
- [ ] `supabase/functions/import-shipment/index.ts` on `staging` (feature branch, `--ff-only`), with the two-copies rule in its header and **no write code** (the grep in S1 step 4 recorded with its result).
- [ ] Deployed to staging `--no-verify-jwt`; `verify_jwt` read OFF by behaviour after the deploy; the downloaded artifact's hash equals the committed source.
- [ ] Harness `playwright/shipment-upload-parity.mjs` (local only): V1, V2, V3, V4 green, and V1's broken-copy control seen red.
- [ ] Teardown re-read 0 for anything the harness created (users, rows).
- [ ] § 10 Record filled; this doc's STATUS line and CLAUDE.md's planned entry updated.

**S2**
- [ ] The dialog on `arrivals.html` only (§ 3.1 steps 1-3), no Apply button rendered, no `app.js` change, no nav change.
- [ ] V9 green (screenshots at 1350 and 390 px inspected; F166 layout-shift harness unchanged; full suite green on the deployed bytes, read from its own summary line).
- [ ] Promoted by Rick's `/promote-prod`; the function deployed to production from a worktree of `origin/main`, `verify_jwt` read before and after, artifact hash equal.
- [ ] Soak reminders set with `/schedule-gate` for the two Fridays.
- [ ] V10 green (Rick's two comparisons recorded in § 10).

**S3**
- [ ] The SQL file under `docs/sql/` with a STATUS line and a VERDICT query; applied on staging by Rick; grants read service_role only.
- [ ] Apply mode and the Apply button on staging; V5, V6, V7 green.

**S4**
- [ ] Step 9 on apply; V8 green.

**S5**
- [ ] Production SQL applied first, then `/promote-prod`, then the function redeployed (same checks as S2).
- [ ] `docs/import-sop.md` Run B rewritten.
- [ ] V11 green; this doc's STATUS set to COMPLETE; CLAUDE.md and § 13 F131 updated.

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
