// ================================================================
// Comic Pre-Order System — Shared App Logic
// ================================================================
// IMPORTANT: Credentials are loaded from config.js
// See config.js — do not add credentials here
// ================================================================

// ── Supabase Client (CDN version, no npm needed) ─────────────
const { createClient } = supabase;
const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ============================================================================
// TenantContext — resolves the active tenant for the current page load.
//
// Resolution order (highest priority first):
//   1. Authenticated user's user_profiles.tenant_id (RLS-gated SELECT on tenants)
//   2. Subdomain: <slug>.pulllist.app → resolve_tenant_by_slug RPC (5.2)
//   3. ?t=<slug> query parameter → RPC (persisted to sessionStorage for the tab)
//   4. sessionStorage slug → RPC
//   5. Founding tenant fallback (FOUNDING_TENANT const)
//
// The resolve_tenant_by_slug RPC is the sole anon slug→id path (SECURITY DEFINER,
// returns id/slug/display_name/branding, anon+authenticated EXECUTE). The hardcoded
// slug map was removed in 5.2 S6 — the RPC is now the sole source; FOUNDING_TENANT
// is the only hardcoded fallback. FOUNDING_TENANT is loaded from per-env config.js
// (F71, 5.3 S2) so the correct id/slug is used in each environment.
// ============================================================================

const FOUNDING_TENANT = window.FOUNDING_TENANT;

// Hostnames that are NOT per-tenant subdomains → resolve to the founding tenant.
const NON_TENANT_HOSTS = new Set([
  'pulllist.app', 'www.pulllist.app',
  'pulllist.pages.dev', 'staging.pulllist.pages.dev',
  'localhost', '127.0.0.1',
]);
const TENANT_APEX = 'pulllist.app';            // <slug>.pulllist.app ⇒ slug

function tenantSlugFromHostname() {
  try {
    const host = window.location.hostname.toLowerCase();
    if (NON_TENANT_HOSTS.has(host)) return null;
    if (host.endsWith('.pages.dev')) return null;          // all CF previews
    const suffix = '.' + TENANT_APEX;
    if (host.endsWith(suffix)) {
      const label = host.slice(0, -suffix.length);
      if (label && !label.includes('.') && label !== 'www') return label;
    }
    return null;
  } catch (_) { return null; }
}

// F171: returns { tenant, failed }. A clean empty result is { tenant: null,
// failed: false } ("no such store"); an RPC error or throw is { tenant: null,
// failed: true } ("could not ask"). The two used to be the same null, so a
// network blip on <slug>.pulllist.app was indistinguishable from an unclaimed
// name, and both fell through to the founding tenant.
async function lookupTenantBySlug(slug) {
  try {
    const { data, error } = await db.rpc('resolve_tenant_by_slug', { p_slug: slug });
    if (error) {
      console.warn('resolve_tenant_by_slug failed', error);
      return { tenant: null, failed: true };
    }
    return { tenant: (data && data[0]) || null, failed: false };
  } catch (err) {
    console.warn('resolve_tenant_by_slug threw', err);
    return { tenant: null, failed: true };
  }
}

// F171: halt page init on a tenant-subdomain hostname that resolved to no
// store ('unknown-subdomain') or whose lookup failed ('lookup-failed').
// Modelled on checkMaintenanceMode(): replace the body, then throw so the
// caller's init stops. Neutral by design (Rick, 2026-10-19, G-K Step 1):
// the PULLLIST wordmark only, no tenant name, colour, logo or sign-in form.
// The hostname is attacker-chosen, so every string is set with textContent,
// never innerHTML.
function haltTenantPage(kind, hostname) {
  const notFound = kind === 'unknown-subdomain';
  const el = (tag, style, text) => {
    const n = document.createElement(tag);
    if (style) n.style.cssText = style;
    if (text != null) n.textContent = text;
    return n;
  };
  try { document.title = notFound ? 'No store at this address — PULLLIST' : 'Store unavailable — PULLLIST'; } catch (_) {}

  const wrap = el('div', 'min-height:100vh;display:flex;align-items:center;justify-content:center;' +
    'background:var(--bg);font-family:var(--font-body);');
  wrap.id = 'tenant-halt';
  wrap.dataset.haltKind = kind;
  const card = el('div', 'text-align:center;padding:40px;max-width:440px');
  const mark = el('div', 'font-family:var(--font-display);font-size:3rem;letter-spacing:0.05em;margin-bottom:8px', 'PULL');
  mark.appendChild(el('span', 'color:#e8321c', 'LIST'));   // platform mark, not var(--accent)
  card.appendChild(mark);
  card.appendChild(el('div', 'font-size:1.5rem;font-weight:600;margin:24px 0 12px;color:var(--text-primary)',
    notFound ? 'No store at this address' : "Can't reach this store right now"));
  const line = el('p', 'color:var(--text-secondary);line-height:1.7;margin-bottom:28px;overflow-wrap:anywhere');
  line.id = 'tenant-halt-message';
  line.textContent = notFound
    ? 'There is no PULLLIST store at ' + hostname + '. Check the address, or visit pulllist.app.'
    : 'We could not load the store at ' + hostname + '. Please try again in a moment.';
  card.appendChild(line);
  if (notFound) {
    const a = el('a', 'color:var(--text-primary);text-decoration:underline', 'Go to pulllist.app');
    a.href = 'https://pulllist.app';
    a.id = 'tenant-halt-link';
    card.appendChild(a);
  } else {
    const b = el('button', 'cursor:pointer', 'Retry');
    b.type = 'button';
    b.className = 'btn btn-primary';
    b.id = 'tenant-halt-retry';
    b.addEventListener('click', () => window.location.reload());
    card.appendChild(b);
  }
  wrap.appendChild(card);
  document.body.replaceChildren(wrap);
  throw new Error('tenant-halt:' + kind);   // stop page init
}

const TenantContext = {
  _current: null,
  _source: null,
  _halt: null,     // F171: set once a tenant-subdomain halt has rendered

  async resolve() {
    if (this._current) return this._current;
    if (this._halt) throw new Error('tenant-halt:' + this._halt);

    // 1. Check for an authenticated session and try the profile route first
    try {
      const { data: { session } } = await db.auth.getSession();
      if (session?.user?.id) {
        const { data: profile } = await db
          .from('user_profiles')
          .select('tenant_id')
          .eq('id', session.user.id)
          .single();

        if (profile?.tenant_id) {
          const { data: tenant } = await db
            .from('tenants')
            // Store-contact S3: the four contact columns (written by Settings ▸
            // Store contact) ride on this read, so pages and prints cost no extra
            // request. Needs docs/sql/2026-11-10-store-contact.sql on the
            // environment (applied on both): a missing column fails the read.
            .select('id, slug, display_name, branding, plan, contact_phone, location, postal_address, website')
            .eq('id', profile.tenant_id)
            .single();

          if (tenant) {
            this._current = tenant;
            this._source = 'profile';
            return this._current;
          }
        }
      }
    } catch (err) {
      console.warn('TenantContext: profile lookup failed, falling back', err);
    }

    // 1.5 Subdomain (e.g. <slug>.pulllist.app) — anon canonical signal post-5.1.
    // F171: on a tenant-subdomain hostname the hostname is authoritative. A
    // miss or a failed lookup halts with a neutral page; it NEVER falls
    // through to ?t=, sessionStorage or FOUNDING_TENANT (steps 2-4 are
    // skipped). Non-tenant hostnames (apex, *.pages.dev, localhost) return
    // null here and keep steps 2-4 exactly as before.
    let subSlug = null;
    try { subSlug = tenantSlugFromHostname(); } catch (_) { subSlug = null; }
    if (subSlug) {
      const { tenant, failed } = await lookupTenantBySlug(subSlug);
      if (tenant) {
        try { sessionStorage.setItem('pulllist.tenant_slug', subSlug); } catch (_) {}
        this._current = tenant; this._source = 'subdomain';
        return this._current;
      }
      const kind = failed ? 'lookup-failed' : 'unknown-subdomain';
      console.warn('TenantContext: ' + kind, subSlug);
      this._source = kind;
      this._halt = kind;
      haltTenantPage(kind, window.location.hostname);   // throws
    }

    // 2. Check ?t= query parameter (and persist to sessionStorage)
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = params.get('t');
      if (fromQuery) {
        const { tenant } = await lookupTenantBySlug(fromQuery);
        if (tenant) {
          sessionStorage.setItem('pulllist.tenant_slug', fromQuery);
          this._current = tenant;
          this._source = 'query';
          return this._current;
        }
        // Unknown slug — log and fall through
        console.warn('TenantContext: unknown tenant slug in ?t=', fromQuery);
      }

      // 3. Check sessionStorage (carries query-resolved tenant across nav)
      const fromStorage = sessionStorage.getItem('pulllist.tenant_slug');
      if (fromStorage) {
        const { tenant } = await lookupTenantBySlug(fromStorage);
        if (tenant) {
          this._current = tenant;
          this._source = 'session';
          return this._current;
        }
      }
    } catch (err) {
      console.warn('TenantContext: query/session lookup failed', err);
    }

    // 4. Default fallback — founding tenant
    this._current = FOUNDING_TENANT;
    this._source = 'default';
    return this._current;
  },

  current() {
    if (!this._current) {
      throw new Error('TenantContext.current() called before resolve()');
    }
    return this._current;
  },

  source() {
    return this._source;
  },

  _reset() {
    this._current = null;
    this._source = null;
  },
};

// Expose on window for debugging and for HTML pages to await
window.TenantContext = TenantContext;

// ── Store accent color (store-contact plan S4) ───────────────
// The one color a shop can change: the CSS variables it drives, and the
// readability floor Settings enforces before saving one. The floor is a WCAG
// contrast of at least 3:1 against white (button text) AND against the card
// background (where the accent is used as text). Platform red passes both
// (4.28 and 4.15).
const BrandColor = {
  PLATFORM: { accent: '#e8321c', hover: '#ff4a30', dim: 'rgba(232,50,28,0.15)' },  // style.css :root
  CARD: '#181818',                                                                 // style.css --bg-card
  FLOOR: 3,
  isHex(v) { return typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v); },
  _rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; },
  contrast(a, b) {                                    // WCAG 2.x ratio, 1 to 21
    const lum = hex => {
      const [r, g, bl] = this._rgb(hex).map(c => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    };
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  },
  // Why this value cannot be saved, or '' if it can. A color cannot be both too
  // light and too dark, so one reason is enough.
  problem(hex) {
    if (!this.isHex(hex)) return 'Enter a color as # and six characters (0-9, A-F), such as #1d72d8.';
    const shown = r => (Math.floor(r * 100) / 100).toFixed(2);   // never rounds 2.999 up to 3.00
    const onWhite = this.contrast(hex, '#ffffff');
    if (onWhite < this.FLOOR) {
      return `Too light: white button text would be hard to read on it (${shown(onWhite)}:1, needs 3:1). Pick a darker shade.`;
    }
    const onCard = this.contrast(hex, this.CARD);
    if (onCard < this.FLOOR) {
      return `Too dark: it would be hard to see on the dark background (${shown(onCard)}:1, needs 3:1). Pick a lighter shade.`;
    }
    return '';
  },
  hover(hex) {                                        // the color, 15% of the way to white
    return '#' + this._rgb(hex).map(c => Math.round(c + (255 - c) * 0.15).toString(16).padStart(2, '0')).join('');
  },
  dim(hex) { return `rgba(${this._rgb(hex).join(',')},0.15)`; },
  // Sets the accent variables on an element: the page root, or the Settings
  // preview box. A null hex sets the platform values explicitly, which the
  // preview needs when the page around it is already wearing a custom color.
  set(el, hex) {
    const v = hex ? { accent: hex, hover: this.hover(hex), dim: this.dim(hex) } : this.PLATFORM;
    el.style.setProperty('--accent', v.accent);
    el.style.setProperty('--accent-hover', v.hover);
    el.style.setProperty('--accent-dim', v.dim);
  },
  clear(el) { ['--accent', '--accent-hover', '--accent-dim'].forEach(p => el.style.removeProperty(p)); },
};
window.BrandColor = BrandColor;

// ── Per-Tenant Branding ───────────────────────────────────────
// Override layer: applies branding keys present in tenant.branding.
// Absent/empty branding → zero DOM/CSS mutation → founding renders identically to today.
const Branding = {
  apply(tenant) {
    try {
      const b = (tenant && tenant.branding) || {};
      // Sets style.display, not just the `hidden` attribute/property: at least
      // one target (index.html's tenant-logo block) carries its own inline
      // `style="display:flex"`, and an inline style always outranks the UA
      // stylesheet's un-!important `[hidden]{display:none}` — `.hidden = true`
      // alone would silently fail to hide it.
      const hide = el => { el.hidden = true; el.style.display = 'none'; };

      // The shop's own look, its color and logo, belongs to the paid plan
      // (store-contact S4, D2 and D4). Signed out, the tenant comes from
      // resolve_tenant_by_slug, which carries no `plan` and has already
      // stripped a free shop's color and logo, so what arrives is applied as
      // received. Signed in, the whole of branding is readable, so the plan is
      // checked here.
      const ownLook = !!tenant && (tenant.plan === undefined || Tier.isPaid(tenant));

      // Brand color → override --accent (+ derived hover/dim). Absent ⇒ keep default.
      if (ownLook && BrandColor.isHex(b.primary_color)) {
        BrandColor.set(document.documentElement, b.primary_color);
      }

      // Display name → fill [data-tenant-name] text. Absent ⇒ keep default.
      const name = (tenant && tenant.display_name) || null;
      if (name) {
        document.querySelectorAll('[data-tenant-name]').forEach(el => { el.textContent = name; });
      }

      // Logo → swap [data-tenant-logo] img src. Absent ⇒ keep default markup.
      const logo = ownLook ? b.logo_url : null;
      if (logo) {
        document.querySelectorAll('img[data-tenant-logo]').forEach(img => {
          img.src = logo;
          if (name) img.alt = name;
        });
      }
      // The sign-in page's logo block. Its built-in image is the founding shop's
      // own logo (that shop stores no logo_url), so the block shows for that
      // shop and for a shop whose stored logo just replaced the image, and is
      // removed for everyone else: never another shop's logo. The image starts
      // invisible (space held) so nobody sees it before this decides.
      const founding = !!(tenant && FOUNDING_TENANT && tenant.slug === FOUNDING_TENANT.slug);
      document.querySelectorAll('[data-tenant-logo-block]').forEach(block => {
        if (ownLook && (logo || founding)) {
          block.querySelectorAll('img[data-tenant-logo]').forEach(img => { img.style.visibility = ''; });
        } else {
          hide(block);
        }
      });

      // Paid-only identity chrome (F72). A free tenant shows its NAME (a trust
      // signal) but never a phone number, street address or locality — those are
      // the paid tier's identity. Marked up inline so the founding tenant
      // renders byte-identically and an unresolved tenant hides rather than
      // leaks.
      // NB: this also hides on the anon path, where `plan` is never selected —
      // that is the fail-closed direction (hide identity, never show the wrong shop's).
      if (!Tier.isPaid(tenant)) {
        document.querySelectorAll('[data-paid-only]').forEach(hide);
      }

      // Store contact (store-contact plan S3). [data-tenant-phone],
      // [data-tenant-town] and [data-tenant-website] take the shop's own value;
      // with no value (free plan, or the field left blank) the element is
      // hidden, and so is any [data-contact-requires="phone|town|website"]
      // wrapper that holds its separator. The default markup stays Ray & Judy's
      // text so the founding shop paints with no flash, like [data-tenant-name],
      // but it is never kept for a shop whose value is empty.
      const contact = {
        phone:   StoreContact.phone(tenant),
        town:    StoreContact.town(tenant),
        website: StoreContact.website(tenant),
      };
      Object.keys(contact).forEach(k => {
        const v = contact[k];
        document.querySelectorAll(`[data-tenant-${k}]`).forEach(el => { if (v) el.textContent = v; else hide(el); });
        if (!v) document.querySelectorAll(`[data-contact-requires="${k}"]`).forEach(hide);
      });
      const tel = StoreContact.telHref(contact.phone);
      if (tel) document.querySelectorAll('a[data-tenant-phone-link]').forEach(a => { a.href = tel; });
    } catch (err) { console.warn('Branding.apply failed; rendering defaults', err); }
  },
};
window.Branding = Branding;

