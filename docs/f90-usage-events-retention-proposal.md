# F90: a monthly rollup so adoption trends survive the 90-day `usage_events` purge (proposal)

**STATUS:** PROPOSED (not started) | staging=— | prod=— | findings=F90

Written 2026-12-03 (proposal session, docs only). Owner finding: `docs/technical-reference.md` § 13 F90 (Low, open).
**Nothing in this document has been run.** No SQL, no schema change, no code, no retention change, no import-script
edit, and nothing written to either database. The only database contact was read-only GET requests against
**staging** for the sizing in § 1. The SQL in § 4 is a sketch, clearly marked NOT RUN, to be re-verified against the
live schema by the build session.

---

## 0. The short version

- **Problem.** Every import deletes `usage_events` older than 90 days, and no aggregate survives. So Analytics can
  never show "visits, active customers, reserves per month, quarter over quarter". Each month that passes without a
  rollup is a month of that history lost for good.
- **Recommendation.** Keep the 90-day purge exactly as it is. Before it deletes, have the **same database function**
  (`purge_old_usage_events`) write a small monthly rollup of numbers only (counts, distinct-user counts, reserved value;
  no user ids, no metadata), plus a monthly snapshot of customer counts. Because the change lives inside the function the
  import already calls, **no import script is edited**, so the script freeze after the Friday shipment soak does not
  block the build.
- **Decisions for Rick** are in § 6, nine of them, each with a recommended default. The one with a date on it: October
  2026 is the first month with `visit` events and the last import that still sees it whole is the **Fri 2026-12-25**
  one (§ 1, "What waiting costs").

---

## 1. The problem, with numbers

`purge_old_usage_events(p_tenant_id, 90)` runs as Step 8 of every import (`import.js` and `import-staging.js`, end of
`main()`, non-fatal, a no-op under `--no-write`). It hard-deletes the tenant's `usage_events` older than 90 days.
`usage_events` is the only engagement record (`docs/technical-reference.md` § 4.8), so every metric on
`analytics.html` that is built from it is bounded by that window, and the page says so ("Retention window",
"There is no all-time view"). Deltas can only compare against the cycle just before. "Is adoption growing quarter over
quarter" cannot be answered, and the history it needs is destroyed on schedule.

**Staging, measured read-only 2026-12-04 01:41 UTC (service key, GET only, aggregates only):**

| Fact | Value |
|---|---|
| Rows in `usage_events` | 10,341 (oldest 2026-07-19, newest 2026-12-03) |
| Older than 90 days (should have been purged) | 359 (356 founding tenant, 3 test tenants), newest of them 2026-09-04. Staging's purge only runs when the staging import runs, and it has not for a while. |
| Rows with `user_id` NULL | 9,723 (94%): events of deleted test accounts. Staging's user counts are test residue. |
| Rows per month | 2026-07: 229, 08: 119, 09: 35, 10: 1,786, 11: 7,011, 12 (to the 3rd): 1,161 |
| By type | `visit` 3,552; `promo_banner_shown` 3,374; `catalog_view` 1,849; `page_view` 974; `cancel` 262; `reserve` 183; `subscribe` 39; `logout` 35; `login` 33; `unsubscribe` 31; `promo_banner_dismissed` 7; `paper_converted` 1; `invite_sent` 1 |
| Average `metadata` size | 39 bytes per row (about 0.4 MB of JSON in total) |
| Distinct (tenant, month, event type) combinations | 67, over 10 tenant-months. A rollup of these 10,341 rows is about 77 rows (67 plus one `_active` row per tenant-month). |

The October and November volumes on staging come from the test suite and the promo-banner harness (for example 2,449
`promo_banner_shown` in November), not from shop behaviour. They show shape, not demand.

**Production, from figures already recorded in the docs (not re-read this session):**

