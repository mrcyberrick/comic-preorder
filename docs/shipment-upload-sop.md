# Shipment SOP — load the week's shipment in the app (Run B)

**STATUS:** REFERENCE · created 2026-12-26 by moving Run B out of `docs/import-sop.md`. The steps, the first-upload box and the fallback are the old text, with cross-references updated and one stale statement corrected (marked in the fallback). **The first real upload (V11) is not yet recorded** in `docs/self-service-shipment-upload.md` § 10.
**Audience:** any admin of the shop.
**Scope:** the weekly **shipment** only: the upload (the normal path), the late file, and the script fallback. Catalog work (the monthly load and the weekly date check) is `docs/import-sop.md`; this page does not repeat it.

---

## RUN B — Weekly shipment (2 steps: get the invoices, upload them)

**The week's shipment invoices are loaded from the app, not the script.** Any admin of the shop opens **This Week**, presses **Import shipment**, adds the week's files, reads the preview and loads them. The weekly script run (**Run C** in [import-sop.md](import-sop.md)) takes **no shipment files** and answers `n` to its shipment question. The script's own shipment arguments are the **fallback**, at the bottom of this page, for a week when the upload cannot be used.

**The upload is the step with the Tuesday deadline.** Tuesday's arrivals email (15:00 UTC) and the newsletter send (cron 21:00 UTC, often a few hours late) read the shipment rows the upload writes. Do the upload first, then Run C, so the script's own fulfil step sees the week.

> **FIRST UPLOAD (V11): read this once.** The upload has been used for previews on two real Fridays (V10) and its write path has been proven on staging, but **it has not yet written on production**. The first real week you load this way, also do the check at the end of Step 2, and then record what you saw in `docs/self-service-shipment-upload.md` § 10 ("V11"). Delete this box when that is done.

> **The import does not publish the newsletter (F135 S4, scripts `fc044f9`, 2026-10-13).** The `weekly-pull-feed` repo's own Tuesday workflow builds the feed from the database and sends it; a read-only Monday preflight warns if the week is empty. If Tuesday's email looks wrong, look at that workflow's run, not here.

### 1. Get every invoice file for the week
- **Lunar** — the numbered code invoice (first line is just digits). One per week.
- **PRH** — one **delivery-detail** file *per delivery* (first line starts `Delivery Number`).
  A week can have several deliveries; the week of 2026-10-05 had three.

