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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    const SUPABASE_URL       = Deno.env.get('SUPABASE_URL')
    const SUPABASE_ANON      = Deno.env.get('SUPABASE_ANON_KEY')
    const SUPABASE_SERVICE   = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const RESEND_API_KEY     = Deno.env.get('RESEND_API_KEY')
    const FOUNDING_TENANT_ID = Deno.env.get('FOUNDING_TENANT_ID')

    if (!FOUNDING_TENANT_ID) {
      console.warn('send-my-list: FOUNDING_TENANT_ID secret not set — catalog month query unscoped')
    }

    const authHeaders = {
      Authorization: 'Bearer ' + SUPABASE_SERVICE,
      apikey: SUPABASE_SERVICE,
      Accept: 'application/json',
    }

    // Parse body
    let user_id: string
    let week_start: string | undefined
    let week_end: string | undefined
    try {
      const body = await req.json()
      user_id = body.user_id || ''
      week_start = body.week_start || undefined
      week_end = body.week_end || undefined
    } catch {
      return Response.json({ error: 'Invalid body' }, { status: 400, headers: corsHeaders })
    }

    if (!user_id) {
      return Response.json({ error: 'user_id required' }, { status: 400, headers: corsHeaders })
    }

    // Verify the request is authenticated — the Authorization header must carry
    // a valid session token for the user making the request.
    const authHeader = req.headers.get('Authorization') || ''
    const sessionToken = authHeader.replace('Bearer ', '')
    if (!sessionToken) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
    }

    // Verify the caller's JWT and confirm they are requesting their own list or are an admin.
    const callerRes = await fetch(SUPABASE_URL + '/auth/v1/user', {
      headers: { Authorization: authHeader, apikey: SUPABASE_ANON }
    })
    if (!callerRes.ok) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
    }
    const callerUser = await callerRes.json()
    if (callerUser.id !== user_id) {
      // Not the user themselves — allow if caller is an admin (F62 admin-bypass)
      const callerProfileRes = await fetch(
        `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${callerUser.id}&select=is_admin&limit=1`,
        { headers: authHeaders }
      )
      const callerProfiles = await callerProfileRes.json()
      const isAdmin = callerProfiles?.[0]?.is_admin === true
      if (!isAdmin) {
        return Response.json({ error: 'Forbidden — can only request your own list' }, { status: 403, headers: corsHeaders })
      }
    }

    // Fetch user email via the admin endpoint (service key required).
    const authUserRes = await fetch(
      `${SUPABASE_URL}/auth/v1/admin/users/${user_id}`,
      { headers: authHeaders }
    )
    if (!authUserRes.ok) {
      return Response.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders })
    }
    const authUser = await authUserRes.json()
    const email = authUser?.email
    if (!email) {
      return Response.json({ error: 'Could not find user email' }, { status: 404, headers: corsHeaders })
    }

    // Fetch user profile for name and tenant
    const profileRes = await fetch(
      `${SUPABASE_URL}/rest/v1/user_profiles?id=eq.${user_id}&select=full_name,tenant_id&limit=1`,
      { headers: authHeaders }
    )
    const profiles = await profileRes.json()
    const fullName = profiles?.[0]?.full_name || 'Valued Customer'
    const callerTenantId = profiles?.[0]?.tenant_id || FOUNDING_TENANT_ID

    // Get catalog month (skipped when week range provided — week mode filters by on_sale_date instead)
    let catalogMonth = ''
    let monthLabel = ''
    if (!week_start || !week_end) {
      const tenantFilter = `&tenant_id=eq.${callerTenantId}`
      const monthRes = await fetch(
        `${SUPABASE_URL}/rest/v1/catalog?select=catalog_month&order=catalog_month.desc&limit=1` + tenantFilter,
        { headers: authHeaders }
      )
      const monthData = await monthRes.json()
      catalogMonth = monthData?.[0]?.catalog_month || ''

      if (!catalogMonth) {
        return Response.json({ error: 'No active catalog month' }, { status: 404, headers: corsHeaders })
      }

      const [my, mm] = catalogMonth.split('-').map(Number)
      monthLabel = new Date(my, mm - 1, 1)
        .toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    }

    // Fetch the user's preorders for the current catalog month, scoped to their tenant
    const preordersRes = await fetch(
      `${SUPABASE_URL}/rest/v1/preorders?user_id=eq.${user_id}&tenant_id=eq.${callerTenantId}&select=quantity,catalog(title,series_name,publisher,distributor,price_usd,on_sale_date,item_code,catalog_month)`,
      { headers: authHeaders }
    )
    const preorders = await preordersRes.json()

    // Filter to this week's on_sale_date range (admin "books are in") or current month (self-serve)
    const items = (preorders || [])
      .filter((p: any) => {
        if (week_start && week_end) {
          const onSale = p.catalog?.on_sale_date || ''
          return onSale >= week_start && onSale <= week_end
        }
        return p.catalog?.catalog_month === catalogMonth
      })
      .sort((a: any, b: any) => {
        const pub = (a.catalog?.publisher || '').localeCompare(b.catalog?.publisher || '')
        if (pub !== 0) return pub
        return (a.catalog?.title || '').localeCompare(b.catalog?.title || '')
      })

    if (!items.length) {
      const noItemsMsg = (week_start && week_end) ? 'No reservations arriving this week' : 'No reservations found for current month'
      return Response.json({ error: noItemsMsg }, { status: 404, headers: corsHeaders })
    }

    // Calculate totals
    const totalQty   = items.reduce((s: number, p: any) => s + (p.quantity || 1), 0)
    const totalValue = items.reduce((s: number, p: any) =>
      s + ((parseFloat(p.catalog?.price_usd) || 0) * (p.quantity || 1)), 0)

    // F72 G-F: the customer's own shop. The address/phone paragraph is for
    // plan = 'pro' only; the founding tenant's mail is byte-identical to before.
    const tenant    = await fetchTenantIdentity(SUPABASE_URL, SUPABASE_SERVICE, callerTenantId)
    const safeStore = escapeHtml(tenant.storeName)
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

    const subject = (week_start && week_end)
      ? `Your books are in — ${tenant.storeName}`
      : `Your ${monthLabel} pull list — ${tenant.storeName}`

    const emailIntro = (week_start && week_end)
      ? 'These items from your pull list are in and ready to pick up.'
      : `Here's your pull list for <strong style="color:#fff">${monthLabel}</strong>. We'll have everything ready for you when it arrives.`

    // Build item rows for the email table
    const itemRows = items.map((p: any) => {
      const c       = p.catalog
      const qty     = p.quantity || 1
      const price   = parseFloat(c?.price_usd) || 0
      const lineTotal = (price * qty).toFixed(2)
      const onSale  = c?.on_sale_date
        ? new Date(c.on_sale_date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
        : '—'
      const dist    = c?.distributor || ''
      const distColor = dist === 'Lunar' ? '#3b82f6' : '#a855f7'

      return `
        <tr style="border-bottom:1px solid #2e2e2e">
          <td style="padding:10px 8px;font-size:0.82rem;color:#f0ece4">
            <div style="font-weight:600">${escHtml(c?.title || '—')}</div>
            ${c?.series_name ? `<div style="font-size:0.75rem;color:#9a9390;margin-top:2px">${escHtml(c.series_name)}</div>` : ''}
          </td>
          <td style="padding:10px 8px;font-size:0.78rem;color:#9a9390;white-space:nowrap">${escHtml(c?.publisher || '—')}</td>
          <td style="padding:10px 8px;text-align:center">
            <span style="font-size:0.68rem;font-weight:700;padding:2px 7px;border-radius:2px;background:${distColor}22;color:${distColor};border:1px solid ${distColor}55">${escHtml(dist)}</span>
          </td>
          <td style="padding:10px 8px;font-size:0.78rem;color:#9a9390;white-space:nowrap;text-align:center">${onSale}</td>
          <td style="padding:10px 8px;text-align:center;font-weight:700;color:${qty > 1 ? '#e8321c' : '#f0ece4'};font-size:0.85rem">${qty}</td>
          <td style="padding:10px 8px;text-align:right;font-weight:600;color:#f0ece4;white-space:nowrap">$${lineTotal}</td>
        </tr>`
    }).join('')

    function escHtml(str: string): string {
      return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
    }

    const html = `
<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#1a1a1a;color:#f0f0f0;border-radius:8px;overflow:hidden">

  <div style="background:#111;padding:24px 32px;border-bottom:3px solid #e63946">
    <div style="font-size:1.6rem;font-weight:900;letter-spacing:0.08em">PULL<span style="color:#e63946">LIST</span></div>
    <div style="font-size:0.75rem;color:#888;margin-top:2px">${safeStore} &mdash; Monthly Comics Pre-Order System</div>
  </div>

  <div style="padding:28px 32px">
    <h2 style="margin:0 0 6px;font-size:1rem;color:#fff">Hi ${escHtml(fullName)},</h2>
    <p style="color:#ccc;line-height:1.7;margin:0 0 24px;font-size:0.88rem">
      ${emailIntro}
    </p>

    <table style="width:100%;border-collapse:collapse;font-family:Arial,sans-serif">
      <thead>
        <tr style="border-bottom:2px solid #3a3a3a">
          <th style="padding:8px 8px;text-align:left;font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666">Title</th>
          <th style="padding:8px 8px;text-align:left;font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666">Publisher</th>
          <th style="padding:8px 8px;text-align:center;font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666">Dist</th>
          <th style="padding:8px 8px;text-align:center;font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666">On Sale</th>
          <th style="padding:8px 8px;text-align:center;font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666">Qty</th>
          <th style="padding:8px 8px;text-align:right;font-size:0.68rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#666">Total</th>
        </tr>
      </thead>
      <tbody>${itemRows}</tbody>
      <tfoot>
        <tr style="border-top:2px solid #3a3a3a">
          <td colspan="4" style="padding:12px 8px;font-size:0.82rem;color:#888">${totalQty} item${totalQty !== 1 ? 's' : ''} reserved</td>
          <td colspan="2" style="padding:12px 8px;text-align:right;font-weight:700;color:#e8321c;font-size:1rem">$${totalValue.toFixed(2)}</td>
        </tr>
      </tfoot>
    </table>

${contactParagraph}  </div>

  <div style="background:#111;padding:16px 32px;font-size:0.72rem;color:#555;border-top:1px solid #222">
    ${safeStore} &middot; Sent via the PullList pre-order system
  </div>

</div>`

    // Send via Resend
    const mailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + RESEND_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: `${mailFromName(tenant)} <${MAIL_FROM_EMAIL}>`,
        to: email,
        subject,
        html,
      }),
    })

    if (!mailRes.ok) {
      const err = await mailRes.json().catch(() => ({}))
      console.error('Resend error:', JSON.stringify(err))
      return Response.json({ error: 'Failed to send email' }, { status: 500, headers: corsHeaders })
    }

    console.log(`Pull list confirmation sent to ${email} for ${catalogMonth}`)
    return Response.json({ success: true, sent: 1 }, { headers: corsHeaders })

  } catch (err) {
    console.error('Unexpected error:', String(err))
    return Response.json({ error: String(err) }, { status: 500, headers: corsHeaders })
  }
})
