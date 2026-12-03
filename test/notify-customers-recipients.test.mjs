// F184 regression suite for supabase/functions/notify-customers/index.ts (the
// monthly catalog email): it must read each recipient's address by id, never
// one capped list of every user on the project, and it must COUNT the customers
// it drops for want of an address. See docs/technical-reference.md § 13 F184.
//
// It runs the REAL function source, not a copy: the source is written to a temp
// .mts file behind a fake `Deno` (env + serve) and imported, so Node strips the
// TypeScript types (Node 22.18+ / 24). `fetch` is a fake Supabase plus a fake
// Resend that records sends. No network, nothing is sent anywhere.
//
// Run:  node --test test/   (from the repo root)

import { test, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const SRC_PATH = fileURLToPath(new URL('../supabase/functions/notify-customers/index.ts', import.meta.url));
const SOURCE = readFileSync(SRC_PATH, 'utf8');

const SUPA_HOST = 'fake.supabase.test';
const SERVICE_KEY = 'service-key';
const SHOP = randomUUID();    // the caller's shop (a service-role caller is scoped to FOUNDING_TENANT_ID)
const OTHER = randomUUID();   // another shop on the same Supabase project
const ENV = {
  SUPABASE_URL: `https://${SUPA_HOST}`, SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: 'anon-key',
  RESEND_API_KEY: 'resend-key', FOUNDING_TENANT_ID: SHOP, APP_BASE_URL: 'https://app.example.test',
  MAIL_FROM_EMAIL: 'noreply@example.test', EMAIL_PREFS_SECRET: 'x'.repeat(40),
};

// ── loading the real source behind a fake Deno ─────────────────────────────────
const realFetch = globalThis.fetch;
const realSetTimeout = globalThis.setTimeout;
let tmp;
let loadN = 0;

before(() => {
  tmp = mkdtempSync(join(tmpdir(), 'f184-notify-customers-'));
  globalThis.__f184Deno = {};
  // The function pauses 100 ms between sends (Resend's rate limit); the fake Resend has none.
  globalThis.setTimeout = (fn, ms, ...a) => realSetTimeout(fn, ms === 100 ? 0 : ms, ...a);
});

after(() => {
  globalThis.fetch = realFetch;
  globalThis.setTimeout = realSetTimeout;
  delete globalThis.__f184Deno;
  rmSync(tmp, { recursive: true, force: true });
});

async function loadHandler(env) {
  const id = ++loadN;
  let handler;
  globalThis.__f184Deno[id] = { env: { get: (k) => env[k] }, serve: (h) => { handler = h; } };
  const file = join(tmp, `notify-customers-${id}.mts`);
  writeFileSync(file, `const Deno = globalThis.__f184Deno[${id}];\n` + SOURCE);
  await import(pathToFileURL(file).href);
  assert.equal(typeof handler, 'function', 'the source must call Deno.serve');
  return handler;
}

// ── the world: users in creation order, a fake Supabase, a fake Resend ─────────
function makeWorld() {
  return {
    users: [],            // oldest first; the admin list returns them newest first
    authFail: new Map(),  // user id -> 404 | 500 | 'throw' | 'noemail'
    resendFail: new Set(),
    byIdReads: [], listReads: [], profileReads: [], picksFor: [], sent: [], unhandled: [],
    inFlight: 0, maxInFlight: 0,
  };
}

function addUser(w, key, o = {}) {
  const u = {
    key, id: randomUUID(), email: `${key}@example.test`, full_name: `Name ${key}`, tenant_id: SHOP,
    status: 'active', is_paper: false, is_admin: false, email_catalog: true, email_picks: true,
    hasAuth: true, ...o,
  };
  w.users.push(u);
  return u;
}

const project = (row, select) => {
  if (!select) return row;
  const out = {};
  for (const c of select.split(',')) if (c in row) out[c] = row[c];
  return out;
};

// The ids on the first page of the project-wide admin list (newest first).
const firstPageIds = (w, perPage) =>
  new Set(w.users.filter((u) => u.hasAuth).reverse().slice(0, perPage).map((u) => u.id));

function install(w) {
  const J = (body, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    const method = (init.method || 'GET').toUpperCase();
    const headers = new Headers(init.headers || {});
    const p = url.pathname;
    const q = (k) => url.searchParams.get(k);

    if (url.host === 'api.resend.com') {
      const msg = JSON.parse(init.body);
      w.sent.push(msg);
      return w.resendFail.has(msg.to) ? J({ message: 'rejected' }, 422) : J({ id: 'msg_' + w.sent.length });
    }
    if (url.host !== SUPA_HOST) { w.unhandled.push(`${method} ${url.href}`); throw new TypeError('unexpected host'); }

    const service = headers.get('authorization') === `Bearer ${SERVICE_KEY}` && headers.get('apikey') === SERVICE_KEY;

    if (p === '/auth/v1/admin/users') {
      w.listReads.push(url.search);
      if (!service) return J({ msg: 'not admin' }, 401);
      const per = Math.min(Number(q('per_page') || 50), 1000);
      const page = Number(q('page') || 1);
      const newestFirst = w.users.filter((u) => u.hasAuth).reverse();
      return J({ users: newestFirst.slice((page - 1) * per, page * per).map((u) => ({ id: u.id, email: u.email })) });
    }

    const byId = /^\/auth\/v1\/admin\/users\/([^/]+)$/.exec(p);
    if (byId) {
      const id = decodeURIComponent(byId[1]);
      w.byIdReads.push(id);
      w.inFlight++;
      w.maxInFlight = Math.max(w.maxInFlight, w.inFlight);
      try {
        await new Promise((r) => setImmediate(r));   // let concurrent reads overlap
        if (!service) return J({ msg: 'not admin' }, 401);
        const mode = w.authFail.get(id);
        if (mode === 'throw') throw new TypeError('fetch failed');
        if (mode === 500) return J({ msg: 'Internal Server Error' }, 500);
        const u = w.users.find((x) => x.id === id && x.hasAuth);
        if (!u || mode === 404) return J({ code: 404, msg: 'User not found' }, 404);
        return J({ id: u.id, aud: 'authenticated', email: mode === 'noemail' ? '' : u.email });
      } finally {
        w.inFlight--;
      }
    }

    if (p === '/auth/v1/user') return J({ msg: 'invalid JWT' }, 401);   // only the admin-JWT caller path uses it

    if (!service) { w.unhandled.push(`${method} ${p} without the service key`); return J({ message: 'no' }, 401); }

    if (p === '/rest/v1/user_profiles' && method === 'GET') {
      w.profileReads.push(url.search);
      let rows = w.users.slice();
      if (q('tenant_id')) rows = rows.filter((u) => 'eq.' + u.tenant_id === q('tenant_id'));
      if (q('is_admin') === 'eq.false') rows = rows.filter((u) => !u.is_admin);
      return J(rows.map((u) => project(u, q('select'))));
    }
    if (p === '/rest/v1/tenants') {
      const shop = { id: SHOP, slug: 'shop-a', display_name: 'Shop A', plan: 'free', location: '1 Main St, Testville' };
      return J(q('id') === 'eq.' + SHOP ? [project(shop, q('select'))] : []);
    }
    if (p === '/rest/v1/app_settings') return J([{ value: '2026-12-20' }]);
    if (p === '/rest/v1/rpc/get_top_picks') { w.picksFor.push(JSON.parse(init.body).p_user_id); return J([]); }
    if (p === '/rest/v1/catalog') return J([]);

    w.unhandled.push(`${method} ${p}${url.search}`);
    return J({ message: 'unhandled' }, 404);
  };
}

async function run(w, envOver = {}) {
  install(w);
  const handler = await loadHandler({ ...ENV, ...envOver });
  // Keep the function's own log lines out of the test output, and keep them for assertions.
  w.logs = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  for (const k of Object.keys(saved)) console[k] = (...a) => w.logs.push(`${k}: ${a.map(String).join(' ')}`);
  let res, body;
  try {
    res = await handler(new Request('https://fn.test/functions/v1/notify-customers', {
      method: 'POST',
      headers: { Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ catalog_month: '2026-12' }),
    }));
    body = await res.json();
  } finally {
    Object.assign(console, saved);
  }
  assert.deepEqual(w.unhandled, [], 'the function made a request the fake does not know');
  return { status: res.status, body };
}

