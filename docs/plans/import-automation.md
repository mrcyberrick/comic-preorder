# Import automation: one command, linked to the bagging list

**STATUS:** IN PROGRESS · PR 1 MERGED 2026-12-28 (scripts PR #1, `main` `0830ea3`; first real production run 2026-12-30) · PR 2 APPLIED on staging and production 2026-12-28 (`docs/sql/2026-12-28-catalog-date-moves.sql`, all 8 checks passed on both; date history starts here) · PR 3 MERGED 2026-12-28 (web PR #210, on production since 2026-12-28 through PR #211; scripts PR #2, `main` `f3c7e1e`; first real production run 2026-12-30) · PR 4 MERGED 2026-12-28 (scripts PR #3, `main` `93171dd`; first real production run 2026-12-30, record in `docs/weekly-catalog-step.md` § 8 "V7". Its status report was right but held one postponed title and **no cancelled one**, so PR 5 still waits for the PRH files of Fri 2027-01-01) · PRs 5 to 8 not started · findings=none filed · sections A to F are the design, built on Rick's answers; the six answers in § 7 are his decisions (2026-12-28)

**Audience:** Rick, and the CLI session that builds each PR.

**Goal (Rick):** "The software is intended to be simple and easy to use." "I don't want to add complexity to the SOP. But it is important to link that import to the data that's shown in the bagging list."

**Not in scope:** fetching files from the portals, schedules, the in-app shipment upload (Run B), the Order Follow-Up screen, an orders report, a My List note.

---

## 1. Which plan is current

**This file is the current plan for the catalog import.** The older docs are unedited. Where they disagree with this one, this one wins.

| Doc | Kept | Replaced by this plan | No longer applies |
|---|---|---|---|
| `docs/import-simplification-2026-12.md` | P1 (`weekly.js`, one folder), P3 (no shipment question), P4, P7, all as built. Its gap register, as history | P5 checklist (the script does those steps, F). P2 warning (the expected-files list covers it, C). P6 and the "check, then y/N" rule for PRH (D) | Its "newest and the two or three before" PRH advice. Loading PRH full files for every live month each week |
| `docs/single-catalog-import.md` (never built) | Hard stop on a missing file, no override (D1). Identify files by content. Never treat an empty file as "nothing to load" (F157) | Its two-file check, by the expected-files list (C) | Nothing. **Deferred, still valid:** the distributor setting, its Settings panel, one-distributor stores. When built, the setting shortens the expected-files list |
| `docs/weekly-catalog-step.md` | Only the date step changes dates on existing titles. Stale files are refused. Lunar's All Products file beats the monthly file | S3's shape (two commands run back to back, each with its own questions). "The monthly load stays a separate run" | The three-month frozen boundary |

`docs/import-sop.md` stays the operator's guide and changes as each PR lands.

---

## 2. In-flight work

Checked 2026-12-28. No open PRs in either repo. No uncommitted changes to tracked files.

| Work | Effect on this plan |
|---|---|
| Scripts `main` `0572d5b` (`weekly.js`, P1 to P7) | **First.** **Done: V7 ran clean on 2026-12-30**, so PR 6 no longer waits on it |
| Scripts `origin/feat/demo-refresh`, unmerged | **Small overlap.** It stops when production has a table it does not know, so the new table in A needs one line there. Whichever lands second adds it |
| Web `staging`, ahead of `main` | Docs only (plus the usual `config.js` and `supabase/migrations/` differences). No conflict |
| Web `agent/p16` (touches `admin.html`, `app.js`) | Already on `staging` as PR #202. No conflict |
| Web `agent/batch2-docs` (a note on receiving distributor files by email) | Out of scope. No conflict |
| V11, the first real shipment upload | Separate. The docs do not record it as done |

---

## 3. What the code does today that matters here

1. **A moved title disappears from the bagging list.** `renderThisWeek()` (`admin.html`) filters on the current date, and nothing stores the old one.
2. **The bagging page header does not print** (`style.css:702` hides `#this-week-header`). The run dates must also go in each customer card's print header.
3. **Dropping a PRH delta into the folder today would do harm.** It has the same columns as a full file, so its 60 or so rows would be read as the whole month and most reserved titles in that month would look withdrawn. PR 1 blocks this.
4. **PRH full files list only active titles.** All 11 checked hold only `IP` rows. A cancelled title just vanishes from them; only a delta says why.
5. **Reserved date corrections have no month check** (`check-dates.js`, "Build the write set"). The unreserved ones do.
6. **No script touches Maintenance Mode or checks counts.** The import only clears the Order Deadline.

---

## 4. The design

### A. Date moves on the bagging list

**Database (web repo, `docs/sql/`).** One table, filled by a trigger, so every route is caught: date check, import or hand fix.

```sql
CREATE TABLE public.catalog_date_moves (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  catalog_id  uuid NOT NULL REFERENCES public.catalog(id) ON DELETE CASCADE,
  old_date    date NOT NULL,
  new_date    date NOT NULL,
  moved_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.catalog_date_moves (tenant_id, old_date);
CREATE INDEX ON public.catalog_date_moves (catalog_id, moved_at DESC);
-- AFTER UPDATE OF on_sale_date ON catalog, FOR EACH ROW,
--   WHEN both dates are present and they differ:
--   insert (NEW.tenant_id, NEW.id, OLD.on_sale_date, NEW.on_sale_date)
```

- **RLS:** on, with one SELECT policy for the shop's own admins (`current_user_is_admin() AND tenant_id = current_tenant_id()`). No client writes; nothing for `anon`. Same file layout as `docs/sql/2026-11-09-order-follow-ups.sql`: pre-check, change, verdict.
- **Why a table and not a "previous date" column:** a title that moves twice would lose its first week.
- No backfill.

**Screen (`admin.html`, `renderThisWeek()`; print rules in `style.css`).**

- **Old week:** "Moved from this week" on each customer's card, next to "Not arriving this week". Line: `Title: now Wed Jan 20 (found Fri Jan 2)`.
- **New week:** under the title, `Moved from week of Jan 6 (found Fri Jan 2)`, using the latest move.
- Not shown: moves inside one week, titles that moved back, and withdrawn titles (they keep their existing note).
- Moved titles are left out of the item count and total.
- A customer whose only title moved still gets a card, without the Email button. A week holding only moved titles must not show as empty.
- If the moves cannot be read, the list still loads and says the move notes are missing.

### B. Run dates

- **Scripts:** upsert two `app_settings` rows, `last_date_check` and `last_catalog_import`. No schema change; existing RLS covers them. Any signed-in customer of the shop could read these two dates, which is harmless.
- Saved only when that step finishes. A dry run, a "no" or a failure saves nothing.
- **Screen:** `Dates checked Fri Jan 2 · Import Fri Jan 2` in the page header **and** each card's print header. More than 7 days after the last check it turns amber and adds "over 7 days ago", so it also reads on a black-and-white printout. Before the first recorded run, show nothing. **Changed 2026-12-30 (Rick):** the printed card now carries customer wording instead, `In-store dates as of Dec 30` (the check date only: no import date, no amber warning, nothing when no check is saved). The card also leaves out the "(found …)" ending and the "Could not check for moved titles" message. The page is unchanged. Live 2026-12-30 (web PR #212).

### C. Live PRH months and the expected files

- **Rule:** a month is live if it is no older than two months before the current month, up to the newest future month out. On 2026-12-28: 2027-01, 2026-12, 2026-11, 2026-10.
- **One function**, `livePrhMonths(today, newest)`, used everywhere, including reserved corrections. It replaces `WITHDRAWAL_FROZEN_MONTHS = 3` and the "unchanged 3 runs" counter (`FREEZE_RUNS`). A file for an older month is refused.
- If PRH lists a title in two live months, the newer month's row wins. Today folder order decides.
- **`weekly.js` prints the exact list first** and stops if anything is missing:

```
Files for this run (..\this-week\)
  ok       Lunar Available Products - 12282026.csv
  ok       Lunar_Product_Data_0127.csv
  ok       2027_01_PRH_metadata_full_active.csv
  ok       2027_01_PRH_metadata_delta_D20261225...csv
  ok       2026_12_PRH_metadata_delta_D20261225...csv
  MISSING  2026_11_PRH_metadata_delta_D20261225...csv
  MISSING  2026_10_PRH_metadata_delta_D20261225...csv
```

### D. PRH weekly deltas

**Reading them (`check-dates.js`, new pure functions).** Month and Friday come from the **file name**. The row's `CatalogDate` is unsafe: a postponed row carries its new month. A delta never counts as a full list, so absence from it means nothing.

| Status in the delta | What happens |
|---|---|
| `IP` | Dates corrected if different. Clears a withdrawn mark older than the file |
| `PP` with a new date | Date move, reported as "postponed by PRH". Not withdrawn |
| `PP` without a new date | Reported only |
| `CA`, `OP`, `OS`, `RM`, `XD` | Marked withdrawn automatically, subject to the limits below |
| Any other code | Reported, nothing written |

**Limits on the automatic mark.** They keep Rick's choice of automatic and stop false alarms:

- In-store date is today or later, and no shipment row exists. "Out of print" on a book already delivered is normal.
- The title is not active (`IP`) in a newer month's file. PRH re-lists titles: X-MEN '92 #1 was wrongly marked this way on 2026-12-26.
- More than 20 marks in one run stops the run. A bad rule once marked 519 reservations (F147).
- Every mark is listed by title before the single confirmation, and ordered ones are named for "Rejected by supplier".

**Verified sample:** *The Sky Is But One Roof of the World* (9781506757124) in the Dec 25 December delta: `PP`, on sale 07/13/2027, `CatalogDate` 03/01/2027. It is gone from the December full file downloaded Dec 28.

**A missed Friday** (Rick, 2026-12-28). The state file stores the last Friday processed per month. On a gap, `weekly.js` names the delta file for each missing Friday and stops until they are all in the folder. It then reads them oldest first.

**The newest month uses both files** (Rick, 2026-12-28). The full file supplies its titles and dates; its delta supplies statuses. Without the delta, a title cancelled while its month is newest would only vanish, with no reason given. A title that vanishes from the full file with no status in the delta is reported, not marked.

### E. Lunar

- Two files, as decided. The two-run withdrawal question stays as it is today.
- **New:** refuse the "with Related Products" version. It has the same columns but mixed code prefixes (1,632 rows on Dec 28, against 1,419 all starting `0127`).

### F. One command

`node .\weekly.js`, monthly or weekly:

1. List the files. Stop if any is missing.
2. Check both catalogs and preview every change. Nothing is written.
3. Ask the Lunar withdrawal questions, if there are any.
4. Show one summary (dates, marks, new titles, month, and on a new month any titles not recorded as ordered) and ask once: `Go ahead? (y/n)`.
5. Write the dates and marks, then import.
6. Save the run dates.
7. Ask last: `Send the announcement email? (y/N)`. Enter means no.

**New month, added automatically:** Maintenance Mode on before step 5. After the import: the count check, a suggested Order Deadline (Enter accepts), then Maintenance Mode off. The suggestion is the 23rd of the catalog month, or the Friday before if that is a weekend, shown with the first order-cutoff dates.

- **How:** `check-dates.js` splits into "plan" and "apply" functions. `import.js` and `import-staging.js` gain `--check` (preview, no questions) and `--yes` (no questions). The three "type yes" safety guards become plain stops.
- **Month question:** gone. The month comes from the file names, which must agree.
- **"Record these as ordered?"** is gone. Titles not recorded as ordered are listed and left as they are; fix any in the app.
- **Count check:** every code the import accepted must be in the database for that month, per distributor. This replaces the manual SQL.
- **If something fails partway:** Maintenance Mode stays on, the screen says so, and running the same command again finishes the job. The close-out runs whenever the deadline is empty, not only on a "new" month, so a second run is not mistaken for a weekly one.
- `--no-write` writes nothing at all. Today it still updates the state file, which could use up a Friday during a test.

**What the operator still does:** record the order before the monthly run (Run E), download the listed files, run the command, read the report, print the paper catalog.

---

## 5. Order of work

Each row is one small PR. S = scripts repo, W = web repo. Size: S small, M medium, L large.

| PR | Repo | What | Main files | Size | Needs |
|---|---|---|---|---|---|
| **1** | S | Live-month rule in one place, applied to reserved corrections too. Refuse PRH delta files until PR 4 | `check-dates.js`, `weekly.js`, tests | S | none |
| **2** | W | Moves table and trigger. Rick runs the SQL, staging then production. History starts here, so do it early | `docs/sql/` | S | none |
| **3** | S + W | Bagging list: moved sections, run dates. Scripts save the run dates | `admin.html`, `style.css`, `check-dates.js`, both import scripts | M | 2 |
| **4** | S | Expected-files list, delta reading (newest month included), missed Fridays, Lunar "Related Products" refusal. Statuses are **report only** | `weekly.js`, `check-dates.js`, tests | L | 1 |
| **5** | S | Turn on automatic marks and clears, after one real Friday's report looks right | `check-dates.js`, tests | S | 4 |
| **6** | S | One confirmation (plan/apply, `--check`, `--yes`) | `weekly.js`, `check-dates.js`, both import scripts | L | V7, 5 |
| **7** | S | Monthly close-out: Maintenance Mode, count check, deadline | `weekly.js`, both import scripts | M | 6 |
| **8** | W | Rewrite the SOP around the one command; republish its readable copy | `docs/import-sop.md` | S | 7 |

PRs 1 to 7 each carry their own small SOP edit. PR 3 is really two PRs, one per repo; either can land first.

---

## 6. Testing and risks

**Every scripts PR:** `npm test`, then `node .\weekly.js --staging --no-write <folder>` on **copies** of real files in a scratch folder. Existing tests that pin the three-month rule, the two-command shape and the checklist change on purpose.

| PR | Test | Passes when |
|---|---|---|
| 1 | Real 12-26 folder plus a 2026-09 file, then plus the Dec 25 delta | September and the delta are refused by name; the rest matches today's output |
| 2 | On staging, inside a rolled-back transaction: change a date, change a title, repeat the same date | One row, then none, then none. A customer and a signed-out visitor read nothing |
| 3 | Staging browser check with seeded moves: twice moved, moved back, same week, only title moved. Check the print preview | Both weeks read correctly, totals exclude moved titles, amber appears at day 8 and not at day 7 |
| 4 | Dec 28 files: January full, December delta, no October or November delta | The two missing files are named. The January delta (all 746 titles) causes no marks. With only 2026-12 live in a unit test, *The Sky* reads as a move to 07/13/2027 |
| 5 | Copied delta with made-up `CA`, `OP`, `OS`, `RM`, `XD` rows, then a later `IP` | Marks follow the limits in D, then clear. **No real sample of these five codes exists** |
| 6 | Same files through the old and new commands, both `--no-write` | Same planned changes. Answering "no" writes nothing |
| 7 | Unit tests with a failure forced at each step, and for the deadline rule (2027-01 gives Fri Jan 22). Dry run on staging | Maintenance Mode is never turned off after a failure |

A dry run cannot prove the writes. PRs 5 to 7 also need one supervised write on staging. The staging import also deletes old activity records and closes past reservations there, so agree the timing first.

| Risk | Answer |
|---|---|
| Automatic marks tell customers "cannot arrive" at once, and let them remove an ordered title | The limits in D, a report-only week, titles listed before the confirmation, cleared by a later `IP` |
| PRH's rules come from its guide, and no real cancelled row has been seen | PR 4 reports before PR 5 acts |
| A stuck run leaves customers on the holding page | Clear message, and the same command finishes it |
| A trigger error would block date corrections | It only inserts one row; tested before production |
| One "y" now covers more | The summary lists counts and every mark. Before-state logs stay |
| Reservations moved to another listing (Run D) lose the note | Accepted; recodes are rare |

---

## 7. Rick's answers (2026-12-28)

| # | Question | Answer |
|---|---|---|
| 1 | Does PRH post a Friday delta for older months even when little changed, and can past Fridays still be downloaded? | **Yes.** So a missing file really is a missed download |
| 2 | Download the newest month's delta too? | **Yes** (D) |
| 3 | Suggest the 23rd of the catalog month, or the Friday before if a weekend? | **Yes** (F) |
| 4 | Stop asking "Record these as ordered?" and list the titles instead? | **Yes** (F) |
| 5 | Keep the announcement email as the last question, Enter meaning no? | **Yes** (F) |
| 6 | Fix a missed Friday by downloading the missed delta, instead of that month's full file two weeks running? | **Yes** (D) |

## 8. First PR

**PR 1: the live-month rule, plus refusing delta files.** Scripts repo only, no database change, small. It fixes the wrong three-month boundary, closes the gap in reserved corrections, and stops a delta file from making a whole month look withdrawn.

PR 2 can go the same week, because move history only starts once it is live.

---

## 9. Not verified

- Nothing was run against staging or production. Table shapes, policies and triggers come from the repo's docs and SQL files, not the live database.
- PRH's month rule and code meanings come from its CSV guide.
- That the larger Lunar file is the "with Related Products" one is inferred from its mixed code prefixes.
