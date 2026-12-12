# One weekly catalog step: one set of files, one writer of dates (F188, F187, D4's follow-up)

**STATUS:** IN PROGRESS · plan written 2026-12-11 (Rick: "I agree with the approach. Make the plan ready for a new CLI agent session") · **S1 DONE 2026-12-11 (scripts `main` `e054d3a`, pushed; V1 and V2 green; V7 for S1 is Rick's next real Run C)** · **D3-D7 ANSWERED 2026-12-11 (Rick: "defaults", § 4): S2 is ready for a CLI session; S3 follows after S2 has run on production for a week** · scripts repo only (`catalogs\scripts`), plus `docs/import-sop.md` in S3 · no SQL, no web code, no Edge Function · findings=F188 (S1 fixed the file choice; stays OPEN until S2), F187 (fixed by S2)

**Audience:** a CLI agent session working in the private scripts repo, with Rick in the loop for every production run.

---

## 0. Why this, and why now

Measured 2026-12-11 (§ 13 F188 has the detail):

- **Two weekly writers of the same dates.** The weekly import (Run B, `import.js`) refreshes the current month's catalog
  and writes `on_sale_date` and `foc_date` on every existing row (`refreshCatalog()`, `import.js:847`). The weekly date
  re-check (Run C, `check-dates.js`) also writes them. Each reads its own copies of the distributor files, downloaded at
  different times. Whichever runs last wins.
- **It happened.** On 2026-12-10 the re-check moved six reserved titles earlier (KING SPAWN #64 CVR A 03-17 to 02-24,
  SPAWN #384 CVR A 03-17 to 02-17, and four more), from an 11-25 copy of `Lunar_Product_Data_1226.csv` and an 11-24 copy
  of the PRH December file left in `..\recheck\`. On 2026-12-11 the import moved all six back from that day's downloads.
  For the Lunar three, Lunar's own all-months export in the same folder already had the right dates.
- **Code defect (F188):** `check-dates.js` keeps the last record per code in folder order (`:862`, `:1123`). The monthly
  Lunar file sorts after the all-months export, so the older file wins. Nothing checks a file's age.
- **Second defect, same family (F187):** the import writes Lunar's "cancelled" placeholder (In-Store 1/1/1901) as a real
  date (`parseDate()`, `import.js:141`). `check-dates.js` already ignores any date before 2000 (`8e2dae9`).
- **Friction.** Every week Rick downloads one set of files for Run B and another for Run C, runs two commands and answers
  two sets of prompts. After the shipment upload's cutover (`docs/self-service-shipment-upload.md` S5) the shipment
  leaves the command line, and what is left of the weekly run is catalog work only. That is the moment to make it one
  step.

**What stays (the shipment plan's D4, reaffirmed by Rick 2026-12-01):** a weekly catalog run. It adds new listings,
fixes covers, titles, prices and descriptions, catches up new subscribers (Step 5), sends the weekly reminder email
(Step 7), purges old activity records (Step 8) and runs Step 9. This plan does not make the catalog monthly.

---

## 1. Scope

**IN**
- **S1 (F188):** `check-dates.js` chooses the right file: for a code that Lunar's all-months export lists, the export's
  date wins over any monthly Lunar file, whatever the file order; a file much older than the newest file in the folder is
  listed as stale and not used. Unit tests.
- **S2 (one writer, F187):** the import's catalog refresh stops writing `on_sale_date` and `foc_date` on rows that
  already exist (it still writes them on rows it inserts); the date step corrects **unreserved PRH** dates in live
  months, which the import used to do silently; a new listing carrying Lunar's placeholder date is not inserted and is
  listed. Both `import.js` and `import-staging.js` (the unit suite asserts they match). Unit tests and a staging check.
- **S3 (one command):** one weekly command reading one folder of that week's downloads, running the catalog refresh,
  the date step and the rest of today's Run B in one process; `docs/import-sop.md` Run B and Run C rewritten as one run.

**OUT**
- The monthly new-month load (Run A) stays `import.js` with its own steps. (S2's rule still applies to it, harmlessly:
  a new month's rows are all inserts.)
- Making the catalog monthly; a catalog upload in the browser; email intake.
- The shipment upload (its own plan). Until its S5, the weekly command must still accept shipment files exactly as
  today, and the two-copies rule for shipment parsing (that plan § 3.6) still applies to any edit near it.
- F169 (single-distributor import), F186 (the purge's tenant scope), F90.
- Any SQL, RLS, web page or Edge Function change. If a step seems to need one, stop and ask.

---

## 2. What exists today (read 2026-12-11, scripts repo `main` `1e7a5aa`)

| Piece | Where | Note |
|---|---|---|
| Lunar date parse | `import.js:141` `parseDate()`; Lunar normaliser `:282-283`, PRH `:320-321` | No range check (F187) |
| Catalog refresh | `import.js:847` `refreshCatalog()` | Upsert `on_conflict=tenant_id,item_code,distributor,catalog_month`, `merge-duplicates`, so every column sent is written, dates included |
| Reserved date report | `import.js:752` `reportReservedInStoreDateChanges()` | Prints "corrected by this import" before the upsert. No prompt, no before-state log |
| Folder read | `check-dates.js:862` | `readdirSync`, every `.csv` at the top of the folder, in directory order. `FOLDER_ARG` (first non-flag argument) overrides `..\recheck\` |
| Record merge | `check-dates.js:1123` | `new Map(records.map(...))`: last record per `item_code||distributor` wins (F188) |
| Unreserved Lunar section | `check-dates.js` (F173 (a)) | Reads **only** the all-months export (`lunarExportByCode`), so F188 did not affect it |
| Unreserved PRH | none | Only the import's refresh changes them today |
| Placeholder guard | `check-dates.js:272-274` `isPlaceholderDate()`, `PLACEHOLDER_BEFORE = '2000-01-01'` | The import has none |
| Prompts | `check-dates.js:1345` (reserved), `:1415` (unreserved Lunar), `:721` (withdrawal, per title) | |
| Hand-fix guard (F159 family) | `check-dates.js:396` `CORRECTION_LOG_RE` | Holds back a value an earlier one-off fix set by hand |
| State and logs | `check-dates-state[.staging].json`, `check-dates-log-[staging-]<date>.json` | **A `--no-write` run still writes the state file and the before-state log.** A production dry run on a new date counts as a withdrawal-candidate observation |
| Unit suite | scripts `test/` (21 files), `npm test` | Parity between `import.js` and `import-staging.js` is asserted |

---

## 3. Design

### 3.1 S1: which file wins (check-dates.js)

- Extract the merge into a pure, exported function, for example
  `chooseIncomingRecords(fileReads, today)`, where each file read carries `{ name, mtime, distributor, kind, records }`
  and `kind` is `lunar-all-months` (the `In-Store` export), `lunar-monthly` or `prh-month`.
- **Rule 1 (D1):** for a Lunar code listed in the all-months export, the export's record is used. A monthly Lunar file
  supplies a code only when the export does not list it (Lunar drops incentive covers from "available" titles).
- **Rule 2 (D2):** a file whose modified time is more than **6 days** before the newest file's in the folder is **stale**.
  Its records are not used for dates **or** for presence (so a stale PRH month counts as "not supplied", which the
  withdrawal code already handles), and the run prints a `STALE FILE(S), NOT USED` section naming each file, its date and
  the newest file's date. No override flag: the fix is to download it again.
- Rule 3: when two files of the same kind and month both qualify, the newer one wins (ties: report both values and use
  neither for that code).
- Everything else in the run reads from the chosen records unchanged.

### 3.2 S2: one writer of dates on existing rows

- **The import's refresh (both scripts):** read the existing keys for the confirmed month (one paged read of
  `catalog?tenant_id=eq.<t>&catalog_month=eq.<m>&select=id,item_code,distributor`, ordered on `id`, the `e437c4f`
  convention). Rows whose key exists are upserted **without** `on_sale_date` and `foc_date` (PostgREST's `columns=`
  query parameter names the columns to write); rows that are new are inserted with their dates. The reserved and
  unreserved date-change reports stay, reworded: "differs from the database; left to the date step".
- **F187 (D5):** a record whose in-store or FOC date is before 2000 is Lunar's "cancelled" placeholder. A **new** one is
  not inserted and is listed ("cancelled by the distributor, not loaded"). An **existing** one keeps its stored dates
  (the rule above) and, if reserved, appears in the date step's existing `⛔ CANCELLED` section. Same helper name and
  threshold as `check-dates.js` (`isPlaceholderDate`, 2000-01-01): reuse it, do not re-implement it.
- **The date step gains unreserved PRH corrections (D4):** for PRH months the run supplied and that are not frozen (the
  existing three-month rule), unreserved rows whose date differs are listed and corrected under the second prompt, with
  the Lunar unreserved ones, using the same before-state log and the hand-fix guard.
- **Existing placeholder rows already in production (D7):** a read-only count first (catalog rows with
  `on_sale_date < 2000-01-01`, by month, and any reservation on them). Today three unreserved 2026-12 Lunar rows are
  known (`1226AC0580`-`0582`). Change nothing without Rick's answer.

### 3.3 S3: one command, one folder (D6)

- `node .\weekly.js [--no-write] [--staging] [shipment files...]` reads `..\this-week\` (every `.csv` at its top level):
  Lunar's all-months export, the current month's Lunar and PRH monthly files, and the PRH master data for each live
  month. It runs, in this order: the F157 file checks; the current-month catalog refresh (S2's rule); the date step
  (both prompts, then the withdrawal questions); the subscriber catch-up; the shipment, if files were given (fallback
  until the shipment upload's S5); the catalog email prompt; the purge; Step 9.
- It calls the existing functions in `import.js` and `check-dates.js` (both already guard `require.main`), so no logic is
  copied. `weekly.js` has a staging twin or a `--staging` flag consistent with how the two existing scripts choose
  their environment (decide in S3 from the code; do not invent a third convention).
- `check-dates.js` and Run B's `import.js` invocation stay usable as fallbacks. The SOP's Run B and Run C become one
  "Weekly catalog run".

---

## 4. Decisions (defaults recommended)

| # | Question | Recommended default | Why |
|---|---|---|---|
| D1 | A Lunar code in both the all-months export and a monthly Lunar file: whose date? | **The export's**; the monthly file only for codes the export lacks | The export is Lunar's live list; F188's three Lunar reverts were exactly this case |
| D2 | A file much older than the rest of the folder | **Older than the newest file by more than 6 days: listed as stale, not used at all** | Weekly cadence; "not used" keeps the withdrawal logic honest (a stale month counts as not supplied) |
| D3 | Who writes dates on rows that already exist? | **The date step only.** The import writes dates only on rows it inserts | One writer, with prompts, before-state logs and the hand-fix guard; ends the tug-of-war |
| D4 | Unreserved PRH dates (the import did these silently) | **Correct them in the date step, live months only, under the second prompt** | Otherwise D3 would stop them being corrected at all |
| D5 | A new listing with Lunar's placeholder date | **Do not insert it; list it.** Existing rows keep their dates | A cancelled title should not appear; a null FOC would not hide it |
| D6 | One command or two sharing a folder? | **One command, `weekly.js`, one folder `..\this-week\`** | One download, one run, one set of prompts |
| D7 | Placeholder rows already in production (three known) | **Leave them; report the count** (their FOC 1900 is past, so the catalog's default rule hides them) | Nothing reserved; a fix is a guarded one-off only if the count shows otherwise |

**S1 needs only D1 and D2.** Rick's "I agree with the approach" (2026-12-11) covers the file-choice fix; if the S1
session needs a different threshold than 6 days, it stops and asks. **D3 to D7 must be answered before S2 starts**
(ask in one question round at the start of S2; "defaults" counts as an answer, quote it).

**D3-D7 ANSWERED 2026-12-11 (Rick, in the S1 session, after the five were put to him one by one with what each means for
him): "defaults".** So, as the table's recommended column reads: **D3** only the date step writes dates on existing rows, the
import writes dates only on rows it inserts; **D4** the date step corrects unreserved PRH dates, live and non-frozen months
only, under the second prompt; **D5** a new listing carrying Lunar's placeholder date is not inserted and is listed, an
existing one keeps its stored dates; **D6** one command, `weekly.js`, one folder `..\this-week\` (this binds S3 only); **D7**
leave the existing placeholder rows and report a read-only count first (three unreserved are known: `1226AC0580`-`0582`).
Nothing in S2 needs a further answer. D1 and D2 (S1) were answered by Rick's "I agree with the approach" and held up in the
code (6 days was workable).

---

## 5. Sessions (one concern each; scripts repo convention: a branch, then merge to `main` and push after the gates)

**S1. Which file wins (F188).** Small; land it before Rick's next Run C (his weekly re-check, Fri or Sat).
1. Branch `fix/f188-recheck-file-choice` in the scripts repo from `main`.
2. Extract and export the merge (§ 3.1); apply rules 1-3; print the stale section.
3. Unit tests in `test/recheck-file-choice.test.mjs`: the KING SPAWN shape (export 3/17, monthly 2/24, in **both** file
   orders, export wins); a code only in the monthly file uses the monthly date; a file 14 days older than the newest is
   listed and its records are used for neither dates nor presence; two same-kind files, newer wins; a same-age conflict
   uses neither. **Negative control:** run the first test against the old last-wins merge (a copy, not a commit) and see
   it red.
4. `npm test` green (record the count; it was 477 before this work). `node --check check-dates.js`.
5. **Staging smoke, not production:** `node .\check-dates.js --staging --no-write <a scratch folder>` with a copy of the
   12-10 pair (`Lunar Available Products - 12102026.csv` and the 11-25 `Lunar_Product_Data_1226.csv`, the second with its
   modified time set more than 6 days back). Expect the stale section to name it. This writes only the **staging**
   state file and a `-staging-` log (F175, F177). **Never run a production `--no-write` as a test**: it writes
   production's state file and counts as a withdrawal observation.
6. Merge to `main`, push, confirm `origin/main`. Update `docs/import-sop.md` Run C Step 1 with one paragraph: what the
   stale section means and that the fix is to download the file again. Doc commit to this repo's `staging`.
7. Rick's next real Run C is the first production exercise: expect no stale section if the folder was refreshed, and no
   reserved title moved earlier against the 12-11 dates.

**S2. One writer of dates, and the placeholder (F188's root, F187).** Start only after D3-D7 are answered.
1. Branch `feat/one-date-writer`.
2. `import.js` and `import-staging.js`: § 3.2 (existing keys read, split upsert, reworded reports, placeholder rule).
3. `check-dates.js`: unreserved PRH corrections for live months under the second prompt, same log and guard.
4. Unit tests: an existing row's payload has no date columns, a new row's has them; a new placeholder row is excluded and
   listed; an existing placeholder row is untouched; the unreserved PRH section lists and patches only live, non-frozen
   months; the two import scripts stay in parity (the existing parity test, extended if it does not see the new code).
5. Staging check (V4): choose two existing staging catalog rows in the staging current month; in a scratch copy of that
   month's monthly file, change one row's in-store date and the other's title. Run `import-staging.js` (same month, no
   shipment files, `n` to the email): read back, the title changed and the date did not. Run
   `check-dates.js --staging` on a folder holding the same scratch file: it proposes the date change; apply it. Run
   `import-staging.js` again: the date stays. Restore both rows from the before-state log and read back. Re-run the import
   once more and confirm no "differs" line remains for them.
6. The D7 read-only count on production (service role, GET only; if the session's permission check refuses it, stop and
   ask Rick to run it, do not work around it).
7. Merge to `main`, push. Update `docs/import-sop.md`: Run B's catalog files no longer change dates; Run C now also
   corrects unreserved PRH dates; Run A's Step 3 revision sweep no longer corrects dates (the date step does).
8. Rick's next real Run B then Run C are the first production exercise: Run B prints "left to the date step" lines and
   moves no dates; Run C applies them under its prompts.

**S3. One command, one folder.** After S2 has run on production for one week without a surprise.
1. Branch `feat/weekly-command`. `weekly.js` per § 3.3, calling the existing functions.
2. Tests for the orchestration order and the folder rules (no network: inject the functions).
3. Staging end to end: `weekly.js --staging --no-write`, then for real; compare its output with the sum of the two
   separate commands on the same folder (V6).
4. Rewrite `docs/import-sop.md`: one "Weekly catalog run" replacing Run B and Run C (keep the shipment arguments as the
   fallback until the shipment upload's S5; whichever of the two plans lands second reconciles the SOP).
5. Merge, push. Rick's first real weekly run with it is V7.

---

## 6. Verification gates

| Gate | What must hold | Session |
|---|---|---|
| V1 | Unit tests of § 5 S1 step 3 green; the negative control seen red; suite green with its count recorded | S1 |
| V2 | Staging smoke names the stale file and proposes no flip for the KING SPAWN code; only staging state and a `-staging-` log written | S1 |
| V3 | Unit tests of § 5 S2 step 4 green; parity holds; suite green | S2 |
| V4 | Staging round trip (§ 5 S2 step 5): import leaves the date, the date step changes it, a second import keeps it; rows restored and read back | S2 |
| V5 | The unreserved PRH section on staging lists and applies only live-month rows, under the second prompt, with a before-state log | S2 |
| V6 | `weekly.js` on staging produces the same writes as the two separate commands on the same folder | S3 |
| V7 | Rick's first production runs after each merge read as expected (S1: no stale section and no earlier move against 12-11's dates; S2: Run B moves no dates; S3: one run does the week) | S1, S2, S3 |

Teardown after every staging check: what a check changed is restored and read back.

### 6a. Completion criteria

**S1** *(all four ticked 2026-12-11; V7 for S1 is still Rick's)*
- [x] Merge rules 1-3 in `check-dates.js`, exported and unit-tested; stale section printed.
- [x] V1 and V2 green (record the suite count and the staging output's stale section). *(502/502; § 8.)*
- [x] Merged to scripts `main` and pushed; `origin/main` confirmed. *(`e054d3a`.)*
- [x] `docs/import-sop.md` Run C Step 1 updated; this doc's § 8 Record and STATUS updated; CLAUDE.md's entry and F188's
      row updated (F188 stays OPEN until S2: S1 fixes the file choice, not the two writers).

**S2**
- [x] D3-D7 answered and quoted in § 4. *(2026-12-11: "defaults".)*
- [ ] § 3.2 in both import scripts and in `check-dates.js`; V3, V4, V5 green; staging rows restored and read back.
- [ ] D7's read-only production count recorded.
- [ ] Merged and pushed; SOP updated; F187 and F188 marked fixed (RESOLVED after V7's first production runs).

**S3**
- [ ] `weekly.js`, tests, V6 green; SOP rewritten; merged and pushed; V7 recorded; STATUS COMPLETE.

---

## 7. Risks

| Risk | Handling |
|---|---|
| A production `--no-write` run used as a test writes production's state file (a withdrawal observation) and a before-state log | Test on staging only (F175, F177 give it its own files); production runs are Rick's normal weekly runs |
| The split upsert drops a column (PostgREST `columns=` lists what is written) | V3 asserts the payload keys; V4 reads a non-date change back |
| Lunar's export omits a code the monthly file has (incentive covers) | Rule 1 falls back to the monthly file; tested |
| File modified times change when OneDrive syncs from another device | Rule 2 compares files in the same folder with each other, not with the clock; Rick downloads on this machine |
| The SOP is edited by this plan and the shipment-upload plan | Whichever lands second reconciles Run B |
| `import.js` and `import-staging.js` drift | The existing parity test; extend it if it does not cover the new code |

---

## 8. Record

### S1: which file wins (F188), 2026-12-11

**What shipped.** Scripts repo `main` `e054d3a` (branch `fix/f188-recheck-file-choice`, fast-forward merged, pushed, `origin/main`
confirmed equal). Two files: `check-dates.js` (+234 / -53) and the new `test/recheck-file-choice.test.mjs`. No other script, no SQL,
no web or Edge Function change; the write set, the prompts and the database calls are untouched.

- `chooseIncomingRecords(fileReads)`, pure and exported with `fileKindOf`, `formatStaleFiles`, `formatFileConflicts` and
  `STALE_FILE_DAYS`. `main()` now reads every file first (name, modified time, kind, month, parsed rows), then asks the chooser.
- **Rule 2:** a file more than 6 days older than the newest file is stale and read for nothing. **Rule 1:** a Lunar code the
  all-months export lists takes the export's record, the cancelled placeholder included. **Rule 3:** same kind and month, the
  newer file wins; a same-age disagreement uses neither and is listed.
- The section prints as `⚠️  STALE FILE(S), NOT USED`, naming each file, its date, the newest file and its date; no override.

**Where this differs from § 3.1's wording (all decided in the session, none changes the intent).**
1. The signature is `chooseIncomingRecords(fileReads)`, with no `today`: rule 2 compares files with each other, and § 7's own risk
   row says it must not use the clock. A `today` argument would have been unused.
2. The file read carries `rows` (the `readExportRow()` results) and `month` rather than `records`, so cancelled placeholders and
   presence survive the choice.
3. **Presence is read from every used file, whoever won the code,** and from no stale file. That is what makes a stale PRH month
   read as "not supplied" (`suppliedPrhMonths`, `prhCodesByMonth`) and a stale export as "export not supplied"
   (`lunarCodes` null), which the withdrawal and hand-check code already handle.
4. A stale file is **not an observation** for the frozen-catalog counters (`seenNow`, the `unchanged ×N` count), so a stale copy
   cannot move them. The before-state logs now record `files` (used) and `stale_files`.
5. Rule 3 groups by kind **and month** literally. A PRH code listed in two different months' files keeps the earlier behaviour
   (the later file in the folder wins, which is the later catalog month by name), so the change is not wider than the rule.
6. Two exports that disagree at the same age: the code gets **no** date. The monthly file does not step in, because rule 1 says
   the export lists the code.
7. The age shown is whole days, rounded, never below 7 (a first `Math.ceil` printed 16 for the real 15-day gap; found in the
   staging output and fixed before the commit).

**V1 (unit).** Suite **502 / 502** (was 477; +25 in the new file), `node --check check-dates.js` clean. **Negative control, seen red:**
a scratch copy of `check-dates.js` with the old last-wins merge restored fails **15 of 25** new tests, including the first
(export listed before the monthly file); the "monthly first" order passes under the old code, which is the order-dependence that
caused the incident. **Five single-rule mutations of the fix, each seen red on its own tests** (no rule 1: 5; limit `>=`: 1; stale
files still counted as present: 2; a same-age disagreement guessed: 3; rule 3 ignoring age: 1). The commit message says "14 fail";
that was the count before the 25th test was added, and the commit was already pushed when it was caught. 15 of 25 is the figure.

**V2 (staging smoke).** `node .\check-dates.js --staging --no-write <scratch copy of ..\recheck\>` (six files, modified times
preserved: the real December files from 11-24 and 11-25). Output: `STALE FILE(S), NOT USED — 2 file(s)`:
`2026_12_PRH_metadata_full_active.csv [PRH 2026-12, modified 2026-11-24] — 16 days older than 2026_09_PRH_metadata_full_active.csv
(2026-12-10)` and `Lunar_Product_Data_1226.csv [Lunar monthly, modified 2026-11-25] — 15 days older ...`; then `20761 incoming
record(s) across 4 file(s) (2 stale file(s) not read)`. The rest of the report ran as before (36 reserved rows on staging, 11
stranded, 835 unreserved Lunar corrections listed, 5 absent codes, 0 withdrawal candidates); exit 0; nothing applied.
**Only staging files were written:** `check-dates-state.staging.json` and `check-dates-log-staging-2026-12-11.json` (`no_write`
true, `files` = the 4 used, `stale_files` = the 2). **Production's state file hash is unchanged (`7c8126b7e9253b46`) and its 19 logs
are the same set;** the real `..\recheck\` folder was copied, not touched.
**⚠️ The plan's "no flip proposed for 1226IM0421" is only vacuously true on staging:** staging's reservations are in 2026-07 to
2026-10 and it holds no 2026-12 catalog, so the code is not there to flip. **That check was replaced by an offline old-versus-new
run on the REAL incident files** (no database): old merge `1226IM0421` 2027-02-24, `1226IM0462` 2027-02-17, `1226IM0362` 2027-02-10,
AVENGERS #4 (`75960621380100411`) 2027-02-10, IRON MAN #17 (`...1711`, `...1741`) 2027-02-17, the six wrong values F188 records;
new chooser 2027-03-17, 2027-03-17, 2027-02-17 (the export's) and **no record at all** for the PRH codes (their only file is
stale). So the incident reproduces exactly from the files, and does not with the fix.

**Not verified, stated plainly.** (1) **Production:** V7 for S1 is Rick's next real Run C; nothing here ran against production
(by design: a production `--no-write` run writes production's state file and counts as a withdrawal observation). (2) **File
modified times on a real download:** a browser stamps the download time and an Explorer copy keeps the original, but OneDrive
syncing from another device could change them (§ 7); the compare is between files in one folder, on one machine. (3) The new
`main()` read loop has no unit test of its own (it needs the database); the staging smoke and the offline run above are its
evidence. (4) **The real `..\recheck\` folder still holds the two stale December files** (11-24 and 11-25; Rick's interim swap had
not been done when this ran), so his next Run C would now REFUSE them and print the section: PRH 2026-12's titles then read "catalog
not pulled" and no December PRH date is checked until a fresh December file is downloaded.

**Observed, not filed.** The state file's freeze tracker labels both Lunar files `Lunar all-months` (`label`, `check-dates.js`
read loop, unchanged), so a used monthly Lunar file overwrites the export's entry in `seenNow`. Harmless today (the frozen
warning is PRH-only and needs three unchanged runs); S2 or S3 can label by kind when they touch that loop.

**Finding-ID disposition, in words: no finding ID consumed (this is S1 of F188's fix). F188 stays OPEN: S1 fixes the file choice,
not the two writers of dates; S2 does. F189 remains the next free finding ID.**