const sentTo = (w) => w.sent.map((m) => m.to).sort();
const emailsOf = (...users) => users.map((u) => u.email).sort();

// ── tests ──────────────────────────────────────────────────────────────────────

test('a customer past the first 1,000 users on the project is still emailed', async () => {
  const w = makeWorld();
  // 1,005 project users. This shop's three OLDEST customers come first, then 1,000 users of
  // another shop, then two new customers of this shop. Newest first, the admin list's first
  // page of 1,000 holds the two new ones and 998 of the other shop's, and none of the old three.
  const old = [addUser(w, 'old1'), addUser(w, 'old2'), addUser(w, 'old3')];
  for (let i = 0; i < 1000; i++) addUser(w, `other${i}`, { tenant_id: OTHER });
  const fresh = [addUser(w, 'new1'), addUser(w, 'new2')];
  assert.equal(w.users.length, 1005);
  const page = firstPageIds(w, 1000);
  for (const u of old) assert.ok(!page.has(u.id), 'fixture: an old customer must be off the first page');
  for (const u of fresh) assert.ok(page.has(u.id), 'fixture: a new customer must be on the first page');

  const { status, body } = await run(w);
  assert.equal(status, 200);
  assert.deepEqual(sentTo(w), emailsOf(...old, ...fresh));
  assert.equal(body.sent, 5);
  assert.equal(body.failed, 0);
  assert.equal(body.skipped_no_email, 0);
});

