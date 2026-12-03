/**
 * convert-paper-customer — admin-only Edge Function (customer engagement S1,
 * docs/customer-engagement-paper-to-app.md)
 *
 * Turns a PAPER customer (an admin-managed account with a made-up address
 * @paper.pulllist.local) into a normal app customer IN PLACE, then emails them a
 * link to set a password and sign in. Nothing moves between accounts: the same
 * auth user and profile row keep their reservations, subscriptions and history,
 * so F13 (history lost when an account is deleted) and F181 (claim-paper-customer
 * never checks the shop) do not apply to this path.
 *
 * Three modes, one endpoint:
 *   convert  { paper_user_id, email, phone? }                 admin only
 *   resend   { resend: true, user_id }                        admin only — the
 *                                                              link again, for an
 *                                                              account this
 *                                                              function already
 *                                                              converted
 *   claim    { code, email, turnstileToken, honeypot }        PUBLIC (S5) — a
 *                                                              bag-slip QR code,
 *                                                              gated by Turnstile
 *                                                              + a honeypot, not
 *                                                              an admin session
 *
 * Auth: in-body, as create-paper-customer does, for convert/resend. The caller's
 * own token is checked against /auth/v1/user, then their profile must be an
 * admin. Deployed with --no-verify-jwt (a brand-new function, so there is no
 * live setting to preserve; F93 asks that the flag be stated explicitly) — this
 * is also what makes the public claim mode possible on the SAME function: the
 * platform gateway requires no Authorization header at all, and the body
 * dispatch below (customer engagement S5) runs BEFORE the admin lookup, so a
 * claim request with no token in no way touches that check. Unlike
 * create-paper-customer there is NO fallback to FOUNDING_TENANT_ID on the admin
 * paths: an admin whose profile has no tenant is refused, because a fallback
 * here would let the shop check below pass against the wrong shop.
 *
 * claim mode (S5, docs/customer-engagement-paper-to-app.md § S5) spends a row
 * from public.paper_claim_codes (docs/sql/2026-11-14-s5-paper-claim-codes.sql) —
 * a 60-day, one-per-paper-customer code an admin generates via
 * admin_get_paper_claim_codes() and prints on the bag slip (D7). A valid code
 * converts the SAME account in place, same as the admin's convert mode, but to
 * status = 'pending' (D6) with signup_source = 'slip' — no email is sent here;
 * the admin approves from the existing Pending Accounts panel and
 * approve-customer sends the sign-in link from there. Every failure (unknown
 * code, used, expired, taken email) answers with the same generic denial — see
 * claimDenied() below for why.
 *
 * What the live staging probe showed about GoTrue (plan section 6, 2026-11-13):
 *   - admin update-user with { email, email_confirm: true } keeps the user id.
 *   - A taken address is HTTP 500 with Postgres code 23505 (users_email_partial_key),
 *     NOT a 4xx and NOT error_code email_exists; the refused change leaves the user
 *     untouched. This file recognises that shape itself.
 *   - generate_link type 'recovery' works for the new address (F153); 'invite' would
 *     fail email_exists, and 'magiclink' would CREATE a user for an unknown address.
 *   - user_profiles.email does not follow the auth email (F25), so it is written here.
 *
 * Required env vars: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
 *   RESEND_API_KEY, MAIL_FROM_EMAIL, APP_BASE_URL (optional; defaults to
 *   https://pulllist.app), TURNSTILE_SECRET_KEY (claim mode only — convert/resend
 *   never read it; its absence 503s claim requests but leaves the admin paths
 *   untouched).
 */

const APP_BASE_URL  = Deno.env.get('APP_BASE_URL') ?? 'https://pulllist.app'
const APP_INDEX_URL = `${APP_BASE_URL}/index.html`

const MAIL_FROM_EMAIL = Deno.env.get('MAIL_FROM_EMAIL') ?? 'noreply@mrcyberrick.us'

