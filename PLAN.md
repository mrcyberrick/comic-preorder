# Agent batch plan, 2026-12-03

**STATUS:** COMPLETE (all items built; draft PRs #195-#203; 2026-12-07: #196, #197, #200 and #203 merged into staging; 2026-12-08: #199, #201 and #202 merged into staging, full Playwright suite green after each; 2026-12-09: #195 and then #198 merged into staging, and the whole of staging promoted to production the same day as PR #205 (rebase, one at a time; at the merge the two functions were source only, so no Playwright run: no web byte changed; all eight mail functions were then deployed to staging and production later the same day, `verify_jwt` unchanged and artifacts hash-equal to `main`; `node --test "test/*.test.mjs"` 51/51 on the staging tip); P9 and PW-ISO stay in the local suite, not in git, on Rick's word) *(read "eight draft PRs #195-#202, none merged" until 2026-12-07, "#195, #198, #199, #201 and #202 still open" until 2026-12-08, and "#195 and #198 still open" until 2026-12-09)* | staging=— | prod=— | findings=F184, F170, F130, F178, F161, F90 (no new ID consumed by the batch); F186 filed 2026-12-04 from the P22 proposal

*(This line read "IN PROGRESS" until the batch finished, 2026-12-03 evening.)*

Lead: Opus (plans, reviews every result). Subagents work on their own branch `agent/<item>`,
each in its own git worktree, and stop at a **draft PR against `staging`**. Nothing is merged,
deployed, promoted or run on production. Rick runs all SQL and every production step.

## Ground rules for every item

- **Base:** `origin/staging` at `3db6434` (unless stacked, see T12 S2).
- **"Full suite and lint" in this repo means:** `node --test test/` (the repo's unit tests),
  `node --check` on every changed `.js` file, and a syntax check of every changed inline
  `<script>` block. There is no linter configured; none is added.
- **The Playwright suite is NOT a per-item gate here.** It loads the deployed staging site, so it
  cannot see an unmerged branch, and two runs at once corrupt staging's `catalog_filters` (each
  run's globalSetup/Teardown snapshots and restores it). Only P9 runs Playwright (specs 10 and 11,
  the specs it changes). The full suite stays the pre-promotion gate after Rick merges.
- **Page changes** (P25, P10, P16) are verified on the branch's own Cloudflare Pages preview
  (`agent-<item>.pulllist.pages.dev`, built on push, staging `config.js`) with a standalone
  harness and a throwaway staging user that is torn down and re-read.
- **No subagent edits `CLAUDE.md`.** The lead records the batch there in one docs commit at the end.
  Subagents may update their own finding's entry in `docs/technical-reference.md` § 13 and their own
  plan doc (distinct hunks, so the PRs merge cleanly).
- **Out of bounds for everyone:** production, SQL anywhere, Supabase/Cloudflare/DNS/Resend/Brevo
  settings, Edge Function deploys, secrets and `.env`, `config.js`, the import scripts and anything
  in the weekly import or shipment upload (P19, F180), F185, P7 (F169/F157), PH6, G1, GH, T18, P21,
  P17, T7, T13, T19, P20.

## Items, order and conflicts

| # | Item | Model | Branch | Files in scope | Risk | Order / depends on |
|---|---|---|---|---|---|---|
| 1 | F184 | Opus | `agent/f184` | `supabase/functions/notify-customers/index.ts`, new `test/notify-customers-recipients.test.mjs`, § 13 F184 | Medium: the shop's main customer email | Wave 1 |
| 2 | P9 (F170 + F130) | Sonnet | none (local-only files) | `catalogs/scripts/playwright/fixtures/auth.ts`, `tests/10-post-reserve-prompt.spec.ts`, `tests/11-reserved-suggestions.spec.ts`, new `playwright/p9-orphan-cleanup.mjs` | Low: test infra, staging only | Wave 1 |
| 3 | P25 (F178) | Sonnet | `agent/p25` | `style.css` only (nav rules); § 13 F178 | Low: cosmetic | Wave 1; before any page-file work |
| 4 | P10 (F161) | Sonnet | `agent/p10` | `mylist.html` only; § 13 F161 | Low-Medium: customer page | After P25 |
| 5 | P18 | Haiku | `agent/p18` | `docs/page-header-banner.md`, `docs/f99-sender-domain-consolidation.md` (status lines) | None | When a slot frees |
| 6 | PRIV | Haiku | `agent/priv` | `privacy.html` (one date) | None | When a slot frees |
| 7 | T12 S2 | Opus | `agent/t12-s2`, stacked on `agent/f184` | the eight mail functions that carry Ray & Judy's contact text, new `test/` harness, `docs/store-contact-and-colors.md` | Medium-High: every customer email | After F184 is reviewed (never concurrent with F184) |
| 8a | P16 | Sonnet | `agent/p16` | the pages holding the inline standard-cover tests (`docs/admin-settings-catalog-visibility.md` § 1.4) | Medium: reserve paths | Only after P25 and P10; only if 1-7 done |
| 8b | P22 (F90) | Sonnet | `agent/p22` | new proposal doc only | None (proposal, no retention change) | Only if 1-7 done |

**Never two agents on one file:** F184 and T12 S2 both edit `notify-customers` (sequential, stacked);
P25 (`style.css`) runs before P10 and P16; P10 and P16 both touch `mylist.html` (sequential).

## Done criteria

1. **F184.** Recipients' emails are read per id (`/auth/v1/admin/users/<id>`), batched, for this
   shop's profiles only; no read of the whole user list remains in the send path. Recipients
   dropped for a missing auth user or email are counted and returned in the response
   (`skipped_no_email`) and logged. With fewer than 1,000 users the email HTML and recipient set are
   byte-identical to today's. Repo test proves: a customer past the 1,000th user is emailed (and the
   pre-change source drops them: negative control), a missing email is counted, no other shop's user
   is read, the regression anchor holds. Not deployed.
