# Monthly Catalog Refresh — Step-by-Step Guide

**Last updated:** 2026-10-09 (shipment-file wording and the shipment re-run note corrected to match
the scripts; the sequence itself is unchanged — `docs/import-sop.md` is canonical for sequence and
was brought current the same day). Before that: 2026-08-22 (F136 S3 — added Step 3, the
revision-sweep step; see warning below for the earlier F81 rewrite)
**Applies to:** production (`import.js` → `pulllist.app`). The staging variant
(`import-staging.js` → staging Supabase) follows the identical sequence.

> ⚠️ **F81 warning — do not follow older copies of this document.**
> Versions of this guide before 2026-07-08 instructed a manual
> `DELETE FROM preorders` / `DELETE FROM catalog` clear-out before importing.
> That is now **destructive and wrong**: the import script's new-month sequence
> archives reservation history and purges stale catalog rows itself, in the
> correct order. Running the old manual DELETEs first would permanently destroy
> the month's reservation-history archive and fulfillment audit trail.
> **There is no manual SQL step in the monthly refresh.**

---

## Overview

Each month you receive new CSV files from Lunar and PRH. You run one Node.js
script that normalizes both files and pushes everything to Supabase. When the
script detects a **new catalog month**, it automatically runs the full
transition sequence:

1. `archive_stale_reservations` — copies past reservations into
   `reservation_history` (feeds customer recommendations)
2. `purge_stale_catalog` — removes past-month catalog rows that are past
   on-sale and not referenced by any preorder
3. Catalog upsert — UUIDs preserved across re-runs (critical: preorders
   reference catalog rows by UUID)
4. `delete_dropped_catalog_items` — removes items the distributor dropped
5. Auto-reserve — inserts preorders for subscribers' standard covers
6. Optional weekly-shipment import (invoice files)
7. Prompt to send the customer notification email

If the import month **equals** the latest month already in the database, only
the upsert runs ("mid-month refresh") — safe to re-run any time.

**Files you need each month:**
- `Lunar_Product_Data_MMYY.csv` — from Lunar Distribution
- `YYYY_MM_PRH_metadata_full_active.csv` — from PRH
- `import.js` — lives in the local `scripts` folder (never committed to this repo)

---

## 🚨 Pre-flight: running an AD-HOC shipment import (not the monthly refresh)

**Read this before importing a one-off shipment invoice.** It is not part of the monthly sequence
below, but it is the step most likely to be forgotten and it has already caused one live incident.

> **Comment out `GITHUB_TOKEN_PULL_FEED` in the scripts `.env` before the run. Restore it after.**

**Why.** The weekly pull-feed publish is welded inside the shipment-import block and fires
**unconditionally** (**F135**). It aims at whatever week `resolveFeedWeek()` infers *from the rows
just imported* — and an ad-hoc file holds a handful of books that **already went on sale**, which is
why they are being chased. So its dominant `on_sale_date` is a **past** week. The publish then
republishes that past issue, the orphan purge deletes the current week's thumbnails, and the next
Brevo cron mails the stale issue.

**This is measured, not hypothetical.** Production, 2026-08-11: *"the feed republished 19
already-shipped titles, purged the 50 correct thumbnails as orphans, and the Tue 08-11 Brevo send
mailed that stale issue. The 08-12 week was never previewed at all."*

- **Comment the line out — do not export an empty shell variable.** The `.env` loads through dotenvx
  and whether it overrides an already-present empty key is version-dependent. Commenting is
  unambiguous.
- `upsertShipment()` runs **before** the publish block, so the shipment still lands; the publish is
  skipped with a printed warning. **Confirm you see that warning** — it is how you know the
  mitigation took.
- **F134's one-off shipment path makes ad-hoc imports routine**, which is exactly why this pre-step
  now lives here, in the runbook an operator actually opens, rather than only inside
  `docs/f135-decouple-feed-publish.md`.
