# Where shops' import mail should go: an `in.pulllist.app` address or another

**STATUS:** NOTE, decision pending (Rick) · written 2026-12-07 (agent batch 2, NOTES b) · no DNS, mail or setting changed · findings: none (no ID consumed)

## The question

The 2026-11-30 import redesign gives each shop its own import address, Lunar first: the distributor's
files arrive by email and the import starts from them, instead of Rick running the scripts by hand. This
note answers only where that mail should land. **The redesign itself is not recorded in this repo**, so
the details below assume only "mail with attachments arrives, one address per shop".

## What exists today

- `pulllist.app` is registered at Namecheap with DNS on Cloudflare (`docs/f99-sender-domain-consolidation.md`).
- The apex already has MX records for Namecheap's mail forwarding (`docs/f99-resend-discovery.md`).
  Pointing the apex at a new inbound service would break that forwarding.
- Outbound mail goes through Resend from `send.pulllist.app` (SPF) and `pulllist.app` (DKIM). An inbound
  subdomain does not touch either.

## Options

| | How mail arrives | Cost | Needs | Fit |
|---|---|---|---|---|
| **1. `in.pulllist.app` on Cloudflare Email Routing + an Email Worker** | MX for `in.pulllist.app` points at Cloudflare; a route for `*@in.pulllist.app` hands each message to a Worker, which reads the shop from the address (for example `rjbookstop@in.pulllist.app`), stores the attachment and calls an Edge Function | Email Routing is offered on the Workers Free plan | Cloudflare's subdomain routing (documented), a Worker that parses MIME, a size limit check on Lunar's files | Good: same vendor as Pages, no new account, the apex MX stays as is |
| **2. `in.pulllist.app` on Resend Inbound** | MX for the subdomain points at Resend; Resend posts each message to a webhook (an Edge Function) with attachment metadata and temporary download URLs | Not priced on the pages read; check the plan before choosing | Resend receiving on a verified domain, one webhook | Good: one mail vendor for both directions, attachments already parsed |
| **3. A mailbox the scripts poll** (for example a Gmail or Namecheap address read over IMAP) | The import script logs in and reads new mail | $0 to a few dollars a month | A stored mailbox password in the scripts `.env`, a poll schedule | Poor: a password to guard, polling delay, and it ties imports to Rick's machine, which the redesign is meant to remove |
| **4. Resend's own `<id>.resend.app` address** | Works with no DNS at all | As option 2 | Nothing | Fine for a test, poor for shops: the address names Resend, not PULLLIST |

## Recommendation

**`in.pulllist.app`, with option 1 (Cloudflare Email Routing and a Worker) as the first choice and option 2
as the fallback.** A subdomain keeps the apex's existing MX untouched, reads well to a distributor
(`rjbookstop@in.pulllist.app`), and gives a clean line between mail people read and mail machines read.
Cloudflare is already where the DNS and Pages live and costs nothing at this volume; Resend Inbound is the
quicker build if its plan includes receiving.

Whichever is chosen, the receiving end should:

- accept mail only from the distributor's known sending domain for that shop (and treat a mismatch as a
  report, never an import);
- store the raw attachment first and import second, so a failed import can be re-run without asking the
  distributor to resend;
- answer nothing automatically to the sender.

## Needs from Rick

- The 2026-11-30 redesign's record (which file types Lunar sends, how often, and how large), so the size
  limit can be checked against the chosen service.
- The choice between options 1 and 2. No DNS record is added until then.

## Not checked

- Resend Inbound pricing and plan limits (not on the pages read).
- Cloudflare Email Routing's message size limit for Lunar's files (on a separate limits page, not read).

Read 2026-12-07: Cloudflare Email Routing configuration and FAQ pages, Resend's receiving documentation.