// ── Plan Tier ────────────────────────────────────────────────
// Reads tenants.plan. 'pro' ⇒ full identity; anything else ⇒ platform defaults.
// Fails CLOSED: an unresolved tenant, a missing plan, a mis-cased value, or the
// anon path (which never selects plan — the resolve_tenant_by_slug projection is
// deliberately narrow) all evaluate to free. A free render is always safe; a wrong
// PAID render puts an unprovisioned <slug>.pulllist.app on customer paper, and
// there is no wildcard DNS behind that name (F145).
const Tier = {
  isPaid(tenant) {
    return !!(tenant && tenant.plan === 'pro');
  },
  // The "View Online" target. Paid ⇒ their provisioned subdomain; free ⇒ the apex.
  publicUrl(tenant) {
    return this.isPaid(tenant) && tenant.slug
      ? `${tenant.slug}.${TENANT_APEX}`
      : TENANT_APEX;
  },
};
window.Tier = Tier;

// ── Store contact (store-contact plan S3, 2026-12-08) ────────
// The shop's own phone, street address, town and website, written by
// Settings ▸ Store contact (admin_set_store_contact) and carried on the tenant
// row TenantContext already reads. Paid shops only, like every identity line
// (F72): a free shop, an unresolved tenant and the anon path (which never
// selects these columns) all read ''. An empty value means "drop the line",
// never "fall back": before S3 these spots carried Ray & Judy's own details.
const StoreContact = {
  _field(tenant, key) {
    if (!Tier.isPaid(tenant)) return '';
    const v = tenant ? tenant[key] : '';
    return typeof v === 'string' ? v.trim() : '';
  },
  phone(tenant)   { return this._field(tenant, 'contact_phone'); },
  address(tenant) { return this._field(tenant, 'postal_address'); },
  town(tenant)    { return this._field(tenant, 'location'); },
  website(tenant) { return this._field(tenant, 'website'); },
  // tel: target for a phone as typed: its digits, keeping a leading +.
  telHref(phone) {
    const s = String(phone || '').trim();
    const digits = s.replace(/[^0-9]/g, '');
    return digits ? 'tel:' + (s.startsWith('+') ? '+' : '') + digits : '';
  },
  // The phone for an HTML string: escaped, with its spaces made
  // non-breaking so "(973) 586-9182" never splits across two lines.
  phoneHtml(tenant) { return escapeHtml(this.phone(tenant)).replace(/ /g, '&nbsp;'); },
  // A value inside a CSS `content: "..."` string (the print @page footers):
  // \ and " escaped, < written as \3c so it cannot close the print <style>.
  cssString(s) {
    return String(s || '').replace(/[\\"]/g, '\\$&').replace(/</g, '\\3c ').replace(/[\r\n]+/g, ' ');
  },
};
window.StoreContact = StoreContact;

// ============================================================================
// QR — thin wrapper over vendor/qrcode-generator.js (Kazuhiko Arase, MIT;
// customer engagement S4/S5, 2026-11-14). A page that renders a QR loads that
// vendor script AFTER app.js, before its own page-specific <script> (see
// arrivals.html / admin.html) — QR.svg() is only ever called from a click
// handler or a render pass, never at parse time, so defining this object is
// safe even on a page that never loads the vendor script at all.
//
// Each print surface's URL is built by its own small method below rather
// than assembled inline at the call site, so a harness can assert the exact
// string handed to the encoder — the thing that actually determines whether
// the printed code is right — without decoding a rendered image back to
// text. The encoding algorithm itself is the vendored library's job,
// already proven by wide public use; ours is only "did we hand it the right
// text," which a plain string comparison answers directly.
const QR = {
  // ?ref= values; S2's signup_source allowlist already names poster/
  // catalog-print, this just builds the matching URL for each print surface.
  // catalog-print itself has no caller any more (D8's Print Catalog QR was
  // tried and removed the same day — not legible at a size the sheet's
  // dense table could spare), kept in the allowlist regardless since S2
  // anticipated it harmlessly ahead of time, same as the other unused names
  // already sitting there.
  posterUrl(tenant) {
    return `https://${Tier.publicUrl(tenant)}/?ref=poster`;
  },
  // Every Bagging List customer card, paper or not — a general "come back
  // online" prompt, distinct from a paper customer's own personal claimUrl
  // below (a card can carry both: this one beside the shop's identity in
  // the shared header, claimUrl in its own banner further down).
  baggingUrl(tenant) {
    return `https://${Tier.publicUrl(tenant)}/?ref=bagging`;
  },
  // The standalone Signup Sheet (admin.html, printed to accompany the
  // catalog since the catalog's own header has no room for a legible QR).
  // Same destination and messaging as the poster, but a distinct ref value
  // — these are handed out in different physical circumstances and D8's
  // own reasoning (track where a scan came from) applies here too.
  signupSheetUrl(tenant) {
    return `https://${Tier.publicUrl(tenant)}/?ref=signup-sheet`;
  },
  // A code on a bag slip (S5): claim="+code, no ?ref= (the sign-in page's
  // ?claim= panel is its own funnel, distinct from signup_source).
  claimUrl(tenant, code) {
    return `https://${Tier.publicUrl(tenant)}/?claim=${encodeURIComponent(code)}`;
  },
  // Renders `text` as a self-contained <svg> string with its own viewBox, so
  // a caller sizes it purely in CSS (wrap in a container with an explicit
  // width/height — see the .qr-code rule in style.css — rather than reading
  // the svg's own width/height attributes, which this never bothers to set
  // to the final print size). 'M' error correction (~15% recovery) suits a
  // short URL that will pick up handling wear on paper; typeNumber 0 lets
  // the library auto-pick the smallest symbol version that fits the data.
  svg(text, altText) {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createSvgTag({ cellSize: 8, alt: altText || undefined });
  },
};
window.QR = QR;

// ── Post-auth return path (S6c) ──────────────────────────────
// initNav() redirects a signed-out visitor to index.html and, until 2026-09-08,
// threw the requested URL away — there was no ?next=. So a newsletter or social
// link carrying ?series= lost its intent at the sign-in wall, and the visitor
// landed on the catalog having asked for something else entirely. Stash the
// intended path on the way out, honour it after a successful sign-in.
//
// localStorage, NOT sessionStorage: a magic link opened from a mail client
// frequently lands in a NEW tab, which starts with an empty sessionStorage and
// would silently lose the intent — the exact failure this exists to fix.
//
// Only pathname+search is stored, and `take()` refuses anything that is not a
// same-origin absolute path, so this cannot become an open redirect no matter
// what ends up in storage.
//
// Deliberately NOT extended to cover account creation. A brand-new signup lands
// with status='pending' (register-customer:121) awaiting admin approval, and a
// pending profile makes subscriptions.html's isBlocked true — which disables
// the search input. Carrying the intent through a signup form, an email round
// trip and an approval delay would deposit the newcomer on a page they cannot
// act on. Rick's call, 2026-09-08: existing accounts get their link back, a new
// visitor follows the standard onboarding process.
const PostAuthRedirect = {
  _key: 'pulllist.post_auth_redirect',
  _ttlMs: 60 * 60 * 1000,   // 1h — a stale intent must never hijack a later login

  stash(loc = window.location) {
    try {
      const path = (loc.pathname || '') + (loc.search || '');
      // Never stash the sign-in page or the front door, or sign-in loops.
      if (!loc.pathname || loc.pathname === '/' || /index\.html$/.test(loc.pathname)) return;
      window.localStorage.setItem(this._key, JSON.stringify({ path, at: Date.now() }));
    } catch { /* private mode / storage disabled — degrade to the fallback */ }
  },

  take(fallback = 'catalog.html') {
    try {
      const raw = window.localStorage.getItem(this._key);
      window.localStorage.removeItem(this._key);   // one-shot, always cleared
      if (!raw) return fallback;
      const { path, at } = JSON.parse(raw);
      if (!path || !at || Date.now() - at > this._ttlMs) return fallback;
      // Same-origin absolute path only. Reject protocol-relative "//evil.com"
      // and anything carrying a scheme.
      if (!path.startsWith('/') || path.startsWith('//') || /^[a-z]+:/i.test(path)) return fallback;
      return path;
    } catch { return fallback; }
  },
};
window.PostAuthRedirect = PostAuthRedirect;

// Customer engagement S2 (closes F89): where a native sign-up came from.
// Kept the same way PostAuthRedirect keeps the return path — a ?ref= value
// can arrive on a page load well before the sign-up form is submitted (a
// Turnstile retry, a bounce to the Policy link and back), so it is captured
// once at page load and read back at submit time rather than read directly
// off window.location inside doSignup(). Unlike PostAuthRedirect this is
// NOT one-shot: a failed submit must not lose the source on retry.
const SignupSource = {
  _key: 'pulllist.signup_source',
  _ttlMs: 60 * 60 * 1000,   // 1h — same window as PostAuthRedirect
  _allowed: ['poster', 'shelf', 'slip', 'catalog-print', 'bagging', 'signup-sheet', 'newsletter', 'news'],

  capture(loc = window.location) {
    try {
      const ref = new URLSearchParams(loc.search || '').get('ref');
      if (!ref || !this._allowed.includes(ref)) return;
      window.localStorage.setItem(this._key, JSON.stringify({ ref, at: Date.now() }));
    } catch { /* private mode / storage disabled — signup proceeds with no source */ }
  },

  get() {
    try {
      const raw = window.localStorage.getItem(this._key);
      if (!raw) return null;
      const { ref, at } = JSON.parse(raw);
      if (!ref || !at || Date.now() - at > this._ttlMs) return null;
      return this._allowed.includes(ref) ? ref : null;
    } catch { return null; }
  },
};
window.SignupSource = SignupSource;

// ── Auth Helpers ─────────────────────────────────────────────
const Auth = {
  async getSession() {
    const { data: { session } } = await db.auth.getSession();
    return session;
  },

  async getUser() {
    const session = await this.getSession();
    return session?.user || null;
  },

  async getProfile(userId) {
    const { data } = await db
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();
    return data;
  },

  async requireAuth(redirectTo = 'index.html') {
    const user = await this.getUser();
    if (!user) {
      window.location.href = redirectTo;
      return null;
    }
    return user;
  },

  async requireAdmin(redirectTo = 'catalog.html') {
    const user = await this.requireAuth();
    if (!user) return null;
    const profile = await this.getProfile(user.id);
    if (!profile?.is_admin) {
      window.location.href = redirectTo;
      return null;
    }
    return { user, profile };
  },

  async signIn(email, password) {
    const result = await db.auth.signInWithPassword({ email, password });
    // Log login event after successful sign-in (non-blocking)
    if (result.data?.user) UsageEvents.login(result.data.user.id);
    return result;
  },

  async signOut() {
    // Log logout before session is destroyed so user_id is still available
    const user = await this.getUser();
    if (user) UsageEvents.logout(user.id);
    await db.auth.signOut();
    window.location.href = 'index.html';
  },
};

// ── Mobile Tab Bar (design 2a — thumb-reach) ────────────────────
// docs/mobile-nav-tab-bar.md § 4. Injected as the last child of <body>
// on the six nav pages by initNav(). Hidden at >640px via style.css;
// the desktop .nav-links row is untouched. Every accent-coloured value
// is applied via CSS custom properties (var(--accent)) so Branding.apply()
// still controls it per tenant — see § 3.1.
const TabBar = {
  // { href, label, paths } — path data copied verbatim from the source
  // design (§ 4.4). First cell is labelled "Catalog", not "Home" (§ 3.3).
  cells: [
    {
      href: 'catalog.html',
      label: 'Catalog',
      paths: ['M3 10.5 12 3l9 7.5V21H3z', 'M9.5 21v-6h5v6'],
    },
    {
      href: 'mylist.html',
      label: 'My List',
      paths: ['M6 3h12v18l-6-4.6L6 21z', 'M9.5 8h5'],
    },
    {
      href: 'subscriptions.html',
      label: 'Subs',
      paths: ['M3 8h18v12H3z', 'M2 4h20v4H2z', 'M10 12h4'],
    },
    {
      href: 'arrivals.html',
      label: 'This Week',
      id: 'tab-arrivals', // NavBubble anchor
      paths: ['M3.5 5h17v16h-17z', 'M3.5 10.5h17', 'M8 2.5v4M16 2.5v4', 'M7.5 15.5h3.5'],
    },
  ],

  _svg(paths, cls) {
    const d = paths.map(p => `<path d="${p}"></path>`).join('');
    return `<svg class="${cls}" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter">${d}</svg>`;
  },

  mount(currentPage) {
    if (document.getElementById('tab-bar')) return; // idempotent — nav code may re-enter

    const bar = document.createElement('nav');
    bar.className = 'tab-bar';
    bar.id = 'tab-bar';
    bar.setAttribute('aria-label', 'Primary');

    this.cells.forEach(cell => {
      const isActive = cell.href === currentPage;

      const a = document.createElement('a');
      a.className = 'tab-cell' + (isActive ? ' is-active' : '');
      a.href = cell.href;
      if (cell.id) a.id = cell.id;
      if (isActive) a.setAttribute('aria-current', 'page');

      const ink = document.createElement('span');
      ink.className = 'tab-ink';
      // Registration-offset plate uses only the FIRST path (outline) of the
      // set, on the active cell only — the misprinted-plate effect (§ 4.4).
      ink.innerHTML =
        (isActive ? this._svg([cell.paths[0]], 'tab-ink-off') : '') +
        this._svg(cell.paths, 'tab-ink-main');
      a.appendChild(ink);

      const label = document.createElement('span');
      label.className = 'tab-label';
      label.textContent = cell.label;
      a.appendChild(label);

      if (isActive) {
        const halftone = document.createElement('span');
        halftone.className = 'tab-halftone';
        halftone.setAttribute('aria-hidden', 'true');
        halftone.innerHTML = '<i></i><i></i><i></i>';
        a.appendChild(halftone);
      }

      bar.appendChild(a);
    });

    document.body.appendChild(bar);
    this._autoHide(bar);
  },

  // Hide on scroll DOWN, return on scroll UP (Rick, 2026-09-29). Before this the
  // bar was pinned at all times; docs/mobile-nav-tab-bar.md specifies no hiding.
  // The slide itself is CSS (.tab-bar.is-hidden in style.css, <=640px only) --
  // this only decides WHEN. Rules, each of which exists for a reason:
  //   * THRESHOLD: a direction change must travel 8px before the state flips, so
  //     finger jitter and momentum tails do not make the bar flicker.
  //   * TOP_ZONE / END_ZONE: always visible near the top and at the very end of
  //     the page, so the bar is reachable where a thumb ends up.
  //   * y < 0 or y > max is iOS rubber-band overscroll, not a user direction.
  //   * A focused text field (keyboard up) freezes the state: scrolling the
  //     results while typing in the search field must not hide navigation.
  //   * pageshow re-shows the bar: a back/forward-cache restore can otherwise
  //     bring the page back with a stale hidden state.
  _autoHide(bar) {
    if (bar.dataset.autohide) return; // idempotent, like mount()
    bar.dataset.autohide = '1';
    const THRESHOLD = 8, TOP_ZONE = 60, END_ZONE = 24;
    let lastY = window.scrollY;
    let ticking = false;
    const typing = () => {
      const a = document.activeElement;
      return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
    };
    const setHidden = (h) => bar.classList.toggle('is-hidden', h);
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (y < 0 || y > max) return;
      if (typing()) { lastY = y; return; }
      if (y <= TOP_ZONE || y >= max - END_ZONE) { setHidden(false); lastY = y; return; }
      const dy = y - lastY;
      if (Math.abs(dy) < THRESHOLD) return; // lastY kept, so a slow drag still accumulates
      setHidden(dy > 0);
      lastY = y;
    };
    window.addEventListener('scroll', () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    window.addEventListener('resize', () => { if (window.innerWidth > 640) setHidden(false); }, { passive: true });
    window.addEventListener('pageshow', () => { setHidden(false); lastY = window.scrollY; });
  },
};

// ── Mobile Search Proxy (design 2a § 3.7, widened 2026-08-16) ────
// The header magnifier is a PROXY, not a second source of truth: it
// writes into #search and dispatches a bubbling `input` event so the
// page's own existing input listener fires untouched — catalog.html's
// debouncedLoad, mylist.html's list filter, subscriptions.html's series
// search. Gate is simply #search's presence, so this renders nowhere
// else (admin.html and analytics.html have no #search element and were
// deliberately left out — see 2026-08-16 request).
//
// Was catalog-only (.toolbar-header #search) because mylist.html's own
// #search collided with a narrower design; now that every page wanting
// the proxy consistently uses id="search" (subscriptions.html's was
// #series-search, renamed 2026-08-16), the plain id check is correct
// again and covers all of them at once.
const NavSearch = {
  mount() {
    const target = document.getElementById('search');
    if (!target) return;

    const navInner = document.querySelector('.nav-inner');
    if (!navInner || document.getElementById('nav-search-btn')) return; // idempotent

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'nav-search-btn';
    btn.className = 'nav-search-btn';
    btn.setAttribute('aria-label', 'Search');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"><path d="M4 10.5a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0"></path><path d="M15.4 15.4 21 21"></path></svg>';

    const field = document.createElement('div');
    field.className = 'nav-search-field';
    field.id = 'nav-search-field';

    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'nav-search-input';
    input.placeholder = target.placeholder || 'Search…';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'nav-search-close';
    closeBtn.setAttribute('aria-label', 'Close search');
    closeBtn.textContent = '✕';

    field.appendChild(input);
    field.appendChild(closeBtn);

    const syncTarget = () => {
      target.value = input.value;
      target.dispatchEvent(new Event('input', { bubbles: true }));
    };

    const open = () => {
      navInner.dataset.search = 'open';
      input.value = target.value; // sync FROM #search on open — § 3.7
      btn.setAttribute('aria-expanded', 'true');
      input.focus();
    };

    const close = () => {
      // ✕ clears both fields and closes, restoring the unfiltered catalog.
      input.value = '';
      syncTarget();
      delete navInner.dataset.search;
      btn.setAttribute('aria-expanded', 'false');
    };

    btn.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    input.addEventListener('input', syncTarget);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
    });

    navInner.appendChild(btn);
    navInner.appendChild(field);
  },
};