- **This is a standing requirement, not a temporary workaround.** The permanent fix (move the
  trigger into the weekly send workflow, delete `resolveFeedWeek()`) is planned and **deferred** —
  Rick's call, 2026-08-29. Until it is built, this manual step *is* the control.

---

## Monthly Refresh Steps

### Step 1 — Lock the Site (Maintenance Mode)

1. Go to `https://pulllist.app/admin.html`
2. Switch the **Maintenance Mode** toggle **ON**
3. Customers now see a holding page; admins can still browse

### Step 2 — Confirm Last Month Is Closed Out

Before exporting the order sheets: on **My List** (logged in as the BookStop
admin account), click **Suggest Shelf Order** to populate/review BookStop's
own shelf-copy reservations from open customer demand, then adjust with the
normal quantity steppers / Remove button as needed. See
`docs/shelf-copy-suggested-order.md`.

The order sheets for the closing month should already have been exported and
placed with the distributors at FOC time (admin → **By Distributor** /
**Paper Orders** print buttons). If not, export them now — the new-month
sequence purges unreserved stale catalog rows.

### Step 3 — Revision Sweep: Re-Pull Still-Open Months (F136 Part C)

**Do this before Step 4's new-month import.** A distributor can re-issue a
still-open month's file with revised FOC/in-store dates for titles that
haven't gone on sale yet — nothing about the normal monthly cycle re-fetches
an older month on its own, so a date revision on a row **nobody has
reserved** has no detection path unless someone manually re-supplies that
month's file. This is the sequence Rick ran by hand on 2026-08-21 to find and
fix 49 stale production titles (SPAWN SCORCHED #54's FOC pushed a full week
with zero prior signal); this step turns that one-off rescue into a
documented recurring one, feeding S1's widened drift report (F136 Part C(1)
— `classifyReservedDateDrift()`'s `unreserved` list).

