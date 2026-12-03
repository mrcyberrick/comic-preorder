// Store contact S2 regression suite (docs/store-contact-and-colors.md § 3 S2, gate V3): the eight
// mail functions print a paid shop's OWN street address and phone, read from its tenants row
// (postal_address, contact_phone), never Ray & Judy's literal text.
//
// Each function runs from its REAL source, down the request path that sends its customer email,
// through test/mail-function-harness.mjs (a fake Deno, a fake Supabase, a fake Turnstile and a fake
// Resend that records the payload). No network; nothing is sent anywhere.
//
// Run:  node --test "test/*.test.mjs"   (from the repo root; a bare `node --test test/` fails on Node 24)

import { test, before, after } from 'node:test';
import { strict as assert } from 'node:assert';
import { readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import * as H from './mail-function-harness.mjs';

before(H.setUp);
after(H.tearDown);

const FNS = H.MAIL_FUNCTIONS;   // the eight, in a fixed order
const NOT_CATALOG = FNS.filter((f) => f !== 'notify-customers');

// ── fixtures (shapes as on staging, 2026-12-03) ─────────────────────────────────
const RJ = {
  slug: 'rjbookstop', display_name: "Ray & Judy's Book Stop", plan: 'pro', location: 'Rockaway, NJ',
  contact_phone: '(973) 586-9182', postal_address: '40 W Main St. Rockaway, NJ 07866',
};
const RIVERSIDE = {
  slug: 'riverside', display_name: 'Riverside Comics & Games', plan: 'pro', location: 'Riverside, CA',
  contact_phone: '(951) 555-0142', postal_address: '12 Harbor Rd. Riverside, CA 92501',
};
const PAID_EMPTY = { ...RIVERSIDE, contact_phone: null, postal_address: null, location: null };
const PAID_BLANKS = { ...RIVERSIDE, contact_phone: '   ', postal_address: '', location: ' ' };   // whitespace only
const FREE = {   // demoshop's shape: a phone is on file, and a free shop never shows it
  slug: 'demoshop', display_name: 'Capital City Comics', plan: 'free', location: 'Springfield, IL',
  contact_phone: '555-0100', postal_address: null,
};
const FREE_EMPTY = { ...FREE, location: null, contact_phone: null };

// Ray & Judy's footers as every function prints them TODAY (before S2, from the literal); after
// S2 they must come out of the tenants row byte for byte.
const P24 = '    <p style="margin-top:24px;font-size:0.78rem;color:#666;line-height:1.6">\n';
const RJ_CONTACT = "Ray &amp; Judy's Book Stop &middot; 40 W Main St. Rockaway, NJ 07866 &middot; (973) 586-9182";
const RJ_PARAGRAPH = P24 + '      Questions? Stop by or give us a call.<br>\n      ' + RJ_CONTACT + '\n    </p>\n';
const RJ_FOOTERS = {
  'approve-customer': [RJ_PARAGRAPH],
  'invite-customer': [RJ_PARAGRAPH],
  'convert-paper-customer': [RJ_PARAGRAPH],
  'send-my-list': [RJ_PARAGRAPH],
  'notify-arrivals': [RJ_PARAGRAPH],
  'reset-password': [RJ_PARAGRAPH.replace('margin-top:24px', 'margin-top:16px')],
  'notify-customers': ['<p style="margin-top:24px;font-size:0.78rem;color:#666;line-height:1.6">Questions? Stop by or give us a call.<br>' + RJ_CONTACT + '</p>'],
  'register-customer': [
    '<br>\n        &#10003;&nbsp; Questions? Call us at (973) 586-9182\n      </div>',
    P24 + '      ' + RJ_CONTACT + '\n    </p>\n',
  ],
};

const RJ_STRINGS = ['Rockaway', '586-9182', '40 W Main', '07866', 'Judy'];
const STRAY_SEPARATOR = [/&middot;\s*(?:<|&middot;)/, /(?:<br>|<p[^>]*>)\s*&middot;/];

async function sendOne(fn, tenant, opts) {
  const r = await H.runMail(fn, tenant, opts);
  assert.equal(r.status, 200, `${fn}: HTTP ${r.status} ${JSON.stringify(r.body)}`);
  assert.equal(r.sent.length, 1, `${fn}: expected one email`);
  return { ...r, mail: r.sent[0], html: r.sent[0].html };
}

function assertNoStraySeparator(fn, html) {
  for (const re of STRAY_SEPARATOR) assert.doesNotMatch(html, re, `${fn}: a separator with nothing on one side`);
}

// ── V3 anchor ───────────────────────────────────────────────────────────────────
for (const fn of FNS) {
  test(`V3 anchor: ${fn} prints Ray & Judy's footer byte-identical to today's, from the tenants row`, async () => {
    const { html } = await sendOne(fn, RJ);
    for (const footer of RJ_FOOTERS[fn]) assert.ok(html.includes(footer), `${fn}: footer differs from today's:\n${footer}`);
  });
}

test('V3 anchor: with Ray & Judy\'s contact fields blank, no function falls back to their old literal', async () => {
  for (const fn of NOT_CATALOG) {
    const { html } = await sendOne(fn, { ...RJ, contact_phone: null, postal_address: null, location: null });
    for (const s of ['Rockaway', '586-9182', '40 W Main', '07866']) assert.ok(!html.includes(s), `${fn}: still prints ${s}`);
  }
});

// ── a second paid shop ──────────────────────────────────────────────────────────
for (const fn of FNS) {
  test(`a second paid shop: ${fn} shows only its own address and phone`, async () => {
    const { html, mail } = await sendOne(fn, RIVERSIDE);
    assert.ok(html.includes('12 Harbor Rd. Riverside, CA 92501 &middot; (951) 555-0142'), `${fn}: own contact missing`);
    assert.ok(html.includes('Riverside Comics &amp; Games &middot; 12 Harbor Rd.'), `${fn}: own name missing from the contact line`);
    for (const s of RJ_STRINGS) {
      assert.ok(!html.includes(s), `${fn}: html contains ${s}`);
      assert.ok(!mail.from.includes(s) && !mail.subject.includes(s), `${fn}: from or subject contains ${s}`);
    }
    if (fn === 'register-customer') assert.ok(html.includes('Questions? Call us at (951) 555-0142'));
    assertNoStraySeparator(fn, html);
  });
}

// ── a paid shop with nothing on file ────────────────────────────────────────────
test('a paid shop with no address and no phone: no contact line, no stray separator (seven functions)', async () => {
  for (const t of [PAID_EMPTY, PAID_BLANKS]) {
    for (const fn of NOT_CATALOG) {
      const { html } = await sendOne(fn, t);
      assert.ok(!html.includes('Questions? Stop by'), `${fn}: a contact paragraph with nothing in it`);
      assert.ok(!html.includes('Call us'), `${fn}: a call line with no phone`);
      assert.ok(!html.includes('Riverside Comics &amp; Games &middot; \n'), `${fn}: name with a trailing separator`);
      assertNoStraySeparator(fn, html);
      for (const s of RJ_STRINGS) assert.ok(!html.includes(s), `${fn}: html contains ${s}`);
    }
  }
});

test('a paid shop with only a phone, or only an address: one part, no separator, no call line without a phone', async () => {
  for (const fn of NOT_CATALOG) {
    const phoneOnly = (await sendOne(fn, { ...PAID_EMPTY, contact_phone: '(951) 555-0142' })).html;
    assertNoStraySeparator(fn, phoneOnly);
    assert.ok(phoneOnly.includes('Riverside Comics &amp; Games &middot; (951) 555-0142\n'), `${fn}: phone-only line`);
    if (fn !== 'register-customer') assert.ok(phoneOnly.includes('Questions? Stop by or give us a call.<br>'), `${fn}: phone-only lead-in`);

    const addrOnly = (await sendOne(fn, { ...PAID_EMPTY, postal_address: '12 Harbor Rd. Riverside, CA 92501' })).html;
    assertNoStraySeparator(fn, addrOnly);
    assert.ok(addrOnly.includes('Riverside Comics &amp; Games &middot; 12 Harbor Rd. Riverside, CA 92501\n'), `${fn}: address-only line`);
    assert.ok(!addrOnly.includes('give us a call') && !addrOnly.includes('Call us'), `${fn}: asks for a call with no phone`);
    if (fn !== 'register-customer') assert.ok(addrOnly.includes('Questions? Stop by the shop.<br>'), `${fn}: address-only lead-in`);
  }
});

// ── free tier unchanged ─────────────────────────────────────────────────────────
test('free tier: no contact paragraph and no phone in the six transactional emails and register-customer', async () => {
  for (const fn of ['approve-customer', 'invite-customer', 'reset-password', 'convert-paper-customer', 'send-my-list', 'register-customer']) {
    for (const t of [FREE, FREE_EMPTY]) {
      const { html, mail } = await sendOne(fn, t);
      assert.ok(!html.includes('Questions? Stop by') && !html.includes('Call us'), `${fn}: a free shop got a contact line`);
      assert.ok(!html.includes('555-0100'), `${fn}: a free shop's phone was shown`);
      assert.ok(mail.subject.includes(t.display_name), `${fn}: the shop's own name is in the subject`);
      for (const s of RJ_STRINGS) assert.ok(!html.includes(s), `${fn}: html contains ${s}`);
    }
  }
});

test('free tier: the catalog email and the arrivals email with picks still show the town, as before S2', async () => {
  const cat = await sendOne('notify-customers', FREE);
  assert.ok(cat.html.includes('<p style="margin-top:24px;font-size:0.78rem;color:#666;line-height:1.6">Questions? Stop by the shop.<br>Capital City Comics &middot; Springfield, IL</p>'));
  assert.ok(!cat.html.includes('555-0100'));

  const arr = await sendOne('notify-arrivals', FREE);
  assert.equal(arr.picksCalls, 1);
  assert.ok(arr.html.includes(P24 + '      Questions? Stop by the shop.<br>\n      Capital City Comics &middot; Springfield, IL\n    </p>\n'));
  assert.ok(!arr.html.includes('555-0100'));

  const arrNoPicks = await sendOne('notify-arrivals', FREE, { env: { EMAIL_PREFS_SECRET: '' } });
  assert.equal(arrNoPicks.picksCalls, 0);
  assert.ok(!arrNoPicks.html.includes('Questions? Stop by'), 'a free arrivals email without picks has no contact line');
});

// ── notify-customers: the catalog email's postal-address rule ───────────────────
test('notify-customers: postal_address is printed, on both tiers', async () => {
  const paid = await sendOne('notify-customers', RIVERSIDE);
  assert.ok(paid.html.includes('Questions? Stop by or give us a call.<br>Riverside Comics &amp; Games &middot; 12 Harbor Rd. Riverside, CA 92501 &middot; (951) 555-0142</p>'));
  assert.ok(!paid.html.includes('Riverside, CA &middot;'), 'the town is not printed when a street address is on file');

  const free = await sendOne('notify-customers', { ...FREE, postal_address: '9 Elm St. Springfield, IL 62701' });
  assert.ok(free.html.includes('Questions? Stop by the shop.<br>Capital City Comics &middot; 9 Elm St. Springfield, IL 62701</p>'));
  assert.ok(!free.html.includes('555-0100'));
});

test('notify-customers: a paid shop with no street address falls back to its town', async () => {
  const withPhone = await sendOne('notify-customers', { ...RIVERSIDE, postal_address: null });
  assert.ok(withPhone.html.includes('Questions? Stop by or give us a call.<br>Riverside Comics &amp; Games &middot; Riverside, CA &middot; (951) 555-0142</p>'));
  const noPhone = await sendOne('notify-customers', { ...RIVERSIDE, postal_address: null, contact_phone: null });
  assert.ok(noPhone.html.includes('Questions? Stop by the shop.<br>Riverside Comics &amp; Games &middot; Riverside, CA</p>'));
});

test('notify-customers: with neither postal_address nor location, 422 and nothing sent, on both tiers', async () => {
  for (const t of [PAID_EMPTY, { ...PAID_EMPTY, contact_phone: '(951) 555-0142' }, PAID_BLANKS, FREE_EMPTY, { ...FREE_EMPTY, contact_phone: '555-0100' }]) {
    const r = await H.runMail('notify-customers', t);
    assert.equal(r.status, 422, `${t.plan}: ${JSON.stringify(r.body)}`);
    assert.match(r.body.error, /postal address/);
    assert.equal(r.sent.length, 0);
    assert.equal(r.picksCalls, 0);
  }
});

// ── notify-arrivals: picks only when the email can print a postal address ───────
test('notify-arrivals: picks follow the postal address the email prints (postal_address, else location)', async () => {
  const cases = [
    // [tenant, picks expected, the address line the footer must carry when picks are in]
    [RIVERSIDE, true, 'Riverside Comics &amp; Games &middot; 12 Harbor Rd. Riverside, CA 92501 &middot; (951) 555-0142'],
    [{ ...RIVERSIDE, postal_address: null }, true, 'Riverside Comics &amp; Games &middot; Riverside, CA &middot; (951) 555-0142'],
    [{ ...PAID_EMPTY, contact_phone: '(951) 555-0142' }, false, null],
    [PAID_EMPTY, false, null],
    [{ ...FREE_EMPTY, postal_address: '9 Elm St. Springfield, IL 62701' }, true, 'Capital City Comics &middot; 9 Elm St. Springfield, IL 62701'],
    [FREE_EMPTY, false, null],
  ];
  for (const [t, picks, line] of cases) {
    const r = await sendOne('notify-arrivals', t);
    const label = `${t.plan} postal=${t.postal_address} location=${t.location} phone=${t.contact_phone}`;
    assert.equal(r.picksCalls, picks ? 1 : 0, `${label}: picks read`);
    assert.equal(r.html.includes('Top picks for you'), picks, `${label}: picks in the email`);
    if (line) assert.ok(r.html.includes(line + '\n    </p>'), `${label}: footer must carry the postal address`);
    assertNoStraySeparator('notify-arrivals', r.html);
  }
  // A paid shop with only a phone: no picks, and the footer is the phone alone (the town is not
  // printed when the email does not carry picks).
  const phoneOnly = await sendOne('notify-arrivals', { ...RIVERSIDE, postal_address: null, location: null });
  assert.ok(phoneOnly.html.includes('Questions? Stop by or give us a call.<br>\n      Riverside Comics &amp; Games &middot; (951) 555-0142\n'));
  // Without picks (no secret), a paid shop with no street address does not print its town.
  const noSecret = await sendOne('notify-arrivals', { ...RIVERSIDE, postal_address: null }, { env: { EMAIL_PREFS_SECRET: '' } });
  assert.equal(noSecret.picksCalls, 0);
  assert.ok(noSecret.html.includes('Riverside Comics &amp; Games &middot; (951) 555-0142\n'));
  assert.ok(!noSecret.html.includes('Riverside, CA'));
});

// ── register-customer: the "Call us" line needs a phone ─────────────────────────
test('register-customer: no "Call us" line without a phone; the address line still shows', async () => {
  const { html } = await sendOne('register-customer', { ...RIVERSIDE, contact_phone: null });
  assert.ok(!html.includes('Call us'));
  assert.ok(html.includes('use Forgot Password on the login page for a new one\n      </div>'), 'the bullet list ends without a call line');
  assert.ok(html.includes(P24 + '      Riverside Comics &amp; Games &middot; 12 Harbor Rd. Riverside, CA 92501\n    </p>\n'));
});

// ── hostile shop text ───────────────────────────────────────────────────────────
test('hostile contact text is escaped in every function (<, >, &, both quotes)', async () => {
  const HOSTILE = {
    ...RIVERSIDE, display_name: 'Evil <b>Shop</b> & Co',
    postal_address: '1 "Main" St & Co <script>alert(1)</script>',
    contact_phone: "555'><img src=x onerror=alert(1)>",
  };
  for (const fn of FNS) {
    const { html } = await sendOne(fn, HOSTILE);
    assert.ok(!html.includes('<script>') && !html.includes('</script>'), `${fn}: a raw script tag`);
    assert.ok(!html.includes('<img src=x'), `${fn}: a raw img tag`);
    assert.ok(!html.includes('<b>Shop'), `${fn}: a raw tag from the shop name`);
    assert.ok(html.includes('1 &quot;Main&quot; St &amp; Co &lt;script&gt;alert(1)&lt;/script&gt;'), `${fn}: escaped address`);
    assert.ok(html.includes('555&#39;&gt;&lt;img src=x onerror=alert(1)&gt;'), `${fn}: escaped phone`);
  }
});

// ── the shared tenant-identity block ────────────────────────────────────────────
const BLOCK_FILES = FNS.filter((f) => f !== 'register-customer');
const BEGIN = '// ── F72 G-F shared tenant-identity block — BEGIN';
const END = '// ── F72 G-F shared tenant-identity block — END';

function blockOf(fn) {
  const src = H.readSource(fn).replace(/\r\n/g, '\n');
  const b = src.indexOf(BEGIN);
  const e = src.indexOf(END);
  assert.ok(b >= 0 && e > b, `${fn}: block markers`);
  assert.equal(src.indexOf(BEGIN, b + 1), -1, `${fn}: BEGIN twice`);
  return src.slice(b, src.indexOf('\n', e));
}

test('the shared tenant-identity block is byte-identical in its seven copies', () => {
  assert.equal(BLOCK_FILES.length, 7);
  const first = blockOf(BLOCK_FILES[0]);
  for (const fn of BLOCK_FILES.slice(1)) assert.equal(blockOf(fn), first, `${fn}: the block differs from ${BLOCK_FILES[0]}'s`);
  assert.ok(first.includes('select=display_name,plan,location,contact_phone,postal_address'));
  assert.ok(first.includes('function paidContactHtml('));
  for (const fn of BLOCK_FILES) assert.ok(first.includes(fn), `the block's header must name ${fn}`);
  assert.ok(!first.includes('PAID_CONTACT_HTML'));
});

test('no function under supabase/functions holds Ray & Judy\'s address or phone, code or comment', () => {
  const dirs = readdirSync(H.FUNCTIONS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.ok(dirs.length >= 8);
  for (const d of dirs) {
    const p = join(H.FUNCTIONS_DIR, d, 'index.ts');
    if (!existsSync(p)) continue;
    const src = H.readSource(d);
    for (const s of ['Rockaway', '586-9182', '40 W Main', '07866', 'PAID_CONTACT_HTML']) {
      assert.ok(!src.includes(s), `${d}/index.ts contains ${s}`);
    }
  }
});