// ── Mobile Settings gear (added 2026-08-16 as a placeholder; made a
//    real link 2026-09-23, S2 of docs/admin-settings-catalog-visibility.md)
// A gear icon filling the same header slot the search magnifier occupies
// on catalog/mylist/subscriptions/arrivals. Pages with no #search
// (admin.html, analytics.html, settings.html — every admin-only nav page)
// otherwise leave that slot empty, and .nav-logo's margin:0 auto then only
// centers the logo in the space after the hamburger, not the full header
// width, so those pages read visibly off-center next to the other four.
// Self-gates on #search's ABSENCE, the inverse of NavSearch's gate, so it
// never appears alongside the real search button.
//
// It shipped deliberately non-functional, with aria-hidden="true" and
// tabindex="-1" keeping it out of the accessibility tree and tab order
// because it had no function; its own comment said "a future settings
// surface can replace this". That surface now exists, so for an ADMIN it
// renders as a real <a href="settings.html"> with both of those attributes
// removed — leaving them on would make the only mobile route to Settings
// invisible to a screen reader and unreachable by keyboard.
//
// A non-admin still gets the inert button: every page this mounts on is
// admin-gated today, so that branch is defensive rather than reachable, but
// it keeps the logo-centering purpose intact if a non-admin page ever drops
// its #search.
//
// The CSS class stays `.nav-settings-placeholder` so style.css's base-hide
// and its @media order:3 / display:flex rules are untouched. The name is now
// historical — it is not a placeholder any more.
const NavSettingsLink = {
  // Gear/cog matching the app's stroke-only icon language (viewBox 24x24,
  // stroke-width 2.4, square caps, miter joins — same as the hamburger,
  // search and tab-bar icons).
  _gearSvg:
    '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"><circle cx="12" cy="12" r="7"></circle><circle cx="12" cy="12" r="2.5"></circle><path d="M19 12h2.3"></path><path d="M15.5 5.94 16.65 3.95"></path><path d="M8.5 5.94 7.35 3.95"></path><path d="M5 12H2.7"></path><path d="M8.5 18.06 7.35 20.05"></path><path d="M15.5 18.06 16.65 20.05"></path></svg>',

  mount(isAdmin = false) {
    if (document.getElementById('search')) return; // NavSearch owns this slot instead

    const navInner = document.querySelector('.nav-inner');
    if (!navInner || document.getElementById('nav-settings-gear')) return; // idempotent

    // A page can opt out with <body data-nav-gear="none"> (account.html, for
    // every user: it is the customer's own page, and a gear there would be an
    // inert icon for a customer and a store-settings link on a page about a
    // person's account for an admin). The slot still gets an empty 44px box,
    // because on a phone it is what keeps the logo centred against the
    // hamburger. It shows nothing and is not focusable.
    if (document.body.dataset.navGear === 'none') {
      const spacer = document.createElement('span');
      spacer.id = 'nav-settings-gear';
      spacer.className = 'nav-settings-placeholder';
      spacer.setAttribute('aria-hidden', 'true');
      navInner.appendChild(spacer);
      return;
    }

    let el;
    if (isAdmin) {
      el = document.createElement('a');
      el.href = 'settings.html';
      el.setAttribute('aria-label', 'Settings');
      if ((window.location.pathname.split('/').pop() || '').startsWith('settings')) {
        el.setAttribute('aria-current', 'page');
      }
    } else {
      el = document.createElement('button');
      el.type = 'button';
      el.setAttribute('aria-hidden', 'true');
      el.setAttribute('tabindex', '-1');
    }
    el.id = 'nav-settings-gear';
    el.className = 'nav-settings-placeholder';
    el.innerHTML = this._gearSvg;

    navInner.appendChild(el);
  },
};

// ── Admin nav group (S2b of docs/admin-settings-catalog-visibility.md) ──
// Admin / Analytics / Settings live behind one "Admin ▾" button on desktop.
// A disclosure, deliberately not an ARIA menu: the button carries
// aria-expanded and owns a plain list of links, so Tab walks them and no
// arrow-key handling is owed. Below 640px the button is display:none and the
// links show flat in the hamburger drawer (style.css), so nothing here runs
// for a phone user beyond the .active marking.
//
// The group's <li> ships display:none and is revealed by initNav()'s admin
// test, exactly as the three separate links used to be.
const NavAdminGroup = {
  mount(nav) {
    const group = nav.querySelector('.nav-group');
    const btn   = group && group.querySelector('.nav-group-btn');
    if (!group || !btn || group.dataset.wired) return; // idempotent
    group.dataset.wired = '1';

    // The page being viewed is one of the group's links: say so on the button
    // too, or the row would show no current page at all on admin/analytics/settings.
    if (group.querySelector('a.active')) btn.classList.add('active');

    const isOpen  = () => group.classList.contains('open');
    const setOpen = (open) => {
      group.classList.toggle('open', open);
      btn.setAttribute('aria-expanded', String(open));
    };

    btn.addEventListener('click', () => setOpen(!isOpen()));

    // Click anywhere else closes it. (Links inside navigate away, so they need no handling.)
    document.addEventListener('click', (e) => {
      if (isOpen() && !group.contains(e.target)) setOpen(false);
    });

    // Escape closes and hands focus back to the button, but only if focus was
    // inside the group. Listened for on the document, not the group: Safari does
    // not focus a <button> on click, so the group would never see the keypress.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !isOpen()) return;
      const focusInside = group.contains(document.activeElement);
      setOpen(false);
      if (focusInside) btn.focus();
    });

    // Tabbing past the last link (or Shift-Tabbing back off the button) closes it.
    group.addEventListener('focusout', (e) => {
      if (isOpen() && e.relatedTarget && !group.contains(e.relatedTarget)) setOpen(false);
    });
  },
};

// ── Nav Initialization ────────────────────────────────────────
async function initNav() {
  const nav = document.getElementById('main-nav');
  if (!nav) return;

  // Must resolve before any TenantContext.current() calls on this page
  await TenantContext.resolve();
  Branding.apply(TenantContext.current());

  const user = await Auth.getUser();
  if (!user) {
    // S6c — remember where they were headed before the sign-in wall.
    PostAuthRedirect.stash();
    window.location.href = 'index.html';
    return;
  }

  const profile = await Auth.getProfile(user.id);
  // Two copies of the name: the bar's (desktop; its id is also read by the print
  // headers in mylist/arrivals) and the phone drawer's first row (F168).
  const displayName = profile?.full_name || user.email;
  nav.querySelectorAll('#nav-username, .nav-drawer-name').forEach(el => { el.textContent = displayName; });

  // Show the admin nav group if admin.
  // Since S2b (2026-09-30) #nav-admin is the "Admin ▾" group <li>, and
  // Analytics / Settings are inside it, so this one reveal covers all three
  // (S2 had to reveal #nav-admin and #nav-settings separately). Every page's
  // own script still ends with a copy of this test that sets
  // #nav-analytics to display:block; that is kept alive, not dead code — the
  // <li> keeps its id — and is a no-op now that the group already shows it.
  // Pre-existing duplication, deliberately not touched. New links go here.
  if (profile?.is_admin) {
    const adminGroup = nav.querySelector('#nav-admin');
    if (adminGroup) adminGroup.style.display = 'block';
  }

  // Mark current page active
  let currentPage = window.location.pathname.split('/').pop() || 'index.html';
  // Cloudflare Pages 308-redirects *.html -> the extension-less path (e.g.
  // /catalog.html -> /catalog, confirmed via curl 2026-08-15), so a real
  // page load never sees "catalog.html" in window.location.pathname — only
  // "catalog". Every nav href in the markup keeps its .html suffix, so this
  // comparison (and TabBar.mount() below, which reuses currentPage) has
  // silently never matched since the 5.1 hosting migration to CF Pages.
  // Restored once here rather than patched per-consumer. Pre-existing bug,
  // found running docs/mobile-nav-tab-bar.md gate V4/V9 — fix approved by
  // Rick 2026-08-15, see that plan's § 6/§ 8.
  if (currentPage !== 'index.html' && !currentPage.endsWith('.html')) {
    currentPage += '.html';
  }
  // The greeting's name link (to account.html) sits inside .nav-links in the
  // phone drawer; it is not one of the page links and must not take the pill
  // styling, so it is marked current by aria-current only (style.css).
  nav.querySelectorAll('.nav-links a:not(.nav-drawer-name-link)').forEach(a => {
    if (a.getAttribute('href') === currentPage) a.classList.add('active');
  });
  if (currentPage === 'account.html') {
    nav.querySelectorAll('.nav-user-link, .nav-drawer-name-link').forEach(a => a.setAttribute('aria-current', 'page'));
  }
  NavAdminGroup.mount(nav); // after the loop: it reads which link is .active

  // Mobile tab bar + catalog search proxy (docs/mobile-nav-tab-bar.md)
  TabBar.mount(currentPage);
  NavSearch.mount();
  NavSettingsLink.mount(!!profile?.is_admin); // fills the same slot when #search is absent

  // Logout buttons: the bar's (desktop) and the phone drawer's last row (F168)
  nav.querySelectorAll('#btn-logout, .nav-drawer-signout-btn').forEach(btn => btn.addEventListener('click', () => {
    AdminContext.clear(); // clear impersonation on sign out
    Auth.signOut();
  }));

  // Restore admin banner on every page load if context is active
  if (profile?.is_admin) AdminContext.restore();

  // Analytics: one 'visit' per browsing session (see UsageEvents.visit)
  UsageEvents.visit(user.id);

  // Load upcoming items notification bubble
  // Runs async — does not block page load
  NavBubble.load(AdminContext.resolveUserId(user.id));

  // ── Hamburger toggle ──────────────────────────────────
  const hamburger = nav.querySelector('#nav-hamburger');
  const navLinks  = nav.querySelector('.nav-links');
  // (.nav-user no longer toggles .open: on a phone it is hidden and the drawer
  // carries Welcome / Sign Out itself, F168; on desktop it is always shown.)
  if (hamburger) {
    hamburger.addEventListener('click', () => {
      hamburger.classList.toggle('open');
      navLinks.classList.toggle('open');
    });
    // Close menu when a link is clicked
    navLinks.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        hamburger.classList.remove('open');
        navLinks.classList.remove('open');
      });
    });
  }

  return { user, profile };
}

// ── Nav Notification Bubble ───────────────────────────────────
// Shows a red badge on the This Week nav link when the active user
// has reserved items with an on_sale_date in the next 7 days.
// Reflects the managed customer when admin context is active.
// ── Date Helpers ──────────────────────────────────────────
// Canonical local-date helpers. Avoid `toISOString()` for date math —
// in negative-UTC timezones it shifts the calendar date past ~8 PM
// local (the F28 footgun documented in technical-reference.md § 13).
//
// "This Week" is canonically the Mon-Sun calendar week containing
// today's local date. This is the single rule used by NavBubble,
// arrivals.html, and admin.html. Wednesday is no longer special.
const DateUtils = {
  /** Format a Date as YYYY-MM-DD in local time. */
  fmtLocal(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  /** Today's local date as YYYY-MM-DD. */
  todayLocal() {
    return this.fmtLocal(new Date());
  },

  /**
   * Returns the Mon-Sun calendar week containing the reference date
   * (default: today) as { start, end } YYYY-MM-DD strings.
   *
   * Example: refDate = Wed 2026-05-13
   *          → { start: '2026-05-11', end: '2026-05-17' }
   */
  weekRange(refDate) {
    const d = refDate ? new Date(refDate) : new Date();
    const day = d.getDay();              // 0=Sun, 1=Mon, ..., 6=Sat
    const daysSinceMon = (day + 6) % 7;  // Mon=0, Tue=1, ..., Sun=6
    const monday = new Date(d);
    monday.setDate(d.getDate() - daysSinceMon);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    return { start: this.fmtLocal(monday), end: this.fmtLocal(sunday) };
  },
};

const NavBubble = {
  async load(userId) {
    try {
      const { start, end } = DateUtils.weekRange();

      const { data, error } = await db
        .from('preorders')
        .select('id, catalog!inner(on_sale_date)')
        .eq('user_id', userId)
        .gte('catalog.on_sale_date', start)
        .lte('catalog.on_sale_date', end);

      if (error || !data) return;

      this.render(data.length);
    } catch (e) {
      // Bubble is non-critical — fail silently
    }
  },

  render(count) {
    document.querySelectorAll('.nav-bubble').forEach(b => b.remove());
    if (count < 1) return;

    const bubbleCss = [
      'display:inline-flex;align-items:center;justify-content:center;',
      'background:#e74c3c;color:white;',
      'font-size:0.62rem;font-weight:700;',
      'min-width:16px;height:16px;',
      'border-radius:8px;padding:0 4px;',
      'pointer-events:none;line-height:1;',
      'box-shadow:0 1px 4px rgba(0,0,0,0.4);',
      'letter-spacing:0;',
      'flex-shrink:0;',
    ].join('');

    const arrivalsLink = document.querySelector('.nav-links a[href="arrivals.html"]');
    if (arrivalsLink) {
      const li = arrivalsLink.parentElement;
      li.style.position = 'relative';
      li.style.display  = 'flex';
      li.style.alignItems = 'center';

      const bubble = document.createElement('span');
      bubble.className = 'nav-bubble';
      bubble.textContent = count > 99 ? '99+' : String(count);
      bubble.title = `${count} reserved item${count !== 1 ? 's' : ''} arriving this week`;
      bubble.style.cssText = bubbleCss;

      // Append bubble after the <a> tag inside the <li>
      li.appendChild(bubble);
    }

    // Mobile tab bar cell (docs/mobile-nav-tab-bar.md § 5 S4). .tab-cell is
    // already position:relative; offset away from .tab-halftone (top:1px).
    const tabCell = document.getElementById('tab-arrivals');
    if (tabCell) {
      const bubble = document.createElement('span');
      bubble.className = 'nav-bubble';
      bubble.textContent = count > 99 ? '99+' : String(count);
      bubble.title = `${count} reserved item${count !== 1 ? 's' : ''} arriving this week`;
      bubble.style.cssText = bubbleCss + 'position:absolute;top:6px;right:calc(50% - 22px);';

      tabCell.appendChild(bubble);
    }
  },

  // Call this when admin context changes to refresh the bubble
  async refresh(userId) {
    document.querySelectorAll('.nav-bubble').forEach(b => b.remove());
    await this.load(userId);
  },
};

// ── Catalog API ───────────────────────────────────────────────
const Catalog = {
  async getLatestMonth() {
    const { data } = await db
      .from('catalog')
      .select('catalog_month')
      .order('catalog_month', { ascending: false })
      .limit(1)
      .single();
    return data?.catalog_month || null;
  },

  // `focCutoff` (optional, added 2026-09-24) keeps only rows whose foc_date is
  // NULL or on/after that date — the past-FOC visibility rule expressed as a
  // query predicate instead of a client-side pass. It exists so the common
  // config, which hides past-FOC and nothing else, does NOT have to fall back
  // to catalog.html's two-step: that cost 2 extra paged requests, 181 KB and
  // 8.0s to first card against 3.1s, measured 2026-09-24. Callers that omit it
  // (admin.html's Paper Orders typeahead) are completely unaffected.
  async fetch({ month, distributor, publisher, search, hideVariants = false, focCutoff = null, page = 1, pageSize = 48 }) {
    let query = db.from('catalog').select('*', { count: 'exact' });
    // NULL foc_date has no cutoff to be past, so it is always kept.
    if (focCutoff) query = query.or(`foc_date.is.null,foc_date.gte.${focCutoff}`);

    if (month)       query = query.eq('catalog_month', month);
    if (distributor) query = query.eq('distributor', distributor);
    if (publisher)   query = query.eq('publisher', publisher);
    if (search) {
      // item_code included so Lunar codes are searchable everywhere Catalog.fetch() is used,
      // including the Paper Orders typeahead in admin.html.
      query = query.or(
        `title.ilike.%${search}%,series_name.ilike.%${search}%,writer.ilike.%${search}%,publisher.ilike.%${search}%,upc.ilike.%${search}%,isbn.ilike.%${search}%,item_code.ilike.%${search}%`
      );
    }
    // Standard covers only: variant_type IS NULL, 'Standard' (Lunar), or 'Primary Title' (PRH)
    if (hideVariants) {
      query = query.or('variant_type.is.null,variant_type.eq.Standard,variant_type.eq.Primary Title');
    }

    const from = (page - 1) * pageSize;
    query = query
      .order('publisher', { ascending: true })
      .order('series_name', { ascending: true })
      .order('title', { ascending: true })
      .range(from, from + pageSize - 1);

    const { data, error, count } = await query;
    return { items: data || [], error, total: count || 0 };
  },

  async getPublishers(month) {
    // Page through the month in 1000-row batches until a short read.
    // The previous fixed two-batch fetch (rows 0-1999) silently dropped
    // late-alphabet publishers once a month exceeded 2,000 rows — F82
    // (July 2026 hit 2,776 rows and Vault/Viz/Yen Press et al. vanished
    // from the catalog filter dropdown).
    const allRows = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await db
        .from('catalog').select('publisher').eq('catalog_month', month)
        .not('publisher', 'is', null).order('publisher')
        .range(from, from + 999);
      if (error || !data || data.length === 0) break;
      allRows.push(...data);
      if (data.length < 1000) break;
    }
    const seen = new Set();
    return allRows
      .map(r => r.publisher?.trim())
      .filter(p => {
        if (!p || seen.has(p)) return false;
        seen.add(p);
        return true;
      })
      .sort((a, b) => a.localeCompare(b));
  },
};