1. Re-download the **previous 1–2 still-open months'** Lunar Product Data
   file(s) from the Lunar portal (a month is "still open" if any of its
   titles have an `on_sale_date` still in the future — check via the "Months
   currently in the catalog" query under § Useful SQL Queries below).
   **Lunar publishes only THREE monthly files** (measured 2026-09-04, F155:
   the Resources page listed September, August and July only), so anything
   older than that cannot be re-pulled in this format at all. Lunar's
   *All Products CSV Order Form* export does cover every month — 17,490 rows
   back to 2025 — but it is a **different schema** (`Code` / `In-Store`, not
   the Product Data layout) and **cannot be fed to `import.js`**. It is the
   input to F155's `check-dates.js`, not to this step.
2. Re-import them **oldest-to-newest**, one month at a time, confirming the
   correct historical `YYYY-MM` at the prompt (not the new month) and passing
   `--skip-autoreserve` so subscribers aren't re-reserved into a past month:
   ```powershell
   node .\import.js "..\Lunar_Product_Data_<older-MMYY>.csv" "..\YYYY_MM_PRH_metadata_full_active.csv" --skip-autoreserve
   ```
3. **Read the console's F136 report on each run:**
   `📌 N unreserved title(s) changed in-store date on re-pull (F136)` lists
   exactly what changed and for which titles — this is the signal that did
   not exist before S1. If a change looks surprising, cross-check the title
   against the distributor's own site the way Rick did for SPAWN SCORCHED #54
   before trusting it.
4. **Repeat for PRH's still-open months — this step matters for BOTH
   distributors.** Download **Master Data** for each still-open PRH catalog
   (each catalog is its own navigation in PRH Self-Service) and re-import as in
   steps 1–2. PRH's own website agrees with its master data — spot-checked
   2026-09-04 against `82771403586500111` and `82771403545200211` — so for a
   **live** catalog, master data is authoritative.

   *(Corrected 2026-09-04 — **F155**. This item previously read "PRH's export
   omits withdrawn titles rather than revising dates in place (see F110), so
   this step matters most for Lunar." **Measured false:** comparing
   freshly-downloaded PRH master data against live production rows found **108**
   revised in-store dates in 2026-07 alone, plus 27 / 19 / 4 in 2026-06 / 08 /
   09. That one sentence is why PRH months had never been re-pulled, and it is
   how DNX #1's revision went undetected until a customer-visible symptom
   surfaced it.)*

5. **⚠️ A PRH catalog FREEZES roughly three months after its catalog date, and
   after that NO file carries a revision — this step cannot help.** Measured
   2026-09-04 (F155): two downloads of 2026-05 master data 44 minutes apart are
   **byte-identical** (MD5 `438958a0b69b961ab140ab63c9b3f3bf`) and **0 of its
   1,078 rows** differ from what was imported back in May; its Weekly Change
   Reports run 2026-04-24 → **2026-07-31 and stop**; and **0 of 5,123** PRH
   `MainIdentifier`s ever appear in more than one monthly file, so F122's
   newest-listing logic cannot rescue one either. Meanwhile **84 of that
   month's titles were still future-dated.** A revision made after the freeze —
   DNX #1 moving 2026-09-02 → 2026-09-16 is the live case — is unreachable from
   every PRH endpoint. Nothing in this runbook recovers it; only F155's arrival
   guard limits the damage.

6. **⚠️ Re-importing a month RESTORES whatever that file says — including a
   stale date.** Any hand-correction (`fix-stale-dates-f155.js`, or a manual
   `UPDATE`) is silently reverted by a later re-import of that month, **including
   the F146 withdrawal-clearing backfill in step 7 below**, because the upsert
   key is `(tenant_id, item_code, distributor, catalog_month)` and the file wins.
   Re-run the correction after any older-month import.

**7. This same step is also how you clear a false withdrawal flag (F146) — and it is the *only*
way, for a Lunar-coded one.** A title wrongly marked "Withdrawn — cannot be ordered" clears when it
**reappears in an imported file**. The instinct is to re-pull the *new* month fresher and re-run.
**For a Lunar code that can never work, at any freshness, ever:**

- **Lunar mints its item codes from the solicitation month.** An August title is `0826…`, a
  September one `0926…` — measured across three consecutive monthly files, 100% self-prefixing, with
  **zero** `0826`-prefixed rows in the September file's 1,377 records. A title marked withdrawn was
  marked *because it was absent from the new month's file*, so it necessarily carries the **prior**
  month's permanent code — which cannot appear in any subsequent month's file by construction.
- **PRH codes are issue-scoped**, which fails the same way for a related reason: the next issue
  appears under a *different* code.
- **So: re-pull the mark's OWN month and re-import it as an older-month backfill**, exactly as
  steps 1–2 above describe. That is what cleared all 16 staging marks on 2026-08-29 after a fresh
  September pull had been correctly diagnosed as a guaranteed no-op and the write run withheld.
- **Reading the result — this is the part that matters.** `clearReappearedWithdrawals()` prints
  either `✅ N previously-withdrawn title(s) reappeared — clearing:` with every title named, or
  `N currently-withdrawn title(s) on record; none reappear in this import`. **Do not read the second
  as success.** It has three possible causes and only one is good news: the file genuinely lacks the
  reappearance (wait and re-pull), the fix is broken, or — the one that cost a session — you supplied
  a month whose codes *structurally cannot* match. Check which branch you are in before concluding
  anything. Always `--no-write` first.

Then continue with Step 4 using the **new** month's files.

---

## What a second operator needs (F131)

**This runbook assumes the person running it already holds credentials and portal access. That
assumption is the single-operator risk, not the steps below.** Today the catalog import is one
person, on one machine, with a service-role key that cannot be distributed — invisible at one paying
tenant, load-bearing the moment there are several. This section exists so the *knowledge* half is
recoverable even though the *access* half is not yet.

**What a second operator would need, in order:**

1. **The scripts working tree** — `catalogs/scripts`, the working tree of the private repo
   `github.com/mrcyberrick/comic-preorder-scripts`. Tracked: `import.js`, `import-staging.js`, the
   unit suite. **Not tracked, and not recoverable from any repo:** `.env`, the Playwright suite, and
   the scratch files.
2. **The `.env` variables, by name** (values are local-only and must never be committed):
   `IMPORT_SERVICE_KEY`, `IMPORT_TENANT_ID`, `SUPABASE_URL` for staging, and
   `IMPORT_SERVICE_KEY_PROD`, `IMPORT_TENANT_ID_PROD`, `SUPABASE_URL_PROD` for production, plus
   `GITHUB_TOKEN_PULL_FEED` for the weekly feed publish. `.env.example` in the scripts repo lists
   the shape. Each script hard-fails on a missing var or a URL pointing at the wrong project.
3. **Distributor portal access** — a **Lunar Distribution** retailer login and a **PRH** retailer
   login, to download the two monthly CSVs. **This is the irreplaceable one.** Every tenant's
   catalog is sourced from one shop's distributor accounts; losing that access stales every tenant
   at once, and no amount of documentation substitutes for it.
4. **Where files go** — the two CSVs land in `catalogs/` (the parent of `scripts/`), named
   `Lunar_Product_Data_MMYY.csv` and `YYYY_MM_PRH_metadata_full_active.csv`. Shipment invoices land
   in the same folder.
5. **Admin access to the app** — Steps 1, 7 and 8 (Maintenance Mode, Order Deadline) are UI actions
   requiring an admin account on the tenant.

**Still owed, and only Rick can do it (F131 interim mitigation (b)):** making the `.env` contents
and the two portal logins recoverable by someone other than the current operator. An agent cannot do
this and should not pretend to. Until it is done, items 2 and 3 above are a documented list of
things exactly one person has.

**One open question, flagged and deliberately not researched:** whether populating other retailers'
systems from one retailer account's catalog download is permitted by the distributors' terms. It has
never been checked. Do not treat its absence from this doc as clearance.

---

### Step 4 — Drop the New CSV Files

Place the new Lunar and PRH CSVs in the `catalogs` folder (the parent of
`scripts`). Filenames don't matter — you pass them as arguments.

### Step 5 — Run the Import Script

```powershell
cd C:\Users\richa\OneDrive\Documents\(Work)\BookStop\catalogs\scripts
node .\import.js "..\Lunar_Product_Data_MMYY.csv" "..\YYYY_MM_PRH_metadata_full_active.csv"
```

Optional: append shipment invoice paths after the two catalog files — **any number, any order**
(one Lunar invoice plus one delivery-detail file per PRH delivery; format is detected from the file
contents). Pass all of a week's files in the one run; a missing or repeated file skips the whole
shipment import (the catalog part still runs). With none on the command line the script asks, taking
one path per line until a blank line. Answer "n" to skip shipment import early in the month. *(Since
2026-12-13 the week's shipment is loaded in the app, and since 2026-12-26 the script's shipment
arguments are only the fallback: `docs/shipment-upload-sop.md`.)* The weekly procedure is
`docs/import-sop.md` Run C.

**Confirm the catalog month at the prompt.** This matters most when importing
a new month's files before the calendar month starts — type the correct
`YYYY-MM` if the detected value is wrong. A mislabeled month is the root of
the F80 "stale month" defect family, and as of F136 S1 the script no longer
accepts a silent guess here at all — it requires a typed month.

Flags:
- `--skip-autoreserve` — use on older-month backfills so subscribers aren't
  re-reserved into a past month (the script also skips auto-reserve on
  older-month imports automatically)

### Step 6 — Verify the Import

In **Supabase → SQL Editor**:

```sql
SELECT catalog_month, distributor, COUNT(*) AS items,
       MIN(foc_date) AS earliest_foc, MAX(on_sale_date) AS latest_on_sale
FROM catalog
WHERE catalog_month = 'YYYY-MM'
GROUP BY catalog_month, distributor
ORDER BY distributor;
```

Two rows (Lunar, PRH) with counts matching the script's output. Also confirm
no duplicate rows for cross-distributor titles (F78 watch):

```sql
SELECT title, COUNT(*) FROM catalog
WHERE catalog_month = 'YYYY-MM'
GROUP BY title, distributor, item_code HAVING COUNT(*) > 1;
```

### Step 7 — Set the Order Deadline

Admin → Settings → **Order Deadline**. Choose a date that falls before the
bulk of the new month's FOC dates while leaving customers the longest possible
reservation window. (Candidate for automation — see the 2026-07 review.)

### Step 8 — Turn Maintenance Mode OFF

Admin → toggle **Maintenance Mode OFF**. The catalog is live.

---

## Re-Run Safety

- Catalog upsert: in-place merge on `(tenant_id, item_code, distributor,
  catalog_month)` — UUIDs preserved
- Auto-reserve: detects existing reservations and skips
- New-month sequence: fires only when the import month is **greater** than the
  latest in the database — mid-month re-runs skip archive/purge entirely
- Shipment import: PRH delivery files merge on `(tenant_id, distributor, upc,
  on_sale_date)`; the Lunar code invoice deletes that on-sale date's Lunar rows
  and re-inserts them. *(Corrected 2026-10-09 — this line had the two paths the
  wrong way round. The code's own variable names are swapped, which is where the
  mix-up comes from: `distributor = 'Lunar'` is the one that deletes first.)*
  Safe to re-run for the same week **with all of that week's files**: quantities
  for one title are summed across the files in a single run, but a later run
  replaces what an earlier run stored, so a run holding only one of two
  deliveries overwrites the other's quantity

---

## Troubleshooting

**`node` is not recognized** — close and reopen PowerShell; if still broken:
`$env:PATH += ";C:\Program Files\nodejs"`

**`Cannot find module 'csv-parse'`** — run `npm install` inside the `scripts`
folder.

**Catalog month shows wrong value** — type the correct `YYYY-MM` at the
confirmation prompt.

**Notification error after import** — the catalog import still succeeded.
Re-run the script with the same files (safe upsert) and answer the
notification prompt again.

---

## Useful SQL Queries

**Months currently in the catalog:**
```sql
SELECT catalog_month, distributor, COUNT(*)
FROM catalog GROUP BY catalog_month, distributor
ORDER BY catalog_month DESC;
```

**All reservations for a month:**
```sql
SELECT up.full_name, c.distributor, c.item_code, c.title, p.quantity,
       (c.price_usd * p.quantity) AS line_total
FROM preorders p
JOIN catalog c ON c.id = p.catalog_id
JOIN user_profiles up ON up.id = p.user_id
WHERE c.catalog_month = 'YYYY-MM'
ORDER BY up.full_name, c.distributor, c.title;
```

**Units and value per distributor:**
```sql
SELECT c.distributor, SUM(p.quantity) AS total_units,
       SUM(c.price_usd * p.quantity) AS total_value
FROM preorders p JOIN catalog c ON c.id = p.catalog_id
WHERE c.catalog_month = 'YYYY-MM'
GROUP BY c.distributor;
```

**Customers with no reservations yet this month:**
```sql
SELECT up.full_name, u.email
FROM user_profiles up
JOIN auth.users u ON u.id = up.id
WHERE up.is_admin = false
  AND up.id NOT IN (
    SELECT DISTINCT p.user_id FROM preorders p
    JOIN catalog c ON c.id = p.catalog_id
    WHERE c.catalog_month = 'YYYY-MM'
  )
ORDER BY up.full_name;
```