| Date | Figure | Source |
|---|---|---|
| 2026-08-11 | 1,448 rows, 0 older than 90 days (the purge is running) | `docs/sql/purge_old_usage_events.sql` STATUS line |
| 2026-09-29 | 53 `login` events against 1,669 `reserve` events (the comment does not state the window) | comment on `UsageEvents.visit()` in `app.js` |
| 2026-10-15 and 2026-10-16 | about 3,051 to 3,055 events in the 90-day window, 10 of them from deleted accounts | CLAUDE.md, Analytics speed entries |

So production holds about 3,000 events per 90 days, roughly 12,000 a year at one shop. **Storage is not the problem.**
At an estimated 200 to 300 bytes per row including its six indexes (an estimate, not a measured
`pg_total_relation_size`), a year of raw events is a few megabytes. The real costs of keeping raw rows longer are the
privacy statement (§ 3) and the Analytics page, which downloads every row in its window to the browser and takes
about 7.7 s for 21,000 events on staging.

**What waiting costs.** A month's figures are exact only while every row of that month is still on hand, and rows leave
90 days after they were written. A closed month is therefore whole for about 60 days after it closes. October 2026
starts on Oct 1; 90 days later is Dec 30. If imports run on Fridays, the **Fri 2026-12-25** import is the last that sees
October whole (its cutoff is about Sep 27) and the Fri 2027-01-01 import already clips it (cutoff about Oct 4). `visit`
events only exist from 2026-09-30, so October is the first month with a complete visits figure. November is whole until
about Fri 2027-01-29. The deadline is soft (the finding is Low and a clipped month can still be stored, flagged
partial), but it is real.

---

## 2. Which trend questions the shop needs

Taken from `analytics.html`'s own definitions and the F90 entry. Three kinds of fact, and only the middle kind needs a
rollup.

**Already exact and unaffected by the purge (no work needed):**

| Question | Where it lives |
|---|---|
| New customers per month | `user_profiles.created_at` (the New Customers tile already says it is not window-bounded) |
| Paper customers converted to the app, ever | `user_profiles.converted_from_paper_at` (the Paper to App card, F89) |
| Sign-ups by entry point | `user_profiles.signup_source` |