// ── F72 G-F shared tenant-identity block — BEGIN ─────────────────────────────
// Byte-identical in approve-customer, convert-paper-customer, invite-customer,
// notify-arrivals, notify-customers, reset-password and send-my-list; a test
// checks the seven copies match (test/store-contact-mail.test.mjs; first gated
// in docs/f72-g-f-mail-and-signup-gate.md, V2). Every tenant's own display_name
// is shown, both tiers; plan = 'pro' adds the shop's own street address and
// phone, read from its tenants row (store contact S2,
// docs/store-contact-and-colors.md). An empty field omits its part, and there is
// no fallback to any other shop's details. On any lookup failure the mail says
// PULLLIST, never MAIL_FROM_NAME (that secret holds the founding tenant's name,
// so falling back to it re-leaks it).
const PLATFORM_NAME = 'PULLLIST'

type TenantIdentity = {
  storeName: string
  isPaid: boolean
  location: string
  contactPhone: string
  postalAddress: string
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

// The display name inside a "Name <address>" From header: drop characters
// that would break the header.
function mailFromName(t: TenantIdentity): string {
  return t.storeName.replace(/[<>"\r\n]/g, '').trim() || PLATFORM_NAME
}

// The paid footer's contact text: the escaped non-empty parts of [street
// address, phone] joined with ' &middot; '. Empty when both are blank, and the
// caller then omits its contact line. `address` lets an email that must print a
// postal address (the catalog email; the arrivals email when it carries picks)
// pass tenants.location when the street address is blank.
function paidContactHtml(t: TenantIdentity, address: string = t.postalAddress): string {
  return [address, t.contactPhone]
    .filter(s => s)
    .map(s => escapeHtml(s).replace(/"/g, '&quot;').replace(/'/g, '&#39;'))
    .join(' &middot; ')
}

async function fetchTenantIdentity(
  supabaseUrl: string | undefined,
  serviceKey: string | undefined,
  tenantId: string | null | undefined,
): Promise<TenantIdentity> {
  const fallback: TenantIdentity = { storeName: PLATFORM_NAME, isPaid: false, location: '', contactPhone: '', postalAddress: '' }
  if (!supabaseUrl || !serviceKey || !tenantId) return fallback
  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/tenants?id=eq.${encodeURIComponent(tenantId)}&select=display_name,plan,location,contact_phone,postal_address`,
      { headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, Accept: 'application/json' } },
    )
    if (!res.ok) return fallback
    const rows = await res.json()
    const row = Array.isArray(rows) ? rows[0] : undefined
    if (!row) return fallback
    return {
      storeName:     (typeof row.display_name === 'string' && row.display_name.trim()) ? row.display_name : PLATFORM_NAME,
      isPaid:        row.plan === 'pro',
      location:      typeof row.location === 'string' ? row.location.trim() : '',
      contactPhone:  typeof row.contact_phone === 'string' ? row.contact_phone.trim() : '',
      postalAddress: typeof row.postal_address === 'string' ? row.postal_address.trim() : '',
    }
  } catch (err) {
    console.warn('fetchTenantIdentity: lookup failed', String(err))
    return fallback
  }
}
// ── F72 G-F shared tenant-identity block — END ───────────────────────────────

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const PAPER_DOMAIN = '@paper.pulllist.local'
const UUID_RE  = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Deliberately narrow: no '*' (PostgREST turns it into a LIKE wildcard), no
// commas, spaces or brackets. Characters a real address may carry that this
// refuses are rare enough that the admin can pick another address.
const EMAIL_RE = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/

// LIKE metacharacters in a typed address must match themselves ('_' and '%').
function likeEscape(s: string): string {
  return s.replace(/[\\%_]/g, (c) => '\\' + c)
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const SUPABASE_URL        = Deno.env.get('SUPABASE_URL')
    const SUPABASE_ANON       = Deno.env.get('SUPABASE_ANON_KEY')
    const SUPABASE_SERVICE    = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const RESEND_API_KEY      = Deno.env.get('RESEND_API_KEY')
    const TURNSTILE_SECRET_KEY = Deno.env.get('TURNSTILE_SECRET_KEY')

    if (!SUPABASE_URL || !SUPABASE_ANON || !SUPABASE_SERVICE) {
      console.error('convert-paper-customer: missing SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY')
      return json({ error: 'Server is not configured' }, 500)
    }
    const svc = {
      Authorization:  `Bearer ${SUPABASE_SERVICE}`,
      apikey:         SUPABASE_SERVICE,
      'Content-Type': 'application/json',
    }

    // ── Body FIRST, before any auth check ─────────────────────
    // The S5 claim mode below is PUBLIC (a bag-slip code + Turnstile, no
    // admin session, and often no Authorization header at all) — the
    // caller's token can only be checked once the mode is known, so
    // dispatching on the parsed body has to happen ahead of the admin
    // lookup that every other mode still requires.
    let body: Record<string, unknown>
    try {
      body = await req.json()
    } catch {
      return json({ error: 'Invalid request body' }, 400)
    }

    // ── CLAIM (S5, public): a bag-slip code converts its own account ──
    if (typeof body.code === 'string' && body.code.trim() !== '') {
      return await handleClaim(SUPABASE_URL, svc, TURNSTILE_SECRET_KEY, body)
    }

    // ── Everything below requires an admin, with a shop ───────
    const authHeader = req.headers.get('Authorization') || ''
    const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: authHeader, apikey: SUPABASE_ANON },
    })
    const userData = await userRes.json().catch(() => ({}))
    if (!userRes.ok || !userData.id) return json({ error: 'Unauthorized' }, 401)

    const profileRes = await fetch(
      `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${encodeURIComponent(userData.id)}&select=is_admin,tenant_id`,
      { headers: { Authorization: authHeader, apikey: SUPABASE_ANON, Accept: 'application/json' } },
    )
    const profiles = await profileRes.json().catch(() => null)
    if (!Array.isArray(profiles) || !profiles[0]?.is_admin) return json({ error: 'Forbidden — admin only' }, 403)

    const callerTenantId: string | undefined = profiles[0].tenant_id
    if (!callerTenantId) return json({ error: 'Forbidden — no shop on this admin profile' }, 403)
    const actorId: string = userData.id

    const isResend = body.resend === true

    // ── RESEND: the link again, for an account this function converted ──
    if (isResend) {
      const userId = typeof body.user_id === 'string' ? body.user_id.trim() : ''
      if (!UUID_RE.test(userId)) return json({ error: 'user_id is required' }, 400)

      // Same shop, no longer paper, and carrying the conversion stamp. Anything
      // else (another shop's customer, an ordinary sign-up) is a 404.
      const rows = await readProfiles(SUPABASE_URL, svc,
        `id=eq.${userId}&tenant_id=eq.${callerTenantId}&is_paper=eq.false&converted_from_paper_at=not.is.null`,
        'id,full_name,email')
      const prof = rows?.[0]
      if (!prof) return json({ error: 'Converted customer not found' }, 404)

      const sent = await linkAndSend(SUPABASE_URL, svc, RESEND_API_KEY, callerTenantId, prof.email, prof.full_name)
      if (sent) await logEvents(SUPABASE_URL, svc, [
        eventRow('invite_sent', actorId, callerTenantId, { target_user_id: userId, via: 'resend' }),
      ])
      return json({ success: true, user_id: userId, invite_sent: sent })
    }

    // ── CONVERT ──────────────────────────────────────────────
    const paperId = typeof body.paper_user_id === 'string' ? body.paper_user_id.trim() : ''
    const email   = typeof body.email === 'string' ? body.email.trim() : ''
    const phone   = typeof body.phone === 'string' ? body.phone.trim() : ''

    if (!UUID_RE.test(paperId)) return json({ error: 'paper_user_id is required' }, 400)
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) return json({ error: 'A valid email address is required' }, 400)
    if (email.toLowerCase().endsWith(PAPER_DOMAIN)) return json({ error: 'Enter the customer\'s real email address' }, 400)
    if (phone.length > 40) return json({ error: 'Phone is too long (40 characters)' }, 400)

    // The paper profile, read WITH the caller's shop and is_paper = true: a
    // customer of another shop, an app customer, or an unknown id all read the same.
    const paperRows = await readProfiles(SUPABASE_URL, svc,
      `id=eq.${paperId}&tenant_id=eq.${callerTenantId}&is_paper=eq.true`,
      'id,full_name,email,phone,status')
    const paper = paperRows?.[0]
    if (!paper) return json({ error: 'Paper customer not found' }, 404)

    // Is the address already an account? Looked up on the profile copy first so the
    // page can offer Claim for a same-shop account (D2). An account in another shop
    // is answered with a bare 409: it must not reveal who that customer is.
    const dupRows = await readProfiles(SUPABASE_URL, svc,
      `email=ilike.${encodeURIComponent(likeEscape(email))}&id=neq.${paperId}`,
      'id,full_name,tenant_id', 10)
    if (dupRows && dupRows.length) {
      const mine = dupRows.find((r: { tenant_id: string }) => r.tenant_id === callerTenantId)
      return mine
        ? json({ error: 'email_in_use', same_shop: true, existing: { id: mine.id, full_name: mine.full_name } }, 409)
        : json({ error: 'email_in_use', same_shop: false }, 409)
    }

    // Step 1: the sign-in address. The live probe showed a refused change leaves
    // the auth user untouched, so doing this first is safe.
    const updRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${paperId}`, {
      method: 'PUT',
      headers: svc,
      body: JSON.stringify({ email, email_confirm: true }),
    })
    if (!updRes.ok) {
      const e = await updRes.json().catch(() => ({}))
      if (isEmailTaken(e)) return json({ error: 'email_in_use', same_shop: false }, 409)
      console.error('convert-paper-customer: auth email update failed', updRes.status, JSON.stringify({ code: e.code, error_code: e.error_code }))
      return json({ error: 'Could not change the sign-in email' }, 500)
    }

    // Step 2: the profile. If it fails, put the auth email back, or the account
    // would sign in as the new address while still looking like paper.
    const patch: Record<string, unknown> = {
      email,
      is_paper: false,
      converted_from_paper_at: new Date().toISOString(),
    }
    if (phone) patch.phone = phone
    const patchRes = await fetch(
      `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${paperId}&tenant_id=eq.${callerTenantId}&is_paper=eq.true`,
      { method: 'PATCH', headers: { ...svc, Prefer: 'return=representation' }, body: JSON.stringify(patch) },
    )
    const patched = patchRes.ok ? await patchRes.json().catch(() => null) : null
    if (!Array.isArray(patched) || patched.length !== 1) {
      console.error('convert-paper-customer: profile update failed', patchRes.status, '- restoring the auth email')
      const back = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${paperId}`, {
        method: 'PUT',
        headers: svc,
        body: JSON.stringify({ email: paper.email, email_confirm: true }),
      })
      if (!back.ok) console.error('convert-paper-customer: COULD NOT restore the auth email for', paperId)
      return json({ error: 'Could not update the customer profile' }, 500)
    }

    // The account is converted from here on. Everything below can fail without
    // undoing it; the response says whether the email went (invite_sent).
    const [reservations, subscriptions] = await Promise.all([
      countRows(SUPABASE_URL, svc, `preorders?user_id=eq.${paperId}&fulfilled=eq.false`),
      countRows(SUPABASE_URL, svc, `subscriptions?user_id=eq.${paperId}`),
    ])
    const sent = await linkAndSend(SUPABASE_URL, svc, RESEND_API_KEY, callerTenantId, email, paper.full_name,
      { reservations, subscriptions })

    // Events are attributed to the ADMIN who acted, with the customer in
    // metadata. Attributed to the customer they would count as the customer's
    // own activity: Analytics tallies every non-promo event per user, and
    // Accounts' "Last seen" takes the newest event, so a just-invited customer
    // would read as active today.
    const events = [eventRow('paper_converted', actorId, callerTenantId, { target_user_id: paperId, via: 'admin' })]
    if (sent) events.push(eventRow('invite_sent', actorId, callerTenantId, { target_user_id: paperId, via: 'convert' }))
    await logEvents(SUPABASE_URL, svc, events)

    return json({ success: true, user_id: paperId, email, invite_sent: sent })

  } catch (err) {
    console.error('convert-paper-customer: unexpected error', String(err))
    return json({ error: String(err) }, 500)
  }
})

// ── CLAIM (customer engagement S5): a bag-slip code, public ────────────────
//
// { code, email, turnstileToken, honeypot }. Unlike the admin CONVERT mode
// above, this never emails a sign-in link itself — D6 puts the account at
// status = 'pending', same as a native sign-up, and the admin's existing
// Pending Accounts panel + approve-customer send it from there. So this
// function's only job is: spend the code exactly once, change the address,
// and log who did it.
//
// Every distinguishable failure — unknown code, already used, expired,
// taken email — returns the SAME generic denial (the plan's own "ask at the
// counter" design). A public caller who can submit arbitrary codes must not
// be able to tell a used-but-real code from a fake one, or probe whether an
// address already has an account.
function claimDenied(): Response {
  return json({ error: 'That code is not valid. Please ask at the counter.' }, 400)
}

async function handleClaim(
  supabaseUrl: string,
  svc: Hdrs,
  turnstileSecretKey: string | undefined,
  body: Record<string, unknown>,
): Promise<Response> {
  const honeypot = (typeof body.honeypot === 'string' ? body.honeypot : '').trim()
  if (honeypot !== '') {
    // Same convention as register-customer: absorb silently, no tell.
    console.log('convert-paper-customer: claim honeypot triggered, absorbing silently')
    return json({ success: true })
  }

  const code  = typeof body.code  === 'string' ? body.code.trim().toUpperCase() : ''
  const email = typeof body.email === 'string' ? body.email.trim() : ''
  const turnstileToken = typeof body.turnstileToken === 'string' ? body.turnstileToken : ''

  if (!code || code.length > 32) return claimDenied()
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return json({ error: 'A valid email address is required' }, 400)
  }

  if (!turnstileSecretKey) {
    console.error('convert-paper-customer: TURNSTILE_SECRET_KEY not set — refusing claim')
    return json({ error: 'Claiming is temporarily unavailable' }, 503)
  }
  if (!turnstileToken) return json({ error: 'Verification required' }, 400)
  if (!(await verifyTurnstile(turnstileToken, turnstileSecretKey))) {
    return json({ error: 'Verification failed, please try again' }, 400)
  }

  // READ first, unused/unexpired only — a plain SELECT, not yet spending
  // anything, so a request that is going to fail the email check below
  // (the common real mistake: fat-fingering an address that already has an
  // account) does not burn the customer's one code on it. Correctness
  // against a double-submit race does not depend on reading before writing
  // — see the atomic UPDATE further down, which is the actual guard.
  const nowIso = new Date().toISOString()
  const lookupRes = await fetch(
    `${supabaseUrl}/rest/v1/paper_claim_codes?code=eq.${encodeURIComponent(code)}` +
    `&used_at=is.null&expires_at=gt.${encodeURIComponent(nowIso)}&select=paper_user_id,tenant_id`,
    { headers: svc },
  )
  const lookedUp = lookupRes.ok ? await lookupRes.json().catch(() => null) : null
  const codeRow = Array.isArray(lookedUp) && lookedUp.length === 1 ? lookedUp[0] as { paper_user_id: string; tenant_id: string } : null
  if (!codeRow) return claimDenied()

  const paperId  = codeRow.paper_user_id
  const tenantId = codeRow.tenant_id

  // Still a paper account in that same shop — covers a stale row or a race
  // with some other path converting the same customer.
  const paperRows = await readProfiles(supabaseUrl, svc,
    `id=eq.${paperId}&tenant_id=eq.${tenantId}&is_paper=eq.true`,
    'id,full_name,email')
  const paper = paperRows?.[0]
  if (!paper) return claimDenied()

  // Taken email — same generic denial as a bad code. No pick-list, no
  // which-shop detail: D2's pick-list is an admin-only convenience: a
  // public caller gets nothing that could let them enumerate accounts.
  const dupRows = await readProfiles(supabaseUrl, svc,
    `email=ilike.${encodeURIComponent(likeEscape(email))}&id=neq.${paperId}`, 'id', 1)
  if (dupRows && dupRows.length) return claimDenied()

  // NOW the atomic single-use spend — filtered on used_at IS NULL AND
  // expires_at > now() again (not trusting the read above, which could be
  // stale by the time we get here), so whichever request actually wins a
  // double-submit race (two tabs, a network retry) is the only one that
  // proceeds; the loser gets the same generic denial as a genuinely bad
  // code, because by the time it reads the row back there is nothing left
  // to tell them apart on cleanly.
  const claimRes = await fetch(
    `${supabaseUrl}/rest/v1/paper_claim_codes?code=eq.${encodeURIComponent(code)}` +
    `&used_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}`,
    { method: 'PATCH', headers: { ...svc, Prefer: 'return=representation' }, body: JSON.stringify({ used_at: new Date().toISOString() }) },
  )
  const claimed = claimRes.ok ? await claimRes.json().catch(() => null) : null
  const spent = Array.isArray(claimed) && claimed.length === 1 ? claimed[0] as { paper_user_id: string; tenant_id: string } : null
  if (!spent || spent.paper_user_id !== paperId) return claimDenied()

  const updRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${paperId}`, {
    method: 'PUT',
    headers: svc,
    body: JSON.stringify({ email, email_confirm: true }),
  })
  if (!updRes.ok) {
    const e = await updRes.json().catch(() => ({}))
    if (isEmailTaken(e)) return claimDenied()
    console.error('convert-paper-customer: claim auth email update failed', updRes.status, JSON.stringify({ code: e.code, error_code: e.error_code }))
    return json({ error: 'Something went wrong. Please ask at the counter.' }, 500)
  }

  // D6: pending, not active — the admin approves from the existing Pending
  // Accounts panel, same gate a native sign-up goes through.
  const patch = {
    email,
    is_paper: false,
    status: 'pending',
    signup_source: 'slip',
    converted_from_paper_at: nowIso,
  }
  const patchRes = await fetch(
    `${supabaseUrl}/rest/v1/user_profiles?id=eq.${paperId}&tenant_id=eq.${tenantId}&is_paper=eq.true`,
    { method: 'PATCH', headers: { ...svc, Prefer: 'return=representation' }, body: JSON.stringify(patch) },
  )
  const patched = patchRes.ok ? await patchRes.json().catch(() => null) : null
  if (!Array.isArray(patched) || patched.length !== 1) {
    console.error('convert-paper-customer: claim profile update failed', patchRes.status, '- restoring the auth email')
    const back = await fetch(`${supabaseUrl}/auth/v1/admin/users/${paperId}`, {
      method: 'PUT',
      headers: svc,
      body: JSON.stringify({ email: paper.email, email_confirm: true }),
    })
    if (!back.ok) console.error('convert-paper-customer: COULD NOT restore the auth email for', paperId)
    return json({ error: 'Something went wrong. Please ask at the counter.' }, 500)
  }

  // Attributed to the CUSTOMER's own id — unlike every other paper_converted
  // event in this file, there is no admin in this path to credit, and the
  // customer genuinely is the one who acted (a public, self-service submit).
  await logEvents(supabaseUrl, svc, [
    eventRow('paper_converted', paperId, tenantId, { via: 'slip_code' }),
  ])

  return json({ success: true, status: 'pending' })
}

// register-customer's own server-side Turnstile check, duplicated rather
// than imported — this project has no cross-function shared module (F72 Q11
// made that an explicit decision, not an oversight).
async function verifyTurnstile(token: string, secretKey: string): Promise<boolean> {
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: secretKey, response: token }),
    })
    const data = await res.json()
    if (!data?.success) {
      console.warn('convert-paper-customer: Turnstile verification failed', JSON.stringify(data))
    }
    return data?.success === true
  } catch (err) {
    console.error('convert-paper-customer: Turnstile verify request failed', String(err))
    return false
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

type Hdrs = Record<string, string>

// GoTrue answers a taken address with HTTP 500 and the raw Postgres code.
function isEmailTaken(e: Record<string, unknown>): boolean {
  const text = `${e.code ?? ''} ${e.error_code ?? ''} ${e.message ?? ''} ${e.msg ?? ''}`.toLowerCase()
  return String(e.code) === '23505'
    || e.error_code === 'email_exists'
    || text.includes('users_email_partial_key')
    || text.includes('duplicate')
    || text.includes('already')
}

async function readProfiles(supabaseUrl: string, svc: Hdrs, filter: string, select: string, limit = 1) {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/user_profiles?${filter}&select=${select}&limit=${limit}`, { headers: svc })
    if (!res.ok) return null
    const rows = await res.json()
    return Array.isArray(rows) ? rows : null
  } catch {
    return null
  }
}

// Row count through PostgREST's content-range, with limit=1 (a Range header on an
// empty result can answer 416). null = could not be read; the email then says nothing.
async function countRows(supabaseUrl: string, svc: Hdrs, path: string): Promise<number | null> {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/${path}&select=id&limit=1`, { headers: { ...svc, Prefer: 'count=exact' } })
    if (!res.ok) return null
    const m = (res.headers.get('content-range') || '').match(/\/(\d+)$/)
    return m ? parseInt(m[1], 10) : null
  } catch {
    return null
  }
}