> **Put all of the week's files in the one upload — any number, any order.** Format is detected from
> the file's contents, not its name.
>
> **Why together:** quantities for the same title are *summed* across the files in one upload, but a
> later upload *replaces* what an earlier one stored (PRH rows merge on UPC + on-sale date; the Lunar
> code invoice deletes that on-sale date's Lunar rows and re-inserts them). A title split across two
> deliveries is only right if both files go in the same upload. The preview names every Lunar row it
> would replace and every title whose quantity would change, so read those lines before loading.

### 2. Upload the week
1. Sign in at `https://pulllist.app/` as an admin and open **This Week** (the Store Manager view; the
   button is not shown while you are viewing as a customer).
2. Press **⇪ Import shipment**. Drop the week's files into the window, or press **Choose files**.
3. **Read the preview.** Nothing is saved yet (the window says so). It shows, for each file, what it is
   and how many lines; then the books that would be loaded, the ones already loaded unchanged, any whose
   quantity would change, any Lunar rows that would be replaced, titles that match nothing in the
   catalog, and, if that week's arrivals email has already gone, **"Customers will not get an arrivals
   email for these books this week."**
   - A file marked **red** is refused, with its reason. Remove or replace it: the files are read
     together, so there is no preview while one is red.
   - A file that says **"All N lines are already loaded"** is almost certainly last week's file.
4. Press **Load N books**, then **Yes, load**. Wait for **Saved.** Until then nothing is written. The
   whole week is written in one step: if it fails, none of it is.
5. **Read the result.** It says what was loaded, then what Step 9 did for the shop's reservations:
   - **N reservations closed**: titles now past their on-sale date.
   - **N reservations past their on-sale date have no shipment record**: nothing loaded so far shows
     they arrived. Check them on **Order Follow-Up** (Customers mode). This is the same list the
     script prints as "about to be marked fulfilled".
   - A red note saying the check or the closing **could not finish** is safe: the week is loaded and
     nothing is lost. Reservations are closed at the next load (upload or script).
   Press **Done**. The This Week page behind the window reloads and shows the week.

> **Step 9 acts on every open past-on-sale reservation of the shop, not only the books in the upload**
> (as the script's Step 9 always did). It keeps any mark a person already set (Received, Didn't arrive,
> Damaged, Can't get it). An unmarked reservation becomes **arrived** when a loaded shipment row covers
> it, otherwise **unknown**, and an **unknown** one can rise to arrived. Then it closes what is past its
> on-sale date and has evidence, or is more than 14 days past (F155).

**If the load fails** the window says "Nothing was changed" or shows an error, and nothing was written.
Press **Preview again**. If it fails again, use the fallback below and tell Claude what the message said.

**First upload only (V11): check it landed.**
1. **This Week** now lists the week's books (the Store Manager grid), and the reconciliation panel's
   "Not in shipment" list looks right for the week.
2. Press **⇪ Import shipment** again and drop **the same files**. The preview must say every line is
   **already loaded, unchanged**, with nothing to add and no quantity change. That is the app's check
   that a second run would change nothing.
3. Optional, and the way V10 compared the two paths: a script dry run of the same files,
   `node .\import.js <the two catalog files> <the week's shipment files> --no-write`, prints the same
   row counts (`Format A (PRH delivery): N rows`, `N/N matched to catalog`, and the Lunar count) as the
   preview did. The dry run only prints counts; it does not compare with the database.

### Late file: one or two titles after the week is loaded (rewritten 2026-12-13)

A **PRH delivery file** that turns up after you already uploaded the week (an extra or late delivery,
often one or two titles): **upload it the same way, on its own.** You do not redo the week.
- Drop only the late file into **⇪ Import shipment**. PRH rows merge on UPC + on-sale date, so only a
  row with the **same UPC and on-sale date** as one already loaded is touched. If the preview lists the
  title under **quantity changes**, the new file would **replace** that row's quantity, not add to it:
  put that week's earlier delivery file in the same upload so the quantities add.
- **Do not upload a Lunar file on its own.** A Lunar code invoice deletes every Lunar row for its
  on-sale date and re-inserts; the preview names the rows it would remove. A Lunar invoice always goes
  in with the week's full Lunar invoice.
- Load it **before Tuesday's arrivals email (15:00 UTC) and newsletter send**. After that the preview
  and the result say customers will not get the arrivals email for those books this week.
- The script's old "Late file" recipe (which needed a step 1 SQL check, the two catalog files, a dry run
  and an `n` to the email) is kept under **Fallback** below.

---

### Fallback: load the shipment with the script (how Run B worked until 2026-12-13)

Use this only when the upload cannot be used (it will not open, or a preview or load fails twice).
The script is the same one, and the result is the same rows. **Pass all of the week's shipment files in
the one run, after the two catalog files.**

#### Fallback A. Run the import: the two catalog files, then every shipment file
```powershell
node .\import.js "..\Lunar_Product_Data_1226.csv" "..\recheck\2026_12_PRH_metadata_full_active.csv" "..\Shipment-detail-LUNAR.csv" "..\Shipment-detail-PRH.csv"
```
That is the shape for a week in the 2026-12 catalog month: substitute the current month's two
catalog files (the month the database is on, which changes after each monthly run) exactly as in
[import-sop.md](import-sop.md) Run C, and add one more quoted path for each extra delivery.

Confirm the month at the prompt (it is the **current** month — same month as the DB, so only an
upsert refresh runs). The notification email is your call: see "Answering the prompts" in
[import-sop.md](import-sop.md) (`y` to announce a new month not yet announced, or as a reminder; `n`
otherwise).

With the shipment files on the command line, the script does **not** ask "Do you have shipment
invoices?". Leave them off and, **on `main` today,** it asks, then takes one path per line until a blank
line. **On the scripts branch `feat/p1-p7-weekly-command` (built 2026-12-27, not merged) it never asks:** with no
shipment files given it prints that the week's shipment is loaded in the app, so the fallback needs the files on
the command line. `weekly.js` does not pass shipment files; use `import.js` directly for the fallback.

**All-or-nothing, and it says so.** If any listed shipment file is missing, or one repeats another
(same path, or the same delivery/shipment number), the script prints a `❌` line naming the file and
skips the **whole** shipment import: nothing is read or written for the shipment.
The catalog refresh before it still happened. Fix the list and run again with the full set; re-running
files that already loaded is safe. A file that yields no rows is called out by name
(`contributed 0 rows`); a file that is neither format prints `Unrecognized shipment format`.

> **The F157 catalog check runs on shipment weeks too.** You are passing catalog files, so if
> one of them is wrong the run aborts **before the shipment lands**. That is intended — but it
> means a bad catalog file delays the shipment import, so reuse the current month's files you
> already imported rather than re-downloading on the day.

#### Fallback B. Read what it printed
- The F157 per-distributor counts and the reports described under *Reading the report* in
  [import-sop.md](import-sop.md) print here too (a same-month refresh); act on the ones listed there
  under "Lines that need you".
- **The two catalog files you pass here no longer change any date on a title that already exists**
  (F188 S2, scripts `28862de`, 2026-12-11). That is what used to undo a Run C correction on the next
  Friday (the 2026-12-10 / 12-11 incident). You will see `🗂️ N new row(s) (dates written), M existing
  row(s) (dates left to the date step, Run C)` and, if the files disagree with the database,
  `📌 ... NOT changed by this import, left to the date step`. Those lines are information; **Run C is
  where the dates get corrected.** A new Lunar listing carrying the 1/1/1901 "cancelled" placeholder is
  listed under `⛔ ... NOT loaded (F187)` rather than inserted.
- Each shipment file's row count. A file that `contributed 0 rows` is usually the wrong download.
- **Free promos are dropped on purpose** (F172, since 2026-10-23): a Lunar row with `Retail` 0, or
  with `Total` or `Discounted Price` exactly 0 (a 100%-discounted giveaway such as an ashcan), is
  not loaded, so it is not on the store grid or the newsletter even though it is in the box.
- The newsletter is not mentioned: the import does not publish it (see the note at the top of this
  run). If Tuesday's email looks wrong, look at the `weekly-pull-feed` workflow run, not here.

**Optional:** see what was reserved but did not arrive:
```powershell
node .\reconcile-shipment.js
node .\reconcile-shipment.js --week=2026-07-08 --out=reconcile.csv
```
Read-only, never writes.

#### Fallback C. Late file with the script: one or two titles after the weekly run (added 2026-11-14)

Use this when a **PRH delivery file** turns up after you already ran Run B for the week (an extra or
late delivery, often one or two titles) and you want to load just that file. You do **not** redo the
week, and you do **not** pass the Lunar invoice or the week's other files, with one exception: the
overlap check in step 1.

**1. Check whether the title is already loaded.** Supabase → SQL Editor, on the environment you are
importing to. Use the date in the file's `On Sale` column:
```sql
SELECT * FROM weekly_shipment WHERE on_sale_date = 'YYYY-MM-DD' ORDER BY distributor;
```
- The file's title (look for its title or ISBN) is **not in the result:** go to step 2 as written.
- It **is** in the result: the new file would **replace** that row's quantity, not add to it. Put
  that week's earlier delivery file in the same run, so the quantities add (Step 1's rule above).

