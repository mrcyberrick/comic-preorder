# Why the Top Picks rail can be empty on staging

**STATUS:** NOTE, cause inferred from code, not confirmed against staging data · written 2026-12-07 (agent batch 2, TOP-PICKS-EMPTY) · no code, data or setting changed · findings: none (no ID consumed; reopen as a finding only if the confirmation below disagrees)

## What was seen

A fresh staging customer saw no Top Picks rail on the catalog page. The rail is built only from what
`get_top_picks(p_user_id, p_limit)` returns, and the page hides the rail when the result is empty, so an
empty rail means the function returned no rows. No error was reported.

## How the function picks (read from the code, 2026-12-07)

1. **Month:** it works on one month only, the newest `catalog_month` the tenant has.
2. **Eligible rows:** rows in that month whose FOC date has not passed.
3. **Tier `hist`:** an eligible row qualifies when its series is in the customer's own order or
   subscription history, or in that month's popular list.
4. **Tier `new1`:** eligible #1 issues of periodicals that `hist` did not already cover.
5. Nothing else is offered. When both tiers are empty, the result is empty.

## Inferred cause

Staging's newest month is October. Nearly all of October's rows are past FOC by now, leaving only a few dozen
eligible rows (about 46 at the last count), which are most likely trades and collections with late FOC
dates. For a fresh customer:

- `hist` is empty: they have no history, and those trades' series are unlikely to be in October's popular list.
- `new1` is empty: trades are not #1 periodicals.

So the empty rail is the function working as designed on old data, **not a bug**. It would not happen on
production, where the newest month is current, or on staging after a November or December import.

## How to confirm (Rick, read-only)

Either of these settles it:

- **Import a current month on staging** (November or December), then reload the catalog as the same fresh
  customer. The rail should appear with `new1` picks.
- **Or look, read-only, at staging's newest month:** count its rows whose FOC date is still in the future,
  and check whether any of them is issue #1 of a periodical. None means the empty rail is expected.

If a current month is on staging and the rail is still empty for a fresh customer, that is a real finding:
open it under the next free ID.

## Not checked

- Staging's data itself: the Supabase API is not reachable from the agent's environment, so the counts above
  come from the last recorded figures, not a fresh read.
