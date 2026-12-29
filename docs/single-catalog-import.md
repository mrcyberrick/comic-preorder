# Declared distributors and the single-catalog import (F169, F157's remaining half, S3)

**STATUS:** PLANNED 2026-12-26, NOT STARTED · design only: no code, no SQL run, no deploy · refines `docs/f157-distributor-scoping.md` § 4.4 and § 8 (option C) and `docs/weekly-catalog-step.md` S3 · findings=F169 (owns the missing work), F157 (the scoped delete, now proposed to be retired, D2) · decisions D1 to D7 (§ 5): **D1 answered 2026-12-26 (hard stop)**, the others at their recommended defaults until Rick says otherwise

**Audience:** Rick, and the CLI session that builds it if he says go.

**Asked (Rick, 2026-12-26):** a simplified workflow flexible enough to load a single catalog; a Settings control where the store owner says which distributors the store works with, "so they have control as they grow"; and the rule: **"Default behaviour is to load two catalogs, but if only one is presented it checks the settings for validation and warns if it is not set up as expected."**

---

## 0. The rule, in one paragraph

The default run is the one that has run in production for months: **two catalog files, Lunar and PRH.** The files presented decide the run. **Only when exactly one catalog file is presented** does the script read the store's declared distributors and compare. A match proceeds; a mismatch stops with a plain message saying what it saw and what the store is set up for. A two-file run does not need the setting, so the path that works today is untouched. The setting is the **declaration**; the files are the **claim**; a single file is never accepted on its own say-so.

## 1. Why this shape

- **The F157 guard stays meaningful.** Today a catalog file that yields no records aborts the run, because a wrong or empty file looks the same as "that distributor has nothing" (F157, scripts `9d9aa40`). If a missing file were simply read as "single catalog", that guard would be gone. Checking the claim against a declaration keeps it.
- **It is `docs/f157-distributor-scoping.md` § 8 option C**, which that doc already called the right shape for Phase 6 (a tenant importing without an operator at the keyboard, F131), with the check on the single-file path only.
- **Blast radius is small.** The only new code path is "exactly one catalog presented". The two-file run, which is every real run today, does not read the setting.
- **The date step already works with one catalog.** `check-dates.js` treats an absent source as "no signal" and classifies each file by its header (`classifyFile`: PRH is `MainIdentifier` + `OnSaleDate`, Lunar is `Code` + `In-Store` or `InStoreDate`). The import is the only script that cannot load one.

**What this does not do:** it controls what the store *loads and shows*, not where catalogs come from. The operator still downloads and runs them (F131). A catalog upload in the browser is a separate, larger piece.

---

## 2. The decision table

| Files presented | Store declares | The script |
|---|---|---|
| Lunar + PRH | (not read) | **Today's run, unchanged.** Optionally a warn-only read (D3) |
| One catalog, X | both (the default) | **Stops before any write:** "Only X was given; this store is set up for Lunar and PRH. Add the other file, or, if the store no longer uses it, change the setting." **A hard stop, with no typed-`yes` override** (D1) |
| One catalog, X | only X | **Proceeds, X only.** Prints "Y not loaded: not enabled for this store" |
| One catalog, X | only Y | **Stops:** the file is for a distributor this store has not enabled |
| One catalog, X | cannot be read (error, column missing) | **Stops (fails closed).** Never guess |
| Any declared file with zero records | any | **Aborts, no override** (F157, unchanged) |
| A file that is not a Lunar catalog, a PRH catalog or a shipment | any | **Refused**, naming the file. The Lunar All Products export (`In-Store` header) is refused with its own message: it is a different schema and cannot be imported |

---

## 3. Design

### 3.1 Classify every argument by content, not position
Today `import.js <lunar> <prh> [shipment files...]` identifies a file by where it stands. With one catalog plus the fallback shipment files, position is ambiguous (is the second argument PRH or a shipment?). So the script classifies each argument by its content: PRH catalog, Lunar catalog, shipment (the existing first-line detection), or refuse. **`classifyFile` moves into `import.js`** as the single copy, as `isPlaceholderDate` did in F188 S2, and `check-dates.js` imports it. Side effects: argument order stops mattering, and the mis-ordered-files typo class disappears.

### 3.2 The month
`inferCatalogMonth()` reads the month from a file name, Lunar `MMYY` or PRH `YYYY_MM`, and looks only at the base name. With one file the month comes from it; with two, today's mismatch guard compares them. Nothing else about month handling changes.

### 3.3 The setting
- `tenants.distributors text[] NOT NULL DEFAULT '{Lunar,PRH}'`, with a CHECK that the list is non-empty and contained in `{'Lunar','PRH'}` (the same two values `order_submissions_distributor_check` allows; a third distributor is out of scope, D6).
- Written only through an admin RPC, `admin_set_distributors(p_distributors text[])`, built like `admin_set_store_contact` (`docs/sql/2026-11-10-store-contact.sql`): the tenant is derived inside, admin only, `REVOKE` from `PUBLIC` and `anon`, grants re-stated (F124). Its SQL file carries a STATUS line, so `/promote-prod` step 0 blocks until production has it (F105).
- Read by the scripts with the service role for the `.env` tenant. **Not** added to the client's tenant select until a surface needs it: widening that select on a column that is missing can break every page (the Store contact S3 lesson).
- Existing stores default to both, so nothing changes. Not tier-gated (D4).

