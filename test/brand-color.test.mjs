// Store accent color (docs/store-contact-and-colors.md S4): the readability
// floor, and who gets their own color and logo.
//
// Runs the real BrandColor / Branding / Tier / StoreContact source cut out of
// app.js against a fake page. APP_JS=<path> points it at another copy of app.js
// (how the assertions were seen failing against the old code).
//
// Run:  node --test test/brand-color.test.mjs   (from the repo root)

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(process.env.APP_JS || new URL('../app.js', import.meta.url), 'utf8');
const from = ['// ── Store accent color', '// ── Per-Tenant Branding']
  .map(m => source.indexOf(m)).find(i => i >= 0);
const to = source.indexOf('// QR — thin wrapper');
assert.ok(from >= 0 && to > from, 'could not cut the branding code out of app.js');

const FOUNDING = { id: 'f', slug: 'founding-shop', display_name: 'Founding Shop' };

const style = () => ({
  props: {}, display: '', visibility: '',
  setProperty(k, v) { this.props[k] = v; },
  removeProperty(k) { delete this.props[k]; },
});

// A page holding what index.html's sign-in card holds: the logo block and its image.
function load() {
  const img = { style: style(), src: 'bookstop_logo.png', alt: 'built in' };
  img.style.visibility = 'hidden';
  const block = { style: style(), hidden: false, querySelectorAll: () => [img] };
  const found = { 'img[data-tenant-logo]': [img], '[data-tenant-logo-block]': [block] };
  const root = { style: style() };
  const context = {
    console, FOUNDING_TENANT: FOUNDING, TENANT_APEX: 'pulllist.app', window: {},
    escapeHtml: s => s,
    document: { documentElement: root, querySelectorAll: sel => found[sel] || [] },
  };
  vm.createContext(context);
  vm.runInContext(
    source.slice(from, to) +
    '\n;globalThis.out = { Branding, BrandColor: typeof BrandColor === "undefined" ? undefined : BrandColor };',
    context,
  );
  return {
    ...context.out, img, block,
    accent: () => root.style.props['--accent'],
    hover: () => root.style.props['--accent-hover'],
    logoShown: () => !block.hidden && block.style.display !== 'none' && img.style.visibility !== 'hidden',
    logoRemoved: () => block.hidden === true && block.style.display === 'none',
  };
}

const LOOK = { primary_color: '#2b6fd6', logo_url: 'https://example.com/shop.png' };
const shop = over => ({ id: 's', slug: 'other-shop', display_name: 'Other Shop', branding: {}, ...over });

// ── The readability floor ────────────────────────────────────

test('floor: platform red passes both checks (4.28 on white, 4.15 on the card)', () => {
  const { BrandColor } = load();
  assert.equal(BrandColor.contrast('#e8321c', '#ffffff').toFixed(2), '4.28');
  assert.equal(BrandColor.contrast('#e8321c', '#181818').toFixed(2), '4.15');
  assert.equal(BrandColor.problem('#e8321c'), '');
});

test('floor: light colors are refused as too light for white button text', () => {
  const { BrandColor } = load();
  for (const hex of ['#f59e0b', '#22c55e', '#facc15', '#00FF00', '#ffffff']) {
    assert.match(BrandColor.problem(hex), /^Too light/, hex);
  }
});

test('floor: dark colors are refused as too dark for the dark background', () => {
  const { BrandColor } = load();
  for (const hex of ['#1d4ed8', '#123456', '#000000']) {
    assert.match(BrandColor.problem(hex), /^Too dark/, hex);
  }
});

test('floor: anything that is not #RRGGBB is refused', () => {
  const { BrandColor } = load();
  for (const bad of ['', 'red', '#fff', '#12345', '#1234567', 'e8321c', '#e8321g', null, undefined]) {
    assert.match(BrandColor.problem(bad), /^Enter a color/, String(bad));
  }
});

// ── Who gets their own look ─────────────────────────────────

test('signed in, paid: the color applies, and hover is a lighter shade of it', () => {
  const p = load();
  p.Branding.apply(shop({ plan: 'pro', branding: LOOK }));
  assert.equal(p.accent(), '#2b6fd6');
  assert.notEqual(p.hover(), p.accent());
  assert.ok(p.BrandColor.contrast(p.hover(), '#000000') > p.BrandColor.contrast(p.accent(), '#000000'));
});

test('signed in, free: neither the stored color nor the stored logo is used', () => {
  const p = load();
  p.Branding.apply(shop({ plan: 'free', branding: LOOK }));
  assert.equal(p.accent(), undefined);
  assert.equal(p.img.src, 'bookstop_logo.png');
  assert.ok(p.logoRemoved());
});

test('signed out (no plan on the lookup): what the server sends is applied', () => {
  const p = load();
  p.Branding.apply(shop({ branding: LOOK }));
  assert.equal(p.accent(), '#2b6fd6');
  assert.equal(p.img.src, LOOK.logo_url);
  assert.equal(p.img.alt, 'Other Shop');
  assert.ok(p.logoShown());
});

test('signed out, founding shop with nothing stored: its built-in logo shows', () => {
  const p = load();
  p.Branding.apply({ id: 'f', slug: FOUNDING.slug, display_name: 'Founding Shop', branding: {} });
  assert.ok(p.logoShown());
  assert.equal(p.img.src, 'bookstop_logo.png');
});

test('any other shop with no stored logo never shows the founding shop\'s', () => {
  for (const tenant of [shop(), shop({ plan: 'pro' }), shop({ plan: 'free' })]) {
    const p = load();
    p.Branding.apply(tenant);
    assert.ok(p.logoRemoved(), JSON.stringify(tenant));
  }
});

test('founding shop signed in on a free plan: no logo', () => {
  const p = load();
  p.Branding.apply({ id: 'f', slug: FOUNDING.slug, plan: 'free', branding: {} });
  assert.ok(p.logoRemoved());
});
