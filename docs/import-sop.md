# Import SOP — Catalog data

**STATUS:** REFERENCE · created 2026-09-06 · **rewritten 2026-12-26; process maps and the one-command form (`weekly.js`) added 2026-12-27, and the script changes merged into the scripts repo's `main` the same day.** Simplified to two commands and two runs. **Shipments moved out** to `docs/shipment-upload-sop.md`: the week's shipment is loaded in the app, not by a script. New: the monthly run puts the new month's PRH file in `..\recheck\` before the date step (the 2026-12-26 run did not, and three of its four withdrawal marks were false). Removed: the old revision sweep, the retired F164 section, and the "this read ... until <date>" history (all in git: `git log -p -- docs/import-sop.md`; the last full old version is `9a3ca76`). Gap register and an old-to-new map: `docs/import-simplification-2026-12.md`.
**Audience:** whoever runs the catalog import. Assumes portal logins and a working `.env` (see F131).
**Scope:** the short, followable version, **catalog data only**: the monthly load (Run A) and the weekly check (Run C). The *why* behind each step lives in `docs/monthly-catalog-refresh.md` (canonical for **reasoning**); this file is canonical for **sequence**.
**Last checked against the scripts:** scripts repo `main` at `fdd3bc6` (2026-12-30), which holds the seven changes P1 to P7 including the one-command `weekly.js`, plus the PRH live-month rule (scripts PR #1) the saved run dates (PR #2) the file list with PRH's weekly files (PR #3) and three reworded report messages (PR #4), and against the console of the 2026-12-26 production monthly run, which was made **before** them. **PRs #1 to #3 ran on production for the first time on 2026-12-30 (V7), and the run was clean** (see *One command: `weekly.js`*). If `git log` in the scripts folder shows newer commits to `import.js`, `import-staging.js` or `check-dates.js`, re-check the prompts and the report table before trusting this file.

---

## New to the system? Start here

PULLLIST is the store's comic pre-order website. Customers browse next month's comics online and
**reserve** the ones they want. Once a month the store turns those reservations into an order with
the two comic distributors, and when the books arrive the store bags them for each customer.

Words you will see on every screen:

| Word | What it means |
|---|---|
| **Lunar** and **PRH** | The two distributors the store buys from (Lunar Distribution; Penguin Random House). Each has its own retailer website, and each needs its own order |
| **Catalog month** | The monthly list of comics the distributors offer, loaded into the app once a month (Run A). Written `YYYY-MM`, for example `2026-11` |
| **Reservation** | One customer asking for one title (with a quantity). "Pre-order" means the same thing |
| **FOC date** | "Final Order Cutoff": the last day the store can order a title from the distributor. After it passes the app locks the title, and ordering it then is a **backorder** that may not arrive |
| **Order cycle** | All the titles that share one FOC date. A catalog month has many (13 in July 2026), so you order **by cycle**, not "the whole month" |
| **Order Deadline** | The date shown to customers as their last day to reserve. It is a customer cutoff only; the distributor's FOC dates are separate |
| **Paper customer** | A customer with no login whose order was written on the printed catalog in the store. Staff type it in for them |
| **Order record** | The app's list of what was actually ordered from each distributor. The Order Builder adds to it; it is never edited, only added to (corrections are new lines) |
| **Maintenance Mode** | A switch that shows customers a "back soon" page so nothing changes while you work. Admins can still use everything |

**Where things are.** Sign in at `https://pulllist.app/` with the store's admin account and open
**Admin ▾ → Dashboard**. Along the top are three mode buttons: **Customers** (ongoing work, and the
Order Follow-Up panel), **Bagging** (weekly) and **Ordering** (monthly). The **Order Deadline** box and
the **Maintenance Mode** switch sit in the dashboard header, and appear **only in Ordering mode**.

> **One naming note.** The Ordering tab labelled **All Orders** on screen is called "By
> Distributor" in older notes and in a few on-screen messages. They are the same tab.

---

## The process maps

Six pictures of the catalog procedures. Each sits beside the text it summarises; this first one shows how the runs fit together. **Colours:** blue is something you do in the app or on a website, amber is a script you run, red is a decision or a stop for you, green is finished. The pictures are drawn from the text of this file: **where a picture and the text differ, the text is right** (and say so, so the picture can be fixed). Their sources are the Mermaid files `docs/img/import-map-*.mmd`; to change one, edit the `.mmd`, render it (for example at <https://mermaid.live>) and replace the `.svg`.

| Map | Where it is |
|---|---|
| 1. The month at a glance | here |
| 2. Run A, the monthly catalog run | under Run A |
| 3. Run C, the weekly catalog run | under Run C |
| 4. The date step: its questions and the withdrawal rule | under *The date step* |
| 5. The report: what each line means you do | under *Reading the report* |
| 6. Run D, a product code changed | under Run D |

![Map 1. The month at a glance: Run E places the order, Run A loads the new month, then Run B and Run C repeat every week until the Order Deadline passes and Run E comes round again. Run D branches off when a report shows a recode.](img/import-map-1-the-month.svg)

---

## The runs

| # | Run | When | What you do | Steps |
|---|---|---|---|---|
| A | **Monthly catalog run** | Once a month, when the new month's files are out, **after Run E** | the date step, then the import | **6** |
| B | **Weekly shipment** | Every shipment week. **Deadline: before Tuesday's arrivals email (15:00 UTC) and the newsletter send (cron 21:00 UTC)** | **In the app, not here:** [shipment-upload-sop.md](shipment-upload-sop.md) | |
| C | **Weekly catalog run** | Every week, Friday or Saturday, **after Run B** | the date step, then the import | **4** |
| D | A product code changed (Lunar recode) | When a report shows a reserved code the distributor replaced | store admin: screens only (D0 to D3); operator: one SQL block (D4) | **4 per customer** |
| E | **Place the monthly distributor order** | Once a month, after the customer Order Deadline passes, before the FOC dates you are ordering, and **before Run A** | none: the website only | **12** |

**Runs A and C are the same two commands.** Everything below is built from them:

1. **The date step** (`check-dates.js`): corrects dates the distributors revised, and lists titles that may be withdrawn.
2. **The import** (`import.js`): adds new titles, refreshes the rest, catches up subscribers, and closes reservations whose books are past on-sale.

Run the date step first, then the import, then **read the report** (the section of that name below). The month is the only difference: Run A passes the **new** month's two files, Run C passes the **current** month's. **`node .\weekly.js` runs both for you from one folder** (*One command: `weekly.js`*, below); that is the normal way. *The date step* and *The import* describe the two commands it runs, for running one half alone or when `weekly.js` stops.

**Everything runs from one folder:**

```powershell
cd C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\scripts
```

`weekly.js` = production, `weekly.js --staging` = staging. Run by hand, `import.js` = production and `import-staging.js` = staging (same arguments), and `check-dates.js` = production and `check-dates.js --staging` = staging.

### Where the files go

| File | Put it in | Where it comes from |
|---|---|---|
| Lunar **All Products CSV Order Form** (`Lunar Available Products - MMDDYYYY.csv`) | `..\this-week\` | Lunar → Resources. One file, every month |
| PRH **full file** for the newest month only (`YYYY_MM_PRH_metadata_full_active.csv`) | `..\this-week\` | PRH → Master Data. On Run A the **new** month's; on Run C the current month's |
| PRH **weekly file** for every live month (`YYYY_MM_PRH_metadata_delta_DYYYYMMDD….csv`) | `..\this-week\` | PRH → Master Data. **This Friday's**, plus any Friday you missed. The newest month needs its weekly file as well as its full file |
| Lunar **Product Data** for the month you are importing (`Lunar_Product_Data_MMYY.csv`) | `..\this-week\` | Lunar → Product Data. Only the last 3 months exist on the portal. **Download it again every run**: the folder starts empty |

- **All of them go in ONE folder, `..\this-week\`** (next to `scripts\`; `weekly.js` creates it, with instructions, the first time it runs). `weekly.js` tells what kind of file each is by its contents, but it reads the **month** from the name, so keep the downloaded names (*One command: `weekly.js`*, below). **To run the two scripts by hand instead** (one half alone, or when `weekly.js` stops), the Lunar All Products and PRH files go in `..\recheck\` and the Lunar Product Data in `..\` (one level up), and you type the file names.
- **Empty `..\this-week\` first:** `node .\weekly.js --clear` moves its `.csv` files to `..\old\<today>\`. The date step reads **every** `.csv` at the top of the folder, so two copies of a file, or last week's export, are read together (`weekly.js` refuses a duplicate Lunar Product Data or PRH full file for the import month). The old `..\recheck\` folder, with its `_frozen-do-not-use\` sub-folder, is no longer read by `weekly.js`; leave it alone.
- **Which PRH months are live:** the current calendar month, the two months before it, and any newer month that is out. In late December 2026 that is 2026-10, 2026-11, 2026-12 and 2027-01. PRH stops updating older months, so their files keep the original dates (F159). If an older one is in the folder, the date step names it under `⚠️ PRH FILE(S) NOT USED` and reads nothing from it.
- **PRH's weekly file (its name says `delta`) lists only the titles that changed that week.** PRH posts one every Friday for each live month. **Never rename one:** without `delta` in its name it looks like a full file, and most of that month's titles would read as withdrawn.
- **`weekly.js` takes no file names:** it picks the files from the folder. **If you run the two scripts by hand,** press **Tab** to complete names: a mistyped name stops at `File not found` and nothing runs (the 2026-12-26 run typed `2027_01__PRH` with two underscores). If a download arrives as `... (1).csv`, delete the older copy so you know which one you are passing.

### Flags

- `--no-write`: a dry run (both scripts). Prints what it would write and changes nothing. Always safe to use, and optional. **One limit:** `check-dates.js` still records what it saw in `check-dates-state.json` and writes its before-state log, and a dry run plus the real run on the same day count as **one** observation. Do not delete that file: the withdrawal report's two-run history lives in it.
- `--skip-autoreserve`: **removed (2026-12-27, P7).** `import.js`, `import-staging.js` and `weekly.js` stop with a message if it is given, so do not use it. An older month already skips auto-reserve by itself, and a new month must not skip it (Rick, 2026-12-26: there was no reason to pass it on the 2027-01 load).
- `--staging`: `check-dates.js` and `weekly.js`; points them at staging (`weekly.js --staging` runs `check-dates.js --staging` and `import-staging.js`). It still needs the production variables in `.env`. The date step keeps its own state file and logs (`-staging-` in the name), so a staging run never touches production's history.
- `weekly.js` also takes `--plan`, `--clear` and `--month=YYYY-MM` (*One command: `weekly.js`*, below). Any other `--flag` is refused, not ignored.

---

## One command: `weekly.js` (built and merged 2026-12-27; first production run 2026-12-30)

**Status.** Merged into the scripts repo's `main` (`0572d5b`, 2026-12-27) together with six smaller changes (the table below). Checked by the unit suite (599 passing; fourteen deliberate breakages each turned a named test red) and by a full dry run against **staging** (`--staging --no-write`, 2026-12-27) on copies of the real 2027-01 files, whose output matched the two commands typed by hand line for line. **First production run (V7): 2026-12-30, clean** (a midweek refresh of 2027-01; record in `docs/weekly-catalog-step.md`). Each time, run `node .\weekly.js --plan` first and read the files and the two commands it shows.

**What it is.** One command in place of Run A's steps 3 and 4 and Run C's steps 2 and 3, and one folder in place of two. It does not replace the two scripts. It picks the files, then runs `check-dates.js` and `import.js` in that order with their own prompts and checks, so what gets written is exactly what the two commands would write.

```powershell
node .\weekly.js              # production
node .\weekly.js --staging    # staging, with the same files
node .\weekly.js --plan       # show the files it chose and the two commands; run nothing
node .\weekly.js --clear      # the "empty the folder" step: move the folder's .csv files to ..\old\<today>\
```

It also takes `--no-write` (a dry run of both steps) and `--month=YYYY-MM` (import a month other than the newest one in the folder). The folder is `..\this-week\` unless you give another as the last argument; it is created, with instructions, the first time.

**The folder.** Put every catalog download for the run in it (*Where the files go*). **It prints the exact list first, with `ok` or `MISSING` beside each file, and stops until nothing is missing.** It remembers the last Friday read for each PRH month, so if you skipped a week it names that week's file too. A dry run, or an `n` to a date question, does not count as reading a week. It tells the files apart by their **contents**, not their names. The import month is the month of the newest Lunar Product Data file, and the PRH full file for that month is the one whose name carries it. Empty the folder first (`--clear`) and **download the Lunar Product Data again every run**. That file sits in the folder the date step reads, so the date step reads it too; it supplies only the codes the All Products export lacks (*The date step*).

**It refuses, before running anything, when** a file on the list is missing, two Lunar files claim the same month (the `(1)` duplicate download), there are two PRH full files for the month, a Lunar Product Data file is the **"with Related Products"** version (it mixes in other months' titles), an All Products export covers **one FOC date only**, a Lunar file name carries no month, or `--month` names a month the folder does not hold. It **warns** when the folder holds more than one Lunar month (it may be a new-month import: check the month it picked) and ignores any file that is not a catalog file, reminding you the shipment goes in the app. It stops after the date step if that step fails.

**Same answers.** The prompts are the ones described in this file and the answers do not change: Enter on the month; `n` to the email on Run A; `y` or `n` on Run C.

### The six other changes, merged with it

| # | Change | What you notice |
|---|---|---|
| P2 | The date step warns when a **newer PRH catalog file is in the folder above the date step's folder but not in this run** | A `⚠️ A NEWER PRH CATALOG IS ON DISK BUT NOT IN THIS RUN'S FOLDER` block at the top of the report: copy the file in and run again before answering any withdrawal question |
| P3 | The import stops asking `Do you have shipment invoices to import this run?` | It prints "No shipment files given. The week's shipment is loaded in the app", unless shipment files are on the command line (the fallback) |
| P4 | The `PINNED` message no longer says "repoint by hand" | It names the two real fixes: put the newer month's file in the date step's folder, or Run D |
| P5 | The new-month import ends with a checklist | Set the Order Deadline, Maintenance Mode OFF, print the paper catalog, **whether the announcement email was sent**, Order Follow-Up. A weekly run ends with one line pointing at Order Follow-Up |
| P6 | The withdrawal question for a PRH title names the PRH months checked this run | If a newer PRH file is on disk it says so and tells you to answer N |
| P7 | `--skip-autoreserve` is removed from both import scripts | The import stops with a message if it is given (an older month skips auto-reserve by itself; a new month must not) |

**The two-command form still works,** and it is exactly what `weekly.js` runs. Use it to run one half alone, or if `weekly.js` stops (*The date step*, *The import*, and the by-hand folders in *Where the files go*).

---

## The date step

```powershell
node .\check-dates.js
```

(By hand, from the scripts folder. `weekly.js` runs this for you, then the import.)

It reads the folder of downloads (`..\this-week\` when `weekly.js` runs it, `..\recheck\` when you run it by hand) and compares each file with the database. Apart from a withdrawal mark you confirm yourself, it **only ever changes `on_sale_date` and `foc_date` on rows that already exist**, and it is the **only** thing that does: the import writes dates only on titles it inserts (F188 S2).

**An older PRH month is not used either.** It is listed under `⚠️ PRH FILE(S) NOT USED` (*Where the files go*).

**PRH's weekly files** are read oldest first. Their new dates go through the same date questions below. Their **statuses** (postponed, cancelled, out of print) are **only reported for now**, under `📰 PRH STATUS CHANGES`: nothing is marked withdrawn from them. A title that is not in a weekly file did not change.

**An old file is refused, not used.** A file more than 6 days older than the newest file in the folder is printed under `⚠️ STALE FILE(S), NOT USED` and read for nothing. **Download it again** and put the new copy in the folder. There is no override. (When a Lunar code is in both Lunar files, the All Products export's date wins.)

![Map 4. The date step: stale files first, then one question per withdrawal candidate (the rule is a chain of checks ending in y or N), then the reserved and unreserved date corrections, each verified by an independent re-read.](img/import-map-4-date-step.svg)

The map shows the whole step; the list and the rule below are the detail.

**Questions it asks, in this order** (it asks only what has something to write):

1. **One question per withdrawal candidate:** `Mark as withdrawn? Check the distributor's site first. [y/N]`. The default is **No**. See the rule below.
2. `Apply N date correction(s) to PRODUCTION? (y/n)`: reserved titles. **Answer y** after a glance at the `STRANDED` list, above all any marked `← ALREADY HIDDEN FROM CUSTOMERS` (the customer cannot see that title at all).
3. `Apply N UNRESERVED date correction(s) (X Lunar, Y PRH) to PRODUCTION? (y/n)`: titles nobody holds, Lunar and PRH together. **Answer y.** It also reopens titles that were hidden although still orderable (our FOC passed, the distributor's has not).

Before each write the script saves the old values to a log in the scripts folder (exact revert data). After each `y` it re-reads the rows and prints `Done. N/N confirmed by an independent re-read`. **`VERIFICATION FAILED` means stop and look.**

**The "dates checked" date.** When both date questions are finished (answered `y`, or nothing to correct) the script saves today as the date the bagging list shows. An `n` to either one, a dry run or a failure saves nothing, so the bagging list keeps the older date.

> **The rule for `Mark as withdrawn?`: answer `N` unless you have checked.** A `y` makes every customer holding that title see "cannot arrive" on My List at once and lets them remove it, **even if it was ordered**. Absence from a file is evidence, not proof: a withdrawn title and one whose allocation merely closed look the same. Answer `y` only when **all** of these hold:
> - You looked the title up on the **distributor's own site** and it is gone or cancelled.
> - **For a PRH title: the new catalog month's PRH file is in the date step's folder.** The question itself lists the PRH months checked this run, and warns if a newer PRH file is on disk (then answer N). PRH re-lists a title in a later month's file with a new date; it is not withdrawn. On 2026-12-26 three of the four `y` answers were X-MEN '92: INCURSIONS #1 covers that the 2027-01 PRH file lists (new in-store date 2027-03-10); the 2027-01 import cleared the three marks straight afterwards. The import used that file in the same session, but it was not in the folder when the date step ran.
> - If it was **ordered**, you will also record **Rejected by supplier** in the app (Order Follow-Up, or Ordering → All Orders → the title) so the order record nets to 0.
>
> If you cannot check, press Enter. A title that is still absent is offered again next week. A mark set by mistake on a PRH title is cleared by the next import that loads a file listing it (F146); otherwise it needs SQL.

---

## The import

```powershell
node .\import.js "..\Lunar_Product_Data_MMYY.csv" "..\recheck\YYYY_MM_PRH_metadata_full_active.csv"
```

(By hand: the two file names are typed, and these are the by-hand folders. `weekly.js` runs this for you with the files it picked from `..\this-week\`.)

Pass the two files for the month you are importing: the **new** month on Run A, the **current** month on Run C (`weekly.js` passes them for you). **No flags, one run.** The script works out for itself whether it is a new month, the same month, or an older one, and says which (`🆕 New month`, `♻️ Same month`, `⏪ Older month`). Running it again is safe (see *Re-run safety*).

### Answering the prompts

Up to six questions; three of them are guards that appear only when something looks wrong. **There is no question about shipments** (P3): the import prints `No shipment files given. The week's shipment is loaded in the app (This Week, Import shipment).` and goes on. Shipment files put on the command line still load: that is the fallback in [shipment-upload-sop.md](shipment-upload-sop.md).

| Prompt | Answer |
|---|---|
| `Catalog month detected: YYYY-MM` | **Enter** if it is the month you mean (the new month on Run A, the current month on Run C). Otherwise type the correct `YYYY-MM`. If it detected nothing you must type one |
| `CATALOG MONTH MISMATCH … type "yes"` | **STOP.** The two files look like different months. Ctrl-C and check them |
| `LUNAR ITEM CODE / CONFIRMED MONTH MISMATCH … type "yes"` | **STOP.** The Lunar codes' embedded month disagrees with what you typed. This is the exact shape of a past incident that mislabelled a whole file |
| `CROSS-MONTH COLLISION … type "yes"` | **STOP.** Signature of a file already imported once under the wrong month. (The plain line `N incoming item(s) already exist under a different catalog_month` is **not** this guard: on a new month it is normal, PRH re-lists titles. It read 15 on 2026-12-26) |
| `Record these as ordered?` (new month only) | Run E recorded the order, so on a clean month the script prints `nothing to confirm` and does not ask. If it lists titles: **Enter records every one as ordered**, `none` skips all, or type the numbers to **exclude**. Press Enter only for titles you really ordered |
| `Send catalog notification email to all customers? (y/n)` | **Run A: `n`.** Run C: **`y`** to announce a new month that has not been announced yet, or as a reminder to check My List and the order deadline; **`n`** otherwise. See *Run A, step 6* |

**The three "type yes to continue" guards are stop signs, not speed bumps.** Each exists because a real import went wrong in exactly that way. One more warning is not a question: if the month is more than one month from the calendar month the script prints `"YYYY-MM" is N months in the past/future … Double-check this is intended`. Read it.

---

## Reading the report

Do not skip this: nothing else surfaces these lines. The tables say what each one means and what you do. **Nothing here needs SQL.**

![Map 5. The report: each line that needs you, and what to do about it.](img/import-map-5-report.svg)

The map covers the lines that need you; the tables below also cover the lines that are only information.

### Lines that need you

| You see | What it means | What you do |
|---|---|---|
| `A CATALOG FILE PRODUCED NO RECORDS (F157)` | The import **aborted before writing anything** | Re-download the named file and run again (Troubleshooting) |
| `Ignored N subscription(s) and M catalog row(s) from other shops (F164)`, or `... rows arrived without tenant_id — skipping auto-reserve (F164)` | The same-shop guard fired. Neither line has ever printed | **Stop and report.** Do not run again until someone has looked |
| `⚠️ N reserved title(s) PINNED to a superseded listing (F122)` | A title was re-listed under a newer month with a new date, but its reservations still point at the old row. **Run A:** with the new month's PRH file in the folder the date step should already have fixed the date, so anything still listed here probably has a different problem | If the two dates differ, put the newer month's file in the folder and run again; the date step's `STRANDED` correction sets the old row's date. If it is a recode (the code changed), **Run D-MOVE**. The script prints these same two fixes under the line (P4) |
| `N open reservation(s) past on sale; M with no shipment record`, then one or both lists: `⚠️ N title(s) will be marked fulfilled now` and `⏳ N title(s) have no shipment record but stay open` | Titles with nothing showing they arrived. The fulfil step waits until a title is **more than 14 days past its on-sale date** (F155). `⚠️` titles close on this run. `⏳` titles are still waiting, and each shows the date from which an import closes it | Open **Order Follow-Up** (Customers mode), **Never Arrived**, and give each title a decision: Received, Didn't arrive, Damaged or Can't get it. Decide the `⏳` ones before their date |
| `order_deadline cleared — set the new cycle's deadline` (new month only) | The import clears the deadline on purpose | Set it in the close-out (Run A, step 6) |
| `New month: still to do` and a tick-list (new month only) | The import's closing checklist (P5): Order Deadline, Maintenance Mode OFF, print the paper catalog, whether the announcement email was sent, Order Follow-Up. A weekly run prints one line pointing at Order Follow-Up instead | Run A, step 6 |
| Auto-reserve line, `Matched … To insert N` (new month) | Subscribers' standard covers reserved for the new month | **A `To insert` of 0 on a real new month is a problem** (2026-12-26: 75 subscriptions, 40 inserted). Say so before going on |
| `🔁 LIKELY RECODES` | A reserved Lunar code missing from the export while another listing in a different month has the same UPC | If Lunar confirms the recode, **Run D-MOVE** |
| `📅 CHECK THESE DATES BY HAND on Lunar's site` | Reserved Lunar titles in-store within 35 days but absent from the export, so no file can correct their date | Look each up on Lunar's site |
| `N reserved code(s) absent from this week's exports`, then `>> N … PAST on-sale with NO shipment evidence` | "PRH changed nothing" is normal, and "catalog not pulled" is no signal. The `>>` list is the F155 shape: nothing can correct it automatically | Look the listed titles up by hand; the 14-day hold limits the harm |
| `🚨 N FULFILLED reservation(s) with no arrival judgement` (F158) | Closed within the last 14 days, so customers already see "Order placed", with nothing showing it arrived | Each needs a decision in Order Follow-Up |
| `⛔ N reserved title(s) the distributor shows as CANCELLED / no longer sold` | Lunar still lists the title with a placeholder in-store date before 2000 (usually 1/1/1901). The script never writes that as a date | Check Lunar's site, then use the table below |
| `✋ PREVIOUSLY CORRECTED; CHECK BY HAND` | Listings whose value an earlier hand fix set, held out so the date step does not undo it (F159) | Check Lunar's site; correct by hand if needed |
| `🔎 WITHDRAWAL CANDIDATES` | Titles absent from their **own** source on two runs on different dates | One question each; **the rule is in *The date step*** |
| `⚠️ STALE FILE(S), NOT USED` | A file older than the rest of the folder | Download it again (*The date step*) |
| `📰 PRH STATUS CHANGES … REPORT ONLY` | What PRH's weekly files say about titles in our catalog: postponed, cancelled, out of print, active again | Nothing is written from it yet. For each title under `WOULD be marked withdrawn`, check PRH's site: **is the script right?** Automatic marking is turned on only after a real week's list looks right. If one is gone and was ordered, record **Rejected by supplier** |
| `⚠️ PRH FILE(S) NOT USED` | An older PRH month, or a file whose month or date cannot be read. Nothing in it was read | Older month: nothing, or take it out of the folder. Otherwise download it again and keep its name |
| `⚠️ A NEWER PRH CATALOG IS ON DISK BUT NOT IN THIS RUN'S FOLDER` | A newer PRH master-data file sits in the folder above the date step's folder but was not part of this run (P2). Without it, titles PRH moved into that month look withdrawn | Copy the file into the run's folder and run again **before answering any withdrawal question** |

**Cancelled titles (`⛔`).** Confirm each on Lunar's site, then:

| Where the title stands | What to do |
|---|---|
| Our in-store date has passed | Order Follow-Up → **Didn't arrive** (the customer sees "No longer coming" / "Store is handling this") |
| Ordered (`ledger net` above 0), in-store date not yet passed | **Rejected by supplier** (the customer sees Rejected and can remove it) |
| Never ordered (`no order recorded`) | Cancel the reservation for the customer through impersonation |

### Lines that are information

| You see | What it means |
|---|---|
| `Lunar normalized: N record(s) from N raw row(s)` (and PRH) | The F157 check. The two numbers should be close. A normalised count far below the raw count means many rows were rejected, usually a changed export format; **zero aborts the run** |
| `🗂️ N new row(s) (dates written), M existing row(s) (dates left to the date step)` | The import writes dates only on titles it inserts. **Run A: N is the whole month, M about 0. Run C: N small, M large** |
| `📅 In-store date differs on N reserved title(s) — NOT changed by this import` and `📌 N unreserved title(s) differ …` | Revisions the file carries that the **date step** applies. On Run A and Run C they should be few if the date step has just run. Many means the date step did not have the right files |
| `⛔ N new listing(s) carry Lunar's "cancelled" placeholder date and were NOT loaded (F187)` | A **new** Lunar title with a 1/1/1901 date is listed and not inserted. If it is real, a later file carries a proper date and it loads then |
| `N previously-withdrawn title(s) reappeared — clearing` | A withdrawal mark was removed because the file lists the title again. Good |
| `The import never marks a title withdrawn …` | Nothing to act on. The date step lists the candidates and asks about each one (*The date step*) |
| `Saved: the bagging list now shows dates checked today.` | The date step finished. **If it is missing after a real run,** you answered `n` to a date question, or the save failed (`⚠️ Could not save the run date`; the run itself is fine) |
| `N already marked (...), kept as marked (F180)` | A reservation whose arrival status a person set (Received, Didn't arrive, Damaged, Can't get it) was left as marked. The fulfil step is safe to run twice |
| `Auto-fulfilled N preorder(s)`, `Purged N usage_events row(s)`, `✅ Archived …`, `Purged … stale unreserved rows`, `Deduped …` | What the script did on its own (below) |
| `📦 No shipment files given. The week's shipment is loaded in the app (This Week, Import shipment).` | Normal (P3). The import did not touch the shipment; Run B did |

**Three dry-run lines that are not problems** (a `--no-write` import pretends to write and gets nothing back): `No order_deadline row on record … nothing to clear`; `Catalog rows fetched: 0` with `No new auto-reserves needed` (the new month's rows were not written, so there is nothing to match); and `Archived  reservation(s)` / `Purged  stale unreserved rows` with no number.

### Then, every time: Order Follow-Up

Open **Order Follow-Up** (Customers mode, above the tabs). **Never Arrived** is where titles from the import's two "no shipment record" lists land; give each a decision. Anything the date step or the import said to look up by hand belongs here too. The panel hides itself when there is nothing to show.

### What the bagging list shows from these runs

On the live site since 2026-12-28. Open **Bagging**:

- **`Dates checked … · Import …`**, on the page, for staff. From the eighth day after the last date step it turns amber and adds "over 7 days ago": run the date step before you trust the list.
- **`In-store dates as of Dec 30`**, on each printed card, for the customer: the day the dates were last checked. No import date and no warning, so **look at the page before you print**. If no check date is saved, the card prints nothing. **"Could not check for moved titles"** also shows on the page only: if you see it, reload before you print. *(On staging since 2026-12-30; until it is promoted, the live site's cards still print the staff line.)*
- **Moved from this week**, on a customer's card: titles that were due that week and now have another date, with the new date. They are not in the item count or total. The page also says when the change was found; the printed card leaves that out.
- **Moved from week of …**, under a title in its new week.

Only date changes since 2026-12-28 are known. A title that will not arrive at all is under **Not arriving this week**, not here.

---

## RUN A — Monthly catalog run (6 steps)

![Map 2. Run A: check the files are out, Maintenance Mode ON, get the files, the date step, the import, read the report, then the close-out tick-list.](img/import-map-2-run-a.svg)

**Before you start:** Run E is done: the month's order is placed and **recorded** in the app (including E3, the store's own shelf copies). The new-month import closes the month and purges unreserved rows, so an unrecorded order is lost work. **Both** distributors' files for the new month are out: the script needs both (it aborts on a file with no records, F157, and a one-distributor load is not supported, F169), so if only Lunar's or only PRH's has been released, wait.

### 1. Turn Maintenance Mode ON
`https://pulllist.app/admin.html` → **Ordering** mode → **Maintenance Mode** switch in the dashboard header → ON (the switch only appears in Ordering mode). Customers see a holding page; you can still browse. If Run E's step E12 left it on, it is already on.

### 2. Get the files
Empty `..\this-week\` (`node .\weekly.js --clear` moves the old files to `..\old\<today>\`), then download as in *Where the files go*, all into `..\this-week\`: Lunar All Products, the new month's Lunar Product Data, **the NEW month's PRH full file, and this Friday's PRH weekly file for every live month**. `node .\weekly.js --plan` lists anything still missing.

**The new month's PRH file in the folder is the step that was missing on 2026-12-26.** Without it the date step cannot see that PRH moved a title into the new month, so it offers false withdrawal candidates and leaves moved titles on the wrong date. The date step now warns when a newer PRH file is on disk but not in the folder (P2); it cannot warn about a file you have not downloaded.

### 3. Run `node .\weekly.js`: the date step
`node .\weekly.js` starts with the date step (`check-dates.js`); answer its questions as in *The date step*. It runs **before** the import so the dates are right when the import runs. (`node .\weekly.js --plan` first shows which files it chose and the two commands, and runs nothing.)

### 4. The import (the same command carries on)
When the date step finishes, `weekly.js` runs `import.js` with the **new** month's two files, which it picked from the folder. Press Enter on the month and answer `n` to the email. **One run, no flags.** Do not run it a second time to make auto-reserve happen: the new-month sequence reserves subscribers' standard covers itself (step 5 of the script, after the withdrawal-mark clear).

### 5. Read the report
*Reading the report*, above. On a new month expect: `🆕 New month`, `N new row(s)` equal to the month's rows, archived and purged counts, `order_deadline cleared`, an auto-reserve line with `To insert` above 0, and the closing checklist (`New month: still to do`).

### 6. Close out
The import prints a tick-list like this one at its end (without the SQL check) and says whether the announcement email was sent. Tick each one:
- [ ] **Verify the load.** Supabase → SQL Editor:
  ```sql
  SELECT catalog_month, distributor, COUNT(*) AS items,
         MIN(foc_date) AS earliest_foc, MAX(on_sale_date) AS latest_on_sale
  FROM catalog
  WHERE catalog_month = 'YYYY-MM'
  GROUP BY catalog_month, distributor
  ORDER BY distributor;
  ```
  Two rows (Lunar, PRH) with counts matching what the script printed (the 2026-12-26 run printed Lunar 1,419 and PRH 746 rows for 2027-01).
- [ ] **Set the Order Deadline.** Dashboard → **Ordering** mode → **Order Deadline** box in the header. **Not optional**: a new-month import clears it on purpose, and until it is set the At-Risk and Backorder panels classify against an empty value. Pick a date before the bulk of the new month's FOC dates, leaving customers the longest reservation window. `earliest_foc` from the query gives the first FOC; to see the spread: `SELECT foc_date, COUNT(*) FROM catalog WHERE catalog_month = 'YYYY-MM' GROUP BY foc_date ORDER BY foc_date LIMIT 6;`. Titles whose FOC falls before your deadline show as **At risk** and are ordered ad hoc (Run E, E1).
- [ ] **Turn Maintenance Mode OFF** (same header switch). The catalog is live.
- [ ] **Print the in-store paper catalog:** Paper Orders → **Print Catalog** (Run E, E10).
- [ ] **Order Follow-Up pass** (*Reading the report*, last section).
- [ ] **Note that the announcement email has not been sent.** You answered `n`, so customers have not been told the new month is open. Send it from the **next Run C**, answering `y` at the email prompt (after the deadline is set and Maintenance Mode is off, so the link they click works and says the right deadline). The import's closing checklist prints `Announcement email: NOT sent` as a reminder.

---

## RUN B — Weekly shipment (in the app; not part of the import)

The week's Lunar and PRH shipment invoices are loaded from **This Week → ⇪ Import shipment**, not with a script. The full procedure, the first-upload check, the **late file** recipe and the script **fallback** are in **[shipment-upload-sop.md](shipment-upload-sop.md)**. Two things matter here:

- **It has the Tuesday deadline**, so do it first, then Run C.
- **The import no longer asks about shipments** (P3). The script's own shipment path is the fallback only, and runs only if shipment files are put on the command line.

---

## RUN C — Weekly catalog run (4 steps)

Keeps the catalog, the dates and the subscribers right between monthly loads. **Friday or Saturday, after Run B.** It has no deadline of its own.

![Map 3. Run C: after Run B, get the files, the date step, the import with the email decision, then read the report and Order Follow-Up.](img/import-map-3-run-c.svg)

### 1. Get the files
Empty `..\this-week\` (`node .\weekly.js --clear`). Download into it **Lunar All Products**, **the current month's Lunar Product Data** (download it again: the folder starts empty, and the portal keeps the last three months), **the current month's PRH full file**, and **this Friday's PRH weekly file for every live month**. `node .\weekly.js --plan` lists anything still missing.

### 2. Run `node .\weekly.js`: the date step
`node .\weekly.js` starts with the date step; answer its questions as in *The date step*.

### 3. The import (the same command carries on)
When the date step finishes, `weekly.js` runs `import.js` with the **current** month's files (the month the database is on, which changes after each Run A; it takes the newest Lunar Product Data file in the folder). Press Enter on the month and decide the email (`y` to announce a new month you have not announced yet, or as a reminder; `n` otherwise). The F157 file check still runs: if one of the two files is wrong the run aborts before writing anything.

`weekly.js` always runs the date step first, the same order as Run A (the import no longer writes dates on existing titles, so the order matters little).

### 4. Read the report
*Reading the report*, including the Order Follow-Up pass. A week with nothing in the "need you" table and nothing waiting in Order Follow-Up is a finished week.

---

## RUN D — A product code changed (Lunar recode)

Sometimes Lunar replaces a title's product code and keeps the comic: **Hyde Street #14 CVR A** went from
`0526IM0377` to `0726IM0466` (2026-10). **Nothing in the app links the two codes.** The weekly recheck
compares each code on its own, so the old code simply goes missing from Lunar's export and nothing ever
corrects itself: the reservation does **not** transfer to the new code. Left alone, the old reservation keeps
a dead date (and can drop out of the customer's My List), the admin panels read it as "released, nothing
arrived", and the weekly import closes it once its stale on-sale date is 14 days past; the customer then sees
it under "No longer coming" for 180 days.

![Map 6. Run D: is it really a recode, then Move reservations; the other patterns are fallbacks when the new listing cannot be found.](img/import-map-6-run-d.svg)

**Who does what.** D0 and D-MOVE are for a **store admin using only the screens** (no scripts, no SQL). The
platform operator's part is the weekly recheck, which corrects the new listing's dates once it holds a
reservation. D1 to D4 are fallbacks, and D4 is the only part that needs SQL. Recodes are rare (12 of 6,615
distinct UPCs in the catalog appear under more than one code, measured 2026-10-11), so a manual routine is enough.

> **Status (2026-10-11): D-MOVE is the normal route and has been live on production since 2026-10-11 (PR #173).** It was exercised on
> staging only (an automated run, then a seeded demo that Rick walked through), **not on a real recode.** Watch
> the first real use. D1 to D4 are kept for the one case D-MOVE cannot cover: the new code is not in the catalog
> at all, so it cannot be chosen. An earlier version of this section presented a UI-only repair as the normal
> route; it was not, because the customer Catalog page lists only the **current** catalog month (F173).

### D0. Is it really a recode?
Most "missing" codes are not. An incentive variant (1:25, 1:50 …) just stops being offered after its ordering
window and still ships under the **same** code (F165 § 1.3). Look the title up on **Lunar's retailer site**: the
**same comic listed under a different product code** is a recode; a title that is simply no longer offered is
not, and this section does not apply.
*(Operator shortcut, from the scripts folder: search Lunar's latest export by the title's UPC; the same UPC under
a different `Code` is a recode.)*
```powershell
Select-String -Path "..\this-week\Lunar Available Products*.csv" -Pattern "70985304127601411"
```

### D-MOVE. Move the reservations (use this first)
Ordering → By Distributor has a small **Move reservations…** button under each listing that still has an open
reservation. It moves those reservations to the new listing in one step, in any catalog month. **For a recode,
use it; D1 to D4 below are fallbacks.**
1. Find the OLD listing (search its title or code; the search reaches every catalog month) and click **Move
   reservations…**.
2. The dialog lists listings with the **same UPC in a different month** ("probably the new code"). Pick one, or
   search by title, code or UPC. It only suggests: read the listing it shows (title, code, month, dates) before
   you pick it. Two listings with the same UPC in the **same** month are different products (a paid and a free
   bundle, a pallet and a bundle of five) and are never suggested.
3. The move does **not** change dates. The weekly recheck corrects them once the listing holds a reservation (the
   platform operator runs it; PRH catalogs more than two months old are not rechecked).
4. Tick **"carry the order record"** only after you have confirmed in the Lunar portal that your order carried
   over to the new code. Leave it unticked otherwise. It adds a −N under the old code and a +N under the new
   one; the record is append-only, so a mistake is fixed with another adjustment, never an edit.
5. Click **Move**. Fulfilled reservations stay on the old listing as history.
6. Check: search the new code in By Distributor. The customer should be listed on it, with "Ordered (n)" if you
   ticked the box.

It refuses, in words, when the customer already holds the new listing, when the new listing is withdrawn, or when
the two listings are from different distributors. Nothing is saved when it refuses. **To undo a move, open the
same dialog on the new listing and move the reservation back** (tick the order-record box again if you ticked it
the first time).
**If the dialog finds no listing for the new code**, the code is not in any imported catalog month yet, or you
are searching the wrong distributor. Try the title; if it is still absent, you cannot move yet: use D3 for now
and tell the platform operator both codes so the new one can be imported, then come back to D-MOVE.

### D1. Fallback: can customers still reserve the new code?
*Use D1 to D4 only if D-MOVE cannot find the new listing.*
Search for the new title on the **Catalog** page. The page lists only the **current catalog month**, and the new
code may sit in an older month or may not have been imported yet.
- It **appears**, with a future FOC date: use **Pattern 1** (D2).
- It does **not** appear, or its Reserve button is locked: use **Pattern 2** (D3).

### D2. Pattern 1: the customer can re-reserve the new code (a "second opportunity")
1. **Ordering → By Distributor → the OLD code's row → Rejected by supplier** and confirm. This nets the old
   code to 0 in the order record. The customer's card reads "Rejected by supplier" until step 2 removes it.
2. **Customers → impersonate the customer → My List → Remove** the old card. This is allowed now, because the
   record nets to 0 and nothing arrived.
3. Still impersonating: **Catalog → the new listing → Reserve** the same quantity. (Or let the customer do it.)
4. **Ordering → By Distributor → the NEW code's row → Mark Ordered** for the quantity Lunar holds. With several
   customers, repeat 2 and 3 for each, then do step 4 **once** for the total. Mark Ordered also works on a row found by
   the search box (F174, fixed 2026-10-11). Before that fix it did nothing on a row from another month, so if it ever
   does nothing for you, reach the row with the month selector instead and tell the platform operator.

The new reservation is dated **today**, so the customer's original reservation date is lost. Confirm in the Lunar
portal that your order carried to the new code before you record it.

### D3. Pattern 2: the new code cannot be reserved in the app (older month, or not imported)
This is the usual case so far: both recodes seen landed in an older catalog month. The app cannot move the
reservation, so close the old one honestly and handle the copy yourself.
1. **Write it down outside the app:** the title, the old code, the new code, and the customers' names. The app
   has nowhere to record "the new code is X" (the move in D-MOVE writes a note on the reservation it moves; no
   other screen records it).
2. **Ordering → Order Follow-Up → Never Arrived → the old code → Didn't arrive.** The customer then sees
   "Store is handling this" and does not need to call. *(This button is offered on the Never Arrived panel, so
   the old listing must appear there: its on-sale date must have passed with nothing received. If it is not
   listed yet, use **Rejected by supplier** on By Distributor, or wait until it appears.)*
   Use **Rejected by supplier** instead when Lunar cancelled the old order outright and you want the order
   record netted to 0: the customer then sees that wording and may remove the card.
3. **Place or confirm the order under the new code with Lunar and hold the copy for the customer**, and tell the
   customer yourself. The app cannot track the new code until it appears in a catalog month the app can show.
4. **Tell the platform operator both codes**, so the new code can be brought into the app. Once it is in the
   catalog, D-MOVE can carry the reservation across instead of leaving it closed.

What this does **not** do: it does not transfer the reservation (D-MOVE does, once the new listing is in the
catalog). The old one is closed by the weekly import and sits under "No longer coming"; the order record still
shows the old code as ordered.

### D4. Operator only, fallback: carry the reservation across (SQL)
**Since D-MOVE exists this is a fallback**, for a case the dialog cannot handle. Needed when the customer should
keep the **same reservation** on the new code and D-MOVE cannot be used, as with Hyde Street #14 (repaired this
way on 2026-10-11, before D-MOVE existed): its replacement
sat in the `2026-07` month and Lunar had re-dated the issue (our row said FOC 10/5 and on-sale 10/28; Lunar:
FOC 11/23, in-store 12/23). D-MOVE now moves the reservation and the order record, and the Friday
recheck corrects a listing's dates once it holds a reservation or sits in the current month. The SQL route takes
one guarded SQL transaction in the Supabase SQL Editor: correct the new
listing's dates, repoint the reservation, and add a −1 and a +1 adjustment to the order record, all inside a
single `DO` block that rolls back if any guard does not match exactly one row (the F122 repair method,
`docs/technical-reference.md` § 13 F122, "Repair applied 2026-08-10"). Do not edit or delete order-record
rows; they are append-only. The 2026-10-11 version is the template; have it drafted for the new ids rather than
adapting it by hand. Afterwards: By Distributor shows the old code with no reservations and the new code
"Ordered", the customer's My List shows the **new** date under Upcoming Arrivals, and the next Friday recheck
lists nothing for the title.

---

## RUN E — Place the monthly distributor order (12 steps)

**What this does.** It turns the month's customer reservations into two orders, one for Lunar and
one for PRH, places them on each distributor's website, and records in the app what each
distributor accepted. Everything after that depends on this record: customers see "Order placed"
on My List from it, and the Order Follow-Up panel uses it to warn about titles nobody ordered.

**How it works, in one paragraph.** The app does not send anything to a distributor. It builds a
small text file for each distributor, one line per title in the form `code,quantity`. You paste
those lines into the distributor's own website and submit there. Then you come back to the app
and record what the distributor actually accepted. Downloading the file is **not** recording the
order: only Step E9 records it.

**You need:** the store admin login for `https://pulllist.app/`, the **Lunar** and **PRH**
retailer website logins, a computer (the dashboard is built for a full-size screen), and about an
hour. No scripts, no SQL.

**When.** After the customer **Order Deadline** has passed (shown in the dashboard header), so
customers have finished reserving (switch to **Ordering** mode to see it), and before the **FOC dates** of the cycles you are ordering.
Do it before Run A's new-month import: that import closes this month. If an FOC date in this
month falls *before* the Order Deadline, that title cannot wait for this run; see Step E1.

### E1. Clear anything urgent first (Order Follow-Up)
Dashboard → **Customers** mode. Above the tabs is the **Order Follow-Up** panel (it hides itself
when there is nothing to show). Two groups matter for ordering:
- **At risk**: reserved titles whose FOC date comes before this run will reach them. Order these
  now, as single **ad-hoc** orders on the distributor's website. Then record each one: **Ordering**
  mode → **All Orders** → find the title (type in the search box) → **Mark Ordered** in its Status
  column → quantity you ordered, Order type **Ad-hoc**, today's date → **Save**. Ad-hoc orders are
  then left out of the monthly file automatically, so they are not ordered twice.
- **Backordered**: the FOC date passed and nothing was ordered. It can usually still be ordered
  but may not arrive. Decide per title with the store; record any order you place the same way.

The panel's **Never Arrived** group is about deliveries, not ordering. Leave it for the weekly work.

### E2. Type in the paper orders
Customers who ordered on the printed catalog in the store need their reservations entered, or
they will not be in the order. Dashboard → **Ordering** mode → **Paper Orders** tab.
1. A customer not on the system yet: type their name under **Add Paper Customer** → **Add**. No
   email is sent and they never log in.
2. Under **Add Title to Order**, search the title (title, series or writer) and click the right
   result. It appears under **Pending Order**. Check the distributor badge (Lunar or PRH) and the
   price to be sure it is the right edition and cover.
3. On that title, use **+ Add customer…** to pick each customer who wants it, and set each
   customer's quantity in the small box beside their name.
4. Repeat for every title on the paper forms, then click **Submit Reservations**.
5. Check: **All Orders** → search a title you entered; the paper customer is listed on it.

### E3. Add the store's own shelf copies
Copies for the store's shelves are reserved under the store admin account like any customer's.
1. Signed in as the store admin, open **My List** (top menu) → **📦 Suggest Shelf Order**.
2. A preview lists each title with a **Suggested Qty**, worked out from customer demand. Read it,
   then click **Apply**. It only adds titles or raises quantities; it never lowers or removes
   anything, so it is safe to run again.
3. Adjust with the quantity controls on My List, or **Remove** lines the store does not want.

Titles past their FOC date are never suggested.

### E4. Turn Maintenance Mode ON
Dashboard, **Ordering** mode, header → **Maintenance Mode** switch → ON (the label beside it reads
ON). Customers now see a holding page, so no one can add
or cancel a reservation while you build and place the order. This matters: the record you save in
Step E9 is built from the reservations as they stand at that moment, and it must match the file you
submitted.

### E5. Review the month's orders
**Ordering** mode → **All Orders** tab. Make sure **Catalog month** at the top reads the current
month (marked "(current)"). If an older month is selected, the order buttons are greyed out and a
yellow note says so; switch back to the current month.

The page lists every reserved title, grouped under LUNAR DISTRIBUTION and PRH. The **Status**
column on each title shows its order state: **Mark Ordered** (nothing ordered yet), **Add (n of m)**
(some ordered, more reserved), **Over (n of m)** (more ordered than reserved), **Ordered (n)**
(covered). A small amber badge such as **⚠ 1:25** means the distributor rations that title (one
copy per 25 ordinary copies ordered); it may come back reduced or rejected.

Read down the list for anything odd (a huge quantity, a duplicate title) before going on. To fix a
customer's reservation, go to **Customers** mode → **Accounts**, find them and click
**Manage**; you now see the site as that customer and can change their list. Leave their view from
the banner at the top of the screen when done.

### E6. Build the Lunar order file
Click **↓ Lunar Order Sheet** (above the tabs, in Ordering mode). The **Lunar Order Builder**
window opens.
1. **ORDER CYCLE (FOC DATE)** lists each FOC date with how many titles and copies it holds. The
   nearest upcoming one is ticked for you. Tick every cycle you are ordering now (usually the
   upcoming FOC dates this month's order covers; **Select all** ticks every upcoming one).
   - Cycles whose FOC already passed are hidden under a red **⚠ … FOC already passed** line and are
     never ticked by Select all. Tick one only if you mean to backorder it.
   - "· N restricted" on a cycle counts its rationed titles; they are still included.
2. **⚠ ALREADY ORDERED — N need a call**: titles already partly on order (for example an earlier
   ad-hoc order). Each shows how many are reserved and how many are already on order, and offers
   the difference. Leave the box ticked to include that quantity, change the number, or untick to
   leave it out. A line marked **over-ordered** already has more on order than customers reserved.
   Titles already fully covered are folded away under a grey line: nothing to decide.
3. **HELD BACK** lists what is **not** in this file and why, so nothing goes missing silently:
   - **⛔ Withdrawn by the distributor**: cannot be ordered.
   - **🔴 Backordered** and **🟡 At risk**: see Step E1.
   - Grey, folded lines (**Outside selected cycle**, **Ad-hoc ordered**, **Rejected by
     distributor**): correctly left out. "Outside selected cycle" is usually the biggest; those
     titles belong to a later cycle you have not ticked.
4. Bottom left reads **N titles ready to export**. When it looks right, click
   **Generate & Download**. A file named like `lunar-order-2026-11-02.txt` downloads.

**Do not click "Record submitted order" yet.** You have not ordered anything; you have a file.
Leave this window open while you do Step E7, so your cycle choices and any quantities you changed
are still there in Step E9.

### E7. Place the Lunar order on Lunar's website
1. Open the downloaded `.txt` file in Notepad. Each line is `code,quantity`.
2. Sign in to Lunar's retailer website, open its order entry that accepts pasted lines of code and
   quantity, paste every line, and submit the order there.
3. Before leaving the site, note any title Lunar refused or reduced, and by how much. Lunar often
   reports rejections only after it processes the order; that is handled in Step E11.

### E8. Build the PRH order file and place it
Same as E6 and E7 with **↓ PRH Order Sheet** and PRH's website (file `prh-order-YYYY-MM-DD.txt`;
PRH lines use the ISBN where there is one). PRH tends to reject rationed titles at submission, so
check the **⚠** titles first when you read PRH's confirmation.

Do E9 for one distributor before starting the other, or keep two separate notes; the windows look
alike.

### E9. Record what each distributor accepted
In the Order Builder window for that distributor, click **Record submitted order →**.
1. It lists exactly the titles in the file you submitted, with the quantities you sent. Rationed
   titles are listed first.
2. **Untick any title the distributor rejected.** That records it as rejected (quantity 0), not
   ordered, and the customer will see "Rejected by supplier" on their list.
3. **Change the quantity** of any title the distributor filled only partly.
4. For **Lunar**, if you do not know of any rejection yet, record the order exactly as submitted;
   do not untick a title just because it has a ⚠ badge.
5. Click **Record order**. A green message confirms ("Recorded N titles on the order ledger", or
   "Recorded N ordered, M rejected"). The window closes.

**If you closed the window before this step:** open it again with the same Order Sheet button,
tick **exactly the same cycles** as before, and re-enter any quantity you changed under "Already
ordered" (those reset when the window reopens). Then click **Record submitted order →**. Compare
the list with the `.txt` file you pasted: they must match. If a title appears that you did not
submit, untick it; if one you submitted is missing, record it with **Mark Ordered** (Order type
**Monthly cycle**).

Check: on **All Orders**, the titles you ordered now read **Ordered (n)**.

### E10. Print the report for the store
**All Orders** → **Print / Save Report**. Print it, or save it as a PDF, and give it to the store.
For the in-store paper catalog customers write orders on: **Paper Orders** → **Print Catalog**
(about 50 pages; print it after the new month is imported in Run A, so it shows the new titles).

### E11. Fix rejections you learn about later
Distributors (Lunar especially) can reject or cut a title days after you submitted. When that
happens: **All Orders** → search the title →
- Refused completely: **Rejected by supplier** in its Status column → confirm. The dialog says
  exactly what will change; the customer's list shows "Rejected by supplier" straight away.
- Filled only partly: **Mark Ordered** → Order type **Adjustment (correction)** → enter the
  difference as a negative number (for example `-2` if two of five were cut) → **Save**.

The order record is never edited, only added to, so a mistake is fixed by another correction, not
by deleting anything. The Status button stays usable until 7 days after the title is delivered.

### E12. Turn Maintenance Mode OFF, or carry on into Run A
- If the new catalog is being loaded now, **leave Maintenance Mode on** and go to **Run A**,
  Step 2 (Step 1 is already done).
- Otherwise, dashboard, **Ordering** mode, header → **Maintenance Mode** switch → OFF.

When Run A's new-month import runs later, it lists any reserved titles from the closing month that
have **no order recorded** and asks `Record these as ordered?`. If Run E was done fully, that list
should hold only titles you deliberately did not order. **Do not just press Enter**: Enter records
every listed title as ordered. Type `none`, or the numbers of the titles you did not order (see
**Answering the prompts**, under *The import*, above).

**When something goes wrong**

| Symptom | What to do |
|---|---|
| The two Order Sheet buttons are greyed out | All Orders has an older Catalog month selected. Switch it back to the current month |
| "No unfulfilled … reservations with an FOC date this month" | Nothing for that distributor is waiting to be ordered. Check the Catalog month and the HELD BACK lines |
| "No … reservations selected for export" when downloading | No cycle is ticked, or every title in the ticked cycles is already ordered or held back |
| "Ledger write failed: …" when recording | Nothing was recorded. Check your internet connection, reload the page, reopen the builder with the same cycles and record again |
| You recorded the wrong quantity | Correct it with Step E11 (an Adjustment). Do not record the whole order a second time |
| Mark Ordered does nothing | Reload the page. If it still does nothing, choose the title's catalog month in the Catalog month selector, then try again, and tell the platform operator |

---

## What the scripts do on their own

You do not trigger any of these; they are listed so the console output is readable.

| Runs when | What happens |
|---|---|
| Date step, every run | Compares each file with the database; writes corrected dates on existing rows **after your `y`**; lists withdrawal candidates and marks one **only after your `y`**; saves the "dates checked" date when both date questions are finished |
| Import, every run | Parses and normalises both files; **aborts if either produced no records (F157)**; saves `normalized_catalog.json` (next to the Lunar file); cross-month collision pre-check; catalog upsert (UUIDs preserved, so reservations survive); **writes dates only on titles it inserts**; clears withdrawal flags for titles that reappeared (it never sets one) |
| Import, new month only | Archives past reservations into `reservation_history`; purges stale unreserved catalog rows; dedupes stale-month rows; removes items the distributor dropped; asks to confirm the closing cycle's open orders; **clears the order deadline** |
| Import, new month or same month | Auto-reserves subscribers' standard covers (skipped for an older month) |
| Import, every run | Purges `usage_events` older than 90 days; reports the about-to-be-fulfilled titles, then closes past-on-sale reservations (anything with no arrival evidence is held back until 14 days after its on-sale date); saves the "Import" date for the bagging list |
| Import, only if shipment files are given | Loads them: the fallback in [shipment-upload-sop.md](shipment-upload-sop.md) |

---

## Re-run safety

Re-running is safe. Specifically:
- **Catalog upsert** merges in place on `(tenant_id, item_code, distributor, catalog_month)`; reservation links survive.
- **Auto-reserve** detects existing reservations and skips them.
- **The new-month sequence** fires only when the import month is *greater* than the database's. Importing the same new month a second time is just a same-month refresh.
- **The date step** only writes where a file disagrees with the database, and saves the old values to a log first. Running it twice in a row writes nothing the second time.

If a notification email errors, the import itself still succeeded: re-run with the same files and answer the email prompt again.

---

## A note on using the dashboard while a script runs

A note, not a rule. The scripts read some tables 1,000 rows at a time, one request per page. If a reservation or the order record changes between two of those requests, one row can be read twice or missed. That is unlikely, and the harm is small: one wrong line in a printed report, one reservation missing its arrival label, or, on Run A only, one already-recorded code offered again at the "Confirming ... open orders" prompt (answer `n` if the dashboard already shows it ordered).

Maintenance Mode does not fully prevent it. It only hides the customer pages when they load, it never blocks an admin, and the database does not enforce it. So, while a script is running, it is best to avoid the dashboard's order and arrival actions (Mark Ordered, Rejected by supplier, Move reservations, Received) and not to run the two scripts at the same time. It matters most during Run A's closing-cycle prompt, which reads the whole order record.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `node` is not recognized | Close and reopen PowerShell. Still broken: `$env:PATH += ";C:\Program Files\nodejs"` |
| `Cannot find module 'csv-parse'` | Run `npm install` inside the `scripts` folder |
| `FATAL: ... missing from .env` | A required variable is absent. See `.env.example` for the names |
| `FATAL: SUPABASE_URL_PROD does not point at the production Supabase project` | The `.env` points at the wrong project. The script refuses rather than writing to the wrong database |
| `❌ File not found: …` | A file name was mistyped (or the file is not where the command says). Nothing ran. Press **Tab** to complete names, or copy the name from Explorer |
| `A CATALOG FILE PRODUCED NO RECORDS (F157)` | **The run aborted before writing anything; nothing was changed.** One of the two files yielded zero usable records. Almost always the wrong file, an empty export, or a changed export format. The message prints both counts (raw rows can look plausible while every row fails). Re-download the named file and run again. There is no override, and that is deliberate |
| `⚠️ STALE FILE(S), NOT USED` (date step) | A file in the run's folder (`..\this-week\`) is more than 6 days older than the newest. Download it again and replace it, or take it out. Until then its titles read as "catalog not pulled" |
| `No .csv files in …\recheck` (or `…\this-week`) or `Skipped (unrecognised header)` (date step) | The folder is empty, or the file is not a Lunar All Products export or a PRH master-data file. Re-download it |
| `weekly.js` stops with `❌` before anything runs (`Two Lunar Product Data files claim …`, `No PRH master-data file for …`, `No Lunar Product Data (catalog) file …`, `Unknown flag …`) | It checked the folder first, and **nothing ran**. The message names the file or flag. Fix the folder (delete the duplicate, download the missing file) or the command, and run again. `node .\weekly.js --plan` shows what it chose |
| `--skip-autoreserve was removed …` | Run again without the flag (P7) |
| `VERIFICATION FAILED` (date step) | Stop. A write did not read back as expected. The before-state log in the scripts folder (`check-dates-log-DATE.json`, `check-dates-unreserved-log-DATE.json`) has the exact old values. Tell Claude what the screen said |
| I answered `y` to a withdrawal question by mistake | A PRH title is cleared by the next import that loads a file listing it (it prints `reappeared — clearing`). Otherwise it needs SQL: tell Claude. Its before-state is in that day's `check-dates-log-DATE.json` |
| Tuesday's newsletter is empty, stale or did not send | Not a catalog-run problem: the import publishes nothing (F135 S4). Check that week's shipment rows landed (Run B), then the `weekly-pull-feed` repo's Actions log (the Monday preflight and the Tuesday send) |
| Wrong catalog month imported | Re-import that month's real file under the correct month; see `monthly-catalog-refresh.md` |
| A shipment problem (red file, "Nothing was changed", `Unrecognized shipment format`, `contributed 0 rows`, `❌ … repeats …`) | [shipment-upload-sop.md](shipment-upload-sop.md), Troubleshooting |

---

## Before handing this to a second operator

They need all of these, and two of them cannot be recovered from any repo (F131):

1. The `scripts` working tree (private repo `comic-preorder-scripts`)
2. **`.env`**: local-only, in no repo. Variable names are listed in `.env.example`
3. **Lunar and PRH retailer portal logins**: the irreplaceable one
4. Admin access to the app, for Maintenance Mode, the Order Deadline, Order Follow-Up and the shipment upload
5. Knowledge that all the catalog downloads (Lunar All Products, Lunar Product Data, PRH's full and weekly files) go in `scripts\..\this-week\`, one level above `scripts\`, and that `node .\weekly.js` does the rest

---

## What changed on 2026-12-26

For anyone holding older notes. Old names map as follows; the full old-to-new table and the gap register are in `docs/import-simplification-2026-12.md`.

- **Old Run A (9 steps) is now Run A (6 steps).** The revision sweep (old step 3) is gone: since 2026-12-11 the import no longer writes dates, so re-importing older months corrected nothing; the date step does that. The old steps 5 to 6 are *The import* and *Reading the report*; old steps 7 to 9 are Run A's close-out checklist.
- **Old Run B is split.** The shipment (old steps 1, 2, late file and the script fallback) moved to [shipment-upload-sop.md](shipment-upload-sop.md). Its script half (old step 3 and 4) is now Run C's import.
- **Old Run C and old Run B's script half are now one Run C** (4 steps). The date step and the import are written once, above, and both runs use them.
- **New:** the new month's PRH file goes in `..\recheck\` before the date step; one rule for the `Mark as withdrawn?` question; the order Run A's two commands run in; the announcement-email handoff; Run C's expected-versus-problem report tables.
- **Removed:** the retired F164 "second tenant" section (retired 2026-11-21); the `--include-unreserved` note (removed 2026-10-19); status history written as "this read ... until <date>".
- **Runs D and E are unchanged** except one cross-reference in step E12.

## What changed on 2026-12-27

- **New: six process maps** (*The process maps*), one beside each procedure they summarise. Sources in `docs/img/`.
- **New: *One command: `weekly.js`*.** Seven script changes (P1 to P7) were built and **merged into the scripts repo's `main`** the same day (`0572d5b`). This file now describes them: the file layout (*Where the files go*), the flags, the shipment question (gone), the `PINNED`, close-out and new P2 rows in *Reading the report*, Run A steps 2 to 6, Run B's note, Run C steps 1 to 3, maps 2, 3 and 5, and the troubleshooting rows. **First run on production 2026-12-30** (V7). The two-command form still works and is what `weekly.js` runs.

## What changed on 2026-12-28

- **One rule for which PRH months count:** the current month, the two before it, and newer ones (it was "about three months"). The date step now refuses older PRH files for reserved titles too, so a frozen file left in the folder can no longer change a date.
- **PRH's weekly files are now used** (*Where the files go*). You download one full PRH file, for the newest month, plus Friday's weekly file for each live month, instead of a full file per month.
- **`weekly.js` lists the files first** and stops if one is missing, including a Friday you skipped.
- **New in the report:** `📰 PRH STATUS CHANGES`, report only for now.
- **Gone from the report:** the `🧊 FROZEN` list and the `unchanged ×N` counter. So is the `📥 NEXT RUN` list: the file list replaces it.
- **The bagging list shows moved titles and when the dates were last checked** (*What the bagging list shows from these runs*). The scripts save the two dates; nothing changes in what you type.
- Scripts PRs #1 to #3, `main` `93171dd`; web PRs #209 to #211. The plan for the rest is `docs/plans/import-automation.md`.

## What changed on 2026-12-30

- **First production run of `weekly.js`**, a midweek refresh. It was clean.
- **Three report messages were reworded** (scripts PR #4, `main` `fdd3bc6`). What the scripts save did not change.
  - The "about to be marked fulfilled" list is now two lists: titles closing on this run, and titles still inside the 14-day wait with the date they close.
  - After you apply dates, the date step now says they stay. The old warning, that re-importing a month restores old dates, stopped being true on 2026-12-11.
  - The import no longer says the withdrawal report is still to come.
- **Printed bagging cards now say `In-store dates as of …`** in place of the staff line, and leave out two other staff notes (*What the bagging list shows from these runs*). On staging, not live yet.