// ── Admin Impersonation State ────────────────────────────────
// Persisted in sessionStorage so it survives page navigation
// but clears automatically when the browser tab is closed.
const AdminContext = {
  get activeUserId()   { return sessionStorage.getItem('admin_ctx_id')   || null; },
  get activeUserName() { return sessionStorage.getItem('admin_ctx_name') || null; },

  set(userId, userName) {
    sessionStorage.setItem('admin_ctx_id',   userId);
    sessionStorage.setItem('admin_ctx_name', userName);
    this.updateBanner();
  },

  clear() {
    sessionStorage.removeItem('admin_ctx_id');
    sessionStorage.removeItem('admin_ctx_name');
    this.updateBanner();
  },

  isActive() { return !!this.activeUserId; },

  resolveUserId(ownUserId) {
    return this.activeUserId || ownUserId;
  },

  // Call this on every page load to restore banner if context is active
  restore() {
    if (this.isActive()) this.updateBanner();
  },

  updateBanner() {
    let banner = document.getElementById('admin-impersonation-banner');
    if (this.activeUserId) {
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'admin-impersonation-banner';
        banner.style.cssText = [
          'position:fixed;top:60px;left:0;right:0;z-index:90;',
          'background:var(--accent);color:white;',
          'padding:8px 24px;font-size:0.82rem;font-weight:600;',
          'display:flex;align-items:center;justify-content:space-between;',
          'letter-spacing:0.03em;box-shadow:0 2px 12px rgba(0,0,0,0.4);'
        ].join('');
        document.body.appendChild(banner);
      }
      const name   = escapeHtml(AdminContext.activeUserName);
      const userId = AdminContext.activeUserId;
      banner.innerHTML =
        '<span style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
          '&#9888; Managing pull list for: <strong>' + name + '</strong>' +
          '<button id="banner-copy-uuid-btn" title="Copy UUID to clipboard — use this when merging into a real account" style="' +
            'background:rgba(255,255,255,0.15);border:1px solid rgba(255,255,255,0.35);' +
            'color:white;padding:2px 8px;border-radius:3px;cursor:pointer;' +
            'font-size:0.7rem;font-weight:400;letter-spacing:0.02em;font-family:monospace;' +
            'white-space:nowrap' +
          '">' + userId.slice(0, 8) + '… Copy UUID</button>' +
        '</span>' +
        '<button id="banner-exit-btn" style="background:rgba(255,255,255,0.2);border:1px solid rgba(255,255,255,0.4);color:white;padding:3px 10px;border-radius:3px;cursor:pointer;font-size:0.78rem">' +
        '&#x2715; Back to my account</button>';
      document.getElementById('banner-exit-btn').addEventListener('click', () => {
        AdminContext.clear();
        const sel = document.getElementById('admin-user-select');
        if (sel) sel.value = '';
        window.location.reload();
      });
      document.getElementById('banner-copy-uuid-btn').addEventListener('click', async () => {
        const copyBtn = document.getElementById('banner-copy-uuid-btn');
        try {
          await navigator.clipboard.writeText(userId);
          copyBtn.textContent = '✓ Copied';
          setTimeout(() => { if (copyBtn) copyBtn.textContent = userId.slice(0, 8) + '… Copy UUID'; }, 2000);
        } catch {
          // Fallback for non-HTTPS or permission denied
          const ta = document.createElement('textarea');
          ta.value = userId;
          ta.style.position = 'fixed';
          ta.style.opacity  = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
          copyBtn.textContent = '✓ Copied';
          setTimeout(() => { if (copyBtn) copyBtn.textContent = userId.slice(0, 8) + '… Copy UUID'; }, 2000);
        }
      });
    } else if (banner) {
      banner.remove();
    }
  }
};

// ── App Settings API ─────────────────────────────────────────
const Settings = {
  async get(key) {
    const { data } = await db
      .from('app_settings')
      .select('value')
      .eq('key', key)
      .single();
    return data?.value ?? null;
  },

  async set(key, value) {
    const { error } = await db
      .from('app_settings')
      .upsert({
        key,
        value,
        updated_at: new Date().toISOString(),
        tenant_id: TenantContext.current().id,
      });
    return { error };
  },

  async isMaintenanceMode() {
    const val = await this.get('maintenance_mode');
    return val === 'true';
  },

  async setMaintenanceMode(on) {
    return await this.set('maintenance_mode', on ? 'true' : 'false');
  },

  // Anon-safe maintenance check (F149) — for the two submit paths an
  // anonymous, not-yet-authenticated visitor can reach: index.html's
  // registration and forgot-password.html's reset request. isMaintenanceMode()
  // above cannot be reused there: app_settings' only SELECT policy is
  // `TO authenticated` with zero anon grant (confirmed live — an anon read
  // returns 42501 permission denied, not an empty row), so it would silently
  // always return false under an anon session regardless of the real value.
  // This calls a narrow SECURITY DEFINER RPC that returns only the boolean
  // (docs/sql/2026-08-31-f149-maintenance-mode-anon-check.sql) — same
  // minimal-projection pattern as resolve_tenant_by_slug / get_popular_series.
  // Fails OPEN (returns false) on any RPC error — a missed maintenance
  // banner is much cheaper than blocking real signups/resets on a hiccup.
  async isMaintenanceModePublic(tenantId) {
    try {
      const { data, error } = await db.rpc('is_maintenance_mode', { p_tenant_id: tenantId });
      if (error) { console.warn('is_maintenance_mode RPC failed', error); return false; }
      return data === true;
    } catch (err) {
      console.warn('is_maintenance_mode RPC threw', err);
      return false;
    }
  },

  // Order deadline — admin-set date string ('YYYY-MM-DD') or null if unset.
  // The catalog banner reads this and hides itself once the date has passed.
  async getOrderDeadline() {
    const val = await this.get('order_deadline');
    return val || null; // empty string treated as unset
  },

  async setOrderDeadline(dateStr) {
    return await this.set('order_deadline', dateStr || '');
  },
};

// ── Usage Analytics ───────────────────────────────────────────
// Fire-and-forget event logger. Never blocks UI — errors are silent.
// Admin actions and impersonated sessions are not logged to keep
// data clean (events should reflect real customer behaviour only).
const UsageEvents = {
  // Internal: insert one row. Returns immediately — caller does not await.
  _log(userId, eventType, metadata = {}) {
    if (!userId) return;
    // Do not log events triggered while admin is impersonating a customer
    if (AdminContext.isActive()) return;

    // Resolve tenant_id defensively — UsageEvents may be called before
    // TenantContext.resolve() completes (it's fire-and-forget from anywhere).
    // Fall back to FOUNDING_TENANT.id if TenantContext isn't ready.
    // (Phase 3.3 removed the tenant_id column default — this fallback
    //  is now the only safety net.)
    let tenantId;
    try {
      tenantId = TenantContext.current().id;
    } catch {
      tenantId = FOUNDING_TENANT.id;
    }

    db.from('usage_events')
      .insert({ user_id: userId, event_type: eventType, metadata, tenant_id: tenantId })
      .then(() => {})
      .catch(() => {});
  },

  // Public helpers — call these from page scripts
  reserve(userId, catalogItem) {
    this._log(userId, 'reserve', {
      title:         catalogItem?.title        || null,
      publisher:     catalogItem?.publisher    || null,
      series_name:   catalogItem?.series_name  || null,
      distributor:   catalogItem?.distributor  || null,
      catalog_month: catalogItem?.catalog_month || null,
      price_usd:     catalogItem?.price_usd    || null,
    });
  },

  // extra — optional flags merged into metadata. Used by mylist.html's F110
  // § 2.2 cancel-exception path to flag a cancellation that walks away from
  // a copy already submitted to the distributor, so the store can find and
  // reconcile that order (Rick, 2026-08-03).
  cancel(userId, catalogItem, extra = {}) {
    this._log(userId, 'cancel', {
      title:         catalogItem?.title        || null,
      publisher:     catalogItem?.publisher    || null,
      series_name:   catalogItem?.series_name  || null,
      distributor:   catalogItem?.distributor  || null,
      catalog_month: catalogItem?.catalog_month || null,
      ...extra,
    });
  },

  subscribe(userId, seriesName, distributor, source = null) {
    const metadata = { series_name: seriesName, distributor };
    if (source) metadata.source = source;
    this._log(userId, 'subscribe', metadata);
  },

  unsubscribe(userId, seriesName, distributor) {
    this._log(userId, 'unsubscribe', { series_name: seriesName, distributor });
  },

  // Subscribe-banner impressions and closes (docs/promo-banner-settings-analytics.md).
  // banner_id is the campaign id, so Analytics can read one campaign at a time.
  // catalog.html owns the once-per-customer-per-campaign guard for 'shown'.
  // analytics.html keeps both types OUT of its general activity metrics (they are
  // not customer activity), so adding them changes none of its existing numbers.
  promoBannerShown(userId, bannerId) {
    this._log(userId, 'promo_banner_shown', { banner_id: bannerId });
  },

  promoBannerDismissed(userId, bannerId) {
    this._log(userId, 'promo_banner_dismissed', { banner_id: bannerId });
  },

  // A Top Picks link (catalog.html?pick=<id>&ref=<source>) opened its title.
  // docs/top-picks-emails-and-notification-settings.md § 3.2. Unlike the banner
  // events above, this IS customer activity (a click), so analytics.html may count
  // it like any other event; `source` is 'email-catalog', 'email-arrivals' or 'link'.
  pickOpened(userId, { source, catalogId } = {}) {
    this._log(userId, 'pick_opened', { source: source || 'link', catalog_id: catalogId || null });
  },

  catalogView(userId, { catalogMonth, page, search, publisher, distributor } = {}) {
    this._log(userId, 'catalog_view', {
      catalog_month: catalogMonth || null,
      page:          page         || 1,
      search:        search       || null,
      publisher:     publisher    || null,
      distributor:   distributor  || null,
    });
  },

  pageView(userId, page, metadata = {}) {
    // page: 'mylist' | 'arrivals' | 'subscriptions'
    this._log(userId, 'page_view', { page, ...metadata });
  },

  login(userId) {
    // Logged immediately after successful sign-in, before redirect
    this._log(userId, 'login');
  },

  logout(userId) {
    this._log(userId, 'logout');
  },

  // One 'visit' per browsing session, called from initNav() on every signed-in
  // page load. 'login' above fires only on an email+password sign-in, so it
  // misses magic-link sign-ins and every return visit on a persisted session
  // (production 2026-09-29: 53 logins against 1,669 reserves). A visit is the
  // first page load after VISIT_GAP_MS of inactivity, tracked per user in
  // localStorage. If storage is unavailable nothing is logged: an under-count
  // is safer than one visit per page load.
  VISIT_GAP_MS: 30 * 60 * 1000,
  visit(userId) {
    if (!userId || AdminContext.isActive()) return;
    const key = `pl_last_activity_${userId}`;
    try {
      const now  = Date.now();
      const last = Number(localStorage.getItem(key)) || 0;
      localStorage.setItem(key, String(now));
      if (now - last < this.VISIT_GAP_MS) return;
    } catch {
      return;
    }
    this._log(userId, 'visit');
  },
};

