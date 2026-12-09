# Top Picks cover images in emails: keep, re-host or drop

**STATUS:** NOTE, decision pending (Rick) · written 2026-12-07 (agent batch 2, NOTES a) · no code, no setting changed · findings: none (no ID consumed)

## The question

Since Top Picks S6 (2026-11-24) the arrivals and catalog emails carry up to four cover images per pick block.
The images load straight from the distributors' servers: `media.lunardistribution.com` (all Lunar rows) and
`images.penguinrandomhouse.com` (PRH rows). Before S5 the arrivals email had no images at all.

Two signals, both recorded in `docs/top-picks-emails-and-notification-settings.md` § 6 (step 8) and
`docs/technical-reference.md` § 13 F152:

- **Resend's insight on the send:** "Host images on the sending domain"; images on another domain "may look
  suspicious to some receivers, particularly Gmail". It is raised per email, so it will appear on every
  email with picks.
- **Rick's own Hotmail copy landed in Junk** on 2026-11-24, with SPF, both DKIM signatures and DMARC passing
  (`SCL 5`, `BCL 0`, `RF:JunkEmail`): a content or reputation verdict, not authentication. Whether the new
  images caused it is **not established**; the discriminating check (where the 2026-11-17 email without
  picks landed in the same mailbox) is still open.

## Options

| | What changes | Cost | Deliverability effect | Effort |
|---|---|---|---|---|
| **1. Keep as is** | Nothing | $0 | Resend's warning stays on every send; the Junk question stays open | None |
| **2. Proxy on our own domain** | A small Cloudflare Worker or Pages Function on a `pulllist.app` path (for example `pulllist.app/cover/<catalog id>`) looks up the row's `cover_url`, fetches it from the distributor once and serves it from Cloudflare's cache. The emails point at that path | $0 on the Workers free plan at this volume (tens of emails a week) | Images come from the sending domain, which is what Resend asks for | Small: one function, one URL change in the two picks blocks, a harness check that the proxy refuses any host but the two distributors (or it becomes an open proxy) |
| **3. Copy covers to our own storage** | When a title becomes a pick, copy its cover once into a bucket and store the copy's URL | **Cloudflare R2:** first 10 GB-month free, then $0.015 per GB-month, egress free. **Supabase Storage:** 1 GB on the Free plan, 100 GB on Pro, $0.0213 per GB-month over that; egress is metered separately | Same as option 2 | Medium: a copy step, a new column or path rule, a clean-up rule when the catalog month is purged |
| **4. Drop the images** | The picks block lists titles with no covers | $0 | Removes the third-party hosts entirely; returns the email to its pre-S5 shape | Small: one template change in each of the two functions. The block becomes plainer and probably less effective |

Size check for option 3: a month holds about 2,000 rows with covers, and a cover is typically tens of
kilobytes, so even copying every cover is well under 1 GB a month. Only the picks actually sent need copying,
which is far fewer.

## Recommendation

**Option 2, the proxy**, if the Junk check shows the images matter or Rick wants Resend's warning gone. It
meets Resend's advice at no running cost, needs no storage or clean-up, and the cover stays the distributor's
current image. Build it on staging first, with the host allowlist and a size cap, and send a test email to
one Gmail and one Outlook mailbox before and after.

**Before building anything:** do the open discriminating check (where the 2026-11-17 arrivals email, which
had no images, landed in the same Hotmail mailbox). If it is also in Junk, the images are not the cause, and
option 1 is reasonable for now.

## Not checked

- Whether the distributors' terms say anything about re-serving their images (both are supplied for
  retailers to promote the titles; nothing found that forbids it, but nothing was read either).
- Image Transformations or Cloudflare Images were not priced; resizing is not needed for four thumbnails.

Prices read 2026-12-07 from Cloudflare's R2 pricing page and Supabase's Storage pricing page.