Load the file **before Tuesday's arrivals email (15:00 UTC) and newsletter send**, as for any Run B.
*(The second-tenant check this line used to name was retired 2026-11-21.)*

**2. Dry run, then the real run.** Pass the current month's two catalog files (the script needs them,
there is no shipment-only mode), then **only** the late file:
```powershell
node .\import.js "..\Lunar_Product_Data_MMYY.csv" "..\recheck\YYYY_MM_PRH_metadata_full_active.csv" "..\<late-delivery-file>.csv" --no-write
node .\import.js "..\Lunar_Product_Data_MMYY.csv" "..\recheck\YYYY_MM_PRH_metadata_full_active.csv" "..\<late-delivery-file>.csv"
```
Press Enter on the current month and answer **`n`** to the notification email. Reuse the catalog
files you already imported this month. On the dry run, the `Auto-fulfilled  preorder(s)` and
`Purged  usage_events row(s)` lines show no number; that is normal (the dry-run lines under
*Reading the report* in [import-sop.md](import-sop.md)).

**3. Check it landed.** In the real run, look for `Format A (PRH delivery): N rows`, `N/N matched to
catalog`, `N rows upserted` and no `❌` line. A file that `contributed 0 rows` is usually the wrong
download. Then run the step 1 query again: every row that was there before is unchanged, and the new
row is added.