// Check maintenance mode — redirect non-admins to a holding page
async function checkMaintenanceMode(isAdmin) {
  if (isAdmin) return; // admins always get through
  const maint = await Settings.isMaintenanceMode();
  if (maint) {
    document.body.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;
                  background:var(--bg);font-family:var(--font-body);">
        <div style="text-align:center;padding:40px;max-width:420px">
          <div style="font-family:var(--font-display);font-size:3rem;
                      letter-spacing:0.05em;margin-bottom:8px">
            PULL<span style="color:var(--accent)">LIST</span>
          </div>
          <div style="font-size:1.6rem;font-weight:600;margin:24px 0 12px;
                      color:var(--text-primary)">Catalog Update In Progress</div>
          <p style="color:var(--text-secondary);line-height:1.7;margin-bottom:28px">
            We're updating the monthly catalog right now.<br>
            The site will be back shortly — please check again in a few minutes.
          </p>
          <div style="font-size:0.78rem;color:var(--text-muted)">
            Questions? Contact the shop directly.
          </div>
        </div>
      </div>`;
    throw new Error('maintenance'); // stop page init
  }
}

// ── Pagination helper (shared across API objects) ──────────────
// PostgREST silently caps an unbounded select() at 1000 rows (its default
// max-rows setting) instead of erroring, so any query that can outgrow that
// — per-user across a long lifetime, or tenant-wide across all customers —
// needs to loop by range() rather than issue a single unbounded request.
// F139 (2026-08-23): catalog.html's reserved-status map was silently
// missing the admin test account's own reservation because getMyIds() had
// no ORDER BY at all, so which rows got dropped by the cap was arbitrary
// rather than merely "oldest missing." F140 (2026-08-24): audited every
// other Supabase query in the app for the same shape and found five more
// live instances — Recommendations' per-user signal queries and
// Subscriptions.getAllAdmin() below both now route through this same
// helper. buildQuery is a zero-arg function returning a fresh query builder
// (already filtered/ordered) — a new one is needed per page since range()
// must be chained on each call.
async function fetchAllRows(buildQuery, pageSize = 1000) {
  let all = [];
  let offset = 0;
  while (true) {
    const { data, error } = await buildQuery().range(offset, offset + pageSize - 1);
    if (error) return { data: all, error };
    all = all.concat(data || []);
    if (!data || data.length < pageSize) break;
    offset += pageSize;
  }
  return { data: all, error: null };
}

// ── Catalog visibility filters (S4, 2026-09-24) ───────────────
// The ONE reader of app_settings.catalog_filters. Both surfaces it governs —
// catalog.html's Monthly Catalog and admin.html's Paper Orders print — call
// this, so the rule cannot drift between them. That single-writer reasoning is
// F143/F156's, applied to a predicate instead of a write.
//
// Plan: docs/admin-settings-catalog-visibility.md. settings.html writes the
// config; this reads it.
//
// ⚠️ FAILS OPEN — and "open" means THE DEFAULTS, not literally everything.
// Corrected 2026-09-24 after a verification run measured the difference: a
// missing row, an unreadable row and malformed JSON all fall back to
// defaults(), which are permissive on every dimension EXCEPT `hidePastFoc`
// (true, in 'today' mode — titles whose FOC has already passed; see defaults()
// below. This said "so the print's existing FOC rule survives" until 2026-09-29,
// when the default mode was reversed from 'month' to 'today').
// So a corrupt config shows the same catalog an unconfigured tenant sees, not
// the full unfiltered month. That is the honest contract, and this comment
// claimed "SHOW EVERYTHING" until a test asserted it and failed.
//
// A config that would hide EVERY row is separately ignored — see apply().
//
// app_settings.value is untyped text with no CHECK constraint, and an empty
// catalog is a broken store while an over-long print is only paper. This is the
// deliberate inverse of Tier, which fails closed because *free* is its safe
// render.
//
// ⚠️ WHY THIS FILTERS CLIENT-SIDE, correcting the plan's § 3.2. That section
// said the filters would be query predicates, arguing it would make the catalog
// FASTER than today by fetching fewer rows. That is not achievable as designed:
// publisher exclusions are stored as `lower(btrim(publisher))` keys (matching
// getReservedPublishers()' own normalisation and the S1 RPC's), but
// `catalog.publisher` holds mixed case, and PostgREST's `not.in` compares raw
// column values with no way to express a lowercased comparison. Sending display
// values instead would work, but it needs a key->display mapping built from the
// month's actual publisher list, which is a real optimisation and not this step.
// Filtering client-side is also structurally free here: every catalog.html
// path ALREADY fetches all matching rows and then filters in the browser — it
// is where `hideVariants` has always been applied — so this adds a predicate
// beside an existing one rather than changing how anything paginates.
const CatalogFilters = {
  KEY: 'catalog_filters',

  defaults() {
    return {
      v: 1,
      publishersHidden: [],
      showStandard: true,
      showVariants: true,
      showRestricted: true,
      ratioMax: null,
      // ⚠️ TRUE, and this resolves a conflict between two recorded decisions.
      // Q2 (Rick, 2026-09-23) is "hide past-FOC on BOTH surfaces". § 3.4 is
      // "no config means show everything". Both cannot hold for the default.
      // Resolved in Q2's favour for the FOC dimension specifically, because
      // § 3.4's fail-open rule exists to stop a bad config EMPTYING a surface,
      // and hiding titles that can no longer be ordered is not an empty surface.
      hidePastFoc: true,
      // ⚠️ 'today', NOT 'month' — REVERSED 2026-09-29 (Rick, Q8). This line read
      // `focMode: 'month'`, chosen because it reproduced the print's old
      // hardcoded rule exactly (admin.html hid FOC <= the catalog month).
      // Measured on production's October catalog it was wrong for the CUSTOMER
      // surface: it hid 177 titles (8.0%), every one with an FOC of 2026-10-12
      // to 10-26, i.e. none past and all still reservable, since isFocPast()
      // is date-based (foc_date < today). Q2's rationale was that a title past
      // FOC is unreservable; only 'today' matches that. Existing saved configs
      // are unaffected: load() merges over these defaults, and settings.html
      // saves focMode explicitly.
      // COST, stated rather than buried: the PRINT follows the same default, so
      // with no config it now lists every title whose FOC has not passed. On
      // October data that is all 2,215 rows (50 pages, measured on the real
      // print) instead of 2,038 (46). The month rule is still one radio away on
      // settings.html.
      focMode: 'today',
      hideZeroPrice: false,
    };
  },

  _key(s) { return (s || '').trim().toLowerCase(); },

  async load() {
    try {
      const raw = await Settings.get(this.KEY);
      if (!raw) return this.defaults();
      const parsed = JSON.parse(raw);
      const cfg = Object.assign(this.defaults(), parsed);
      cfg.publishersHidden = Array.isArray(parsed.publishersHidden)
        ? parsed.publishersHidden.map(s => this._key(s)).filter(Boolean)
        : [];
      cfg._hiddenSet = new Set(cfg.publishersHidden);
      return cfg;
    } catch (err) {
      console.warn('catalog_filters unreadable — showing everything', err);
      return this.defaults();
    }
  },

  // True when the row should be HIDDEN. `currentMonth` is needed only for
  // focMode 'month'; pass the catalog month the rows belong to.
  hides(row, cfg, currentMonth) {
    if (!row || !cfg) return false;
    const hiddenSet = cfg._hiddenSet || new Set(cfg.publishersHidden || []);
    if (hiddenSet.has(this._key(row.publisher))) return true;

    const cls = coverClassOf(row);
    if (cls === 'standard' && cfg.showStandard === false) return true;
    if (cls === 'variant'  && cfg.showVariants === false) return true;
    if (cls === 'restricted') {
      if (cfg.showRestricted === false) return true;
      if (cfg.ratioMax != null) {
        const d = ratioDenominator(row.order_requirement);
        // A malformed ratio (d null) is NOT hidden — it must not read as 0 and
        // slip past a "no harder than N" threshold in either direction.
        if (d != null && d > cfg.ratioMax) return true;
      }
    }
    if (cfg.hidePastFoc && row.foc_date) {
      // A row with no foc_date has no cutoff to be past, so it is always kept.
      const past = cfg.focMode === 'today'
        ? row.foc_date < DateUtils.todayLocal()
        : (currentMonth ? row.foc_date.slice(0, 7) <= currentMonth : false);
      if (past) return true;
    }
    if (cfg.hideZeroPrice && Number(row.price_usd) === 0) return true;
    return false;
  },

  // Filter a list. Nothing clever: if the config matches no row, the result is
  // empty, and that is correct.
  //
  // ⚠️ A ZERO-VISIBILITY GUARD USED TO LIVE HERE AND IT WAS A REAL BUG.
  // It read: if `kept` is empty, assume the config is pathological, ignore it
  // and return every row. The premise is wrong, because apply() is handed
  // WHATEVER SUBSET its caller is showing — and an empty result after a
  // narrowed query means "nothing here matches", not "your config would empty
  // the store". Found by Rick 2026-09-24: with a single publisher hidden, a
  // customer picking that publisher in catalog.html's own filter got a subset
  // in which every row was hidden, so the guard fired and served all 67 hidden
  // titles. The filter was bypassed by using the product normally.
  //
  // The guard is now on the WRITE side, in settings.html's save, where it
  // belongs: "would this config leave the catalog empty" is a property of the
  // config against the whole month, evaluated once when someone creates it —
  // not something a read path should infer from a page of results.
  //
  // `exempt` forces a row visible regardless. catalog.html passes the
  // customer's own reserved set: a title someone has already reserved is never
  // hidden, or a filter could strand it the way F155 stranded DNX #1 — present
  // in the database, absent from every surface the customer can reach.
  apply(rows, cfg, currentMonth, exempt) {
    if (!cfg || !Array.isArray(rows) || !rows.length) return rows || [];
    return rows.filter(r => (exempt && exempt(r)) || !this.hides(r, cfg, currentMonth));
  },
};
window.CatalogFilters = CatalogFilters;

// ── Page header banner (docs/page-header-banner.md) ─────
// The art in the empty space right of the page title on the four CUSTOMER pages
// (catalog, mylist, subscriptions, arrivals) — one setting for all of them, so
// the storefront reads as one brand. Staff pages (admin, analytics, settings)
// do not carry it. ONE module owns the whole contract — the stored shape, the
// URL rule, the tier rule and the render — so those pages (readers) and
// settings.html (writer + preview) cannot disagree about it. That is
// CatalogFilters' lesson (the writer once carried its own copy of the
// defaults) applied up front.
//
// Named page_banner / PageBanner, not catalog_*: it began as the catalog's
// banner and was widened to all four pages BEFORE anything was saved or
// promoted, which is the only time the key could be renamed for free.
//
// Stored in app_settings.page_banner as JSON text: { v:1, mode, imageUrl }.
// No schema change — app_settings is (tenant_id, key, value text) with no key
// allowlist, and the existing admin write policies already cover it.
//
//   mode 'default'  the platform artwork (assets/banner-v3.webp: the apex hero's
//                   scene, reframed to show the whole figure). This is also what
//                   an ABSENT row means.
//   mode 'custom'   the tenant's own image at `imageUrl` — PAID TIER ONLY.
//   mode 'off'      no banner.
//
// Tier rule (docs/f72-multi-tenant-branding.md § 0.1): custom visual branding
// is the paid tier's; free renders platform defaults. A stored 'custom' on a
// free tenant therefore resolves to the PLATFORM art, never to the custom
// image — the free render is always the safe one (same direction as Tier).
//
// Failure directions, chosen on purpose:
//   - unreadable / malformed config  -> the default art (decoration, so a
//     broken row must not take it away or throw)
//   - a custom image that will not load -> NOTHING. Showing platform art on a
//     store that chose its own would be the wrong shop's identity on its page.
//
// imageUrl is assigned to an <img>'s src and never to CSS or innerHTML, and
// must be https:, so a stored value cannot inject markup or a javascript: URL.
const PageBanner = {
  KEY: 'page_banner',
  // -v3 is load-bearing (v1 was the first cut, a tight crop; v2 the reframed scene
  // at 19 KB, never promoted; v3 the same scene re-encoded at 14 KB; 2026-10-02):
  // _headers serves this path `immutable` for a year, so re-exporting the art
  // REQUIRES bumping to -v4 and updating this constant, the four preload links and
  // the _headers entry together.
  DEFAULT_SRC: 'assets/banner-v3.webp',
  MODES: ['default', 'custom', 'off'],

  defaults() { return { v: 1, mode: 'default', imageUrl: '' }; },

  // Normalised https URL, or null. https only; 2,048 chars is the practical
  // browser/CDN ceiling and bounds what a settings row can carry.
  cleanUrl(raw) {
    const s = (raw == null ? '' : String(raw)).trim();
    if (!s || s.length > 2048) return null;
    let u;
    try { u = new URL(s); } catch { return null; }
    return u.protocol === 'https:' ? u.href : null;
  },

  // maybeSingle(), not Settings.get(): get() uses .single(), which answers 406
  // for the no-row case, and a tenant that never saved a banner is the NORMAL
  // case — it would log a failed request in every customer's console on every
  // catalog load.
  async load() {
    try {
      const { data, error } = await db.from('app_settings')
        .select('value').eq('key', this.KEY).maybeSingle();
      if (error || !data || !data.value) return this.defaults();
      return this.parse(data.value);
    } catch (err) {
      console.warn('page_banner unreadable — using the default art', err);
      return this.defaults();
    }
  },

  parse(raw) {
    try {
      const p = JSON.parse(raw);
      return {
        v: 1,
        mode: this.MODES.includes(p && p.mode) ? p.mode : 'default',
        imageUrl: this.cleanUrl(p && p.imageUrl) || '',
      };
    } catch { return this.defaults(); }
  },

  // The one decision: what, if anything, to show. Returns { src, custom } or null.
  resolve(cfg, tenant) {
    const c = cfg || this.defaults();
    if (c.mode === 'off') return null;
    if (c.mode === 'custom' && c.imageUrl && Tier.isPaid(tenant)) {
      return { src: c.imageUrl, custom: true };
    }
    return { src: this.DEFAULT_SRC, custom: false };
  },

  // Fills `host` (an empty .brand-banner element). Safe to call repeatedly —
  // settings.html re-mounts its live preview with it. Decorative, so alt is
  // empty and the host is aria-hidden in the markup.
  mount(host, cfg, tenant) {
    if (!host) return;
    host.textContent = '';
    host.classList.remove('is-ready');
    const pick = this.resolve(cfg, tenant);
    if (!pick) { host.hidden = true; return; }
    host.hidden = false;
    const img = new Image();
    img.alt = '';
    img.decoding = 'async';
    // A tenant's own image comes from a host we do not control, so it must not
    // compete with the covers. The default art is 11 KB, preloaded in each page
    // head, and is the LCP element on pages with no cover grid: leave it at
    // normal priority.
    if (pick.custom) { img.setAttribute('fetchpriority', 'low'); img.referrerPolicy = 'no-referrer'; }
    // Handlers BEFORE src: a cached image can fire load synchronously.
    img.onload = () => host.classList.add('is-ready');
    img.onerror = () => { host.hidden = true; };
    img.src = pick.src;
    host.appendChild(img);
    // Seasonal snow over the PLATFORM art only: a store that chose its own image
    // has chosen how it looks, and 'off' returned above.
    if (!pick.custom && this.snowActive()) this.addSnow(host);
  },

  // Snow over the default art, December 1 to January 5 (the customer's local
  // date), then it stops by itself. `?snow=1` / `?snow=0` on a page address forces
  // it on or off for THAT page load, which is how it is previewed out of season;
  // it changes nothing stored. Purely cosmetic and never throws.
  snowActive(now = new Date()) {
    try {
      const q = new URLSearchParams(location.search).get('snow');
      if (q === '1') return true;
      if (q === '0') return false;
    } catch (_) { /* no location: fall through to the date */ }
    const m = now.getMonth(), d = now.getDate();
    return m === 11 || (m === 0 && d <= 5);
  },

  // Three empty layers; style.css draws the flakes and animates them with
  // transform only (no layout, no repaint, no request, no image file).
  addSnow(host) {
    const snow = document.createElement('span');
    snow.className = 'banner-snow';
    snow.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) snow.appendChild(document.createElement('i'));
    host.appendChild(snow);
  },

  // The one call a customer page makes, FIRST THING in its init. Starts the
  // settings read immediately, in parallel with auth and tenant resolution, and
  // paints as soon as it can:
  //   - 'default' and 'off' need NO tenant (resolve() consults Tier only for
  //     'custom'), so they paint the moment the read returns. This matters: the
  //     art is the largest paint on pages with no cover grid, and waiting for
  //     initNav + the maintenance check put it at the end of the whole init
  //     chain (Lighthouse: My List mobile LCP 2.9 s against 1.4 s without it).
  //   - 'custom' is the PAID tier's, so it must wait for the tenant. If the
  //     tenant never resolves, show NOTHING: a null tenant would read as free
  //     and paint the platform art on a store that chose its own.
  // Never throws or rejects: this is decoration, and a page's init must not be
  // able to fail on it.
  async show(host) {
    try {
      const cfg = await this.load();
      if (cfg.mode !== 'custom') { this.mount(host, cfg, null); return; }
      let tenant = null;
      for (let i = 0; i < 300 && !tenant; i++) {  // up to ~12 s, then give up quietly
        try { tenant = TenantContext.current(); }  // throws until resolve() has finished
        catch (_) { await new Promise(r => setTimeout(r, 40)); }
      }
      if (tenant) this.mount(host, cfg, tenant);
    } catch (err) { console.warn('PageBanner.show failed — no banner', err); }
  },

  // Resolves true if `url` loads as an image. Used by settings.html so a dead
  // address is refused at save time instead of discovered by customers.
  test(url, timeoutMs = 8000) {
    return new Promise(resolve => {
      const u = this.cleanUrl(url);
      if (!u) return resolve(false);
      const img = new Image();
      const t = setTimeout(() => { img.src = ''; resolve(false); }, timeoutMs);
      img.onload = () => { clearTimeout(t); resolve(img.naturalWidth > 0); };
      img.onerror = () => { clearTimeout(t); resolve(false); };
      img.referrerPolicy = 'no-referrer';
      img.src = u;
    });
  },
};
window.PageBanner = PageBanner;

// ── Subscribe promo banner (docs/promo-banner-settings-analytics.md) ─────
// The closable "Subscribe to a series…" message at the top of the Catalog. Built
// on PageBanner's pattern: ONE module owns the stored shape, the read, the
// render and the campaign id, so catalog.html (reader), settings.html (writer
// + live preview) and analytics.html (which needs the live campaign id) cannot
// disagree about any of it.
//
// Stored in app_settings.promo_banner as JSON text:
//   { v:1, enabled, id, text, link_text, link_target }
// Resolution order: that row -> else the legacy tenants.branding.promo_banner
// (the original SQL-only home, still live on both environments) -> else nothing.
// The legacy value is a READ FALLBACK ONLY: nothing here writes or deletes it, so
// on deploy nothing changes for a store that has never saved from Settings, and
// it stays in place as the rollback.
//
// The link target is a fixed list of app pages, not a free URL (D4): an
// admin-editable href would need URL validation, and a javascript: link is the
// obvious hazard. text and link_text only ever reach the page through
// textContent, never innerHTML.
//
// The campaign `id` is what "show it again to everyone" changes: dismissal is a
// per-browser localStorage key that includes the id, so a new id re-shows it.
const PromoBanner = {
  KEY: 'promo_banner',
  TEXT_MAX: 200,
  LABEL_MAX: 40,
  TARGETS: {
    subscriptions: 'subscriptions.html',
    catalog:       'catalog.html',
    mylist:        'mylist.html',
    arrivals:      'arrivals.html',
  },
  TARGET_LABELS: {
    subscriptions: 'Subscriptions',
    catalog:       'Catalog',
    mylist:        'My List',
    arrivals:      'This Week',
  },
  // The shipped wording. "Restore default text" copies text / link_text / link_target
  // from here; it never touches enabled or the campaign id.
  DEFAULTS: {
    v: 1,
    enabled: true,
    id: 'sub-promo-1',
    text: 'Subscribe to a series and never miss an issue — auto-reserved every month.',
    link_text: 'Learn more',
    link_target: 'subscriptions',
  },

  defaults() { return { ...this.DEFAULTS }; },

  // own-property check, not `in` / bare lookup: a stored link_target of
  // "constructor" must not resolve to Object's function.
  hasTarget(t) { return typeof t === 'string' && Object.prototype.hasOwnProperty.call(this.TARGETS, t); },
  hrefFor(target) { return this.hasTarget(target) ? this.TARGETS[target] : ''; },

  // Tolerant: bad JSON / a non-object -> null. Trims and CAPS text and link_text,
  // so an over-long stored value can never render absurdly. (The Settings panel
  // refuses over-long input at save time; this is the read-side backstop.)
  parse(raw) {
    let p = raw;
    if (typeof raw === 'string') { try { p = JSON.parse(raw); } catch { return null; } }
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    return {
      v: 1,
      enabled: p.enabled === true,
      id: str(p.id, 80),
      text: str(p.text, this.TEXT_MAX),
      link_text: str(p.link_text, this.LABEL_MAX),
      link_target: this.hasTarget(p.link_target) ? p.link_target : '',
    };
  },

  // The old shape carries link_href; map it onto the fixed list. A href that is
  // not one of the four app pages becomes "no link" (D4).
  targetOfHref(href) {
    const h = typeof href === 'string' ? href.trim() : '';
    return Object.keys(this.TARGETS).find(k => this.TARGETS[k] === h) || '';
  },
  fromLegacy(branding) {
    const p = branding && branding.promo_banner;
    if (!p || typeof p !== 'object') return null;
    return this.parse({ ...p, link_target: this.targetOfHref(p.link_href) });
  },

  // maybeSingle(), not Settings.get(): get() uses .single(), which answers HTTP 406
  // for a missing row, and "no row yet" is the NORMAL case for every store
  // (PageBanner.load() makes the same choice). Never throws. Returns
  // { cfg, source: 'row'|'legacy'|'none', updatedAt, error }; `error` is set when
  // the READ failed (as opposed to the row simply being absent), so settings.html
  // can refuse to save over a row it could not read.
  // timeoutMs: the catalog awaits this inside its init chain, so a stalled request
  // must not hold the page; it falls back to the legacy value after that long.
  // The Settings panel passes none.
  async loadWithMeta(tenant, { timeoutMs = 0 } = {}) {
    const legacy = (error = null) => {
      const cfg = this.fromLegacy(tenant && tenant.branding);
      return { cfg, source: cfg ? 'legacy' : 'none', updatedAt: null, error };
    };
    const read = (async () => {
      try {
        const { data, error } = await db.from('app_settings')
          .select('value, updated_at').eq('key', this.KEY).maybeSingle();
        if (error) { console.warn('promo_banner read failed', error); return legacy(error); }
        const cfg = data && data.value ? this.parse(data.value) : null;
        if (cfg) return { cfg, source: 'row', updatedAt: data.updated_at || null, error: null };
        return legacy();
      } catch (err) {
        console.warn('promo_banner unreadable', err);
        return legacy(err);
      }
    })();
    if (!timeoutMs) return read;
    let t;
    const timer = new Promise(r => { t = setTimeout(() => r(legacy(new Error('promo_banner read timed out'))), timeoutMs); });
    return Promise.race([read, timer]).finally(() => clearTimeout(t));
  },
  async load(tenant, opts) { return (await this.loadWithMeta(tenant, opts)).cfg; },

  // localStorage keys. Dismissal is per browser and keeps its original name (a
  // dismissal made before this module existed still holds). The shown key also
  // carries the user id, so two customers on one browser each log their own
  // impression.
  dismissKey(slug, id) { return `pulllist_promo_dismissed_${slug || 'default'}_${id}`; },
  shownKey(slug, id, userId) { return `pulllist_promo_shown_${slug || 'default'}_${id}_${userId}`; },

  // New campaign id: sub-promo-yyyymmdd-hhmmss in LOCAL time. startedAt() reads
  // the date back out for the status lines in Settings and Analytics; the original
  // 'sub-promo-1' (and any hand-set id) has none, which reads as "original campaign".
  newCampaignId(d = new Date()) {
    const p = n => String(n).padStart(2, '0');
    return `sub-promo-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  },
  startedAt(id) {
    const m = /^sub-promo-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(id || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]) : null;
  },

  // Builds the banner into `host`. Same classes and the same textContent rule the
  // catalog always used, so the Settings preview is the real thing, not a drawing.
  // Safe to call repeatedly. `preview` makes the close button and the link inert.
  // On a real close the host hides FIRST and onDismiss runs after, inside a
  // try/catch, so a storage or logging failure can never leave a closed banner open.
  mount(host, cfg, { onDismiss, preview = false } = {}) {
    if (!host) return;
    host.textContent = '';
    const content = document.createElement('div');
    content.className = 'promo-banner-content';
    const textSpan = document.createElement('span');
    textSpan.textContent = cfg.text;
    content.appendChild(textSpan);
    const href = this.hrefFor(cfg.link_target);
    if (href && cfg.link_text) {
      const link = document.createElement('a');
      link.href = href;
      link.className = 'promo-banner-link';
      link.textContent = cfg.link_text;
      if (preview) link.addEventListener('click', e => e.preventDefault());
      content.appendChild(link);
    }
    host.appendChild(content);

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'promo-banner-dismiss';
    dismissBtn.setAttribute('aria-label', 'Dismiss');
    dismissBtn.textContent = '×';
    if (preview) {
      dismissBtn.tabIndex = -1;
      dismissBtn.setAttribute('aria-disabled', 'true');
    } else {
      dismissBtn.addEventListener('click', () => {
        host.style.display = 'none';
        try { if (onDismiss) onDismiss(); }
        catch (err) { console.warn('promo banner onDismiss failed', err); }
      });
    }
    host.appendChild(dismissBtn);
    host.style.display = 'flex';
  },
};
window.PromoBanner = PromoBanner;