2. **P9.** All five sign-in fixtures delete their user even when sign-in throws (one shared helper,
   a `deleteUser` failure never masks the original error). Specs 10 and 11 delete every user they
   create. Targeted run of specs 10 and 11 green, and a before/after count shows zero new `pw-prompt`
   / `pw-rsv` users left; a forced sign-in throw is shown to leave no user. A cleanup script exists,
   dry-run by default, staging-only guard, excludes `pw-pending` (F64 intended survivors) unless a
   flag says otherwise; its count is reported; it is **not** run with `--apply`.
3. **P25.** At 641, 700, 760 and 800 px, for a customer and an admin, the nav row fits (no
   overflow, Welcome / Sign Out visible or deliberately shortened); 640 px and below and 761 px and
   above render as before. Eight nav-block hashes unchanged.
4. **P10.** A 1-3-row My List no longer shifts on desktop (CLS < 0.1 on the F161 probe shapes: 1, 2,
   3 rows; 0 and 5+ rows not worse; mobile not worse); Upcoming Arrivals keeps its place above the
   list unless Rick says otherwise.
5. **P18.** Both STATUS lines state what shipped (page banner follow-ups: PR #167; F99: migration
   complete), old wording kept visible per convention.
6. **PRIV.** `privacy.html` reads "Effective November 21, 2026"; nothing else changes.
7. **T12 S2.** Every mail function builds the paid footer from `postal_address` and
   `contact_phone`; no Ray & Judy's literal remains in any function; the shared identity block stays
   byte-identical across its copies; with Ray & Judy's data filled as
   `40 W Main St. Rockaway, NJ 07866` / `(973) 586-9182` every footer is byte-identical to today's; a
   second paid fixture shows only its own details; empty fields drop their line; free tier unchanged;
   `notify-customers` uses `postal_address`, else `location`, else 422. Not deployed.
8. **P16 / P22.** P16: each inline copy replaced only where its behaviour equals
   `isStandardCoverType()` exactly (proved per copy); any copy that differs is left and reported.
   P22: a proposal doc for F90 with options, cost and a recommendation; no SQL run, no retention
   change.

## Results (2026-12-03, lead review of every item)

| Item | Model | Result | PR |
|---|---|---|---|
| F184 | Opus | Per-id reads (8 at a time), `skipped_no_email` and `skipped_paper` counted and returned; 6 tests; pre-change source drops the 3 oldest customers in the 1,005-user test; payloads byte-identical under 1,000 users | #195 |
| P9 (F170 + F130) | Sonnet | `withProvisionedUser()` + `makeUser` fixtures; specs 10/11 16 passed, 0 users left; probes show the old code leaking in both windows and the new code not; F130's filed mechanism corrected; cleanup script dry-run: 827 (979 with `pw-pending`), **run 2026-12-04: 827 deleted, re-read 0 left** | none (local-only suite) |
| P25 (F178) | Sonnet; band lowered by the lead 2026-12-04 | CSS only, 641-810 px (measured band reached 808, not 760); 30/30 boxes outside the band identical to staging. **Lowered:** the tight row is for everyone at 641-720 px and admins only at 721-810 px, so customers keep "Welcome," above 720 | #199 |
| P10 (F161) | Sonnet | Footer not painted while the initial placeholder is up; desktop CLS 0.256 to 0.027 (1 row), 0.208 to 0.027 (2 rows); text and order identical in 44 combinations | #201 |
| P18 | Haiku | Two STATUS lines corrected | #196 |
| PRIV | Haiku | One date | #197 |
| T12 S2 | Opus | Eight mail functions read `postal_address` / `contact_phone`; 29 tests; 64-run anchor byte-identical; 10 negative controls red | #198 (stacked on #195) |
| P16 | Sonnet | 5 of 7 copies migrated (the other 2 are PostgREST filters); 51-input equivalence; 41/41 old-vs-new browser checks | #202 |
| P22 (F90) | Sonnet | Proposal: monthly rollup inside the purge function, D1-D9 for Rick | #200 |

