# Weekly Facebook post for Ray & Judy's Book Stop (PLAN + RUNBOOK DRAFT)

**STATUS:** LIVE 2026-11-04, **PUBLIC 2026-12-09: the first automatic post as a Live app (run `48235590808`, week 2026-12-07, `.../posts/1831148785686735`) is visible to the public (Rick's report); token check green; nothing owed except the token renewal before 2027-02-09 (reminder Tue 2027-02-02) (§ 8, 2026-12-09).** Was: APP PUBLISHED 2026-12-03 (Rick): business verification Verified the same day, then Publish; a dry run after publishing (`47149086354`) read the token green ("never expires, data access until 2027-02-09"). NOT YET SEEN PUBLIC: Rick's signed-out look at the Dec 2 post is owed, and the next automatic post is Tue 2026-12-08 evening (§ 8, 2026-12-03).** Was: NOT PUBLIC; Meta Business verification submitted 2026-12-03, "In review". Was: NOT PUBLIC 2026-11-11: signed out, the Page shows neither the app's Nov 11 post nor its Nov 4 post (only Rick's own Nov 3 post); the Weekly Post app is still in Development mode, which shows app posts only to people with a role on the app. Fix: switch the app to Live (§ 8, 2026-11-11).** Was: FIXED 2026-11-11: non-expiring Page token saved (13:44Z, Debugger: Type Page, Page ID 218209818226021, Expires Never) and this week posted by hand (run `43032194163`); Rick: visible on the Page; every run now checks the token first (`weekly-pull-feed` `27e945a3`); data access ends Tue 2027-02-09 (renewal reminder Tue 2027-02-02); the next automatic post is Tue 2026-11-17 evening.** Was: BROKEN 2026-11-10: the first automatic post to Ray & Judy's real Page (run `42936326810`) was refused, HTTP 401 code 190, `Session has expired on Wednesday, 04-Nov-26 10:00:00 PST`. The Page token saved 2026-11-04 was short-lived (taken from `me/accounts` before the user token was extended), so it died about 70 minutes after the hand post. Nothing posted, no record saved. Fix: a non-expiring Page token (§ 8, 2026-11-11).** Was: LIVE 2026-11-04 — **posting to Ray & Judy's REAL Page (`218209818226021`) since 2026-11-04 (first post run `41871121394`); follower visibility while the app is in Development mode not yet checked.** Was: **LIVE on `weekly-pull-feed` `main` (`0b8ed69f`), ON for the TEST Page; since 2026-10-28 it posts right after the scheduled Tuesday newsletter run (`workflow_run`), not on its own Wednesday cron, which GitHub never started on 10-28 (posted by hand that day, Rick checked it); first automatic run Tue 2026-11-03 evening (T6)**; **T1-T5 GREEN 2026-10-21 on the test Page** (first real post made, rerun posted nothing, both forced failures red); Rick confirmed the post, both links and both failure emails; owed: T6 (schedule on, test Page) and R5 | staging=— | prod=— | findings=none consumed
**Owner:** Rick. **Planning:** this doc. **Execution:** one Sonnet CLI session after sign-off, Meta steps Rick-in-the-loop.
**Repo touched by execution:** `mrcyberrick/weekly-pull-feed` only (public; where the newsletter runs). **No change to this repo's app code, no SQL, no Supabase change, no `config.js`.**
**Last verified against live:** 2026-10-14, read-only: `weekly-pull-feed` `origin/main` at `c0a423c5` (both workflows, `check-stamp.js`, `preflight-week.js`, the builder's exports), the live `rss.xml` and `newsletter.html` on GitHub Pages.

---

## 0. Summary in one breath

The weekly page this task asked to generate **already exists and is public**: `weekly-pull-feed` builds
`newsletter.html` and `rss.xml` from the database every Tuesday and publishes them to GitHub Pages
(F135, live since 2026-10-01). So the Facebook job does **not** generate a page. It is a small,
separate, read-only-on-the-repo workflow that runs after the newsletter, checks that this week's page
is published, checks the Page has not already been posted to this week, and makes one post that links
to that page (**the shop's own `rjbookstop.com/news/`, decided § 3b**, which renders the same feed). Dedupe is by **week**, not by RSS GUID, and the "state file" is the Facebook Page itself.
The post's picture is built fresh each week from the three covers the shop received the most copies
of (§ 3a), so there are no stock banners to maintain. That needs one new narrow database lookup (SQL
on staging, then production).

---

## 1. Findings (pre-work steps 1-3)

### 1.1 Conflicts between the task prompt and the repo (the repo wins)

| Prompt said | Repo says | Effect on this plan |
|---|---|---|
| "Supabase + GitHub Pages, mid-migration"; "production diverges until Phase 4 is complete" | Phase 4 closed 2026-05/06; Phase 5 (incl. 5.1, Cloudflare Pages) **closed 2026-07-15**; no active phase. The app is on Cloudflare Pages; production is live | No migration to wait for. "Staging-only" applies to the app repo; this work lives in `weekly-pull-feed`, which has one branch (`main`) and only reads **production** data (the builder refuses any non-production `SUPABASE_URL`) |
| "`config.js` is gitignored" | `config.js` is **tracked per branch** (CLAUDE.md § Credential Safety) | Not touched either way |
| "Generate a static this-week HTML page" | `newsletter.html` already is that page, rebuilt weekly by the Tuesday workflow | **No page generation.** Link to the existing page |
| "Covers, titles, prices, descriptions" | The page shows covers and titles only. The anon RPC `get_pull_feed_week` returns `title, cover_url, series_name, on_sale_date` and nothing else (deliberately narrow, F135) | Prices and descriptions are **out of scope for v1**: they need a widened RPC (SQL on both environments) and a page redesign. See § 3 Q7 |
| "Dedupe by feed GUID" | GUID = the full-size cover URL. The feed is **rebuilt whole every week**; items are not appended. Every item carries the same `pubDate` (the build time) | Dedupe on the **week** (Mon start date). Per-item GUIDs are the wrong unit for one post per week |
| "Store state in a small state file or table" | A file in `weekly-pull-feed` means a commit, which starts a Pages build (F98/F100 were caused by extra commits racing Pages builds). A table means SQL on production | **Neither.** The job reads the Page's recent posts and looks for this week's marker. No commit, no table |
| "Email an alert on failure" | The pipeline's convention is "a red run is GitHub's email to Rick" (both workflow headers) | Reuse it. No new mail path (F152 deliverability, F148 caps are not touched) |
| "Test in a test Page or private group" | Meta removed Groups API publishing (Graph API v19, removed 2024-04-22, per Meta developer threads and vendor notices) | **Test Page only.** Re-confirm against the current changelog in R1 |

### 1.2 Phase 5.1 and the newsletter cron

- **5.1 is done.** The app moved to Cloudflare Pages in July. The newsletter page did **not** move: it
  is served by GitHub Pages from `weekly-pull-feed` at
  `https://mrcyberrick.github.io/weekly-pull-feed/newsletter.html` (feed: `.../rss.xml`), and root paths
  are kept forever for the founding tenant (`weekly-newsletter-architecture.md` § 2, § 7).
- **The cron:** `weekly-pull-feed/.github/workflows/send-newsletter.yml`, `0 21 * * 2` (Tue 21:00 UTC),
  `concurrency: newsletter`, jobs `build` (tests, build, one commit, Pages check, thumbnails served) then
  `send` (stamp check, Brevo, verified). Starts run 2 to 3.3 hours late (measured +3h08m, +3h20m).
  Dispatch inputs default to the safest mode. Repo variables `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `BREVO_LIST_ID`; secrets `BREVO_API_KEY`, `SENDER_EMAIL`.
- **The Monday preflight** (`preflight-week.yml`, Mon 13:00 UTC, `contents: read`, no Brevo reference,
  its own concurrency group) is the pattern this job copies: read-only by construction, reuses the
  builder's week rule by `require`, logic injectable for tests.
- **A trap for this work:** the build job runs `node --test test/*.test.mjs` before every newsletter. A
  Facebook test file placed in `test/` would gate the newsletter on Facebook code. Put it in
  `test/facebook/` (not matched by that glob).

### 1.3 Findings in § 13 that touch scheduled jobs, secrets or alerts

| ID | Relevance |
|---|---|
| **F135** (open, S5 gate Tue 2026-10-20) | This job depends on the newsletter build. **Do not ship this before F135 closes**, and do not push to `weekly-pull-feed` on a Tuesday evening (W1.2 lesson: a push mid-build can fail its ref update) |
| **F96 / F106** | "Green must mean delivered": a send step must read back the result, not trust acceptance. Applied here: read the post back by id |
| **F98 / F100** | Extra commits racing Pages builds. Applied here: this job never commits |
| **F172** (open) | Free promo rows can appear on the page and inflate the count in the post |
| **F131** | Only Rick can load shipment rows; no import, no page, no post. The job must fail loud, not post last week |
| F148, F152, F99 | Email caps and deliverability; untouched because no email is sent |
| F72 / D3 | The newsletter direction (`weekly-newsletter-architecture.md` § 4) says the public page and feed are the **free** tier; a Facebook post fits that, and its config should later live in W2's `tenants.json` |

---

## 2. The open decisions

| Decision | Answer |
|---|---|
| Where the page is hosted | **Answered by the repo:** the existing GitHub Pages page. 5.1 is done and is about the app, not this page. Moving it is W2-W5 territory, not this job |
| Public or gated | **Answered:** public. It already is, and D3 (2026-10-14) made the public weekly page the free-tier product. A gated link from Facebook would hit a sign-in wall |
| URL shape | ~~**Answered:** link the existing root `.../newsletter.html`.~~ **Superseded 2026-10-14 by § 3b: link `https://rjbookstop.com/news/`.** (Old text: W2 adds `/t/<slug>/newsletter.html` and keeps the root as a permanent founding alias, so this link never breaks. Put the URL in a repo variable so W2 can switch it with no code change.) |

---

## 3. Questions only Rick can answer

| # | Question | What I found / recommend |
|---|---|---|
| Q1 | RSS URL | `https://mrcyberrick.github.io/weekly-pull-feed/rss.xml`, public. No answer needed |
| Q2 | Items per week, edits after publishing | Measured: 119 titles this week; earlier publishes 19 to 72. The whole feed is rebuilt each Tuesday; a re-dispatch with `week=` can republish a past week (deliberate). **Not an issue under week-based dedupe** |
| Q3 | Meta developer app? Are you an admin of the Ray & Judy's Page? | **Answered 2026-10-14: Rick is the Page admin.** The Meta developer app is created in R1 (no app yet assumed) |
| Q4 | Test Page? | A private group **cannot** be used (Groups API removed). Create a throwaway Page you admin, with no followers. Whether a brand-new or unpublished Page accepts API posts is checked in R1 |
| Q5 | Post when the feed updates, or a fixed day? | **CHANGED 2026-10-28 (Rick, option 1): right after the scheduled Tuesday newsletter run succeeds, the night before in-store day (§ 8, 2026-10-28).** Was: **DECIDED 2026-10-14 (Rick): Wednesday morning, cron 12:00 UTC** (8 AM ET in EDT, 7 AM in EST, plus GitHub's 2-3 h delay = mid-morning on new comic day). The newsletter already covers Tuesday evening. Your call |
| Q6 | Photo post, link post, or both? | **DECIDED: a photo post** (the composed top-picks image, § 3a; the link in the text). Meta ignores a custom image on link posts from the API unless the Page "owns" the linked domain (Graph API v2.9/v2.11 changelog), and `newsletter.html` has **no Open Graph tags**, so a link post would show a generic or scraped preview and a custom image cannot work. Trade-off: a link inside photo text is clickable but less prominent than a link card. Confirm in R1 |
| Q7 | Prices and descriptions on the page? | **Recommend no for v1.** It means widening the anon RPC (SQL on staging then production), a page redesign and 119 descriptions on one page. File separately if wanted |
| Q8 | Post wording | Draft in § 4.4. Approve or edit |
| Q9 | Banner images | ~~3 to 5 images, at least 1200 px wide, JPG or PNG under 4 MB. They go in a public repo~~ **Superseded by § 3a: no stock banners** |

### 3a. Decided 2026-10-14 (Rick, after the mockup)

Mockup: https://claude.ai/artifact/CLTK52kNhiMJZWiWe3tSTb (private; real covers from the Oct 12-18 week,
hand-picked as examples, not the real top three).

- **Q6 decided: a photo post with ONE composed image** (mockup layout B), not three separate photos
  (layout A: the feed crops two of three covers to squares).
- **Size: 1080x1350, 4:5 portrait.** Rick found the first draft (1200x630) "on the small side"; 4:5 is
  the tallest shape the feed shows uncropped, so it fills most of a phone screen.
- **The image shows this week's top 3 covers, ranked by copies the shop RECEIVED**
  (`weekly_shipment.quantity`, summed per title for the week). Not customer reservations.
- **The image says "In the spotlight", never "most ordered" or "top picks"** (Rick, 2026-10-14: "Spot Light" or similar), so the post does not suggest how the three were chosen. *(This read "Top picks" until the same day.)*
- **Rules that follow (my design, for review in the runbook):** one cover per series (this week had
  several AMAZING SPIDER-MAN #1001 covers that could take all three slots), preferring the standard
  cover; skip rows with no cover; fewer than three usable covers shows what there is (one or two);
  ties broken by title so the result is stable (F162). The three are then shown in title order (§ 3b).
- **Image source: the distributor's full-size cover, never the newsletter's thumbnail.** Measured
  2026-10-14: the newsletter's hosted thumbnails are about 198x300 (too soft); full-size PRH covers are
  1400x2123; this week's Lunar full-size cover (TRANSFORMERS #37) was only 450x692. In a 1080-wide
  image each cover is about 300 px wide, so even Lunar's small files are sharp enough.

### 3b. Landing page and the ranking risk (decided 2026-10-14)

**The post links to `https://rjbookstop.com/news/`, not the GitHub Pages newsletter.** Rick's
suggestion; measured the same day, and it is the better landing:

| | `rjbookstop.com/news/` | `.../weekly-pull-feed/newsletter.html` |
|---|---|---|
| Domain the customer sees | The shop's own | `mrcyberrick.github.io` |
| Content | The same feed: its script reads `mrcyberrick.us/weekly-pull-feed/rss.xml` | The feed's own page |
| Fresh on Wednesday morning? | **Yes:** 2026-10-14 the page's proxy (`rss-feed.rjbookstop.com`) served `lastBuildDate` Wed 14 Oct 00:08 GMT, 119 items, cached 5 minutes | Yes |
| Sign-up | **Has an email subscribe form** and a link to `rjbookstop.pulllist.app` (the funnel goal, D3) | Links to PULLLIST only |
| Query string (`?ref=facebook&w=...`) | Harmless (HTTP 200, checked) | Harmless |

**What it adds as a dependency, stated plainly:** the list is drawn in the visitor's browser by the
site's own script, through a Cloudflare Worker at `rss-feed.rjbookstop.com`, falling back to two outside
services (`allorigins`, `rss2json`). The site lives in Rick's local `rjbookstop` folder, outside both
repos' plans. If the Worker and both fallbacks fail, the page shows no titles. So the job's freshness
check (§ 4.2 step 3) reads the feed **through the Worker**, exactly as the page does, and fails red if
it is unreachable or stale. A Facebook visitor whose browser blocks the fallback services still depends
on the Worker; that is the site's existing behaviour, not something this job changes.

**The ranking risk, noted at Rick's request.** The spotlight wording keeps the **post** from
suggesting how the covers were chosen. It does **not** hide the ranking itself:
- The new database lookup (§ 4.6) is public by design (anon key, called from a public repo). Anyone who
  finds it can ask, for any week, which titles this shop received the most copies of, in order. It
  returns no counts or prices, but relative volume is new information that is not public today.
- Over many weeks the spotlight covers themselves form a visible pattern of what the shop stocks
  heavily. That is ordinary retail signalling, much like a shop window.
- **DECIDED 2026-10-14 (Rick: "close the gap and go with b&c"): mitigations (b) + (c).** *(This line
  listed (a) accept, (b) recent weeks only, (c) unordered, with (b) + (c) recommended, until Rick chose.)*
  - **(b) Recent weeks only.** The lookup answers only for the week containing today (UTC) and the
    week before; any other week raises an error naming the allowed range. History cannot be pulled.
  - **(c) No order.** It returns the three spotlight covers **sorted by title**, never by quantity, with
    no rank column. Sorting by title (not a random shuffle) keeps the result stable from run to run
    (F162) while saying nothing about volume. The image lays the covers out in that order.
  - **(c) needed one more change, found while recording it:** the draft took a `p_limit` argument, and a
    call with `p_limit = 1` (or 1 then 2) would reveal the #1 title anyway. **The count is now fixed at
    3, with no limit parameter.**
- **What remains exposed, accepted:** for the current or previous week, anyone can learn which three
  titles were spotlighted, which is exactly what the public post shows anyway. Nothing else.

---

## 4. Proposed design

### 4.1 Files (all in `weekly-pull-feed`)

| File | New/edit | Purpose |
|---|---|---|
| `scripts/post-facebook.js` | new | The job. Pure functions plus an injectable `run()`, like `preflight-week.js` |
| `test/facebook/post-facebook.test.mjs` | new | Unit tests; outside `test/*.test.mjs` so it never gates the newsletter |
| `.github/workflows/post-facebook.yml` | new | Schedule + dispatch |
| `scripts/facebook-image.html` | new | The 4:5 image as an HTML template (the mockup's layout B), filled per week and screenshotted |
| `fonts/` (Anton, Archivo `.woff2`) | new | Open Font License faces, kept in the repo so the screenshot never depends on a font download |

And in **this** repo: `docs/sql/<date>-fb-top-picks-rpc.sql` (the new lookup, § 4.6).

Nothing in `send-newsletter.yml`, `preflight-week.yml`, the builder or the send script changes.

**How the image is made, and why this way:** `weekly-pull-feed` has **no npm dependencies** today
(thumbnails come from the outside resizer `wsrv.nl`). Rather than add the first one (`sharp`, which also
draws text badly without system fonts), the job fills an HTML template and has the **Google Chrome
already installed on GitHub's Ubuntu runners** take a 1080x1350 screenshot in headless mode. Zero new
dependencies, and the result looks exactly like the template, fonts included. **R0 confirms Chrome is
present on `ubuntu-latest` and that headless `--screenshot` works**; if not, fall back to `sharp`
pinned with a lockfile, installed in the Facebook job only.

### 4.2 What one run does

1. **Week:** builder's `todayUTC` + `resolveTargetWeek` + `weekRange` (a `--week=` override for tests).
2. **Data:** preflight's `fetchRawWeek` (same anon RPC, same production guard). Zero rows: fail red
   ("the shipment import has not run"). On-sale date: builder's `dominantOnSaleDate`.
3. **Landing page shows this week:** fetch the feed **through the site's Worker**
   (`FEED_CHECK_URL`, `https://rss-feed.rjbookstop.com/rss.xml`, what `rjbookstop.com/news/` itself
   renders) and read `<lastBuildDate>`. It must fall inside `start..end`. If not, or the Worker is
   unreachable: fail red ("the news page does not show this week yet"). This stops a post that links to
   last week's list. *(This step read the `newsletter.html` stamp until the landing changed, § 3b.)*
4. **Count:** the number of `<item>` in that same feed (what the reader will see), cross-checked
   against the row count; a mismatch is a warning, not a failure.
5. **Already posted?** `GET /{page-id}/posts?fields=id,message&since=<start>`. If any message carries
   this week's marker (the link's `w=<start>` query value), exit 0 "already posted", no post. This is
   the dedupe and the idempotency check; reruns are safe.
6. **Image:** call the new lookup (§ 4.6) for the top 3; download each full-size cover into the
   runner's temp folder (a failed download drops that cover, it does not fail the run unless none
   remain); fill `facebook-image.html` (date, item count, covers, short titles, shop name and town);
   headless Chrome screenshots it to `fb-<week>.jpg`, 1080x1350. The image is **attached to the run as
   an artifact** so every week's picture can be reviewed, and nothing is committed.
7. **Post** (unless dry run): `POST /{page-id}/photos` as a multipart upload (`source=<the file>`,
   `caption=<message>`), so the image needs no public hosting. **Read back**
   `GET /{post-id}?fields=id,permalink_url,created_time`; only that makes the run green (F96).
8. **Log:** run log plus `$GITHUB_STEP_SUMMARY`: week, on-sale date, items, image, post id, permalink
   or "dry run" / "already posted". No file written to the repo.

### 4.3 Workflow shape

```yaml
name: Post to Facebook
on:
  schedule:
    - cron: "0 12 * * 3"   # Wed 12:00 UTC (Q5)   [replaced 2026-10-28 by workflow_run on "Send Weekly Newsletter", § 8]
  workflow_dispatch:
    inputs:
      dry_run: { type: boolean, default: true }
      week:    { type: string, default: "" }
permissions:
  contents: read
concurrency:
  group: facebook
  cancel-in-progress: false
jobs:
  post:
    if: ${{ github.event_name == 'workflow_dispatch' || vars.FACEBOOK_ENABLED == 'true' }}
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps: checkout -> setup-node 22 -> node --test test/facebook/ -> node scripts/post-facebook.js
```

The schedule does nothing until the repo variable `FACEBOOK_ENABLED` is `true`, so merging is safe.

### 4.4 Post text (draft for Q8)

```
New comics this Wednesday, Oct 14! 119 new arrivals at Ray & Judy's Book Stop.

See every new title: https://rjbookstop.com/news/?ref=facebook&w=2026-10-12

Reserve yours online: https://rjbookstop.pulllist.app/?ref=facebook
```

(`w=` is the dedupe marker and harmless to GitHub Pages. The page's own cover links still say
`ref=newsletter`, so Facebook traffic past the page is not distinguishable; not fixed here.)

### 4.5 Configuration and secrets

| Name | Kind | Value |
|---|---|---|
| `FACEBOOK_PAGE_TOKEN` | **secret** | Page access token (non-expiring, derived from a long-lived user token) |
| `FACEBOOK_PAGE_ID` | variable | Test Page id first, the real Page id at go-live |
| `FACEBOOK_ENABLED` | variable | `false` until go-live |
| `FACEBOOK_GRAPH_VERSION` | variable | Pinned, e.g. `v25.0` (current per Meta's reference; confirm in R1) |
| `LANDING_URL` | variable | `https://rjbookstop.com/news/` (§ 3b) |
| `FEED_CHECK_URL` | variable | `https://rss-feed.rjbookstop.com/rss.xml` (the feed as the landing page reads it) |
| `STORE_NAME`, `STORE_APP_URL` | variable | `Ray & Judy's Book Stop`, `https://rjbookstop.pulllist.app/` |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | variable | Already exist |

The token never enters a chat, a file or a commit; Rick pastes it into GitHub's secret form himself.
Permissions needed on the token: `pages_manage_posts`, `pages_read_engagement`, `pages_show_list`.

### 4.6 The top-picks lookup (SQL, this repo, staging then production)

`get_pull_feed_week` deliberately returns no quantities, and that stays true. A **new** anon-callable
function returns the ranking without the numbers:

```
get_pull_feed_spotlight(p_slug text, p_week_start date)
  RETURNS TABLE (title text, cover_url text, series_name text)   -- at most 3 rows, sorted by title
```

Same shape as `get_pull_feed_week` (`docs/sql/2026-10-01-f135-pull-feed-week-rpc.sql`): `SECURITY
DEFINER`, `search_path` pinned, takes the slug, fixed 7-day window, catalog left-joined on the same
tenant (F164), `REVOKE ... FROM PUBLIC`, `GRANT EXECUTE TO anon, authenticated`, one-row verdict
query. Logic: sum `quantity` per (title, cover_url) for the week; drop rows with no `cover_url`; keep
one per series (`coalesce(series_name, title)`), preferring a standard cover (`catalog.variant_type`
null, `Standard` or `Primary Title`), then the highest quantity, then title; take the top **3**
(fixed; no limit argument, § 3b); **return them ORDER BY title** (§ 3b (c)). Refuse (raise) unless
`p_week_start` falls in the week containing `CURRENT_DATE` or the week before (§ 3b (b)), using the
same Monday-to-Sunday rule as `get_pull_feed_week`. **Returns NEVER: `quantity`, `price_usd`, a
rank, codes, ids.** *(Renamed from `get_pull_feed_top_picks`, which had a rank column and `p_limit`,
before anything was written.)*

**Exposure, stated plainly:** the order itself tells anyone with the public anon key which titles a
shop received the most of in a given week. No counts, but relative volume. Low sensitivity (the same
covers are on the public newsletter), but it is new information, so it is Rick's call at sign-off. **See § 3b for the
full risk note and two cheap mitigations (recent weeks only; unordered results).**

Written with `/sql-check` during execution, run by Rick in the SQL Editor (staging first, then
production; production is the one the job reads), `STATUS` line kept current so `/promote-prod` step 0
sees it. **F172:** a free promo row could in principle rank; it is filtered only if F172 decides so.

### 4.7 Alerts

A failed run (no rows, stale page, expired or revoked token, Graph error, read-back failure) exits 1,
and GitHub emails Rick, as with the newsletter. **One thing to verify (T3):** that GitHub's Actions
failure email actually reaches Rick for scheduled runs in this repo (it notifies the person who last
edited the cron line).

---

## 5. Runbook (for the execution session, after sign-off)

**Rules:** work on `weekly-pull-feed` `main` only. Never push between Tue 20:00 UTC and the end of the
Tuesday newsletter run. Never post to the real Page before R5. Every Meta step is Rick's; the agent
never handles the token.

### R0 — Pre-flight (agent)

1. `git -C weekly-pull-feed fetch origin && git status -sb`: the local clone was 16 commits behind on
   2026-10-14. `git pull --ff-only` and confirm tip is `c0a423c5` or later.
2. Confirm F135 is CLOSED (CLAUDE.md row + `weekly-newsletter-architecture.md` § 9 records the Tue
   2026-10-20 run read). **If not, stop.**
3. `node --test test/*.test.mjs` green (baseline: 49 tests on 2026-10-13).
4. A throwaway dispatch-only workflow on a branch (or the first R3 run in dry-run mode) confirms
   `google-chrome --version` exists on `ubuntu-latest` and that
   `google-chrome --headless --screenshot=x.jpg --window-size=1080,1350 file://...` writes a 1080x1350
   image. **If not, switch the image step to `sharp` (§ 4.1) before writing R2.**
5. Read `scripts/build-pull-feed.js` exports line (`module.exports`, ~737) and confirm
   `weekRange, todayUTC, resolveTargetWeek, dominantOnSaleDate` are exported; `preflight-week.js`
   exports `fetchRawWeek, readConfig`; `check-stamp.js` exports `readStamp`. **Halt on any mismatch.**

### R1 — Meta setup and discovery (Rick, no code; ~30-45 min)

1. Create the test Page (Q4). Note its id.
2. developers.facebook.com: create an app (type "Business" or the current equivalent). Add the Pages
   use case. Rick stays the app admin; leave the app in **Development** mode.
3. Graph API Explorer: user token with the three permissions (§ 4.5) → exchange for a long-lived user
   token → `GET /me/accounts` → copy the test Page's `access_token`. Debug it in the Access Token
   Debugger: `Expires: Never` expected.
4. **Discovery checks, each answered from what Meta returns, not docs:**
   - D1: `POST /{test-page}/photos` with an image URL and a caption containing a link succeeds in
     Development mode (no App Review). Expected: an `id` and `post_id`.
   - D2: the link in the caption is clickable on the post (open it in the Facebook app and on desktop).
   - D3: `GET /{test-page}/posts?fields=id,message` returns the caption text (dedupe depends on it).
   - D4: the current Graph API version string (pin it).
   - D5: Groups API is still unavailable (changelog), so the test-group option stays closed.
   **Any "no" here stops the session and returns to planning.** Delete the test posts afterwards.
5. Add `FACEBOOK_PAGE_TOKEN` (secret) and the variables in § 4.5 to `weekly-pull-feed`, with
   `FACEBOOK_PAGE_ID` = the **test** Page and `FACEBOOK_ENABLED` = `false`.
6. D1 is run with a **multipart upload** (`source=` a local JPEG), the way the job will post, not
   with an image URL.

### R1b — The top-picks lookup (agent writes, Rick runs)

1. Write `docs/sql/<date>-fb-top-picks-rpc.sql` in this repo per § 4.6, using `/sql-check` and the F135
   RPC file as the template (pre-flight `name_taken = 0`, one transaction, one-row verdict that FAILs if
   the projection is not exactly `title, cover_url, series_name`, if the function has more than two
   arguments, if anon cannot execute, if a series repeats, if more than 3 rows return, or if the rows
   are not in title order). **Negative checks in the verdict too:** a call for a week three weeks back
   must raise, not return rows (b).
2. Doc-only commit to `staging` with `STATUS: ... staging=PENDING | prod=PENDING`.
3. Rick runs it on **staging**, pastes the verdict; then on **production**; the agent re-verifies
   production independently with an anon POST to the function (expect up to 3 rows, no quantity field).
   Update the `STATUS` line after each.

### R2 — Script and tests (agent)

Create `scripts/post-facebook.js`. Sketch (the executing session writes it in full against R0's
confirmed exports, in the style of `preflight-week.js`):

```js
'use strict';
const { weekRange, todayUTC, resolveTargetWeek, dominantOnSaleDate } = require('./build-pull-feed.js');
const { fetchRawWeek, readConfig } = require('./preflight-week.js');
const { readStamp } = require('./check-stamp.js');

// Pure ---------------------------------------------------------------
function weekMarker(start) { return `w=${start}`; }
function usablePicks(picks) { return picks.filter(p => p && p.cover_url).slice(0, 3); }  // § 3a rules live in the SQL; this only guards
function stampProblem(stamp, start, end) {
  if (!stamp) return 'newsletter.html has no pull-feed-generated stamp';
  if (stamp < start || stamp > end) return `newsletter.html is stamped ${stamp}, outside ${start}..${end}: Tuesday's build did not publish this week`;
  return null;
}
function countItems(rssXml) { return (rssXml.match(/<item>/g) || []).length; }
function alreadyPosted(posts, start) { return posts.some(p => (p.message || '').includes(weekMarker(start))); }
function buildMessage({ onSale, count, store, pageUrl, appUrl, start }) { /* § 4.4 text; date as "Wednesday, Oct 14" */ }

// I/O, all injected ------------------------------------------------------
async function run({ argv, env, fetchImpl, now, listBanners, log, error, summary }) {
  // 1 week  2 rows (0 -> exit 1)  3 stamp (problem -> exit 1)  4 count
  // 5 GET posts since start (alreadyPosted -> log, exit 0)
  // 6 picks -> download covers -> renderImage()  7 dry run -> print message+image, exit 0; else POST /photos, then GET /{post_id}
  //   (no permalink_url -> exit 1)  8 summary
}
module.exports = { weekMarker, usablePicks, stampProblem, countItems, alreadyPosted, buildMessage, run };
if (require.main === module) run({ /* real deps */ }).then(c => process.exit(c));
```

Rules for the script: the token is read only from `FACEBOOK_PAGE_TOKEN` and sent only in the request
body or `Authorization` header, **never logged** (redact it from any error text); every Graph error
prints Meta's `error.message` and `error.code`; no retries on POST (a retry risks a double post; the
dedupe check covers reruns).

Create `test/facebook/post-facebook.test.mjs` covering at least: stamp in week / before / after /
missing; zero rows → exit 1; already posted → exit 0 with **no POST call**; dry run → no POST call;
zero usable picks -> exit 1; POST ok but read-back fails → exit 1; token absent from all
logged output (inject a token string and assert it never appears). **Negative controls:** break
`stampProblem`, `alreadyPosted` and the read-back check one at a time and see the intended tests go red,
then revert.

Also in R2: `scripts/facebook-image.html` (the mockup's layout B at 1080x1350, fonts from `fonts/`,
placeholders for date, count, three covers, titles, shop) and a `renderImage()` step in the script
(fill template, call headless Chrome, check the output is 1080x1350 and not blank). Tests add: one, two
and three covers render; a cover that fails to download is dropped; zero covers fails the run; the
caption never contains a quantity.

**Verify:** `node --test test/facebook/` green; `node --test test/*.test.mjs` still 49 and unchanged
(proves the newsletter's gate is not affected); `node --check scripts/post-facebook.js`.

### R3 — Workflow (agent)

Create `.github/workflows/post-facebook.yml` per § 4.3, steps passing `SUPABASE_URL`,
`SUPABASE_ANON_KEY`, `TENANT_SLUG: rjbookstop`, the § 4.5 variables, the token secret, `WEEK`, and
`DRY_RUN: ${{ github.event_name == 'workflow_dispatch' && inputs.dry_run && 'true' || 'false' }}`.
Header comment states: read-only on the repo, no Brevo reference, own concurrency group, schedule inert
until `FACEBOOK_ENABLED=true`.

**Commit** (one commit, pushed on a non-Tuesday):
`feat(facebook): weekly Facebook Page post linking to the published newsletter page`
**Verify:** the push starts one Pages build only (no workflow commits); the newsletter workflow file is
byte-unchanged (`git diff HEAD~1 -- .github/workflows/send-newsletter.yml` empty).

### R4 — Test sequence (Rick + agent, test Page only)

| Step | Action | Expected |
|---|---|---|
| T1 | Dispatch, `dry_run=true` | Green; log shows week, on-sale date, count, the three picks, full message; the run's attached `fb-<week>.jpg` is 1080x1350 and Rick approves how it looks; **no post on the test Page** |
| T2 | Dispatch, `dry_run=false` | Green; one photo post on the test Page; permalink in the summary; Rick checks image, text, link opens the right week |
| T3 | Dispatch `dry_run=false` again, same week | Green, "already posted", **no second post** |
| T4 | Dispatch `week=2030-01-09` | Red: no rows. Rick confirms the failure email arrived |
| T5 | Dispatch with `week=` set to NEXT week (whose feed is not built yet) | Red: the news page does not show that week; nothing posted |
| T6 | Set `FACEBOOK_ENABLED=true` with the **test** Page id | Two or three real Wednesday runs post to the test Page; Rick reviews each |

### R5 — Go-live (Rick, after T6 is reviewed)

1. Generate a Page token for the **real** Page (R1 step 3); replace the secret; set `FACEBOOK_PAGE_ID`.
2. One dispatch with `dry_run=true` against the real Page id: green, shows the week, posts nothing.
3. Leave `FACEBOOK_ENABLED=true`. Read the first scheduled run's log and the post.
4. Delete the test Page (or leave it; it costs nothing).

### Rollback

Set `FACEBOOK_ENABLED=false` (stops the schedule instantly), delete a bad post by hand on Facebook.
Revoke the token by removing the app from the Page's business integrations. Nothing else depends on
this job.

---

## 6. Out of scope

Prices and descriptions on the page (Q7); Open Graph tags on `newsletter.html` (only needed for a link
card); multi-tenant config (`tenants.json`, W2) beyond keeping values in variables; Instagram;
per-title posts; distinguishing Facebook traffic past the page; F172's promo rows; any change to the
newsletter build, send or preflight; any app, SQL or Supabase change; App Review / going public with
the Meta app (not needed to post to a Page you admin, if D1 holds).

## 7. Risks

| Risk | Mitigation |
|---|---|
| Posts while the news page shows last week | `lastBuildDate`-in-week check through the Worker (step 3) fails red |
| The news page's Worker breaks (outside these repos) | Step 3 fails red, so no post points at an empty page; fixing the site is separate work |
| The spotlight lookup reveals what the shop stocks most | No counts, no rank, fixed 3, title order, current and previous week only (§ 3b, decided) |
| Double post | Week marker read from the Page before posting; no POST retries |
| Token leak in a public repo's logs | Secret masking plus explicit redaction plus a unit test asserting the token never appears |
| Token silently invalidated (password change, admin removed) | Run goes red and emails Rick |
| Meta API changes (version sunset) | Pinned version variable; a red run on sunset |
| Facebook code blocks the newsletter | Separate workflow, separate test folder; newsletter files byte-unchanged (R3 verify) |
| F135 not yet closed | R0 step 2 halts |

## 8. Execution log

**2026-10-14, first session (Rick: "go"; test Page given; wording approved).**

- **Inputs from Rick:** test Page `https://www.facebook.com/profile.php?id=61595560673871` (its Graph
  Page id is read from `/me/accounts` in R1, expected to be `61595560673871`); post wording § 4.4
  approved; § 3b exposure decided (b) + (c).
- **R0:** `weekly-pull-feed` pulled to `c0a423c5`; newsletter suite 49/49; builder, preflight and
  stamp exports as expected. **F135 is NOT closed yet**, so nothing is pushed to `weekly-pull-feed`
  until the Tue 2026-10-20 run is read (a non-bot commit there would muddy that gate's check).
- **R1b (SQL), written, NOT run:** `docs/sql/2026-10-14-fb-spotlight-rpc.sql` (`staging` `00acb3d`).
  `get_pull_feed_spotlight(p_slug, p_week_start)`: top 3 series by copies received, standard cover
  preferred, returned in title order, this week or last only, no limit argument. **Dry-run on PGlite**
  (Postgres in WASM, scratch only) against a 12-row fixture: verdict `OK`; spotlight exactly as
  predicted (Spider-Man shown by its regular cover though variants had more copies; Transformers CVR A
  over CVR B; Batman 4th and excluded; the coverless, last-week and other-shop rows never appear);
  as `anon` the function works and the table read is refused. **Six negative controls**, each red
  with its own message: no week limit, rank order, no series dedupe, a limit argument, variant
  preferred over standard (this one first passed the verdict; a check was added). Not exercised:
  Supabase itself (PGlite is Postgres 17 without Supabase's roles and default grants).
- **R2/R3 (`weekly-pull-feed`, local branch `facebook-weekly-post`, `2e1a1d1b`, not pushed):**
  `scripts/post-facebook.js`, `scripts/facebook-image.html`, `fonts/` (Anton, Archivo, OFL licenses),
  `test/facebook/post-facebook.test.mjs` (22 tests), `.github/workflows/post-facebook.yml`. **22/22
  green; five negative controls** (no token redaction, no freshness check, no dedupe, no read-back,
  dry run not the default) each turned their intended test red, script restored byte-identical.
  Newsletter suite still 49/49 and its five files byte-unchanged. Workflow YAML parsed.
- **Local end-to-end dry run against LIVE production data:** real `get_pull_feed_week` (119 rows), the
  real news-page feed through `rss-feed.rjbookstop.com` (this week, 119 items), real full-size covers;
  only the not-yet-applied spotlight lookup was stood in by three hand-picked covers. Exit 0, no Graph
  call made, a 1080x1350 PNG (~950 KB) produced and inspected. One layout fix from the inspection
  (covers top-aligned so a two-line caption does not lift one cover; covers enlarged to 312x468).
- **Found and fixed during the build:** the template's own comment spelled a placeholder, which the
  leftover-placeholder guard correctly refused; a hand-built `file://` URL replaced with
  `pathToFileURL`; `node --test` needs a file glob, not a folder (the workflow uses the glob).

- **Staging SQL APPLIED 2026-10-14 (Rick).** Verdict `OK`: `raysandjudys`, 3 picks from 3 series (AMAZING SPIDER-MAN #1001 | DNX #3 | STAR WARS: ROGUE ONE - CHIRRUT & BAZE #1), equal to the independent top 3; standard covers; title order; 3 weeks back and a non-Monday refused, last week allowed. Re-verified from outside as anon over REST: this week HTTP 200 with only title/cover_url/series_name; 3 weeks back HTTP 400 `22023`; `weekly_shipment` itself still 401 `42501`.
- **Found from that read-back:** PRH `cover_url` is stored as `.../cover/{id}`, which serves 297x450 (52 KB); `.../cover/d/{id}` serves 1400x2123. The job now asks for `/d/` (branch commit, 24/24 tests, negative control red). The builder's own comment that both forms are "the identical image" is no longer true; harmless there (it always normalises to `/d/`), not changed.

- **Production SQL APPLIED 2026-10-14 (Rick).** Pre-flight `name_taken 0`, 119 rows, `comicstore, rjbookstop`. Verdict `OK`: `rjbookstop`, the same three picks as staging, equal to the independent top 3. Re-verified as anon over REST: this week HTTP 200 (title/cover_url/series_name only); 3 weeks back HTTP 400 `22023`; `comicstore` HTTP 200 `[]`. (`weekly_shipment` read as anon is HTTP 200 `[]` on production versus 401 on staging: that is the known F150 grant difference, RLS returns no rows; not new.)
- **First real end-to-end dry run against production, real lookup:** exit 0, no Graph call, spotlight AMAZING SPIDER-MAN #1001 | DNX #3 | STAR WARS: ROGUE ONE - CHIRRUT & BAZE #1, all three PRH covers fetched at full size (`/cover/d/`), 1080x1350 PNG 779 KB, inspected: correct.

- **R1 Meta setup DONE 2026-10-14 (Rick, guided).** App "Weekly Post" (use case "Manage everything on your Page"), left in Development mode, App Review NOT submitted (not needed: Rick admins both the app and the Page). Its permissions: `pages_manage_posts`, `pages_read_engagement`, `pages_show_list` (+ defaults `business_management`, `public_profile`). User token from Graph API Explorer (Permissions tab; the Configurations tab showed "No configurations available" and was not needed), extended in the Access Token Debugger, Page token from `me/accounts`. **The test Page's API id is `1416367771558275`, not the `61595560673871` in its profile link** (newer Pages use two numbers); confirmed by Rick opening `facebook.com/1416367771558275`, which lands on `profile.php?id=61595560673871`, "Book Stop Demo", 0 followers, no posts. In `weekly-pull-feed`, read back by name with `gh`: secret `FACEBOOK_PAGE_TOKEN` (2026-10-14 23:27Z), variables `FACEBOOK_PAGE_ID = 1416367771558275`, `FACEBOOK_ENABLED = false`; the newsletter's secrets and variables untouched. **Not verified by me:** the token's Debugger readout (Type Page / Expires Never) was not reported; T2 is the first real use of the token. Graph API Explorer shows **v26.0** as current, so the script default moved to `v26.0` (branch commit).

**Owed, in order:**
1. ~~**Rick: run the SQL** on staging, then production.~~ **Done 2026-10-14, both OK.**
2. ~~**Rick: Meta setup (R1)**~~ **Done 2026-10-14.** For the TEST Page, then add the secret and variables to
   `weekly-pull-feed` (`FACEBOOK_PAGE_TOKEN` secret; `FACEBOOK_PAGE_ID`, `FACEBOOK_ENABLED=false`).
   The other variables are optional; the script's defaults are the § 4.5 values.
3. **After the F135 gate is read (Wed 10-21):** rebase `facebook-weekly-post` onto `origin/main`,
   fast-forward and push (not on a Tuesday evening), then T1-T6 (§ 5 R4) on the test Page.
4. R5 go-live after T6 is reviewed.

**2026-10-21, second session (the F135 gate closed today, so the hold is lifted).**

- **Pushed:** the branch was rebased onto `weekly-pull-feed` `main` (which had gained the newsletter's
  on-sale-date work, `800f460d` / `a74692a8`; the four builder exports the script uses were still
  there), both suites green (newsletter 76/76, Facebook 24/24), the newsletter's files byte-identical
  to `main`, then fast-forwarded to `main` (`ca8bf02d`) on a Wednesday. GitHub registered "Post to
  Facebook"; its schedule stays inert (`FACEBOOK_ENABLED=false`).
- **Local dry run against live production, real spotlight lookup:** week 2026-10-19, 133 titles,
  spotlight AMAZING SPIDER-MAN: HALLOWEEN SPECIAL #1 | CATWOMAN #92 | WONDER WOMAN #38; picture
  inspected.
- **T1 failed red twice, correctly, and found a real limit.** `GET /{page}/posts` returned **code 100 /
  subcode 33** ("does not exist, cannot be loaded due to missing permissions"). Isolated in steps:
  (1) the `Authorization: Bearer` header is read (a fake token gets 190 by header and by query, 104
  with none), so the script sends the token correctly; (2) the first secret was a token without
  access; Rick regenerated it with Book Stop Demo ticked, and the Debugger then read **Type Page,
  Page ID `1416367771558275` Book Stop Demo, Expires Never, Data Access Expires 1800367967 (about
  2027-01-19), scopes `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `public_profile`,
  granular "applies to all objects"**; secret updated 2026-10-21 14:27Z; (3) still 100/33 from
  GitHub, and **the same in Graph API Explorer with that token**: `me` returns Book Stop Demo, but
  `/{page}/posts` and `/{page}/feed` both return 100/33. **So Facebook refuses this app (Development
  mode) a read of the Page's posts even with a correct Page token.** Cause not established (the
  developer forums report the same message with the permission granted). **Posting uses a different
  permission and is untested until T2.**
- **Dedupe redesigned (`da3dc00b`):** the record of "posted for week X on Page Y" is now a **GitHub
  Actions cache entry** (`fb-posted-<page id>-<monday>`), restored with `lookup-only` before the post
  step and saved after it. The script writes `posted-<monday>.txt` the moment Facebook returns a post
  id, **before** reading the post back, and the save step runs even if the run is red, so a run that
  posted cannot be followed by a second post. Still never commits. Tests 24 to 27 (the fake now
  refuses posts/feed reads as Facebook does); two negative controls (a cache hit ignored; the record
  not written) each red, script restored byte-identical. **Known limits of the cache:** an entry not
  read for 7 days is evicted (harmless: the key is per week), and it is not visible in the UI as a
  "posted" log (the run summary is).
- **A second error of mine, caught by the T1 rerun:** the output folder was moved to `.fb-out` so
  `hashFiles()` could see it (it only searches the workspace), and `upload-artifact` skips dot folders,
  so the picture was silently not attached (`if-no-files-found: ignore` hid it). Renamed to `fb-out`
  and the setting is now `warn` (`6c69f3cb`).
- **T1 GREEN on the runner** (run `39619669616`): tests, Chrome present, week 2026-10-19, cache miss,
  picture built and attached (887 KB, identical to the local render, fonts included), message built,
  nothing posted, record step skipped.
- **Token upkeep, new:** the token never expires, but **data access ends about 2027-01-19** (90 days
  after Rick last authorised the app). After that the job fails red until the generate / extend /
  `me/accounts` steps are repeated and the secret updated (about 5 minutes). Set a reminder a week
  before, once the real Page is live.
- **Screenshot hygiene:** the Access Token Debugger puts the token in the address bar; one screenshot
  showed its first characters (truncated, not usable). Crop or blur the address bar too.

- **T2 GREEN (Rick: "Run T2"), run `39620495504`:** one photo post to Book Stop Demo,
  https://www.facebook.com/122099205141518689/posts/122099205099518689 ; Facebook returned a post id
  AND the single-post read-back worked (only the Page's post LIST is refused), so the run is green on a
  real permalink; cache saved `fb-posted-1416367771558275-2026-10-19`. The permalink's numeric ids
  differ from the Page id; that is how Facebook formats it, not a different Page.
- **T3 GREEN, run `39620659455`:** same week again: "Cache hit", "Already posted for the week of
  2026-10-19 on this Page; nothing to do", record step skipped, nothing posted.
- **T4 RED as designed, run `39620869850`** (dry run, `week=2030-01-09`): "no shipment rows ... the
  weekly shipment import has not run".
- **T5 RED as designed, run `39620926494`** (dry run, `week=2026-10-12`): "the news page shows the
  issue built 2026-10-20, not this week (2026-10-12 to 2026-10-18)". *(T5 was run with last week rather
  than next week as § 5 R4 suggested: next week's rows may not exist yet, so it would have failed on the
  rows check and never reached the freshness check.)*

- **Rick's checks, 2026-10-21 (his report):** the post is confirmed on Book Stop Demo and both links load
  the right pages; GitHub emailed "Run failed: Post to Facebook - main (6c69f3c)" for each of the two red
  runs (failed in 7 s and 10 s, 10:54 AM ET), each delivered to his Inbox and his REG MAIL folder. So the
  alert path works.

- **T6 STARTED 2026-10-21 15:57Z (Rick: "Switch it on"):** `FACEBOOK_ENABLED=true`, `FACEBOOK_PAGE_ID`
  still the TEST Page (`1416367771558275`). This week is already recorded, so the first post the
  schedule makes is Wed 2026-10-28.
- **Stale-content guards, as built (Rick asked):** (a) no shipment rows for this week: red, nothing
  posted (T4); (b) the news page's feed, read through the site's Worker, must have a `lastBuildDate`
  inside this Mon-Sun week, else red (T5); (c) the scheduled run always targets the week containing
  its own run date, and the spotlight lookup refuses any week but this one or last; (d) one post per
  Page per week (T3). **Gap:** (b) tests WHEN the feed was built, not WHICH week it holds, so a
  deliberate manual re-publish of a past week during the current week would pass it. The newsletter
  now dates each RSS item on its on-sale day (`a74692a8`), so a check on the items' dates would close
  this; not built (Rick's call). **BUILT 2026-10-21 (Rick: "build the small change"), `4d994aac`:** the
  most common item `<pubDate>` must also fall inside this week, else red ("the news page lists the
  titles for <date>, not this week ... a past week's newsletter may have been re-published"). Both feed
  formats pass (today's live feed still dates items with the build time; from the Tue 10-27 build on,
  items carry the on-sale day at noon Eastern). Tests 27 to 31; with the check removed exactly the two
  new guard tests go red. Checked against the live feed locally (green). **Not yet exercised on the
  runner:** the confirming dispatch (run `39631013636`, green) exited at "already posted" before
  reaching it; the first real exercise is the Wed 10-28 scheduled run.
- **Incident 2026-10-22, no harm:** the local `weekly-pull-feed` working copy of `post-facebook.js` and
  its test file were found rewritten at 10:13:09 to be byte-identical to the older commit `6c69f3cb`
  (both files in the same second; most likely OneDrive restoring an older copy). `origin/main` was never
  affected (the schedule runs from GitHub). Restored with `git checkout --`, both files re-checked equal
  to `origin/main`, tests 31/31. **Lesson: before editing in that folder, run `git status`; a clean
  status is the only proof the local copy is the committed one.**

**Owed now:** ~~(1) Rick looks at the post; (2) Rick confirms the failure emails~~ *(done, above)*; (3) T6: set
`FACEBOOK_ENABLED=true` with the TEST Page id and read the first scheduled runs (Wed 2026-10-28,
11-04); (4) R5 go-live (a token for the real Page, its id, a dry run, then on). Not verified: how the
post looks to a follower's feed (the Page has none), and a phone view.

- **Gate scheduled (2026-10-22): T6's first scheduled run (Wed 2026-10-28, cron 12:00 UTC, test Page) elapses
  with margin Thu 2026-10-29; reminder: routine `trig_01VoC1GtSvbeMi5Y6wNVV58m` and Google Calendar event
  `fv5qtnf1cr8hulhcdavpnje6og`, 8:00 AM EDT (12:00 UTC).**
- **Gate scheduled (2026-10-22): T6's second scheduled run (Wed 2026-11-04) elapses Thu 2026-11-05; reminder:
  routine `trig_01CLKLpVQ2ambTVH2JSZZ96G` and Google Calendar event `ena8aubk8ssumme6i97jppqbfk`, 8:00 AM EST
  (13:00 UTC, after the clocks change).** Both reminders only remind; R5 (the real Page) stays Rick's step.
  *(Both superseded 2026-10-28, see below: re-aimed at the Tuesday-evening runs.)*

**2026-10-28: the first scheduled run never started, and the post now follows the newsletter.**
- **The Wed 10-28 12:00 UTC cron did not run.** At 17:45Z (5h45m past the cron) the workflow had no
  run at all for the day, though `FACEBOOK_ENABLED` was still `true` and the workflow active (a
  disabled switch shows as a *skipped* run, not a missing one). GitHub simply never started it; the
  newsletter's own cron had fired the night before (+3h14m). So T6's first check could not happen.
- **Posted by hand instead (Rick: "run it please"):** dispatch `40738912868`, `dry_run=false`, green:
  week 2026-10-26 -> 11-01, spotlight Absolute Batman #25 Cvr A / Amazing Spider-Man #1002 / Conan the
  Barbarian #36 Cvr A, 144 titles, `Posted: https://www.facebook.com/122099205141518689/posts/122105680581518689`,
  cache key `fb-posted-1416367771558275-2026-10-26` saved. Rick checked it in a browser: "looks correct".
  This is the first real feed with on-sale item dates, so the past-week guard passed on the runner for
  the first time.
- **Timing changed (Rick: post 24 hours before in-store day, then "option 1").** A Tuesday-morning post
  cannot work: the news page only switches to the new week when the Tuesday newsletter publishes it
  (`rss.xml` commits 10-27 00:23Z, 10-20 23:40Z, 10-14 00:08Z, i.e. about 7:40-8:25 PM ET), so both feed
  guards would fail all day and the link would show last week. **Now (`weekly-pull-feed` `0b8ed69f`):**
  the post is started by `workflow_run` when **"Send Weekly Newsletter" completes**, and runs only if
  that run was `event=schedule` and succeeded (a manual newsletter run may be build-only or a dry run;
  after a manual recovery send, dispatch the post by hand). The Wednesday cron is removed. No clock or
  time zone of its own: the newsletter's Tuesday 21:00 UTC cron is the only one (5 PM EDT / 4 PM EST,
  plus GitHub's ~3 h delay), so the post should land about 7-8:30 PM ET, the night before in-store day.
  The message still reads "New comics this Wednesday, <date>!", which is right the evening before.
- **Feed wait:** the news page's Worker caches `rss.xml` 5 min (`Cache-Control: public, max-age=300`,
  measured) and GitHub Pages up to 10, so on the triggered run (`FEED_WAIT_MINUTES=20`; 0 for manual
  runs) the script re-checks the feed once a minute before failing. Job timeout 10 -> 30 min.
  Tests 31 -> 34; with the wait disabled the three new ones go red. A dry dispatch on the new file
  (`40745823188`) was green (34/34, `FEED_WAIT_MINUTES: 0`, stopped at "already posted").
  **Not yet exercised:** the `workflow_run` trigger itself (only a scheduled newsletter run can start
  it) and the wait on a real lag. First real run: **Tue 2026-11-03 evening.**
- **Gates re-aimed (2026-10-28):** `trig_01CLKLpVQ2ambTVH2JSZZ96G` + calendar `ena8aubk8ssumme6i97jppqbfk`
  now fire **Wed 2026-11-04 8:00 AM EST** to read the Tue 11-03 run; `trig_01VoC1GtSvbeMi5Y6wNVV58m` +
  calendar `fv5qtnf1cr8hulhcdavpnje6og` now fire **Wed 2026-11-11 8:00 AM EST** to read the Tue 11-10
  run and, if both are good, plan R5. Both still only remind.

**2026-11-04: the first newsletter-triggered post worked (read from the run logs).** Newsletter run
`41751136309` (`event=schedule`, started 01:01Z, green) was followed at 01:06Z by Facebook run
`41751666166` (`event=workflow_run`, green): `Cache not found` for `fb-posted-1416367771558275-2026-11-02`,
`FEED_WAIT_MINUTES: 20`, no "checking again" line (the news page was already current, so the wait was
not exercised), `Facebook post: week 2026-11-02 -> 2026-11-08`, spotlight Absolute Superman #25 Cvr A /
Batman #15 Cvr A / DNX #4, `Posted: https://www.facebook.com/122099205141518689/posts/122108217411518689`,
cache key saved. About 9:06 PM ET Tuesday. **Rick: "This ran as expected"** and asked to go live (R5)
without waiting for the 11-10 run. **Also seen:** the removed Wednesday cron's 10-28 run DID start, at
17:59Z (about 6 hours late, from the file as it stood before `0b8ed69f`), and stopped at "Already posted"
because of the manual post, so the dedupe check worked on a real duplicate.
**Not verified:** how the post looks to someone who is not an admin of the app or the Page (see R5).

**2026-11-04, R5 started (Rick).** He generated a Page token for Ray & Judy's real Page (Edit settings
on the login dialog to add the Page) and updated `FACEBOOK_PAGE_TOKEN` (16:16Z) and `FACEBOOK_PAGE_ID`
(16:17Z, now `10241219057960883`). Dry run `41865812089` green: 34/34, `Cache not found` for
`fb-posted-10241219057960883-2026-11-02`, week 11-02 -> 11-08, picture 1080x1350 built, message "New
comics this Wednesday, Nov 4! 90 new arrivals", nothing posted. **A dry run never calls Facebook, so the
token and Page id are proven only by the first real post** (Rick's Debugger check read Type Page /
Expires Never). Not yet confirmed: that `10241219057960883` is Ray & Judy's Page; the first post shows it.
*(Superseded below: it was not.)*

**2026-11-04, FIRST REAL POST ON RAY & JUDY'S PAGE (R5), after three refusals.** Runs `41867504901` and
`41868526768` failed `(#200) This endpoint is deprecated since the required permission publish_actions is
deprecated`: `10241219057960883` was not a Page. Rick then supplied the Page id `218209818226021` (set by
me, 16:44Z); run `41870513667` failed `(#200) The permission(s) publish_actions are not available`: right
Page, but the secret held a USER token. Rick saved the Page's own token from its `me/accounts` entry
(16:47Z); run `41871121394` green: `Posted: https://www.facebook.com/1786816593453288/posts/1786816563453291`,
cache key `fb-posted-218209818226021-2026-11-02` saved. Each refusal posted nothing and saved no record.
**Lesson for the next token (and for the R5 steps): the two #200 messages tell the two mistakes apart.**
"endpoint is deprecated" = the id is not a Page; "permission(s) publish_actions are not available" = a
user token, not the Page's token. Use the `id` AND the `access_token` from the SAME `me/accounts` entry.
**Not verified:** how the post looks to a follower who is not an admin of the app or the Page (the app is
still in Development mode); Rick to open it signed out or from another account.

**2026-11-10, FIRST AUTOMATIC POST TO THE REAL PAGE FAILED (Rick: "Facebook post was not delivered").**
The trigger worked: scheduled newsletter run `42935592075` (started 00:59Z Wed 11-11, green) started
"Post to Facebook" run `42936326810` at 01:05Z, which built the picture (week 2026-11-09 -> 11-15, 118
arrivals, spotlight AMAZING SPIDER-MAN #1003 | CAPTAIN AMERICA #17 | SUPERGIRL #19 CVR A SOPHIE CAMPBELL)
and was refused by Facebook: `HTTP 401 code 190 Error validating access token: Session has expired on
Wednesday, 04-Nov-26 10:00:00 PST`. Red run, nothing posted, no posted record saved, picture attached.
**Cause: the token saved 2026-11-04 16:47Z was a SHORT-LIVED Page token.** A Page token copied from
`me/accounts` while Graph API Explorer holds the short-lived user token expires with that user token
(about 1-2 hours); only one taken AFTER extending the user token (Access Token Debugger, "Extend Access
Token") reads Expires Never. The 2026-11-04 entry above says "Rick's Debugger check read Type Page /
Expires Never", and the final token was never debugged; **my wrap-up then said "the Page token never
expires", which was wrong for the token actually saved.** The test Page's token (2026-10-21) was made
with the extend step and did not expire.
**Fix steps (Rick, about 5 minutes):** (1) Graph API Explorer, app Weekly Post, User Token, the three
permissions (§ 4.5), Generate Access Token, Ray & Judy's Page ticked; (2) Access Token Debugger: paste
it, **Extend Access Token**, copy the long-lived user token; (3) Graph API Explorer: paste the
long-lived token, `GET me/accounts`, take the `access_token` from the entry whose `id` is
`218209818226021`; (4) **Debugger on THAT token: Type Page, Page ID 218209818226021, Expires Never**
(any expiry time means the wrong token); (5) save it to `FACEBOOK_PAGE_TOKEN`; (6) run "Post to
Facebook" by hand with dry_run off to post this week.
**Two traps hit doing it:** `me/accounts` returned `(#100) Tried accessing nonexisting field
(accounts)`, which means the token in the box was a Page token (`me` is then the Page), so the token
extended in step 2 must be checked to read **Type: User** first; and "Ray & Judy's Page ticked" means the
Facebook pop-up after Generate Access Token ("Edit settings" shows the Pages with checkboxes), not the
"User or Page" drop-down, which stays on User Token.
**Fixed 2026-11-11 (Rick).** New token saved 13:44:55Z (read back with `gh secret list`); Rick's Debugger
check read Type Page, Page ID 218209818226021, Expires Never. Hand run `43032194163` (dry_run off)
green: `Cache not found` for `fb-posted-218209818226021-2026-11-09`, week 2026-11-09 -> 11-15, same
spotlight and "New comics this Wednesday, Nov 11! 118 new arrivals", `Posted:
https://www.facebook.com/1786816593453288/posts/1795201532614794`, cache key saved. Posted on in-store
day morning (about 08:47 ET) instead of the evening before. ~~**Not verified:** the token's data-access
expiry date (needed for the renewal reminder); that a follower who is not an admin can see the post;
the next automatic run (Tue 11-17).~~ *(The first two answered below; the third is gated.)*
**Rick, same day:** Debugger "Data Access Expires 1802180175 (in about 3 months)" = **Tue 2027-02-09
13:36Z (08:36 ET)**; "It is now visible on Page" (his words; whether he looked signed out or as a
non-admin is not stated, so the Development-mode visibility question is answered only as far as that).
**TOKEN CHECK BUILT (Rick: "self-check = yes"), `weekly-pull-feed` `main` `27e945a3`.** Every run with
a token, dry runs included, first asks `GET /debug_token?input_token=...` (Authorization header, the
token also in that one query string, which the endpoint requires; never printed). **Stops before
posting** (red, nothing built): not valid (the 11-10 failure), type not PAGE (a user token), `profile_id`
not `FACEBOOK_PAGE_ID`, or data access already ended. **Posts, then ends red** so GitHub emails Rick:
a short-lived token (`expires_at` > 0, the 11-04 token) or data access ending within 14 days (so the
Tue 2027-01-26 run goes red). A dry run no longer "never calls Facebook" when a token is set: it makes
this one read. Tests 34 -> 44; three older tests that asserted no Facebook call at all on a stale news
page now exclude this read (their point, nothing posted, is kept); two negative controls (check
removed: 9 red; a warning never turns the run red: 3 red), script restored byte-identical; newsletter
tests 78/78. **Real check on Facebook from a branch dry run** (`43033493262`, before the fast-forward):
`Token: the Page's own token, never expires, data access until 2027-02-09`, matching Rick's Debugger,
then `Already posted` for this week (correct). So `debug_token` answers with a Page token as its own
access token. **Not verified:** a real red from the check (only the fakes exercised the stop and warn
paths); that `profile_id` is present for this Page (the check skips it when absent).
Gate scheduled (2026-11-11): first automatic post with the new token and the check, Tue 2026-11-17
evening; reminder: routine `trig_01W8E8qxfLdokDT6ZbwrnDA1` + calendar `cfo5qigbavhthoot7ln4s4ubhc`,
Wed 2026-11-18 8:00 AM ET.
Gate scheduled (2026-11-11): token data access ends Tue 2027-02-09 08:36 ET; renew the week before;
reminder: routine `trig_01X4oEhe77TFx9AjWqmpXJxN` + calendar `6tbia23ul69g13b9q8ne88h0ts`, Tue
2027-02-02 8:00 AM ET (both routines remind only; their default-attached connectors were removed).
**VISIBILITY CHECKED 2026-11-11 (Rick, screenshots): the app's posts are NOT public.** Signed in as an
admin the Nov 11 post shows ("Published by Weekly Post", globe = Public; the "Only people who manage this
Page can see who published" tooltip is about the attribution line only). **Signed out, the newest post shown
is "November 3 at 8:28 PM", the NOV 4 picture**, which is not the job's post (the job's Nov 4 post was
16:48Z Nov 4, 11:48 ET), so it is read as Rick's own hand post; that also explains the two NOV 4 pictures in
the Photos panel. So neither app post (Nov 4, Nov 11) reaches the public: **the Weekly Post app is in
Development mode, where content an app publishes is visible only to people with a role on the app**
(Meta's rule as I understand it; not quoted from a Meta page this session). This was the open R5 item.
**Fix, Rick:** developers.facebook.com/apps, Weekly Post, App settings, Basic: Privacy Policy URL and
data-deletion instructions URL `https://pulllist.app/privacy.html`, a Category; then App Mode
Development to Live (or Publish in the left menu). App Review is not expected to be needed (Rick has a
role on both the app and the Page). **Not established:** whether the two existing posts become public
when the app goes Live, or must be re-posted; whether the token survives the mode switch (a dry run's
token check will show it).

**2026-12-02, read from the runs (Rick: "The post failed to reach the Production page and the date was wrong on the graphic").**
(1) **The automatic posts DID run and post, to the real Page:** Tue 11-17 run `44225863158` (week 11-16, "Nov 18!", 113
arrivals, `Posted: .../posts/1803977088403905`) and Tue 11-24 run `45543865625` (week 11-23, "Nov 25!", 104 arrivals,
`Posted: .../posts/1813172670817680`), each with the token check reading "never expires, data access until 2027-02-09".
**The public cannot see them:** Rick's signed-out view still shows his own NOV 4 hand post (Nov 3, 8:28 PM) as the newest,
so the "wrong date" is the newest post the public CAN see, not a wrong picture. The Weekly Post app is still in
Development mode (Publish needs Meta Business verification, 2026-11-11 entry); whether verification was started is not
recorded. (2) **This week's newsletter cron started about 19.5 hours late:** scheduled run `46926661813` started
Wed 2026-12-02 16:33:59Z and sent by 16:38:45Z (82 titles, feed commit `0161e7d3`). **"Post to Facebook" had NOT
started by 16:55Z**, 16 minutes after it finished (earlier weeks started within about 5 minutes); cause not established.
(3) Dry run `46929686559` (posts nothing) built this week's picture: DEC 2, 82 new arrivals, Infernal Hulk vs.
Avengers #1 | Iron Man #12 | Maximum X-Men #1, token check green, cache key `fb-posted-218209818226021-2026-11-30` not
present. Downloaded for a hand post.

**2026-12-03: Meta Business verification submitted, status "In review" (Rick).** The app's Publish step required
"Business verification for Weekly Post"; Rick submitted it and the status reads "Your business verification application
is being reviewed by Meta." **Submitted with the shop's own details throughout** (Rick: business name, address, web
address rjbookstop.com, and the phone used for the code); only the app's policy links (App settings, Basic) point at
`pulllist.app/privacy.html`, which does not mention Facebook or the Weekly Post app. If Meta raises the policy, the fix is
a short paragraph there (PULLLIST publishes the shop's posts on its behalf; collects nothing about viewers), staging then
production. Nothing to do until it reads Verified (Meta says minutes to about 2 weeks). **Correction to
item (2) above:** "Post to Facebook" DID start, at 16:56:01Z (run `46929955917`, `workflow_run`), about a minute after I
looked, i.e. about 17 minutes after the newsletter finished. It posted this week's picture to the real Page
(`Posted: .../posts/1822809363187344`; DEC 2, 82 arrivals, token check green), so the cache record for week 2026-11-30 now
exists and a rerun would not double-post. Like Nov 11, 18 and 25 it is hidden from the public while the app is in
Development mode. So **five app posts are hidden: Nov 4, Nov 11, Nov 18, Nov 25, Dec 2** (the Nov 4 one is the app's
first, run `41871121394`). **Plan once Verified:** Rick deletes those five on the Page (they would be out of date if
switching to Live made them public; whether it does is not established), then clicks Publish; then a dry run of
"Post to Facebook" confirms the token survived the switch; then Rick checks the Page signed out after the next Tuesday
post. Automatic posting stays on meanwhile (Rick has not asked to pause it); each Tuesday adds one more hidden post to
delete.

**2026-12-03, later: Verified, then Published (Rick).** Business verification read **Verified** the same day, and Rick
reported "Successfully published app." Plan agreed beforehand: delete the four OLD app posts (Nov 4 `1786816563453291`,
Nov 11 `1795201532614794`, Nov 18 `1803977088403905`, Nov 25 `1813172670817680`, all under
`facebook.com/1786816593453288/posts/`) and **keep Dec 2** (`1822809363187344`, this week's, still correct), because it
shows whether publishing makes an earlier hidden post public. Every Post to Facebook run since 11-03 was read: those five
are the only app posts on the real Page (run `41751666166` posted to the TEST Page). **Dry run `47149086354` after
publishing:** token check green ("the Page's own token, never expires, data access until 2027-02-09"), then "Already
posted for the week of 2026-11-30 on this Page; nothing to do", so publishing did not break the token and the week's
record holds. **Not yet established:** that the four old posts were deleted (not reported); whether the Dec 2 post is
now visible signed out (Rick's check). If it is not, delete it and repost this week: clear the cache entry
`fb-posted-218209818226021-2026-11-30`, then run the workflow with `dry_run` off (needs Rick's go). The first automatic
post as a Live app is Tue 2026-12-08 evening.

**2026-12-09: the first automatic post as a Live app is PUBLIC (Rick: "auto published on Facebook with public
visability").** Read from the runs: the Tue 2026-12-08 newsletter cron started about **8 hours late** (scheduled run
`48234905643`, started Wed 2026-12-09 05:17:38Z, 5m20s, green), and "Post to Facebook" followed at 05:23:02Z (run
`48235590808`, `workflow_run`, 27 s, green). Its log: week 2026-12-07 to 12-13; cache key
`fb-posted-218209818226021-2026-12-07` not found, so it posted; token check "the Page's own token, never expires, data
access until 2027-02-09"; spotlight AMAZING SPIDER-MAN #1005 | CAPTAIN AMERICA #18 | X-MEN #42; picture 1080x1350,
814 KB; `Posted: https://www.facebook.com/1786816593453288/posts/1831148785686735`; the cache record was saved under that
key, so a rerun this week posts nothing. **Rick reports the post is visible to the public**, which closes the visibility
problem open since 2026-11-11: publishing the app was the fix, and the token survived it. His words do not say how he
checked (signed out, or from another account). **Later the same day, Rick: "Cleanup done"**, i.e. the four old hidden
app posts (Nov 4, 11, 18, 25) are deleted (his report; the Page was not read here). **Still not established:** whether the
Dec 2 post became public on Publish. **Nothing else is owed:** automatic posting
continues every Tuesday after the newsletter; the token's data access ends Tue 2027-02-09 and the renewal reminder is set
for Tue 2027-02-02. The newsletter cron's start delay keeps growing (about 19.5 h on 12-02, about 8 h on 12-08); it delays
the post but does not stop it.

## References

`docs/weekly-newsletter-architecture.md` · `docs/f135-decouple-feed-publish.md` ·
`docs/technical-reference.md` § 13 F96, F98, F100, F106, F131, F135, F172 · Meta: Graph API v2.11
changelog (link-post customisation), Groups API removal (v19, 2024-04-22).
