// Shared harness for the mail-function tests (store contact S2, test/store-contact-mail.test.mjs).
// Not a test file itself: `node --test "test/*.test.mjs"` does not pick it up.
//
// It runs a REAL Edge Function source, not a copy: the source is written to a temp .mts file behind
// a fake `Deno` (env + serve) and imported, so Node strips the TypeScript types (Node 22.18+ / 24).
// `fetch` is a fake Supabase, a fake Turnstile and a fake Resend that records what would be sent.
// No network; nothing is sent anywhere. The same harness can load an older source text (passed as
// a string), which is how a before/after comparison drives both through the same fake world.

import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

export const FUNCTIONS_DIR = fileURLToPath(new URL('../supabase/functions/', import.meta.url));
export const readSource = (name) => readFileSync(join(FUNCTIONS_DIR, name, 'index.ts'), 'utf8');

const SUPA_HOST = 'fake.supabase.test';
export const SERVICE_KEY = 'service-key';
export const ADMIN_JWT = 'admin-jwt';

export const ids = {
  shop: randomUUID(),
  admin: randomUUID(),
  customer: randomUUID(),
  pick: randomUUID(),
};

export const BASE_ENV = {
  SUPABASE_URL: `https://${SUPA_HOST}`, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: 'anon-key',
  RESEND_API_KEY: 'resend-key', FOUNDING_TENANT_ID: ids.shop, APP_BASE_URL: 'https://app.example.test',
  MAIL_FROM_EMAIL: 'noreply@example.test', EMAIL_PREFS_SECRET: 'x'.repeat(40),
  TURNSTILE_SECRET_KEY: 'turnstile-secret', ARRIVALS_CRON_SECRET: 'cron-secret',
};

// ── loading a source behind a fake Deno ─────────────────────────────────────────
const realFetch = globalThis.fetch;
const realSetTimeout = globalThis.setTimeout;
let tmp = null;
let loadN = 0;

export function setUp() {
  tmp = mkdtempSync(join(tmpdir(), 'mail-fn-harness-'));
  globalThis.__mailFnDeno = {};
  // notify-customers pauses 100 ms between sends (Resend's rate limit); the fake Resend has none.
  globalThis.setTimeout = (fn, ms, ...a) => realSetTimeout(fn, ms === 100 ? 0 : ms, ...a);
}

export function tearDown() {
  globalThis.fetch = realFetch;
  globalThis.setTimeout = realSetTimeout;
  delete globalThis.__mailFnDeno;
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  tmp = null;
}

async function loadHandler(source, env) {
  const id = ++loadN;
  let handler;
  globalThis.__mailFnDeno[id] = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
  const file = join(tmp, `fn-${id}.mts`);
  writeFileSync(file, `const Deno = globalThis.__mailFnDeno[${id}];\n` + source);
  await import(pathToFileURL(file).href);
  if (typeof handler !== 'function') throw new Error('the source must call Deno.serve');
  return handler;
}

// ── the fake world ──────────────────────────────────────────────────────────────
const project = (row, select) => {
  if (!select) return row;
  const out = {};
  for (const c of select.split(',')) if (c in row) out[c] = row[c];
  return out;
};

function makeWorld(tenant, customerStatus) {
  const shopTenant = { slug: 'shop', display_name: 'Shop', plan: 'free', location: null, contact_phone: null, postal_address: null, ...tenant, id: ids.shop };
  return {
    tenant: shopTenant,
    users: [
      { id: ids.admin, email: 'admin@example.test', full_name: 'Alex Admin', is_admin: true, tenant_id: ids.shop, status: 'active', is_paper: false },
      {
        id: ids.customer, email: 'pat@example.test', full_name: 'Pat Customer', is_admin: false, tenant_id: ids.shop,
        status: customerStatus, is_paper: false, email_catalog: true, email_picks: true, email_arrivals: true,
        converted_from_paper_at: '2026-11-14T04:19:37Z',
      },
    ],
    sent: [], picksCalls: 0, unhandled: [],
  };
}