// ── Pre-order API ─────────────────────────────────────────────
const Preorders = {
  async getMyIds(userId) {
    const { data } = await fetchAllRows(() => db
      .from('preorders')
      .select('catalog_id, quantity')
      .eq('user_id', userId));
    // Returns Map of catalogId -> quantity
    const map = new Map();
    (data || []).forEach(r => map.set(r.catalog_id, r.quantity || 1));
    return map;
  },

  async getMy(userId) {
    const { data, error } = await fetchAllRows(() => db
      .from('preorders')
      .select(`
        id,
        created_at,
        quantity,
        notes,
        fulfilled,
        fulfilled_at,
        arrival_outcome,
        catalog (
          id, distributor, item_code, upc, isbn, title, series_name, publisher,
          issue_number, format, price_usd, foc_date, on_sale_date,
          writer, artist, cover_url, variant_type, catalog_month,
          withdrawn_at, withdrawn_last_seen_month
        )
      `)
      .eq('user_id', userId)
      // id tiebreaker (F140, 2026-08-24): created_at alone has ties — bulk
      // auto-reserve inserts for subscribers can share one timestamp — and
      // an ORDER BY without a unique tiebreaker isn't guaranteed stable
      // across separate range() page requests once this account's total
      // crosses 1000 rows (F139).
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }));
    return { items: data || [], error };
  },

  async reserve(userId, catalogId, quantity = 1) {
    const { data, error } = await db
      .from('preorders')
      .insert({
        user_id: userId,
        catalog_id: catalogId,
        quantity,
        tenant_id: TenantContext.current().id,
      })
      .select()
      .single();
    return { data, error };
  },

  // Insert-or-update a reservation, setting quantity. Unlike reserve(), this is
  // idempotent on the (user_id, catalog_id) unique key — re-submitting an item a
  // customer already has updates the quantity instead of failing with 23505.
  // Used by the admin Paper Orders submit path, where the admin sets explicit
  // per-customer quantities and expects them to stick. Returns { data, error }.
  async upsertReservation(userId, catalogId, quantity = 1) {
    const { data, error } = await db
      .from('preorders')
      .upsert({
        user_id: userId,
        catalog_id: catalogId,
        quantity,
        tenant_id: TenantContext.current().id,
      }, { onConflict: 'user_id,catalog_id' })
      .select()
      .single();
    return { data, error };
  },

  // Bulk insert-or-update multiple reservations in one call. Used by the
  // shelf-copy suggested-order feature (admin only) to apply several rows at
  // once; each row must include tenant_id explicitly (post-3.3: no column
  // default). Returns { error }.
  async bulkUpsert(rows) {
    const { error } = await db
      .from('preorders')
      .upsert(rows, { onConflict: 'user_id,catalog_id' });
    return { error };
  },

  async updateQuantity(userId, catalogId, quantity) {
    const { error } = await db
      .from('preorders')
      .update({ quantity })
      .eq('user_id', userId)
      .eq('catalog_id', catalogId);
    return { error };
  },

  async cancel(userId, catalogId) {
    // Guard: refuse to cancel a fulfilled row. This protects the audit
    // trail (fulfilled_at timestamp) and prevents customers from wiping
    // out a row the store has already counted as in-hand. The post-on-sale
    // auto-fulfill (Phase 3.6) means many rows will be fulfilled even
    // though no admin ever clicked anything.
    const { data: existing, error: lookupErr } = await db
      .from('preorders')
      .select('id, fulfilled, arrival_outcome, catalog:catalog_id(distributor, item_code, upc, isbn, withdrawn_at)')
      .eq('user_id', userId)
      .eq('catalog_id', catalogId)
      .maybeSingle();
    if (lookupErr) return { error: lookupErr };
    if (!existing) return { error: { message: 'Reservation not found' } };

    const c = existing.catalog || {};

    // F110 § 2.2 — a withdrawn title (the distributor no longer publishes
    // this code) overrides BOTH guards below, not just the FOC lock: the
    // customer cannot be held to a book that cannot arrive. Deliberate,
    // Rick-authorized exception implemented at this call site;
    // isFocPast()/isFocLocked() are untouched.
    const isWithdrawn = !!c.withdrawn_at;

    // The ordered-state guard (below) and the supplier-rejected allowance both read the same signed ledger, so it is
    // read ONCE, up front. Superseded order: the fulfilled refusal used to come first and skip this read entirely.
    //
    // Refuse to cancel a code the store has already submitted to the distributor (order_submissions), independent of
    // fulfilled — Rick's direction, F101/F102 session: "ordered" locks the customer the same way "fulfilled" (arrived)
    // already does.
    //
    // order-loop-closure Session B (F117/F108 § 4.4): get_ordered_codes() now returns a signed order_state
    // ('ordered' | 'unavailable') instead of a bare row match — a code with only a zero/negative net quantity (a
    // rejection, or an adjustment that corrected the order away) is NOT "already placed" and must not lock the
    // customer out. Checking mere presence here would be the same false-promise the RPC itself was reworked to stop
    // making on My List (V-B2).
    let orderState = null;                       // 'ordered' | 'unavailable' | null (no ledger rows for this code)
    if (!isWithdrawn) {
      const orderCode = exportCode(c, c.distributor);
      if (orderCode) {
        // F162 — same truncation risk as getOrderedCodes() above, and this is the call site that actually blocks the
        // delete, not just a display label: an un-paginated call here means a genuinely-ordered code the response
        // happened to drop lets the cancel through for real. Paginated via fetchAllRows(), same fix, same reasoning.
        const { data: ordered } = await fetchAllRows(() => db.rpc('get_ordered_codes'));
        const hit = (ordered || []).find(o => o.distributor === c.distributor && o.order_code === orderCode);
        orderState = hit ? hit.order_state : null;
      }
    }

    // F163 (Rick, 2026-10-05): "the store doesn't need a lot of phone calls if the answer is that the supplier
    // rejected it." A CLOSED reservation may be cancelled when the supplier REJECTED its code (the ledger has rows and
    // nets to <= 0) and nothing shows the book arrived. The database already permits this (F109 blocks only a ledger
    // that nets > 0 and never reads `fulfilled`); only this client guard stood in the way. `arrival_outcome = 'arrived'`
    // keeps it refused: that book is on the shelf, whatever the ledger says. Withdrawn titles are handled above.
    const rejectedAndNotArrived = !isWithdrawn && orderState === 'unavailable' && existing.arrival_outcome !== 'arrived';

    // Order Follow-Up redesign (Rick, 2026-11-09, D5): "Can't get it" marks a title the store never ordered as
    // arrival_outcome 'not_available', and the customer is told "Not available — the store could not get this title."
    // with Remove allowed, open or closed. Refused if the code has since been ordered (the ordered guard below still
    // applies). F109's trigger permits the delete: no order nets > 0 for such a code.
    const notAvailable = !isWithdrawn && existing.arrival_outcome === 'not_available' && orderState !== 'ordered';
    const removableWhenClosed = rejectedAndNotArrived || notAvailable;

    // Guard: refuse to cancel a fulfilled row (unless withdrawn, supplier-rejected or not available, as above).
    if (!isWithdrawn && existing.fulfilled && !removableWhenClosed) {
      return { error: { message: "Can't cancel — the order for this item has already been placed. Ask the store to revert fulfillment first." } };
    }

    if (orderState === 'ordered') {
      return { error: { message: "Can't cancel — the order for this item has already been placed. Ask the store to revert fulfillment first." } };
    }

    let deleteQuery = db.from('preorders').delete().eq('user_id', userId).eq('catalog_id', catalogId);
    // Defensive race guard — skipped for withdrawn rows since a withdrawn reservation is cancellable even if it has
    // since become fulfilled, and for a supplier-rejected one for the same reason (F163, 2026-10-05), and for a
    // not-available one (2026-11-09).
    if (!isWithdrawn && !removableWhenClosed) deleteQuery = deleteQuery.eq('fulfilled', false);
    const { error } = await deleteQuery;
    return { error };
  },

  // Mark a single preorder as fulfilled/unfulfilled (admin only).
  async setFulfilled(preorderId, fulfilled) {
    const { error } = await db
      .from('preorders')
      .update({
        fulfilled,
        fulfilled_at: fulfilled ? new Date().toISOString() : null,
      })
      .eq('id', preorderId);
    return { error };
  },

  // Mark ALL preorders for a catalog item as fulfilled/unfulfilled (admin batch).
  // Used when an entire title arrives — marks every customer's copy at once.
  async setFulfilledByCatalogId(catalogId, fulfilled) {
    const { error } = await db
      .from('preorders')
      .update({
        fulfilled,
        fulfilled_at: fulfilled ? new Date().toISOString() : null,
      })
      .eq('catalog_id', catalogId);
    return { error };
  },

  // Admin only
  async getAll() {
    const { data, error } = await db
      .from('preorders')
      .select(`
        id,
        created_at,
        user_id,
        fulfilled,
        fulfilled_at,
        user_profiles ( full_name ),
        auth_users:user_id ( email ),
        catalog (
          id, distributor, item_code, title, series_name, publisher,
          issue_number, format, price_usd, foc_date, on_sale_date,
          writer, artist, cover_url
        )
      `)
      .order('created_at', { ascending: false });
    return { items: data || [], error };
  },
};