test('an auth read that 404s, returns 500, throws or has no address drops only that customer, counted', async () => {
  const w = makeWorld();
  const ok1 = addUser(w, 'ok1');
  const missing = addUser(w, 'missing', { hasAuth: false });   // a profile whose auth user is gone (404)
  const err500 = addUser(w, 'err500');
  const thrower = addUser(w, 'thrower');
  const blank = addUser(w, 'blank');
  const ok2 = addUser(w, 'ok2');
  w.authFail.set(err500.id, 500);
  w.authFail.set(thrower.id, 'throw');
  w.authFail.set(blank.id, 'noemail');

  const { status, body } = await run(w);
  assert.equal(status, 200, 'a failed read must never abort the send');
  assert.deepEqual(sentTo(w), emailsOf(ok1, ok2));
  assert.equal(body.sent, 2);
  assert.equal(body.failed, 0);
  assert.equal(body.skipped_no_email, 4);
  // The drop is logged, by id and reason, never silently.
  const warn = w.logs.find((l) => l.startsWith('warn: notify-customers: 4 customer(s) dropped'));
  assert.ok(warn, 'expected a warning naming the dropped customers');
  for (const u of [missing, err500, thrower, blank]) assert.ok(warn.includes(u.id), `${u.key} should be named`);
  assert.ok(warn.includes('HTTP 404') && warn.includes('HTTP 500'));
  // Picks are read only for customers who will actually be emailed.
  assert.deepEqual(w.picksFor.slice().sort(), [ok1.id, ok2.id].sort());
});