function install(w) {
  const J = (body, status = 200, headers = {}) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = (init.method || 'GET').toUpperCase();
    const headers = new Headers(init.headers || {});
    const p = url.pathname;
    const q = (k) => url.searchParams.get(k);

    if (url.host === 'api.resend.com') { w.sent.push(JSON.parse(init.body)); return J({ id: 'msg_' + w.sent.length }); }
    if (url.host === 'challenges.cloudflare.com') return J({ success: true });
    if (url.host !== SUPA_HOST) { w.unhandled.push(`${method} ${url.href}`); throw new TypeError('unexpected host'); }

    const auth = headers.get('authorization') || '';
    const service = auth === `Bearer ${SERVICE_KEY}`;

    if (p === '/auth/v1/user') {
      return auth === `Bearer ${ADMIN_JWT}` ? J({ id: ids.admin, email: 'admin@example.test' }) : J({ msg: 'invalid JWT' }, 401);
    }
    if (p === '/auth/v1/admin/users' && method === 'GET') return service ? J({ users: [] }) : J({ msg: 'not admin' }, 401);
    if (p === '/auth/v1/admin/users' && method === 'POST') return J({ id: ids.customer, email: JSON.parse(init.body).email });
    const byId = /^\/auth\/v1\/admin\/users\/([^/]+)$/.exec(p);
    if (byId) {
      const u = w.users.find((x) => x.id === decodeURIComponent(byId[1]));
      return u ? J({ id: u.id, email: u.email }) : J({ msg: 'User not found' }, 404);
    }
    if (p === '/auth/v1/admin/generate_link') {
      const b = JSON.parse(init.body);
      const u = w.users.find((x) => x.email === b.email);
      return J({
        action_link: 'https://auth.example.test/verify?token=ACTION', hashed_token: 'HASHEDTOKEN', email: b.email,
        user: { id: u ? u.id : ids.customer, user_metadata: { full_name: u ? u.full_name : 'Pat Customer' } },
      });
    }

    if (p === '/rest/v1/tenants') {
      let rows = [w.tenant];
      if (q('id')) rows = rows.filter((t) => 'eq.' + t.id === q('id'));
      if (q('slug')) rows = rows.filter((t) => 'eq.' + t.slug === q('slug'));
      return J(rows.map((t) => project(t, q('select'))));
    }
    if (p === '/rest/v1/user_profiles' && method === 'GET') {
      let rows = w.users.slice();
      const idf = q('id');
      if (idf && idf.startsWith('eq.')) rows = rows.filter((u) => u.id === idf.slice(3));
      if (idf && idf.startsWith('in.(')) { const set = new Set(idf.slice(4, -1).split(',')); rows = rows.filter((u) => set.has(u.id)); }
      if (q('tenant_id')) rows = rows.filter((u) => 'eq.' + u.tenant_id === q('tenant_id'));
      if (q('is_admin') === 'eq.false') rows = rows.filter((u) => !u.is_admin);
      return J(rows.map((u) => project(u, q('select'))));
    }
    if (['/rest/v1/user_profiles', '/rest/v1/usage_events', '/rest/v1/arrival_notices'].includes(p) && method !== 'GET') {
      return new Response(null, { status: method === 'PATCH' ? 204 : 201 });
    }
    if (p === '/rest/v1/arrival_notices') return J([]);
    if (p === '/rest/v1/weekly_shipment') return J([{ id: 'w1' }], 200, { 'content-range': '0-0/5' });
    if (p === '/rest/v1/rpc/arrivals_this_week_digest') {
      return J([{
        user_id: ids.customer, title: 'SPAWN #377 CVR A', series_name: 'SPAWN', publisher: 'Image Comics',
        distributor: 'Lunar', quantity: 1, is_unavailable: false, unavailable_reason: null,
      }]);
    }
    if (p === '/rest/v1/rpc/get_top_picks') { w.picksCalls++; return J([{ pick_id: ids.pick, pick_rank: 1, pick_tier: 'popular' }]); }
    if (p === '/rest/v1/catalog') {
      if ((q('id') || '').startsWith('in.(')) {
        return J([{ id: ids.pick, title: 'ABSOLUTE BATMAN #20', series_name: 'ABSOLUTE BATMAN', publisher: 'DC Comics', cover_url: 'https://img.example.test/c.jpg', price_usd: 4.99 }]);
      }
      return J([]);
    }
    if (p === '/rest/v1/preorders') {
      return J([{ quantity: 1, catalog: { title: 'SPAWN #377 CVR A', series_name: 'SPAWN', publisher: 'Image Comics', distributor: 'Lunar', price_usd: 3.99, on_sale_date: '2026-12-09', item_code: '1026IM0001', catalog_month: '2026-12' } }]);
    }
    if (p === '/rest/v1/app_settings') return J([{ value: '2026-12-20' }]);

    w.unhandled.push(`${method} ${p}${url.search}`);
    return J({ message: 'unhandled' }, 404);
  };
}

// How each function is called down the path that sends its customer email.
const CALLS = {
  'approve-customer': { auth: ADMIN_JWT, body: () => ({ user_id: ids.customer }), status: 'pending' },
  'invite-customer': { auth: ADMIN_JWT, body: () => ({ name: 'Pat Customer', email: 'pat@example.test' }) },
  'reset-password': { body: () => ({ email: 'pat@example.test' }) },
  'convert-paper-customer': { auth: ADMIN_JWT, body: () => ({ resend: true, user_id: ids.customer }) },
  'send-my-list': { auth: ADMIN_JWT, body: () => ({ user_id: ids.customer, week_start: '2026-12-07', week_end: '2026-12-13' }) },
  'notify-customers': { auth: ADMIN_JWT, body: () => ({ catalog_month: '2026-12' }) },
  'notify-arrivals': { auth: ADMIN_JWT, body: () => ({}) },
  'register-customer': { body: (w) => ({ email: 'pat@example.test', name: 'Pat Customer', slug: w.tenant.slug, turnstileToken: 'tok' }) },
};
export const MAIL_FUNCTIONS = Object.keys(CALLS);

// Run one function with one shop row; returns the HTTP status, the response body and the emails
// the fake Resend received. `source` defaults to the function's current file.
export async function runMail(name, tenant, { source = readSource(name), env = {} } = {}) {
  const call = CALLS[name];
  const w = makeWorld(tenant, call.status || 'active');
  install(w);
  const handler = await loadHandler(source, { ...BASE_ENV, ...env });
  const logs = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => logs.push(`${k}: ${a.map(String).join(' ')}`);
  let res, body;
  try {
    const headers = { 'Content-Type': 'application/json' };
    if (call.auth) headers.Authorization = `Bearer ${call.auth}`;
    res = await handler(new Request(`https://fn.test/functions/v1/${name}`, {
      method: 'POST', headers, body: JSON.stringify(call.body(w)),
    }));
    body = await res.json();
  } finally {
    Object.assign(console, saved);
  }
  if (w.unhandled.length) throw new Error(`${name}: the function made a request the fake does not know: ${w.unhandled.join(' | ')}`);
  return { status: res.status, body, sent: w.sent, picksCalls: w.picksCalls, logs };
}