// ── Subscriptions ─────────────────────────────────────────────
const Subscriptions = {
  // Get all subscriptions for a user
  async getAll(userId) {
    const { data, error } = await db
      .from('subscriptions')
      .select('id, series_name, distributor, format, created_at')
      .eq('user_id', userId)
      .order('series_name', { ascending: true });
    return { items: data || [], error };
  },

  // Check if user is subscribed to a specific series
  async isSubscribed(userId, seriesName, distributor) {
    const { data } = await db
      .from('subscriptions')
      .select('id')
      .eq('user_id', userId)
      .eq('series_name', seriesName)
      .eq('distributor', distributor)
      .maybeSingle();
    return !!data;
  },

  // Subscribe to a series
  // format: the catalog format string (e.g. 'Comic Book', 'Trade Paperback').
  // Pass null for legacy/popular-series subscriptions — the import script
  // will default to comic-only matching via isComicFormat().
  // source: attribution for the subscribe usage event ('modal' | 'post_reserve_prompt' | null).
  async subscribe(userId, seriesName, distributor, format = null, source = null) {
    const { data, error } = await db
      .from('subscriptions')
      .insert({
        user_id: userId,
        series_name: seriesName,
        distributor,
        format,
        tenant_id: TenantContext.current().id,
      })
      .select()
      .single();
    if (!error) UsageEvents.subscribe(userId, seriesName, distributor, source);
    return { data, error };
  },

  // Unsubscribe from a series
  async unsubscribe(userId, seriesName, distributor) {
    const { error } = await db
      .from('subscriptions')
      .delete()
      .eq('user_id', userId)
      .eq('series_name', seriesName)
      .eq('distributor', distributor);
    if (!error) UsageEvents.unsubscribe(userId, seriesName, distributor);
    return { error };
  },

  // Admin: get all subscriptions across all users
  // F140 (2026-08-24): tenant-wide and unbounded — will silently truncate
  // (alphabetically, past whatever series_name sorts last) once a tenant's
  // total subscription count crosses 1000. Same cap as F139, different table.
  async getAllAdmin() {
    // id tiebreaker: series_name alone has many ties, and an ORDER BY without
    // a unique tiebreaker is not guaranteed stable across separate range()
    // page requests — a tie straddling a page boundary could duplicate or
    // drop a row once this crosses 1000 total rows.
    const { data, error } = await fetchAllRows(() => db
      .from('subscriptions')
      .select('id, series_name, distributor, format, created_at, user_profiles ( full_name )')
      .order('series_name', { ascending: true })
      .order('id', { ascending: true }));
    return { items: data || [], error };
  },
};

// ── My List Email ─────────────────────────────────────────────
// Sends the customer a confirmation email of their current pull list.
// Called from mylist.html — requires the user's active session token
// so the Edge Function can verify the request is authenticated.
const MyList = {
  async sendConfirmation(userId, sessionToken, weekStart, weekEnd) {
    const payload = { user_id: userId };
    if (weekStart && weekEnd) { payload.week_start = weekStart; payload.week_end = weekEnd; }
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/send-my-list`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'apikey':        SUPABASE_ANON_KEY,
      },
      body: JSON.stringify(payload),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: result.error || `HTTP ${resp.status}` };
    return { data: result };
  },
};

// ── Recommendations ───────────────────────────────────────────

// ── Users (Admin) ─────────────────────────────────
// Requires admin RLS. Methods use anon-key session allowed by
// the "admins update all profiles" policy added in staging-setup.sql.
const Users = {
  // All pending (self-registered, awaiting approval) accounts
  async getPending() {
    const { data, error } = await db
      .from('user_profiles')
      .select('id, full_name, email, status, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    return { items: data || [], error };
  },

  // Approve: calls approve-customer edge function (status update + email)
  async approve(userId, sessionToken) {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/approve-customer`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'apikey':        SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ user_id: userId }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: result.error || `HTTP ${resp.status}` };
    return { data: result };
  },

  // Edit a customer's name + phone. Originally ONE field (F126: full_name
  // only); extended 2026-08-26 to add `phone` (Rick's request — no finding
  // ID, feature build not a defect).
  //
  // Deliberately still not here: `email`, because it is a denormalized copy
  // of auth.users.email with no sync trigger (F25) and auth.users.email is
  // the login identity — writing this copy alone would silently diverge
  // them. And `is_admin`, which stays a Supabase-console task: it is a
  // privilege-escalation surface and any guard here would be client-side.
  async setProfile(userId, { fullName, phone }) {
    const { error } = await db
      .from('user_profiles')
      .update({ full_name: fullName, phone: phone || null })
      .eq('id', userId);
    return { error };
  },

  // Set an account's status. One method for both directions, because Pause and
  // Resume are the same write and splitting them invites the two paths to drift.
  //
  // status ∈ ('active', 'pending', 'suspended') — enforced by
  // user_profiles_status_check; anything else returns a 400 rather than
  // silently storing a value nothing reads.
  //
  // ⚠️ This is an ACCESS-CONTROL FLAG THE DATABASE DOES NOT ENFORCE. No
  // `preorders` policy references `status`; the block lives entirely in
  // catalog.html. A suspended user with a valid session can still write via a
  // hand-crafted request — measured, see F127. Treat "paused" as a UI state.
  async setStatus(userId, status) {
    const { error } = await db
      .from('user_profiles')
      .update({ status })
      .eq('id', userId);
    return { error };
  },

  // Suspend an account (pending or active). Kept as a named alias — it is
  // referenced by docs and predates setStatus() — but it now delegates, so
  // there is one write path.
  async suspend(userId) {
    return Users.setStatus(userId, 'suspended');
  },

  // Remove profile row — auth user remains but loses all access
  async deleteProfile(userId) {
    const { error } = await db
      .from('user_profiles')
      .delete()
      .eq('id', userId);
    return { error };
  },
};

// ── Paper Customers (Admin) ───────────────────────────────────
// Paper customers are admin-managed accounts for walk-in/phone customers
// whose orders are placed on their behalf. They use placeholder emails
// (@paper.pulllist.local) that are never delivered, and never log in.
//
// Requires:
//   1. ALTER TABLE user_profiles ADD COLUMN is_paper boolean DEFAULT false;
//   2. A "create-paper-customer" Supabase Edge Function (service role)
//      that accepts { name, email }, creates the auth user, inserts the
//      profile with is_paper=true, and returns { user_id, email }.
//      It must NOT send any email.
//   3. A "claim_paper_account(paper_user_id, real_user_id)" SQL RPC
//      that reassigns all preorders/subscriptions and deletes the paper user.
//   4. The notify-customers Edge Function must skip emails ending in
//      '@paper.pulllist.local'.
// A paper customer can later go digital two ways: convert() gives the SAME account
// a real email and a sign-in link (the account, its reservations and its history
// stay put); claim() merges it into a second account the customer already made.
const PaperCustomers = {
  // Generate a unique placeholder email from a display name.
  // The timestamp suffix prevents collisions between customers with the same name.
  generateEmail(fullName) {
    const slug = fullName.toLowerCase()
      .replace(/[^a-z0-9]/g, '.')
      .replace(/\.+/g, '.')
      .replace(/^\.|\.$/g, '');
    const ts = Date.now().toString(36);
    return `${slug}.${ts}@paper.pulllist.local`;
  },

  // Create a paper customer — calls the create-paper-customer Edge Function.
  // The edge function uses the service role key to create the auth user,
  // so it bypasses RLS. Returns { data: { user_id, email } } or { error }.
  async create(name, sessionToken) {
    const email = this.generateEmail(name);
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/create-paper-customer`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'apikey':        SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ name, email }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: result.error || `HTTP ${resp.status}` };
    return { data: result }; // { user_id, email }
  },

  // List all paper customers, sorted by name.
  async list() {
    const { data, error } = await db
      .from('user_profiles')
      .select('id, full_name, created_at')
      .eq('is_paper', true)
      .order('full_name', { ascending: true });
    return { items: data || [], error };
  },

  // Merge a paper account's preorder history into a real (self-registered) account,
  // then delete the paper account. Calls the claim-paper-customer Edge Function
  // (service role required — anon key cannot DELETE from auth.users directly).
  async claim(paperUserId, realUserId, sessionToken) {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/claim-paper-customer`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'apikey':        SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ paper_user_id: paperUserId, real_user_id: realUserId }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: { message: result.error || `HTTP ${resp.status}` } };
    return { data: result };
  },

  // Turn a paper customer into an app customer IN PLACE and email them a sign-in
  // link (customer engagement S1, docs/customer-engagement-paper-to-app.md).
  // Calls the convert-paper-customer Edge Function, which changes the auth email
  // and the profile on the SAME user id, so reservations, subscriptions and history
  // stay exactly where they are (unlike claim(), which moves rows and deletes).
  //   ok:    { data: { success, user_id, email, invite_sent } }
  //   error: { error: { message, status, sameShop, existing } }
  // A 409 means the address already belongs to an account: `sameShop` says whether
  // it is one of THIS shop's (then `existing` = { id, full_name }, so the page can
  // offer Claim); an account in another shop is never named.
  async convert(paperUserId, { email, phone } = {}, sessionToken) {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/convert-paper-customer`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'apikey':        SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ paper_user_id: paperUserId, email, phone: phone || undefined }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return { error: {
        message: result.error || `HTTP ${resp.status}`,
        status: resp.status,
        sameShop: !!result.same_shop,
        existing: result.existing || null,
      } };
    }
    return { data: result };
  },

  // Send the sign-in link again to a customer this flow already converted.
  // Used when the first email failed (invite_sent false) or never arrived.
  async resendInvite(userId, sessionToken) {
    const resp = await fetch(`${SUPABASE_URL}/functions/v1/convert-paper-customer`, {
      method: 'POST',
      headers: {
        'Content-Type':  'application/json',
        'Authorization': `Bearer ${sessionToken}`,
        'apikey':        SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ resend: true, user_id: userId }),
    });
    const result = await resp.json().catch(() => ({}));
    if (!resp.ok) return { error: { message: result.error || `HTTP ${resp.status}`, status: resp.status } };
    return { data: result }; // { success, user_id, invite_sent }
  },
};

const Recommendations = {

  // Returns a Set of "series_name||distributor" keys the user has ever reserved.
  // Unions reservation_history (past months, archived) with current live preorders.
  // Both tables are accessible via RLS using the user's own session.
  async _getUserSignal(userId) {
    // F140 (2026-08-24): both queries are per-user and unbounded — same cap
    // risk as F139's getMyIds()/getMy(), just feeding personalization signal
    // instead of reserved-status. Routed through the shared fetchAllRows().
    const [histRes, preorderRes] = await Promise.all([
      fetchAllRows(() => db.from('reservation_history')
        .select('series_name, distributor')
        .eq('user_id', userId)
        .not('series_name', 'is', null)),
      fetchAllRows(() => db.from('preorders')
        .select('catalog(series_name, distributor)')
        .eq('user_id', userId)),
    ]);

    const signal = new Set();
    (histRes.data || []).forEach(r => {
      if (r.series_name) signal.add(`${r.series_name}||${r.distributor}`);
    });
    (preorderRes.data || []).forEach(r => {
      const c = r.catalog;
      if (c?.series_name) signal.add(`${c.series_name}||${c.distributor}`);
    });
    return signal; // Set<"series_name||distributor">
  },

  // Returns [{series_name, distributor, reservation_count}] sorted by popularity
  // descending. Uses a SECURITY DEFINER SQL function so the anon-key client can
  // see aggregate counts without RLS exposing individual users' preorder rows.
  async _getPopularSeries(month) {
    const { data } = await db.rpc('get_popular_series', { p_catalog_month: month });
    return data || [];
  },

  // Returns { ids: string[], hasPersonal: boolean }
  //   ids         — catalog IDs for the current month, ordered by relevance:
  //                 Tier 1 (personalized): series the user has reserved before
  //                 Tier 2 (popular):      most-reserved series by all customers
  //   hasPersonal — true if the user had any historical signal (used for UI label)
  //
  // Items with no series affiliation are omitted; the view stays focused on
  // content the customer is likely to care about.
  //
  // MEMOISED per (userId, month) for the page's lifetime, as a promise so two
  // callers that arrive together share one fetch. It ranks the whole month (about
  // three paged requests plus the user's reservation signal, which runs to 1,345+
  // rows on the heaviest account). Since 2026-11-17 its only caller is the
  // "Recommended For You" view: the Top picks rail moved to the database function
  // get_top_picks() (docs/top-picks-emails-and-notification-settings.md § 3.1).
  // The result object is SHARED: callers filter and slice it, never mutate it.
  // A reservation or cancellation changes the signal, so catalog.html calls
  // invalidate() after either; a failed fetch drops its own entry so it retries.
  _idsCache: new Map(),
  invalidate() { this._idsCache.clear(); },
  getCatalogIds(userId, month) {
    const key = `${userId}|${month}`;
    let p = this._idsCache.get(key);
    if (!p) {
      p = this._buildCatalogIds(userId, month);
      this._idsCache.set(key, p);
      p.catch(() => { if (this._idsCache.get(key) === p) this._idsCache.delete(key); });
    }
    return p;
  },

  async _buildCatalogIds(userId, month) {
    const [userSignal, popularSeries] = await Promise.all([
      this._getUserSignal(userId),
      this._getPopularSeries(month),
    ]);

    // Fetch the light columns for the full catalog month.
    // variant_type is included so the caller can filter standard covers BEFORE
    // paginating — filtering after slicing causes short pages and empty grid cells.
    // publisher, foc_date, order_requirement and price_usd are there for the same
    // reason: CatalogFilters.hides() reads exactly those fields, and the caller
    // runs this list through it. Until 2026-10-09 the select stopped at
    // variant_type, so with "Recommended For You" chosen the tenant's hidden
    // publishers, past-FOC rule, restricted-ratio rules and zero-price rule were
    // all silently skipped (cover class was judged from variant_type alone).
    const countRes = await db
      .from('catalog')
      .select('*', { count: 'exact', head: true })
      .eq('catalog_month', month)
      .not('series_name', 'is', null);
    const total = countRes.count ?? 0;

    if (!total) return { items: [], hasPersonal: false };

    // Page until the known total is covered — the previous fixed two-batch
    // fetch capped at 2,000 rows and went blind past that (F82).
    const seriesRows = [];
    for (let from = 0; from < total; from += 1000) {
      const { data } = await db
        .from('catalog')
        .select('id, series_name, distributor, variant_type, publisher, foc_date, order_requirement, price_usd')
        .eq('catalog_month', month)
        .not('series_name', 'is', null)
        // A unique tiebreaker: .range() pages without an ORDER BY are not
        // guaranteed to be stable across separate requests (the F140 rule). It
        // matters more now that the Top picks rail takes "the first standard
        // cover of each series" from this list, which must not change between
        // two page loads of the same data.
        .order('id', { ascending: true })
        .range(from, Math.min(from + 999, total - 1));
      if (!data || data.length === 0) break;
      seriesRows.push(...data);
      if (data.length < 1000) break;
    }

    // Build series key → [row] lookup. Each row keeps every column the visibility
    // rules read (see the select above), not just id + variant_type.
    const byKey = new Map();
    for (const row of seriesRows) {
      const key = `${row.series_name}||${row.distributor}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push({
        id: row.id,
        series_name: row.series_name,
        distributor: row.distributor,
        variant_type: row.variant_type,
        publisher: row.publisher,
        foc_date: row.foc_date,
        order_requirement: row.order_requirement,
        price_usd: row.price_usd,
      });
    }

    const seen         = new Set();
    const personalItems = [];
    const popularItems  = [];

    // Tier 1: items from series the user has reserved before
    for (const key of userSignal) {
      for (const item of (byKey.get(key) || [])) {
        if (!seen.has(item.id)) { personalItems.push({ ...item, tier: 'personal' }); seen.add(item.id); }
      }
    }

    // Tier 2: items from the most-reserved series (SQL returns them pre-sorted)
    for (const series of popularSeries) {
      const key = `${series.series_name}||${series.distributor}`;
      for (const item of (byKey.get(key) || [])) {
        if (!seen.has(item.id)) { popularItems.push({ ...item, tier: 'popular' }); seen.add(item.id); }
      }
    }

    return {
      // each: { id, series_name, distributor, variant_type, publisher, foc_date,
      //         order_requirement, price_usd, tier: 'personal' | 'popular' }
      items: [...personalItems, ...popularItems],
      hasPersonal: userSignal.size > 0,
    };
  },
};

