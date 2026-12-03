# Agent batch plan, 2026-12-03

**STATUS:** IN PROGRESS | staging=— | prod=— | findings=F184, F170, F130, F178, F161, F90 (no new ID planned)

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

## Rick's steps after this batch (filled in at the end)

See the final report in this file's last section.