function eventRow(event_type: string, user_id: string, tenant_id: string, metadata: Record<string, unknown>) {
  return { event_type, user_id, tenant_id, metadata }
}

// Non-fatal: the stamp on the profile is the durable record of a conversion;
// events are the audit trail.
async function logEvents(supabaseUrl: string, svc: Hdrs, rows: unknown[]) {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/usage_events`, {
      method: 'POST',
      headers: { ...svc, Prefer: 'return=minimal' },
      body: JSON.stringify(rows),
    })
    if (!res.ok) console.error('convert-paper-customer: usage_events insert failed', res.status)
  } catch (err) {
    console.error('convert-paper-customer: usage_events insert threw', String(err))
  }
}

// generate_link 'recovery' (never 'invite' or 'magiclink', see the header), then
// the email through Resend. Returns whether the email was accepted. Nothing that
// carries the link is ever logged.
async function linkAndSend(
  supabaseUrl: string,
  svc: Hdrs,
  resendKey: string | undefined,
  tenantId: string,
  email: string,
  name: string,
  counts: { reservations: number | null; subscriptions: number | null } = { reservations: null, subscriptions: null },
): Promise<boolean> {
  try {
    const genRes = await fetch(`${supabaseUrl}/auth/v1/admin/generate_link`, {
      method: 'POST',
      headers: svc,
      body: JSON.stringify({ type: 'recovery', email, redirect_to: APP_INDEX_URL }),
    })
    const gen = await genRes.json().catch(() => ({}))
    const actionUrl = gen.action_link as string | undefined
    if (!genRes.ok || !actionUrl) {
      console.error('convert-paper-customer: could not generate a sign-in link', genRes.status)
      return false
    }
    if (!resendKey) {
      console.error('convert-paper-customer: RESEND_API_KEY not set, cannot send')
      return false
    }

    const tenant = await fetchTenantIdentity(supabaseUrl, svc.apikey, tenantId)
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from:    `${mailFromName(tenant)} <${MAIL_FROM_EMAIL}>`,
        to:      email,
        subject: `${tenant.storeName} — Your pull list is online`,
        html:    buildConvertEmail(name, actionUrl, tenant, counts),
      }),
    })
    if (!mailRes.ok) {
      const mailErr = await mailRes.json().catch(() => ({}))
      console.error('convert-paper-customer: Resend error', mailRes.status, JSON.stringify(mailErr))
      return false
    }
    return true
  } catch (err) {
    console.error('convert-paper-customer: link or send threw', String(err))
    return false
  }
}

// ── Email template ────────────────────────────────────────────────────────────
// The invite-customer layout, reworded for someone whose list already exists.
// The shop's own name everywhere (escaped); the address and phone paragraph only
// for plan = 'pro', exactly as in the other mail functions.
function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`
}