// ── Welcome Modal ─────────────────────────────────────────────
// Shown once to new users on their first visit after account creation.
// Requires has_seen_welcome boolean column on user_profiles (DEFAULT false).
// Not shown to admins or users who have already seen it.
//
// Uses a dual guard:
//   1. localStorage key — instant, reliable on the same device/browser
//   2. DB flag (has_seen_welcome) — persists across devices
// localStorage is checked first so the modal never reappears even if the
// DB write is slow or the profile was fetched before the write committed.
const WelcomeModal = {
  _localKey(userId) { return `pulllist_welcome_seen_${userId}`; },

  async show(userId, profile) {
    if (profile?.is_admin) return;
    if (profile?.has_seen_welcome) return;
    if (localStorage.getItem(this._localKey(userId))) return;

    const overlay = document.createElement('div');
    overlay.id = 'welcome-modal-overlay';
    overlay.className = 'welcome-modal-overlay';
    overlay.innerHTML = `
      <div class="welcome-modal">
        <div class="welcome-modal-logo">PULL<span>LIST</span></div>
        <h2>Welcome to PULLLIST</h2>
        <p>
          Each month, ${escapeHtml(TenantContext.current().display_name) || 'the shop'} loads the latest catalog from our distributors.
          Browse the Catalog, reserve what you want, and we'll order it specifically for you.
          Watch the <strong>order deadline</strong> at the top of the Catalog page — that's your
          cutoff to lock in picks for the month. Use <strong>Subscriptions</strong> to
          auto-reserve a series every month without lifting a finger, and check
          <strong>This Week</strong> on Wednesdays to see what's arrived for you.
        </p>
        <p>
          <strong>Important:</strong> When you reserve an item, we order it just for you.
          Please stop in to pick up and pay for your items when they arrive — payment is due at pickup.
        </p>
        <button class="btn btn-primary" id="welcome-got-it">Got it</button>
      </div>
    `;
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    document.getElementById('welcome-got-it').addEventListener('click', () => {
      overlay.classList.remove('open');
      setTimeout(() => overlay.remove(), 220);
      // Set localStorage immediately — prevents reappearance on this device
      // even before the DB write completes
      localStorage.setItem(this._localKey(userId), '1');
      // Persist to DB for cross-device consistency
      db.from('user_profiles').update({ has_seen_welcome: true }).eq('id', userId).then(() => {});
    });
  },
};


// ── UI Helpers ────────────────────────────────────────────────
function toast(message, type = 'success') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = message;
  container.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// Toast with one action button + Dismiss, for prompts that need a response
// rather than a fire-and-forget confirmation (e.g. post-reserve subscribe offer).
// onAction fires once on accept. onDismiss fires on explicit Dismiss click OR
// on timeout (both count as "declined/ignored") — never on accept.
function toastAction(message, actionLabel, onAction, { duration = 8000, type = 'success', onDismiss = null } = {}) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const t = document.createElement('div');
  t.className = `toast toast-action ${type}`;
  t.setAttribute('role', 'status');

  const msg = document.createElement('span');
  msg.className = 'toast-action-message';
  msg.textContent = message;

  const btnRow = document.createElement('div');
  btnRow.className = 'toast-action-row';

  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.className = 'toast-action-btn';
  actionBtn.textContent = actionLabel;

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'toast-dismiss-btn';
  dismissBtn.textContent = 'Dismiss';

  const remove = () => { clearTimeout(timer); t.remove(); };
  actionBtn.addEventListener('click', () => { remove(); onAction(); });
  dismissBtn.addEventListener('click', () => { remove(); if (onDismiss) onDismiss(); });

  btnRow.append(actionBtn, dismissBtn);
  t.append(msg, btnRow);
  container.appendChild(t);
  const timer = setTimeout(() => { remove(); if (onDismiss) onDismiss(); }, duration);
  return { remove };
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Returns true when a FOC date string ('YYYY-MM-DD') is strictly before today.
// Uses local date parts to avoid UTC shift.
function isFocPast(dateStr) {
  if (!dateStr) return false;
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  return dateStr < todayStr;
}

// Returns true when a title's FOC has passed and new reservations/cancellations
// can no longer be accepted. Hard-cutoff mode: identical to isFocPast.
// Named alias so call sites read as intent rather than date mechanics.
function isFocLocked(dateStr) {
  return isFocPast(dateStr);
}

// Returns true when a FOC date string ('YYYY-MM-DD') falls within the current
// calendar month (including today, including future dates this month).
// Uses local date parts to avoid UTC shift.
function isFocThisMonth(dateStr) {
  if (!dateStr) return false;
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm   = String(now.getMonth() + 1).padStart(2, '0');
  const monthPrefix = `${yyyy}-${mm}`;
  return dateStr.startsWith(monthPrefix);
}

// The code actually submitted to each distributor — mirrors the fallback
// chains used by admin.html's Lunar/PRH order-sheet exports, so a
// order_submissions row (keyed on order_code) matches whichever code the
// export would have used to identify the same title. Shared here (not
// admin.html-local) because Preorders.cancel() and mylist.html both need it
// (F101/F102 session — "Mark Ordered" locks My List the same way "Mark
// Fulfilled" already does).
function exportCode(c, distributor) {
  return distributor === 'PRH'
    ? (c.isbn || c.item_code || c.upc || '')
    : (c.item_code || c.upc || c.isbn || '');
}

// Confirmation gate for the supplier-rejection write (F143), shared by every
// surface that offers it — admin.html's Order Follow-Up panel and distributor
// table, and arrivals.html's reconciliation exceptions list. Lives here rather
// than being duplicated per page because the WORDING is the safeguard: three
// copies would drift, and a confirm that understates the consequence is worse
// than none.
//
// Rick, 2026-09-05: "I do not think there is an in-app (UI) recovery from a
// misclick[;] a confirmation is needed." Measured, and he is right where it
// counts: arrivals.html's recon row offers nothing at all once it reads
// "Rejected — recorded", and while admin.html's Status button does become
// clickable again in the rejected state, what it opens is Mark Ordered — it
// records a FRESH submission, it does not undo. Nothing anywhere announces
// itself as recovery, and the write is customer-visible immediately (F120's
// Rejected badge on My List and the Bagging List).
//
// Native confirm() deliberately, matching admin.html's own convention for
// irreversible admin actions (decline account, suspend, clear order deadline —
// admin.html:3666/4376/4403). The move away from native dialogs in this
// codebase was about prompt() for INPUT (the F139-era Edit Account modal), not
// about confirmation.
function confirmSupplierRejection(title, netQty) {
  return confirm(
    `Record "${title || 'this title'}" as rejected by the supplier?

` +
    `This writes a ${-netQty} adjustment, netting the order to 0. The customer ` +
    `sees a "Rejected" badge on My List straight away.

` +
    `The order ledger is append-only, so there is no undo — correcting a mistake ` +
    `means recording a fresh order for this code.`
  );
}

// Every (distributor, order_code) pair the store has ever submitted, for the
// caller's own tenant — via a SECURITY DEFINER RPC, since order_submissions
// itself is admin-only under RLS (docs/sql/get-ordered-codes-rpc.sql).
//
// F162 — paginated via the shared fetchAllRows() helper, same as every other
// unbounded query this codebase has already been bitten by (F82/F113/F139/
// F140/F156). A single un-ranged call silently caps at PostgREST's default
// 1000-row response limit, which applies to an RPC returning a table exactly
// as it does to a plain select. Measured live on production 2026-09-27: 1,895
// distinct (distributor, order_code) pairs against a 1000-row cap, so a
// customer's My List could read "Order placed" as missing for any code the
// truncated call happened to drop -- while admin.html's own ledger read
// (fetchPaged()) was never affected, which is why the two surfaces disagreed.
async function getOrderedCodes() {
  const { data, error } = await fetchAllRows(() => db.rpc('get_ordered_codes'));
  if (error) console.error('getOrderedCodes failed:', error.message);
  return data || [];
}

function formatPrice(price) {
  if (!price) return '—';
  return `$${parseFloat(price).toFixed(2)}`;
}

function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ── Cover-type helpers (extracted 2026-09-23, S2) ─────────────
// The standard-cover test existed as SEVEN inline copies — app.js:778,
// catalog.html:470 and :1342, admin.html:5408 and :5815,
// subscriptions.html:472 and :849. settings.html needs the same test, and
// docs/admin-settings-catalog-visibility.md § 1.4 forbids adding an eighth,
// so this is the one definition new code calls.
// (Superseded text, kept visible: "The seven existing copies are deliberately
// NOT migrated here: they sit on customer-facing reserve paths, and rewriting
// them is a refactor with its own regression surface rather than part of this
// feature. Migrating them is the follow-on." Done 2026-12-03, branch
// agent/p16: the five JavaScript copies that equal this helper on every input
// now call it (catalog.html isStandardCover and the subscribe-button gate,
// subscriptions.html isStandardCover, admin.html's two variantNote tests).
// The rest of the seven are not JavaScript tests at all: they are PostgREST
// .or() filter strings that run in the database and cannot call this function
// (Catalog.fetch's hideVariants branch here, catalog.html's id pass,
// subscriptions.html's series search, mylist.html's first-issues query). They
// spell the same rule as
// 'variant_type.is.null,variant_type.eq.Standard,variant_type.eq.Primary Title'
// and must be changed together with this helper if the rule ever changes.
// (One difference to know about: an empty-string variant_type is standard
// here but matches none of those three filter clauses; staging holds none.))
//
// NULL, 'Standard' (Lunar) and 'Primary Title' (PRH) are standard covers;
// everything else is a variant.
function isStandardCoverType(variantType) {
  return !variantType || variantType === 'Standard' || variantType === 'Primary Title';
}

// Which of the three disjoint cover classes a catalog row belongs to.
// Measured 2026-09-23 (S0 Q3) on both environments: `standard_with_ratio` is
// 0, i.e. no row carries an allocation ratio AND a standard variant_type, so
// these three are genuinely disjoint and the order of the tests is not load
// bearing. Restricted is tested first anyway, because an allocation ratio is
// the stronger statement about a row.
//
// `order_requirement` holds the ratio for BOTH distributors: PRH publishes it
// directly, Lunar keeps it in `variant_type` and the import derives it across
// (F132/F156). So this never parses a title string — F144's own trap.
function coverClassOf(row) {
  if (row && row.order_requirement) return 'restricted';
  return isStandardCoverType(row && row.variant_type) ? 'standard' : 'variant';
}

// The denominator of an allocation ratio: '1:25' -> 25. Null for anything not
// matching N:M — measured 2026-09-23, zero rows fail that pattern on either
// environment, but a malformed value must not silently read as 0 and slip
// through a "ratios no harder than N" threshold.
function ratioDenominator(orderRequirement) {
  const m = /^(\d+):(\d+)$/.exec(orderRequirement || '');
  return m ? parseInt(m[2], 10) : null;
}

function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// F141: the skeleton reuses the real card's structural classes inside
// (.comic-cover / .comic-info / .comic-actions), and its root .skeleton-card
// shares .comic-card's box rule in style.css. Height therefore matches a real
// card by construction — same padding, gap, aspect-ratio and button box —
// rather than by tuned magic numbers that drift the next time a card gains a
// row. The root is deliberately NOT .comic-card: several specs use a
// `.comic-card` match as "the catalog has loaded", and a skeleton must not
// satisfy that. The shimmer blocks are the only skeleton-specific pieces.
//
// Callers must pass the page size they are about to render. Reserving fewer
// rows than arrive is what produced F141's 0.636 desktop CLS: 10 skeletons
// stood in for 50 cards, so the grid grew 5x on load and shoved everything
// below it down the page.
function renderSkeletons(count = 12, container) {
  container.innerHTML = Array(count).fill(0).map(() => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="comic-cover"><div class="skeleton-block"></div></div>
      <div class="comic-info">
        <div class="skeleton-line"></div>
        <div class="skeleton-line short"></div>
        <div class="skeleton-line short"></div>
      </div>
      <div class="comic-actions"><div class="skeleton-btn"></div></div>
    </div>
  `).join('');
}

// Cover placeholder — shown while image loads and as fallback if it breaks.
// Static asset at repo root, same convention as bookstop_logo.png. Was an
// inline gray-bars data URI until 2026-08-17, when it was swapped for a
// designed fallback image.
//
// 2026-08-24: was comic-cover-fallback.svg, a 203 KB SVG wrapping a 300x450
// base64 PNG — 156 KB on the wire for a 150x225 slot. Same artwork as WebP
// is 10.8 KB. The -v2 suffix is load-bearing: _headers serves this path
// immutable for a year, so re-exporting the art REQUIRES bumping to -v3.
const COVER_PLACEHOLDER = 'comic-cover-fallback-v2.webp';

// opts (all optional; the default call sites pass none and get exactly the card
// they always did):
//   rootClass    the card's root class. The Top picks rail passes 'pick-card'
//                and NEVER 'comic-card': specs and page code use `.comic-card`
//                to mean "the grid has loaded" and to locate a title's card, so a
//                second .comic-card per title (one in the rail, one in the grid)
//                breaks `.first()` and strict locators. The same reason
//                renderSkeletons() avoids it.
//   hideActions  omit the .comic-actions row (the rail has no Reserve button:
//                a click opens the modal, which reserves).
function buildComicCard(comic, reservedQty, focLocked = false, opts = {}) {
  const rootClass = opts.rootClass || 'comic-card';
  const isReserved = reservedQty > 0;
  const coverHtml = `<img
    src="${comic.cover_url ? escapeHtml(comic.cover_url) : COVER_PLACEHOLDER}"
    alt="${escapeHtml(comic.title)}"
    loading="lazy"
    onerror="this.src=COVER_PLACEHOLDER;this.onerror=null;"
  >`;

  const reservedBadge = isReserved
    ? `<div class="reserved-indicator">Qty: ${reservedQty}</div>`
    : '';

  // FOC lock badge — amber pill shown on reserved+locked items so the customer
  // understands this item is committed but can no longer be changed.
  const focBadge = (focLocked && isReserved)
    ? `<div class="foc-locked-indicator" title="Order cutoff passed — cannot be changed">FOC</div>`
    : '';

  // Restricted-variant badge (F132) — PRH titles the distributor allocates by
  // ratio (catalog.order_requirement, e.g. '1:10') get a predictive pill here,
  // ahead of any order being placed, so the customer has a signal before
  // reserving rather than only after a rejection. Deliberately a different
  // signal from F120's rejected notice (mylist.html): that one is
  // retrospective (the distributor already declined the order); this one is
  // predictive and must not be visually conflated with it. Catalog-page only
  // per scoping (docs/order-restriction-alert-badge.md) — no toast/confirm at
  // reserve time, badge + native tooltip is the whole signal for V1.
  const restrictionBadge = comic.order_requirement
    ? `<div class="restriction-badge" title="This is a restricted variant. Your reservation is noted, but fulfillment depends on distributor rules. Order ratio ${escapeHtml(comic.order_requirement)}.">Restricted</div>`
    : '';

  const saleDate = comic.on_sale_date ? formatDate(comic.on_sale_date) : '—';

  // Button state: locked items (reserved or not) cannot be toggled.
  const btnClass    = focLocked && !isReserved ? 'btn-reserve foc-locked'
                    : isReserved               ? 'btn-reserve reserved'
                    :                            'btn-reserve';
  const btnText     = focLocked && !isReserved ? '\uD83D\uDD12 FOC Locked'
                    : isReserved               ? '\u2713 Reserved'
                    :                            '+ Reserve';
  const btnDisabled = focLocked ? 'disabled' : '';

  // The actions row is its own string so that, when shown, the card's markup is
  // character-for-character what it was before `opts` existed.
  const actionsHtml = opts.hideActions ? '' : `      <div class="comic-actions">
        <button class="${btnClass}" data-id="${comic.id}" ${btnDisabled}>
          ${btnText}
        </button>
      </div>
`;

  return `
    <div class="${rootClass}" data-id="${comic.id}">
      <div class="comic-cover">
        <div class="distributor-badge badge-${comic.distributor.toLowerCase()}">${escapeHtml(comic.distributor)}</div>
        ${reservedBadge}${focBadge}${restrictionBadge}
        ${coverHtml}
      </div>
      <div class="comic-info">
        <div class="comic-title">${escapeHtml(comic.title)}</div>
        <div class="comic-series">${escapeHtml(comic.publisher || '')}</div>
        <div class="comic-meta">
          <span class="comic-price">${formatPrice(comic.price_usd)}</span>
          <span class="comic-date">${saleDate}</span>
        </div>
      </div>
${actionsHtml}    </div>
  `;
}

// Export to CSV helper (used in admin)
function exportToCsv(rows, filename) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map(r => headers.map(h => {
      const v = r[h] ?? '';
      return `"${String(v).replace(/"/g, '""')}"`;
    }).join(','))
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}