**Full Playwright suite on P9's new fixtures (lead, 2026-12-04 02:20Z, deployed staging, nothing else running): 170 passed, 1 skipped, 0 failed, 29.1 min, EXIT=0; teardown restored `catalog_filters`.** The only `pw-*` user created in the run window that remains is one `pw-pending-*` from spec 19's Decline test, which the product keeps by design (F64 item 5). This run exercises the fixtures only; it cannot see any of the PR branches.

**Escalations:** none (no item failed review). **Interruptions:** the API usage limit stopped running agents twice (reset 15:20 and 20:20 ET); each was resumed from its saved state, and none had left partial writes or staging data behind.

**Deviations from the plan, and why.** (1) The tool's automatic worktrees were refused on this path, so the lead made sibling worktrees by hand (`comic-preorder-wt-<item>`). (2) `node --test test/` fails on Node 24; the working command is `node --test "test/*.test.mjs"`. (3) T12 S2 is stacked on the F184 branch instead of waiting for #195 to merge, because nothing here merges; merge #195 first. (4) P16 ran beside P10 because its files (`app.js`, `catalog.html`, `admin.html`, `subscriptions.html`) do not include `mylist.html`. (5) P10 and P16 deleted the `usage_events` their own throwaway accounts wrote on staging (by id, re-read as 0).

## Rick's steps to ship each item

1. **#196, #197:** merge into `staging` any time; they ride along with the next `/promote-prod`.
2. **#195 F184:** merge. Deploy `notify-customers` to staging (read its live `verify_jwt` by behaviour first, deploy `--no-verify-jwt`, hash the downloaded artifact). `/promote-prod`, then deploy to production the same way. Later, after the Friday soak: make `import.js` Step 7 print `skipped_no_email`.
3. **#198 store contact S2 (after #195):** merge. Staging data: re-enter Ray & Judy's phone as `(973) 586-9182` in Settings ▸ Store contact (staging holds `973-586-9182`; the street address is already there). Deploy the eight functions to staging one at a time (`approve-customer`, `convert-paper-customer`, `invite-customer`, `notify-arrivals`, `notify-customers`, `register-customer`, `reset-password`, `send-my-list`), reading each live `verify_jwt` first and preserving it; one real inbox check. **Production: fill Store contact on production and read it back BEFORE deploying**, then `/promote-prod` and the same eight deploys.
4. **#199 F178, #201 F161, #202 refactor:** merge one at a time; after each merge, the full Playwright suite on the deployed staging bytes; look at the nav at about 700 px and My List with a 1-row list; `/promote-prod` (#201 and #202 are on the reserve path, so a write-smoke after; #202 touches `app.js`, so assert its merge result).
5. **#200 F90:** answer D1-D9 in the doc; a later build session follows its § 7. Decide **F186**'s fix with it (the purge covers one shop; its option A3 is a monthly job for every shop).
6. **P9:** nothing to ship. ~~Decide whether to run `node p9-orphan-cleanup.mjs --apply` (see questions).~~ Done 2026-12-04, see below.

## Follow-up, 2026-12-04 (Rick's answers: "1) Yes run script, 2) Yes file F186, 3) As built okay, 4) Lower it")

1. **Cleanup run** (`node p9-orphan-cleanup.mjs --apply --yes`, default mode): 827 test users deleted with 27 profiles and 1 preorder; their 214 `usage_events` rows kept with no user. Re-read: 0 users, 0 profiles, 0 preorders left of the 827. Staging: 1,006 to 179 auth users. 153 `pw-pending-*` users kept on purpose (F64 item 5).
2. **F186 filed** on `staging` (`4b11507`): the 90-day `usage_events` purge covers only the shop in the scripts `.env`, while `privacy.html` says activity records are deleted after 90 days. Low today; must be fixed before a second shop takes real customers. Read from the code, nothing measured on production.
3. **#198:** the notify-arrivals picks rule is accepted as built; recorded as a PR comment.
4. **#199 lowered** (`f32b1c3`, record `8822cb0`): verified from local files with a full pixel scan, then on the branch preview; customers identical to staging from 721 px, admins from 811 px, no overflow anywhere 641-1100.
5. **Worktrees:** the nine `comic-preorder-wt-*` folders are gone (Rick). `git worktree prune` could not delete their records under `.git/worktrees/` (Permission denied, also for other sessions' old entries); they are harmless, and `git worktree list` no longer shows them.
