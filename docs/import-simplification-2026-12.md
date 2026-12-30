# Import process: simplification and gap register (2026-12-26)

**STATUS:** SOP HALF DONE 2026-12-26 (docs only; `docs/import-sop.md` rewritten, `docs/shipment-upload-sop.md` created; committed to `staging` 2026-12-26) · **CODE HALF BUILT 2026-12-27 AND MERGED THE SAME DAY** (§ 4 and § 7; scripts repo `main` `0572d5b`, pushed; the same work as `docs/weekly-catalog-step.md` S3; staging-verified, **V7, the first real production run, was 2026-12-30 and clean**) · the SOP's merge-time edits made 2026-12-27 · process maps added to the SOP 2026-12-27 · findings=none filed (F189 is still the next free ID)

**Audience:** Rick, and the CLI session that builds § 4 if he says go.

**Asked (Rick, 2026-12-26):** "Revisit the SOP and improve the import process to make it as simple as possible. Exclude shipments in this step in favor of the Self-Service solution. Ensure there are no gaps in the process."

---

## 1. What was measured (the 2026-12-26 production monthly run)

Rick's console output for the 2027-01 load, plus a read of the folders afterwards.

| Fact | Evidence |
|---|---|
| The date step ran with PRH 2026-10, 11 and 12 only. The 2027-01 PRH file was **not** in `..\recheck\` | The run's own file list (4 files); `..\` held `2027_01_PRH_metadata_full_active.csv` and `..\recheck\` did not |
| It offered four withdrawal candidates; Rick answered `y` to all four | `CONFIRM-TO-MARK`, `4/4 marked withdrawn` |
| Three of the four were X-MEN '92: INCURSIONS #1 covers A, B, C. The 2027-01 PRH file lists them (new in-store date 2027-03-10). The import cleared all three | `3 previously-withdrawn title(s) reappeared — clearing`; the second import: `1 currently-withdrawn title(s) on record; none reappear` |
| The fourth, Lunar `1126DC0249` (DC CONNECT #80 free opt-in bundle, ledger net 1), is still marked. Not established whether it is cancelled. `0926DC0261` (DC CONNECT #78, the same kind of item) had an unexplained mark on 2026-10-30 | the same log; CLAUDE.md F165 close-out |
| The same three X-MEN reservations (4 reservations, 10 copies) stayed on the 2026-10 listing dated 2027-01-13 while the new listing says 2027-03-10 | `PINNED to a superseded listing`, identical counts in both imports (so nobody removed them in between) |
| The import was run twice: first with `--skip-autoreserve`, then again. The second run did the auto-reserve (75 subscriptions, 40 inserted) | both consoles |
| The first import mistyped a file name (`2027_01__PRH...`) and stopped with `File not found` | first console line |
| The import's close-out reminders: `order_deadline cleared`, and (first run only) `Remember to turn Maintenance Mode OFF`. Nothing mentions the announcement email, which was answered `n` twice | both consoles |
| The V7 evidence for F187 and F188 S2 appears in the log: the `🗂️ N new / M existing` line, and the first unreserved PRH corrections (150 PRH of 809) applied and independently re-read | the console. **Not a database read, and nothing here says whether an earlier weekly run already served as V7** |

---

## 2. Gap register

"Closed" means closed in the SOP text. Whether the text works in practice is only established by the next run (§ 5).

| # | Gap | Evidence | Closed by | Status |
|---|---|---|---|---|
| G1 | The new month's PRH file was not in the date step's folder, so PRH re-listings read as withdrawn and moved titles kept the wrong date | § 1 rows 1 to 5 | SOP: Run A step 2 and *Where the files go* (PRH files go in `..\recheck\`, new month included); the import takes its PRH file from there | Closed in SOP. **Code proposal P2** would catch it if forgotten |
| G2 | No stated order between the date step and the import on a new month | Rick ran date step, then import; the SOP said neither | SOP: Run A steps 3 and 4 (date step first, on purpose: the import's `PINNED` report then means "a real problem") | Closed in SOP |
| G3 | A two-pass import (`--skip-autoreserve`, then again) is practised and written nowhere | § 1 row 6 | SOP: Run A step 4 says one run, no flags, and why (the new-month sequence reserves subscribers itself) | **Closed.** Rick, 2026-12-26: there was no reason for the flag and it "can be pulled" (§ 6 Q2); the SOP now says not to use it, and P7 removes it from the scripts |
| G4 | Old Run A step 3 (the revision sweep) told the operator to re-import older months oldest-first with `--skip-autoreserve`. Since F188 S2 it corrects nothing (the old SOP said so itself) | old SOP lines 154 to 161 | Removed | Closed |
| G5 | The `Mark as withdrawn?` question had no decision rule | § 1 rows 2 to 4 | SOP: *The date step*, the boxed rule | Closed in SOP. **Code proposal P6** |
| G6 | A "withdrawn" mark on an ordered title needs a second action (Rejected by supplier) that only the prompt text mentions | the prompt | SOP: same box | Closed |
| G7 | The weekly script still asks `Do you have shipment invoices?` and still has the whole shipment path. Answering `y` out of habit loads the week by the old route | `import.js:2380-2403` | SOP: `n` always (*Answering the prompts*), the route lives in `shipment-upload-sop.md` as the fallback | Closed in SOP. **Code proposal P3** removes the question |
| G8 | The announcement email after a new-month load is a memory task: `n` on Run A, `y` on a later run, recorded nowhere | § 1 row 8 | SOP: a tick-box in Run A step 6 and the rule in the prompt table | Closed in SOP. **Code proposal P5** prints it |
| G9 | The `PINNED` message says "Repoint them to the new catalog row by hand", but the date step fixes the date and Run D-MOVE moves the reservation | `import.js:814-817` | SOP: the *Reading the report* row says the script's wording is out of date | Closed in SOP. **Code proposal P4** fixes the message |
| G10 | The reading guide for the report was in three places (Run A step 6, Run B step 4, Run C step 3) and the weekly one repeated the monthly one | old SOP | SOP: one *Reading the report* with a "needs you" table and an "information" table | Closed |
| G11 | Items the report hands to a person (no-shipment titles, hand-check lists, cancelled titles) had no single home and no clock | old SOP | SOP: *Then, every time: Order Follow-Up*, and the 14-day rule in the table | Closed |
| G12 | The Order Deadline and Maintenance Mode were the last two steps of a nine-step list, easy to stop before | old Run A steps 8 and 9 | SOP: Run A step 6 is a tick-list that includes both, plus the verify query and the paper catalog | Closed |
| G13 | Stale statement in the shipment fallback: "the re-upsert overwrites `on_sale_date` in place ... run Run C again afterwards". False since 2026-12-11 | old SOP line 539 | Corrected in `shipment-upload-sop.md` (the correction is marked in place) | Closed |
| G14 | Two safety statements in the old SOP were easy to lose in a rewrite: the F164 "stop and report" lines, and "the reserved date step has no frozen-month guard (F159)" | found by the traceability check (§ 3) | Restored in *Reading the report* and *Where the files go* | Closed |
| G15 | One distributor's file out and the other's not (F169): the script cannot load one | `import.js` (two mandatory files) | SOP: Run A "Before you start" says wait for both | Closed in SOP; the structural gap is F169 |
| G16 | A mistyped path, and a `(1)` duplicate download | § 1 row 7 | SOP: Tab-completion, delete the older copy | Closed |
| G17 | The primer, the Troubleshooting table and the second-operator list mixed shipment and catalog | old SOP | Split; shipment rows moved to `shipment-upload-sop.md` | Closed |
| G18 | The first real shipment upload (V11) is still not recorded; the box that says so would be buried | `docs/self-service-shipment-upload.md` § 10 | The box moved, unchanged, to the top of `shipment-upload-sop.md` | **Open: not mine to close. V11 needs Rick's first real upload** |

---

## 3. Traceability: old section to new home

Nothing was dropped silently. Old line numbers are from `9a3ca76`'s `docs/import-sop.md`; read it with `git show 9a3ca76:docs/import-sop.md`.

| Old section | New home |
|---|---|
| New to the system? (14 to 42) | same, unchanged |
| The runs, flags (44 to 81) | *The runs*, *Where the files go*, *Flags* |
| F164 "second tenant" check, RETIRED (85 to 116) | removed; its watch-for lines are a row in *Reading the report* |
| Run A 1 Maintenance ON | Run A step 1 |
| Run A 2 Close out the month | Run A "Before you start" (Run E, including E3) |
| Run A 3 Revision sweep | removed (G4); the date step is the date writer |
| Run A 4 Drop the files | Run A step 2, *Where the files go* |
| Run A 5 Run the import, the dry-run lines | Run A step 4, *The import*, *Reading the report* |
| Run A 6 Read what the script prints | *Reading the report* |
| Run A 7 Verify | Run A step 6 |
| Run A 8 Set the Order Deadline | Run A step 6 |
| Run A 9 Maintenance OFF, print catalog | Run A step 6 |
| Run B intro, steps 1 and 2, first upload, late file | `shipment-upload-sop.md` |
| Run B 3 and 4 (script with the catalog files) | Run C steps 3 and 4 |
| Run B fallback A, B, C, reconcile script | `shipment-upload-sop.md` (stale bullet corrected, G13) |
| Run C 1 (the folder, stale files, frozen catalogs) | *Where the files go*, *The date step* |
| Run C 2 (run it) | *The date step* |
| Run C 3 (report table, cancelled titles, withdrawal candidates, apply prompts) | *The date step*, *Reading the report* |
| Run C frozen-catalog warnings | *Where the files go* |
| Run D, Run E | unchanged (one cross-reference in E12) |
| Answering the prompts | *Answering the prompts*, inside *The import* |
| What the script does on its own, Re-run safety, dashboard note, Troubleshooting, second operator | the bottom of the SOP (shipment rows to the shipment doc) |

---

## 4. Code changes (P1 to P7: BUILT AND MERGED 2026-12-27, scripts `main` `0572d5b`; record in § 7)

The SOP is as simple as the scripts allow. Four sources of friction can only be removed in the scripts. P1 is `docs/weekly-catalog-step.md` S3, already planned and unblocked (S2 has run on production); P2 to P7 are small and could ride in the same session.

| # | Change | Removes | Size |
|---|---|---|---|
| P1 | **One command, one folder** (S3, `weekly.js`; this plan's D6): the date step, the import and the shipment question in one run, reading one folder, with the month detected from the files | the two commands, the two download destinations, the "date step first" rule, G1 by construction | the S3 session (plan § 5) |
| P2 | `check-dates.js` warns when `..\` holds a PRH master file for a month newer than any file in the folder | G1 if the file is forgotten | a few lines plus a test |
| P3 | `import.js` and `import-staging.js` stop asking `Do you have shipment invoices?` unless shipment files are on the command line | G7: one prompt per run and a wrong `y` | a few lines plus a test (the unit suite asserts the two scripts match) |
| P4 | Reword the `PINNED` message: "run the date step with the newer month's file, or Run D-MOVE" | G9 | one string |
| P5 | The new-month import ends with a checklist: `Order Deadline: set it`, `Maintenance Mode: turn OFF`, `Announcement email: NOT sent (answer y on the next run)` | G8, G12 | a few lines |
| P6 | The withdrawal prompt names the supplied PRH months and warns when the newest month on disk is not among them | G5 | a few lines |
| P7 | Remove the `--skip-autoreserve` flag from `import.js` and `import-staging.js` (Rick, 2026-12-26). An older month already skips auto-reserve by itself (`import.js:2360`), so the flag has no use left; the usage text and its tests go with it | G3, one more thing to type wrongly | a few lines plus the parity test |

Not proposed: dropping the weekly import (the shipment plan's D4, reaffirmed by Rick 2026-12-01), and any change to Run D or Run E.

---

## 5. What was and was not verified

**Checked:**
- Every command, prompt and report line the SOP quotes was read against the scripts at `28862de` (prompt text, flag behaviour, the `inferCatalogMonth` rule that reads the month from the **file name only**, so a PRH file can be passed from `..\recheck\`) or against the 2026-12-26 console.
- The primer, Run D and Run E are byte-identical to the old SOP except one cross-reference in E12; the shipment steps and fallback differ only by the six marked edits (`diff`, counted).
- A walk of the new Run A against the 2026-12-26 console: with the 2027-01 PRH file in the folder the three X-MEN titles are present in a supplied file (so not candidates) and the date step sees the 2026-10 row's date move; the only prompt left would be the Lunar DC CONNECT #80 one.

**Not verified, stated plainly:**
1. **Nothing has been run.** The next real monthly run (the January load's successor, 2027-02) is the first test of Run A as written. In particular, "with the new month's PRH file in the folder the date step fixes the old row's date, so `PINNED` comes back empty" is **inferred** from the code and the 2026-10-09 Liliana precedent (old SOP line 225), not observed.
2. ~~Whether Rick had a reason for the first import's `--skip-autoreserve`~~ **Answered 2026-12-26: none; the flag can be pulled** (§ 6 Q2).
3. Whether the Lunar DC CONNECT #80 mark is right.
4. The state of V11 (the first upload) and of V7 for F187 and F188 S2: unknown to me.
5. No staging run, no production read. The weekly Run C is a restatement of the old Run B step 3 and Run C, with the PRH file taken from `..\recheck\`.
6. ~~The SOP and the shipment doc are not committed.~~ Committed to `staging` 2026-12-26 (Q5).

---

## 6. For Rick

| # | Question | Default |
|---|---|---|
| Q1 | Build P1 to P7 now (the S3 session, plus the small ones)? | **ANSWERED 2026-12-27 (Rick): "Build P1 to P7 on staging", plus a visual process map of the catalog procedures in the SOP.** Both done (§ 7); merged under Q6 |
| Q2 | Why was the 2027-01 import run first with `--skip-autoreserve`, then again? | **ANSWERED 2026-12-26 (Rick): no reason; the flag can be pulled.** The SOP stands as written (one run); P7 removes the flag |
| Q3 | Lunar `1126DC0249`: cancelled (record Rejected by supplier) or still coming (clear the mark)? | Check Lunar's site |
| Q4 | The three X-MEN '92 reservations still sit on the 2026-10 listing with 2027-01-13. Put the 2027-01 PRH file in `..\recheck\` and run the date step, or use Move reservations? | The date step: it is the SOP's route and needs no SQL |
| Q5 | Commit these docs to `staging`? | **ANSWERED 2026-12-26: yes**, committed (`a71372d`); pushed with the Q2 record |
| Q6 | Merge the scripts branch `feat/p1-p7-weekly-command` into the scripts repo's `main` (the folder production runs from)? | **ANSWERED 2026-12-27 (Rick: "merge the scripts branch into main", then "push the scripts repo main").** Fast-forwarded to `0572d5b` (no merge commit); 599/599 on `main` after the merge; pushed, `origin/main` confirmed. The next real run (the Friday run) is the first production exercise, so run `node .\weekly.js --plan` first and compare its two commands with what you would have typed |

---

## 7. Build record (2026-12-27)

**What was built** (scripts repo, branch `feat/p1-p7-weekly-command`, cut from `main` at `28862de`; **fast-forward merged into `main` as `0572d5b` and pushed later the same day**, after the build and the checks below):

| # | Where | What |
|---|---|---|
| P1 | new `weekly.js` | One command, one folder (`..\this-week\`). It classifies every `.csv` by its **header** (the date step's own `classifyFile`), takes the month of the newest Lunar Product Data file (or `--month=`), requires exactly one PRH file whose name carries that month, then runs `check-dates.js` and `import.js` as child processes with those files. **Deviation from `weekly-catalog-step.md` § 3.3, which said "calls the existing functions":** both scripts keep their logic in one long `main()`, so a spawn leaves the production path byte-for-byte alone and makes "what is written equals the two commands" true by construction. `--staging`, `--no-write`, `--plan` (run nothing), `--month=`, `--clear` (the old files to `..\old\<today>\`). It refuses a duplicate Lunar file for a month (the `(1)` download), a missing or doubled PRH file, no Lunar file, and every unknown flag. |
| P2 | `check-dates.js` | `findNewerPrhOnDisk()` and a warning block when a PRH catalog newer than any supplied one sits in the folder above the date step's folder. |
| P3 | `import.js`, `import-staging.js` | No shipment question unless shipment files are on the command line; prints where the shipment is loaded instead. |
| P4 | both import scripts | `PINNED` message names the real fixes (the date step with the newer file; Run D). |
| P5 | both import scripts | A closing checklist after a new-month import (deadline, Maintenance Mode, paper catalog, announcement email sent or NOT sent, Order Follow-Up); one line after a weekly run. |
| P6 | `check-dates.js` | A PRH withdrawal question names the PRH months checked and warns about a newer file on disk. |
| P7 | both import scripts | `--skip-autoreserve` removed; any unknown `--flag` is refused (the removed one with a specific message). An older month still skips auto-reserve by itself. |

**Verified.**
- Unit suite **599/599** (541 before; 58 new tests in three files). `import.js` and `import-staging.js` still differ only by the 33 environment lines, and the unit tests that assert it pass.
- **Fourteen deliberate breakages**, one rule each (allow the removed flag again, bring the shipment question back, restore "repoint by hand", drop a checklist line, ignore the email status, drop the newer-month test, break the double-underscore pattern, withhold the context from the prompt, give a Lunar row the PRH lines, stop refusing a duplicate Lunar file, run the production import under `--staging`, drop `--no-write` from the import, pick the oldest month, reverse the two steps): each turned its named test red, and each file was restored and compared byte for byte.
- **Staging, never production.** `node .\weekly.js --staging --no-write` on a scratch folder of copies of the real 2027-01 files ran both steps end to end. Its output, step by step, was compared with the two commands typed by hand on the same folder: **388 lines against 388 and 120 against 120, 0 differing** (times masked). The production state file `check-dates-state.json` was hashed before and after every run and did not change; the staging state file did (a `--no-write` date step still records what it saw, as the SOP says). The removed flag was refused by both import scripts and by `weekly.js` (exit 1). The P2 warning was seen live (a newer PRH file one folder up).
- The six process maps were rendered to SVG and **looked at** (each read as a full-size screenshot); two were redrawn after the first look (map 1 had overlapping labels, and every decision diamond was too large).

**Not verified, stated plainly.**
1. **Nothing here has run against production.** The first production run is Rick's first real use after the merge. `weekly.js` writes to production whenever `--staging` is absent, after the same prompts the two scripts always asked.
2. **A full write-mode run on staging was not done**, deliberately: `import-staging.js` Steps 8 and 9 are not optional and would purge staging usage events and write arrival outcomes on its open reservations (the 12-11 note in `weekly-catalog-step.md` § 8). The no-write comparison above stands in; the write path is the unchanged script.
3. The P6 withdrawal prompt text was proved by a unit test with a candidate row built in the test, not seen live (staging had no candidate that day).
4. The maps are drawn from the SOP text, not from the code, and were checked by reading; a Mermaid file can say something the SOP no longer does. The SOP says the text wins.
5. *(Written before the merge: "`docs/import-sop.md` is correct for `main` as it is today; the places that change on merge are listed in its *One command* section; they have not been edited yet.")* **Done 2026-12-27, after the merge:** the SOP was edited for it (file layout, flags, prompts, report rows including the new P2 row, Run A, Run B, Run C, troubleshooting, and maps 2, 3 and 5 redrawn and looked at). **Not verified:** that those edits match what the scripts print on a real production run (V7).
6. `weekly.js` assumes the PRH file's **name** carries `YYYY_MM` (the import reads the month from the name too), so a PRH file renamed by hand is not found.