function waitingLine(c: { reservations: number | null; subscriptions: number | null }): string {
  const r = c.reservations ?? 0
  const s = c.subscriptions ?? 0
  if (r > 0 && s > 0) return `${plural(r, 'reservation is', 'reservations are')} and ${plural(s, 'subscription is', 'subscriptions are')} already waiting for you.`
  if (r > 0) return `${plural(r, 'reservation is', 'reservations are')} already waiting for you.`
  if (s > 0) return `${plural(s, 'subscription is', 'subscriptions are')} already waiting for you.`
  return 'Your pull list is now online.'
}

function buildConvertEmail(
  name: string,
  actionUrl: string,
  tenant: TenantIdentity,
  counts: { reservations: number | null; subscriptions: number | null },
): string {
  const safeStore = escapeHtml(tenant.storeName)
  const safeName  = escapeHtml(name)
  // Store contact S2: the shop's own street address and phone, paid only. With neither
  // on file the paragraph is left out, as for a free shop; with no phone on file it does
  // not ask the customer to call.
  const contact = paidContactHtml(tenant)
  const contactParagraph = tenant.isPaid && contact
    ? `    <p style="margin-top:24px;font-size:0.78rem;color:#666;line-height:1.6">
      Questions? ${tenant.contactPhone ? 'Stop by or give us a call.' : 'Stop by the shop.'}<br>
      ${safeStore} &middot; ${contact}
    </p>
`
    : ''
  return `
<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#1a1a1a;color:#f0f0f0;border-radius:8px;overflow:hidden">
  <div style="background:#111;padding:24px 32px;border-bottom:3px solid #e63946">
    <div style="font-size:1.6rem;font-weight:900;letter-spacing:0.08em">PULL<span style="color:#e63946">LIST</span></div>
    <div style="font-size:0.75rem;color:#888;margin-top:2px">${safeStore} &mdash; Monthly Comics Pre-Order System</div>
  </div>
  <div style="padding:32px">
    <h2 style="margin:0 0 16px;font-size:1.1rem;color:#fff">Hi ${safeName} — your pull list is online!</h2>
    <p style="color:#ccc;line-height:1.7;margin:0 0 16px">
      ${safeStore} has set up online access to the pull list we already keep for you. ${waitingLine(counts)}
    </p>
    <p style="color:#ccc;line-height:1.7;margin:0 0 24px">
      Click below to set a password and sign in. After that you can see your list, reserve new titles
      and check what is arriving, any time.
    </p>
    <a href="${actionUrl}"
       style="display:inline-block;background:#e63946;color:white;padding:13px 28px;
              border-radius:4px;text-decoration:none;font-weight:700;font-size:0.9rem;
              letter-spacing:0.03em">
      Open My Pull List &rarr;
    </a>
    <div style="margin-top:24px;background:rgba(255,255,255,0.04);
                border-left:3px solid rgba(232,57,70,0.4);padding:12px 16px;
                border-radius:0 4px 4px 0">
      <div style="font-size:0.78rem;color:#aaa;line-height:1.8">
        &#10003;&nbsp; Your reservations and subscriptions are already in your account<br>
        &#10003;&nbsp; You will not be charged &mdash; this is a reservation system only<br>
        &#10003;&nbsp; If your link expires, use Forgot Password on the login page
      </div>
    </div>
${contactParagraph}  </div>
  <div style="background:#111;padding:16px 32px;font-size:0.72rem;color:#555;border-top:1px solid #222">
    ${safeStore} &middot; Sent via the PullList pre-order system
  </div>
</div>`
}