### 3.4 What a one-catalog run has to change in the script
Distributor-blind already, so fine: archive, purge of stale unreserved rows (by month), dedupe, clearing the order deadline, clearing withdrawal marks, the usage purge, Step 9. To change:

| Step | Change |
|---|---|
| F157 zero-record guard | Applies to each **presented** file. An enabled distributor with no file is the table's STOP, not a silent skip |
| `normalized_catalog.json` | Written beside whichever catalog file exists (today beside the Lunar one, `import.js:2234`) |
| Lunar item-code month check | Runs only when a Lunar catalog is present |
| Month-mismatch guard | Runs only with two files |
| `delete_dropped_catalog_items` (`import.js:1030`) | **Retire the call** (D2): the doc measured that it matches zero rows in real use, and retiring it needs no migration |
| Auto-reserve | Matches subscriptions to the month's catalog rows. For an absent distributor there are no rows; **verify at build** that those subscribers are not reported as "carried forward" or dropped |

One consequence to keep in view: on a **new month**, the one-shot steps (archive, purge, deadline clear, auto-reserve) run once, with half a catalog. That is one reason D1 is a hard stop; Rick decided it is a hard stop on every run, so there is no override to type.

### 3.5 Other scripts and surfaces
- **Date step:** already single-catalog capable. Proposal P2 (a warning when `..\` holds a PRH file for a month newer than any in the folder) from `docs/import-simplification-2026-12.md` still applies.
- **Shipment:** unaffected; both the upload and the script fallback take files per distributor. A later slice can make the upload refuse a file for an undeclared distributor.
- **Later slices:** the Settings panel (with a status line per distributor: last loaded month and title count, a warning when an enabled distributor lacks the current month, and a count of open reservations before one is turned off); the Order Builder's two hardcoded buttons (`btn-export-lunar`, `btn-export-prh`).
- **Turning one off never deletes.** It stops loading that distributor and hides its ordering buttons. Open reservations and orders keep working until the books ship.

---

## 4. Slices and gates

Staging first, then production; scripts repo plus one SQL file; no web page until slice C.

| Slice | What | Gate (each expected value would look different on failure) |
|---|---|---|
| **A** (SQL, inert) | The column and `admin_set_distributors`, both environments, read by nothing | Verdict names the default on every tenant; a non-admin call is refused; `'Diamond'` and an empty list are refused by the CHECK; anon is refused (42501) |
| **B** (scripts, with S3) | § 3.1 to 3.4 in `import.js` and `import-staging.js`; the matrix as unit tests; the RPC call retired | **B1** every row of § 2 as a unit test, each seen red against a copy with its rule removed; the two scripts stay in parity (the existing test). **B2** a two-file `--no-write` run on the staging founding tenant prints what the old script printed. **B3** one file with the setting at both stops before any write (read-back: no change). **B4** `demoshop` set to Lunar only: one Lunar file loads and no PRH rows appear for it; the founding tenant is untouched; restore and read back |
| **C** (Settings panel) | The panel and status lines, after B has run on production once | Panel writes through the RPC; read-back; harness at 1350 / 390 px |
| **D** (surfaces) | Order Builder buttons, upload refusal | Harness; a store with one distributor sees one button |

**Tenant selection is a limit of B4:** the scripts bind a tenant through `.env` (`IMPORT_TENANT_ID[_PROD]`, `import.js:100`), so a staging test for `demoshop` means pointing a scratch `.env` at it. Running the production script for a second tenant is the same mechanism and is Phase 6 / F131 territory, **not solved here**.

**Relationship to S3 (`weekly.js`):** slice B belongs inside S3's import changes or immediately before them; `weekly.js` calls the same functions, so building it first would mean doing the import changes twice.

---

## 5. Decisions (recommended default first)

| # | Question | Default |
|---|---|---|
| D1 | One file presented while the store declares both: hard stop, or stop with a typed `yes`? | **ANSWERED 2026-12-26 (Rick): a hard stop**, on new-month and same-month runs alike, with no override. The way past it is to add the missing file or to change the store's setting, both of which leave a record. *(The recommendation had been a hard stop on a new month and a typed `yes` on a same-month refresh.)* |
| D2 | `delete_dropped_catalog_items`: retire the call or scope it? | **Retire** (`f157-distributor-scoping.md` § 8 B). Scoping it needs a migration and unblocks nothing |
| D3 | A two-file run for a store that declares one distributor | **Warn only**, with the read failing silent (it must never block the default path) |
| D4 | Tier-gate the setting? | **No** |
| D5 | When to build | **Design now; build A and B with S3.** There is no single-distributor tenant yet (Phase 6 not ready, Shape D stands), so nothing is lost by waiting, and S3 is the cheapest moment to add it |
| D6 | A third distributor | **Out of scope.** It needs a new normalizer, a new shipment format, the `order_submissions_distributor_check` change and changes in the Order Builder, the date step and the upload |
| D7 | Running the script for a tenant other than the `.env` one | **Not solved here** (§ 4) |

---

## 6. Not verified

- **No code ran.** The classification and the matrix are design; `classifyFile`'s header rules were read in `check-dates.js:587-595`, not run against a Lunar monthly file in this session.
- **Auto-reserve for an absent distributor** (§ 3.4): to verify at build.
- **Surfaces beyond the Order Builder buttons** that assume two distributors (This Week, Analytics, the newsletter feed, the catalog filters): not audited.
- **Whether the owner should be able to turn a distributor off while it has open reservations**, and what the panel says then: product wording, for slice C.