**Why it leaves the rest of the shipment data alone**

| Data | What happens |
|---|---|
| Other PRH shipment rows | PRH delivery rows are upserted on (tenant, distributor, UPC, on-sale date), so only a row with the **same UPC and on-sale date** is touched. That is the overlap case in step 1. |
| Lunar shipment rows | A Lunar code invoice **deletes every Lunar row for its on-sale date and re-inserts**. With no Lunar invoice in the run, nothing is deleted. **Do not use this recipe for a Lunar file:** a Lunar invoice always goes in with the week's full Lunar invoice (Step 1). |

**What the run does besides the shipment row** (the same as any Run B; none of it is new, but read it):
- **It re-upserts the current month's catalog** from the two CSVs. **Since 2026-12-11 (F188 S2) it
  writes no date on a title that already exists**, so it can no longer put back a date that Run C
  corrected. It prints `📅` / `📌 ... NOT changed by this import` lines for any difference; Run C
  applies those. *(This bullet said the re-upsert overwrote `on_sale_date` in place and that you should
  run Run C again afterwards. That was true until 2026-12-11 and is no longer.)*
- **It may add subscriber reservations** for newly listed titles (`To insert: N`).
- **It prints the "about to be marked fulfilled" list and runs the fulfil step.** That list overstates
  what is fulfilled (see *Reading the report* in [import-sop.md](import-sop.md)): anything with no arrival record is held back until 14 days
  after its on-sale date. On the 2026-11-14 dry run it named 28 titles, all 3 to 10 days past
  on-sale, so none of them would have been fulfilled.

*First used 2026-11-14: one PRH delivery (one title, 2 units, on sale 2026-11-17) loaded after that
day's Lunar import. The step 1 query returned two Lunar rows and nothing for that title, and the dry
run printed `1 rows` and `1/1 matched to catalog`. The real run's console output was not shown to
whoever wrote this section.*


## Troubleshooting (shipment)

| Symptom | Fix |
|---|---|
| **Import shipment** shows a red file, "No preview while a file is marked red", or "Nothing was changed" | A red file is refused with its reason (wrong download, repeated delivery, empty file). Remove or replace it, because the week's files are read together. "Nothing was changed" means a load failed and **none** of the week was written (one step): press **Preview again**, and use the script fallback if it repeats |
| `Unrecognized shipment format` (script fallback) | The file isn't a Lunar code invoice or a PRH delivery invoice. Check you downloaded the invoice, not a summary |
| `❌ Shipment file not found` or `❌ … repeats …`, then `Skipping shipment import` (script fallback) | A path is wrong, or two paths are the same delivery. **Nothing was read or written for the shipment.** Fix the list and run again with every file for the week |
| `⚠️ … contributed 0 rows` (script fallback) | That file parsed to nothing. Usually the wrong download, or a summary rather than the invoice. The other files still loaded, so re-run with the right file **and** the rest of the week's files |
| Tuesday's newsletter is empty, stale or did not send | Check that week's shipment rows landed (this page), then the `weekly-pull-feed` repo's Actions log (the Monday preflight and the Tuesday send). The import publishes nothing (F135 S4) |

## Re-run safety (shipment)

The **shipment import** (the upload or the script) is safe to re-run for the same week **with all of that week's files.** A later run holding only some of them replaces a shared title's stored quantity instead of adding to it (Step 1). A single late PRH file is safe when its titles are not already loaded for that on-sale date (**Late file**); the preview says so before anything is written. Loading the same files twice changes nothing.