**Only `usage_events` has it (the rollup's job), per tenant per month:**

| Question | Rollup column or row |
|---|---|
| Active customers per month (MAU) | `users` on the `_active` row, minus `staff_users` |
| Visits per month | `events` on the `visit` row (exists since 2026-09-30) |
| Reserves and cancels per month, and net | `events` on the `reserve` and `cancel` rows |
| Reserved value per month | `value_usd` on the `reserve` row |
| Subscribes and unsubscribes per month | `events` on those rows |
| Catalog views and page views per month | `events` on `catalog_view` and `page_view` |
| Banner shown and closed per month | `events` on the two `promo_banner_*` rows |
| Top Picks link opens per month | `events` on `pick_opened` (the email-link source stays in `metadata`, which the rollup does not keep) |
| Conversions and invites per month | `events` on `paper_converted`, `paper_claimed`, `invite_sent` |
| Staff versus customer split of all of the above | `staff_events`, `staff_users` (the Analytics "hide admin" default) |

**Cannot be reconstructed later, so it must be snapshotted (a second small table):** customers by state (active,
pending, paused), paper customers still on paper, and subscriptions, per month. Today these are only current counts.

**Not answerable from an aggregate, and not proposed here:** any per-customer history (last seen, win-back, cohorts
across more than two months), actions per visit and visits per week (they depend on clustering one customer's events
into sessions), and publisher or title demand beyond 90 days (a per-publisher dimension is possible, see D4, but it
multiplies the row count by about 70 and is not asked for). The existing 90-day metrics stay exactly as they are.

---

## 3. What exists today (facts the options rest on)

- **Table** (`technical-reference.md` § 4.8): `id`, `event_type` (free text, no CHECK), `user_id` (FK to `auth.users`,
  ON DELETE SET NULL), `catalog_id` (SET NULL), `metadata` jsonb, `created_at`, `tenant_id` (CASCADE). Six indexes,
  including `created_at DESC` and `tenant_id`. Reserve events carry `price_usd`, `publisher`, `catalog_month` in
  `metadata`; `catalog_view` carries the customer's **search text**.
- **RLS:** customers insert their own rows; admins SELECT their tenant's (`tenant_id = current_tenant_id() AND
  current_user_is_admin()`); no UPDATE or DELETE policy. The only delete path is the purge function.
- **Purge function** (`docs/sql/purge_old_usage_events.sql`, `technical-reference.md` § 6.5): SQL language, SECURITY
  DEFINER, `search_path = public`, EXECUTE for `service_role` only, returns the deleted count. The call site passes one
  tenant id from the scripts `.env` (`IMPORT_TENANT_ID` / `_PROD`) and `90`.
- **It purges one tenant.** The import runs for the founding tenant, so a second shop's events (production's
  `comicstore` holds at least the four its F72 test account left, § 13 F179) are never purged today. Read from the code;
  not checked against production rows.
- **Readers of `usage_events`:** `analytics.html` (everything above, a fixed 90-day window, fetched client-side in
  parallel pages) and `admin.html` (the Accounts tab's "last seen", newest event per customer). Nothing else: the
  Edge Functions `claim-paper-customer`, `convert-paper-customer` and `invite-customer` only insert, and no SQL
  function under `docs/sql/` reads the table (searched, not exhaustively proven).
- **Privacy statement** (`privacy.html` line 35): "simple records of actions such as visiting, reserving or cancelling
  ... These are deleted after 90 days." Any option that keeps per-customer events longer contradicts the published page.
  A rollup of anonymous totals does not, but the page should say such totals are kept (D8).
- **No tenant time zone.** `tenants` has no time-zone column (§ 4.1). The only shop is in New Jersey and the project's
  date rules are local-time rules, so month buckets need a fixed zone (D3).
- **Where the import is going.** `docs/self-service-shipment-upload.md` D4 keeps the purge on the weekly CLI run for
  now. Putting the rollup inside the purge function means it moves with the purge if that ever changes.

---

## 4. Options

### Option A: a monthly rollup written before the purge (recommended)

**What is stored.** Two small tables, numbers only. No `user_id`, no `metadata`, no search text.

```sql
-- NOT RUN. A sketch for the build session. Re-verify every table, column, helper and policy name against the live
-- schema and technical-reference.md first (/sql-check). Do not paste this into a SQL Editor as it stands.

-- 1. Event rollup: one row per tenant, calendar month and event type, plus an '_active' row per tenant-month.
CREATE TABLE public.usage_events_monthly (
  tenant_id    uuid          NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  month        date          NOT NULL,   -- first day of the calendar month in the roll-up time zone (D3)
  event_type   text          NOT NULL,   -- an event type, or '_active' = any event except the two banner types
  events       integer       NOT NULL,   -- rows in the month
  users        integer       NOT NULL,   -- distinct non-null user_id
  staff_events integer       NOT NULL,   -- of events, those by an is_admin profile
  staff_users  integer       NOT NULL,   -- of users, the is_admin ones (customers = users - staff_users)
  value_usd    numeric(12,2),            -- 'reserve' rows only: sum of metadata.price_usd
  complete     boolean       NOT NULL,   -- false for a backfilled month the purge had already clipped
  covered_from timestamptz   NOT NULL,   -- oldest event the figures include
  computed_at  timestamptz   NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, month, event_type)
);
ALTER TABLE public.usage_events_monthly ENABLE ROW LEVEL SECURITY;
CREATE POLICY "admins read tenant usage_events_monthly" ON public.usage_events_monthly
  FOR SELECT TO authenticated
  USING (tenant_id = current_tenant_id() AND current_user_is_admin());
REVOKE ALL ON public.usage_events_monthly FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.usage_events_monthly TO authenticated;      -- the policy above still decides which rows
GRANT ALL    ON public.usage_events_monthly TO service_role;
-- No INSERT, UPDATE or DELETE policy and no such grant to authenticated: only the SECURITY DEFINER functions write.