test('reads by id only this shop\'s emailable customers, and never the capped project list', async () => {
  const w = makeWorld();
  const active = addUser(w, 'active');
  const pending = addUser(w, 'pending', { status: 'pending' });
  const paused = addUser(w, 'paused', { status: 'suspended' });
  const paper = addUser(w, 'paper', { is_paper: true, email: 'paper-1@paper.pulllist.local' });
  const admin = addUser(w, 'admin', { is_admin: true });
  const off = addUser(w, 'off', { email_catalog: false });
  const b1 = addUser(w, 'b1', { tenant_id: OTHER });
  const b2 = addUser(w, 'b2', { tenant_id: OTHER, email_catalog: false });

  const { status } = await run(w);
  assert.equal(status, 200);
  // Exactly the emailable profiles of this shop, each once. Paper profiles are read too: only
  // the auth record says whether the address is a placeholder (unchanged behaviour).
  assert.deepEqual(w.byIdReads.slice().sort(), [active.id, pending.id, paused.id, paper.id].sort());
  for (const u of [admin, off, b1, b2]) assert.ok(!w.byIdReads.includes(u.id), `${u.key} must not be read`);
  // The only list read left is the service-role probe (page=1, per_page=1).
  assert.ok(w.listReads.length >= 1);
  for (const s of w.listReads) assert.equal(new URLSearchParams(s).get('per_page'), '1', `list read ${s}`);
  // The profile read is scoped to this shop.
  assert.ok(w.profileReads.every((s) => new URLSearchParams(s).get('tenant_id') === 'eq.' + SHOP));
  assert.deepEqual(sentTo(w), emailsOf(active, pending, paused));
});

test('a customer who switched the catalog email off is skipped and never read', async () => {
  const w = makeWorld();
  const on = addUser(w, 'on');
  const off1 = addUser(w, 'off1', { email_catalog: false });
  const off2 = addUser(w, 'off2', { email_catalog: false, status: 'pending' });
  const unset = addUser(w, 'unset', { email_catalog: null });   // a missing value reads as on

  const { body } = await run(w);
  assert.deepEqual(sentTo(w), emailsOf(on, unset));
  assert.equal(body.skipped_catalog_off, 2);
  assert.ok(!w.byIdReads.includes(off1.id) && !w.byIdReads.includes(off2.id));
  assert.equal(body.skipped_no_email, 0);
});

test('the response carries sent, failed and skipped_no_email, and every profile is accounted for', async () => {
  const w = makeWorld();
  const ok1 = addUser(w, 'ok1');
  const ok2 = addUser(w, 'ok2');
  const bounced = addUser(w, 'bounced');
  addUser(w, 'missing', { hasAuth: false });
  addUser(w, 'off', { email_catalog: false });
  addUser(w, 'paper', { is_paper: true, email: 'paper-2@paper.pulllist.local' });
  addUser(w, 'admin', { is_admin: true });
  addUser(w, 'elsewhere', { tenant_id: OTHER });
  w.resendFail.add(bounced.email);

  const { status, body } = await run(w);
  assert.equal(status, 200);
  assert.equal(body.success, true);
  assert.equal(body.sent, 2);
  assert.equal(body.failed, 1);
  assert.equal(body.skipped_no_email, 1);
  assert.equal(body.skipped_catalog_off, 1);
  assert.equal(body.skipped_paper, 1);
  assert.deepEqual(sentTo(w), emailsOf(ok1, ok2, bounced));
  // This shop's six non-admin profiles, every one in exactly one count.
  assert.equal(body.sent + body.failed + body.skipped_no_email + body.skipped_catalog_off + body.skipped_paper, 6);
});

test('auth reads use the service key and run a few at a time, at most 8', async () => {
  const w = makeWorld();
  const shop = [];
  for (let i = 0; i < 20; i++) shop.push(addUser(w, `c${i}`));

  const { body } = await run(w);
  assert.equal(body.sent, 20, 'a read without the service key would 401 and drop the customer');
  assert.equal(body.skipped_no_email, 0);
  assert.ok(w.maxInFlight > 1, `reads should overlap, saw ${w.maxInFlight}`);
  assert.ok(w.maxInFlight <= 8, `at most 8 reads at once, saw ${w.maxInFlight}`);
  // Send order still follows the profile read.
  assert.deepEqual(w.sent.map((m) => m.to), shop.map((u) => u.email));
});