-- 2. Gauges that cannot be rebuilt later (D5). Same RLS pattern as above, not repeated here.
CREATE TABLE public.tenant_snapshots_monthly (
  tenant_id       uuid    NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  month           date    NOT NULL,      -- the month that just closed
  taken_on        date    NOT NULL,      -- the day the snapshot ran (the first run after the month closed, not month end)
  customers       integer NOT NULL,      -- active, non-admin, non-paper profiles
  paper_customers integer NOT NULL,
  pending         integer NOT NULL,
  paused          integer NOT NULL,
  subscriptions   integer NOT NULL,
  PRIMARY KEY (tenant_id, month)
);

-- 3. The rollup. Takes the same two arguments the purge takes. Rolls up CLOSED months that begin on or after the
--    purge cutoff, so no row of such a month can have been deleted yet; replaces the row each run (idempotent).
CREATE OR REPLACE FUNCTION public.rollup_usage_events(p_tenant_id uuid, p_retention_days integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tz      constant text := 'America/New_York';                         -- D3
  v_cutoff  timestamptz   := now() - make_interval(days => p_retention_days);
  v_first   timestamptz;     -- start of the first month that begins on or after v_cutoff
  v_open    timestamptz;     -- start of the current month: the current month is open, never rolled up
  v_rows    integer;
BEGIN
  v_open  := date_trunc('month', now() AT TIME ZONE v_tz) AT TIME ZONE v_tz;
  v_first := date_trunc('month', v_cutoff AT TIME ZONE v_tz) AT TIME ZONE v_tz;
  IF v_first < v_cutoff THEN
    v_first := (date_trunc('month', v_cutoff AT TIME ZONE v_tz) + interval '1 month') AT TIME ZONE v_tz;
  END IF;

  INSERT INTO public.usage_events_monthly AS m
    (tenant_id, month, event_type, events, users, staff_events, staff_users, value_usd, complete, covered_from)
  SELECT e.tenant_id,
         date_trunc('month', e.created_at AT TIME ZONE v_tz)::date,
         e.event_type,
         count(*),
         count(DISTINCT e.user_id),
         count(*) FILTER (WHERE p.is_admin),
         count(DISTINCT e.user_id) FILTER (WHERE p.is_admin),
         sum(CASE WHEN e.event_type = 'reserve' AND e.metadata->>'price_usd' ~ '^[0-9]+(\.[0-9]+)?$'
                  THEN (e.metadata->>'price_usd')::numeric END),
         true,
         min(e.created_at)
  FROM public.usage_events e
  LEFT JOIN public.user_profiles p ON p.id = e.user_id
  WHERE e.tenant_id = p_tenant_id AND e.created_at >= v_first AND e.created_at < v_open
  GROUP BY 1, 2, 3
  ON CONFLICT (tenant_id, month, event_type) DO UPDATE
    SET events = EXCLUDED.events, users = EXCLUDED.users, staff_events = EXCLUDED.staff_events,
        staff_users = EXCLUDED.staff_users, value_usd = EXCLUDED.value_usd,
        covered_from = EXCLUDED.covered_from, computed_at = now()
    WHERE m.complete;                      -- never overwrite a row the backfill marked incomplete

  GET DIAGNOSTICS v_rows = ROW_COUNT;
  -- the '_active' rows (same statement with event_type = '_active', the two promo_banner_* types excluded) and the
  -- tenant_snapshots_monthly insert (ON CONFLICT DO NOTHING: first run after a month closes wins) follow here.
  RETURN v_rows;                         -- rows written by the first statement; informational only
END $$;
REVOKE ALL ON FUNCTION public.rollup_usage_events(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rollup_usage_events(uuid, integer) TO service_role;

-- 4. The purge keeps its name, its two arguments and its integer result, and rolls up first. If the rollup raises,
--    the whole call fails and NOTHING is deleted (D7). The two statements share one transaction.
CREATE OR REPLACE FUNCTION public.purge_old_usage_events(p_tenant_id uuid, p_retention_days integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_deleted integer;
BEGIN
  PERFORM public.rollup_usage_events(p_tenant_id, p_retention_days);
  WITH deleted AS (
    DELETE FROM public.usage_events
    WHERE tenant_id = p_tenant_id AND created_at < now() - make_interval(days => p_retention_days)
    RETURNING 1
  )
  SELECT count(*)::integer INTO v_deleted FROM deleted;
  RETURN v_deleted;
END $$;
-- The REVOKE and GRANT lines from docs/sql/purge_old_usage_events.sql are repeated in the real file and then proven by
-- behaviour (an anon call must be refused).
```

**When a month is captured (the completeness rule).** Deletion removes a prefix in time, so the rows on hand are always a
suffix. A closed month whose start is on or after the purge cutoff is entirely on hand. A month closes about 30 days
after it starts and its first row leaves 90 days after it starts, so there are about 60 days, and with weekly imports
about eight runs, in which the function recomputes it exactly. The last run before the month's start crosses the cutoff
writes the final value. After that the function leaves the row alone (the month no longer qualifies), so a later partial
recomputation cannot overwrite it. If no import runs for those 60 days the month is missing from the table, which shows
as a gap, not as a wrong number.

**Where it runs.**

| Variant | What changes | Verdict |
|---|---|---|
| **A1. Inside `purge_old_usage_events`** (shown above) | One SQL file, Rick-run, staging then production. **No import-script edit**, so the freeze after the Friday shipment soak (V10, Fridays 2026-12-04 and 12-11) is not a technical blocker. Atomic with the delete. Inherits `--no-write`. Moves with the purge if the purge ever leaves the CLI. | **Recommended** |
| A2. A new RPC the import script calls before Step 8 | Edits `import.js` and `import-staging.js` in the same session (the two-copies rule), so it waits for the freeze to lift; a script that forgets to check the result can still purge. | Worse on every count |
| A3. A monthly `pg_cron` job calling `rollup_usage_events` for every tenant | SQL only, independent of imports, covers shops whose purge never runs. `pg_cron` is on production (the Tuesday arrivals job runs there); availability on staging is not known. `pg_net` is not needed (SQL calls only). | A later addition, when a second real shop exists. Complements A1; it does not replace it. |

**Backfill (once per environment, Rick-run, right after the SQL).** Calling the new purge (or the rollup directly) fills
every closed month still on hand and beginning after the cutoff. One extra statement inserts the **straddling month**
(the month the 90-day line is inside today) with `complete = false` and `covered_from` set to the oldest event on hand,
so Analytics can label it "partial, from <date>". Anything older is already gone and cannot be recovered; the trend
starts at the oldest whole month on hand, which is why § 1 puts a date on it.

**RLS and tenant scoping.** Both tables carry `tenant_id` (FK to `tenants`, CASCADE like `usage_events`), RLS on, one
SELECT policy for admins of that tenant, no write policy, no write grant to `authenticated`. Only the two SECURITY
DEFINER functions write, and both are EXECUTE-able by `service_role` only (the F150 resolution means `anon` holds no
table privilege in `public` by default, but the file still revokes explicitly and the gate proves it by an anon call).
Every function takes `p_tenant_id` and filters on it, matching the other retention functions.

**Privacy.** Aggregates only: no `user_id`, no `metadata`, no search text, no title. The smallest figure a row can hold
is a count of 1 with no identity attached. The staff split uses the current `is_admin` flag at roll-up time. Events whose
`user_id` is NULL (deleted accounts) count in `events` but not in `users`, and are not staff. The published privacy page
should gain one sentence saying anonymous monthly totals are kept (D8).

**Storage.** About 14 rows per tenant per month (13 event types plus `_active`), so about 170 rows per tenant-year, plus
12 snapshot rows. At an estimated 100 to 150 bytes a row plus the primary-key index, that is roughly 30 to 40 KB per
tenant-year, tens of megabytes a year for a thousand tenants. Raw `usage_events` stays capped at 90 days as today.

**What `analytics.html` needs to read it** (a separate, later session; nothing changes in the existing metrics):

1. One more read in the existing `Promise.all` (not in series): `usage_events_monthly` and `tenant_snapshots_monthly`
   for the tenant, ordered by month. Use the file's `countRows` / `fetchRanged` anyway (the F82 pagination class), even
   though 170 rows a year is far below the 1,000-row cap.
2. A "Monthly trends" panel (Executive or Customer Intelligence tab): small charts for active customers, visits,
   reserves and cancels, reserved value, and customers by state, 12 months wide. Closed months come from the table,
   the current month from the live 90-day events, so there is no gap.
3. The existing admin-activity toggle drives the staff split: customers = total minus staff.
4. Months with `complete = false` are drawn and labelled partial.
5. The "Retention window" and "Publisher Demand" definitions, which say there is no all-time view, get one sentence each.
6. Layout: the panel's space is reserved at first paint the way the page already does (`.an-loading`, laid out but
   unpainted), because this page's history is layout-shift fixes (F141, Pattern C).

**Risks.**

- It rewrites a destructive function. Mitigation: same name, arguments and result; gate V3 compares what it deletes with
  what the old body deletes on seeded rows; the old body is the text of `docs/sql/purge_old_usage_events.sql`, kept as
  the rollback.
- A rollup failure blocks the purge, so raw rows pile up past 90 days until it is fixed. Accepted (D7): the import prints
  "Usage events purge failed" and there are about 60 days of slack, so a one-week delay costs nothing, while a purge that
  deletes first would lose the month silently.
- Calendar-month buckets do not match import cycles (cycles start when the new catalog is first imported, usually near
  the 25th). The trend is by calendar month, not by cycle, and the cycle tiles keep reading live events.
- A month's `users` figure counts people, so it cannot be added across months; the panel must not sum it.
- The rollup runs only when an import runs, and only for the import's tenant (§ 3). A second shop is not covered until A3.

### Option B: keep raw events longer for some types

Change the purge to a per-type retention (for example `visit`, `reserve`, `cancel`, `subscribe`, `unsubscribe` for 13
months, everything else 90 days).

- **Cost.** No new table, but a rewritten purge body with a per-type rule, and Analytics still needs an aggregating
  read: downloading 13 months of rows client-side is the slow path the page was just fixed away from (about 14,000 rows
  at today's production volume, several seconds). So B needs most of A's reading side anyway.
- **Risk.** It keeps per-customer behaviour (`user_id` plus the reserved title and price) for 13 months, which
  contradicts `privacy.html` line 35 as published, so the page, the terms and the "deleted after 90 days" promise all
  change first. `catalog_view` (customer search text) would have to stay out. It also keeps user ids, which makes each
  later privacy question harder.
- **Storage.** Small (a few MB a year), as for raw events generally.
- **Verdict.** More exposure than A for the same answer. Not recommended.

### Option C: leave as is

- **Cost.** Nothing now. The profile-based figures in § 2 stay exact, and Rick can read the current 90 days.
- **Risk.** The loss compounds: October's visits and reserves become unrecoverable after about 2026-12-30, November's
  after about 2027-01-29, and so on, one month at a time. When the question "is adoption growing" arrives (for example
  at the Phase 6 decision, `docs/pre-phase-6-gate-closure.md` § 3 D1), there is no answer, and the decision has to be
  made without the data. A hand-kept monthly export would be the only mitigation and it depends
  on someone remembering.
- **Verdict.** Defensible for a Low finding and one shop; chosen only if Rick does not want the trend at all.

### Comparison

| | A rollup (A1) | B longer raw retention | C leave |
|---|---|---|---|
| New schema | 2 small tables, 2 functions | none, new purge rule | none |
| Import scripts edited | no | no | no |
| Per-customer data kept longer | no | yes (13 months) | no |
| Privacy page | add one sentence | rewrite the promise | unchanged |
| Analytics work | a new panel (separate session) | an aggregating read plus a panel | none |
| Answers "quarter over quarter" | yes, from the oldest whole month on hand | yes | no |
| History already lost | stays lost | stays lost | keeps being lost |

---

## 5. Recommendation

**Option A, variant A1.** The purge keeps its name and meaning; it first writes a monthly rollup of anonymous numbers and
a monthly customer-count snapshot, and refuses to delete if that write fails. One SQL file, run by Rick on staging then
production, no import script and no app code in the first two sessions. Build the Analytics trend panel as a separate
session once the data is on production. Aim to have it live before the Fri 2027-01-01 import so October is kept whole.

---

## 6. Decisions for Rick (each with a recommended default)

| # | Decision | Recommended default |
|---|---|---|
| D1 | Approach: A rollup, B longer raw retention for some types, or C leave as is | **A** |
| D2 | Where the rollup runs: inside `purge_old_usage_events` (A1), a script step (A2), or a monthly `pg_cron` job (A3) | **A1**; add A3 when a second real shop exists |
| D3 | How a month is bucketed: calendar month in `America/New_York`, in UTC, or by catalog cycle | **Calendar month, America/New_York** (the cycle start dates of older cycles are purged with the catalog, so they cannot be rebuilt; the tenants table has no time zone, so a second shop in another zone needs a column later) |
| D4 | What a row holds: counts, distinct users, staff split, reserved value, nothing per title or publisher; or add a publisher dimension | **No per-title or per-publisher dimension** (about 70 times the rows, not asked for) |
| D5 | Also snapshot customer counts (customers, paper, pending, paused, subscriptions) monthly in a second table | **Yes**: they cannot be rebuilt, and it is five numbers a month |
| D6 | Store the month the 90-day line is inside today as a partial row, flagged `complete = false` | **Yes**, labelled partial in Analytics |
| D7 | If the rollup fails, the purge deletes nothing and reports the error | **Yes** (history over a one-week delay in deletion) |
| D8 | Add one sentence to `privacy.html` that anonymous monthly totals are kept after the 90-day deletion | **Yes**, shipped with the Analytics panel (a client change, so a `/promote-prod` of its own) |
| D9 | Timing: build after the Fri 2026-12-11 shipment soak is green (V10); aim for production before the Fri 2027-01-01 import; accept October as partial if it slips | **Yes** (A1 touches no script, so the soak is not a technical blocker, but Run B on 12-04 and 12-11 is Rick's attention) |

---

## 7. Steps for the later build (staging first, Rick runs the SQL)

Three sessions, in order, never combined. Staging work has no date gate; production steps wait for Rick.

**Session 1: data layer on staging (SQL, no client).**

1. Read-only pre-checks (Rick-run SQL, or the service key read-only): `pg_get_functiondef('purge_old_usage_events')` on
   both projects (expect the SQL-language body above); `current_tenant_id()`, `current_user_is_admin()`,
   `user_profiles.is_admin`, `.status`, `subscriptions` shape; no existing object named `usage_events_monthly`,
   `tenant_snapshots_monthly` or `rollup_usage_events`; `pg_cron` available or not on staging. **On production, one
   Rick-run read** of `count(*)`, `min(created_at)`, and rows per month and type, so the production numbers in § 1 become
   measured instead of quoted.
2. Write `docs/sql/2026-12-XX-f90-usage-events-monthly.sql` with the F105 line first
   (`-- STATUS: staging=PENDING | prod=PENDING`), the sketch above made real, a verdict query whose output differs
   between applied and not applied, and the rollback (the old function body). Rick applies it to staging.
3. Harness (local-only, in the scripts `playwright/` folder, throwaway tenant, teardown re-read to 0), each gate seen
   red on a deliberately broken copy before it counts:
   - **V1 parity.** For every (tenant, month, type) the rollup row equals an independent recount of the raw rows through
     the REST API: events, distinct users, staff split, reserved value.
   - **V2 idempotence.** A second call changes nothing but `computed_at`.
   - **V3 purge parity.** Seed fixture events 100, 95, 70, 40 and 10 days old (the service key can set `created_at`).
     The new function deletes exactly the rows the old body deletes and returns the same integer.
   - **V4 completeness.** A month already clipped is not overwritten; the straddling month produces no `complete = true`
     row from the function and the backfill row is flagged; the open month is never rolled up.
   - **V5 fail closed.** With the rollup forced to raise (a fixture event type that violates a temporary constraint on
     staging), the purge deletes nothing and raises; the constraint is removed afterwards.
   - **V6 RLS.** Anon refused on both tables and both functions; a customer reads 0 rows; an admin of tenant A reads only
     A's rows; no INSERT, UPDATE or DELETE succeeds through PostgREST for any role but `service_role`.
   - **V7 no personal data.** The tables have no `user_id` or `metadata` column and sample rows hold only numbers.
4. Backfill on staging; compare against a raw recount (V1 again). Call the new purge once through the staging import
   (Rick's run) or directly, and read the result.

**Session 2: Analytics panel on staging (client).** The panel, the definition sentences, a harness that renders it against
seeded rollup rows (partial month, current month from live events, staff toggle), the existing Analytics harnesses and
the full Playwright suite on the deployed bytes, and a layout-shift check (the page's history says to). `privacy.html`
gets its sentence in the same promotion (D8).

**Session 3: production.** Rick runs the SQL on **production first**, before any client code (the usual order), and the
backfill. Read-only comparison of the rollup against a raw recount through the service key. Rick's next two real weekly
imports are the soak: the "Purged N usage_events row(s)" line still prints, the rollup row count grows as predicted, no
import warning. Then `/promote-prod` for the panel (`app.js` untouched, so no `merge=ours` risk). Docs: § 4.8 and a new
table section in `technical-reference.md`, § 6.5 gets the new body, F90's status line, and `docs/import-sop.md` Step 8's
one-line description.

**Finding-ID disposition for the build:** it closes F90, so it consumes no new ID.

---

## 8. Not in scope

- Changing the 90-day retention, or purging other tenants (observed, not filed: the CLI purges only its own tenant).
- Editing the import scripts (frozen until after the shipment soak; A1 does not need to).
- Per-customer history, session clustering, publisher or title trends (D4).
- Backfilling anything older than what is on hand; it is gone.
- Replacing the existing 90-day metrics, or a cycle-aligned rollup (D3).
- A tenant time-zone column.

---

## 9. Not verified

- **Production sizes.** Every production figure in § 1 is quoted from the docs with its date. No production row was read.
  Session 1 step 1 reads them.
- **Staging's last purge date.** Inferred from 359 rows older than 90 days. The import that last ran Step 8 on staging was
  not looked up.
- **Per-row storage** (200 to 300 bytes) is an estimate, not a measurement.
- **The SQL sketch** was not run or parsed. Time-zone arithmetic, the `ON CONFLICT ... WHERE`, the regex guard on
  `price_usd`, and the `_active` and snapshot statements (described, not written out) all need running on staging. That
  `CREATE OR REPLACE` from SQL language to PL/pgSQL keeps the existing grants is expected, not tested.
- **Column and status names** used by the snapshot (`user_profiles.status` values, `is_admin`, `is_paper`,
  `subscriptions`) are from the docs and CLAUDE.md, not re-read from the live schema.
- **The 60-day capture window** assumes weekly imports that reach Step 8 and Friday run dates; the dates in § 1 are
  computed from the 90-day rule and are accurate to about a day.
- **`pg_cron` on staging**, and whether A3 would be allowed to call the function.
- **Whether `catalog_view` `search` text or any other `metadata` field is personal data** in the legal sense; the proposal
  sidesteps it by keeping no metadata at all.
- **Whether the privacy sentence in D8 is enough**; no lawyer has read the privacy page (an open note elsewhere).
- **Analytics load time and layout shift** with the new panel (Session 2).
- **That the existing Analytics metrics are untouched** is by design, not yet by test.

---

## 10. Execution log

None yet. This document is a proposal; nothing has been decided or run.
