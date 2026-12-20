/* Unified UI test suite for generated static artifacts (index.html, cell-labels.html).
 * Uses Playwright (resolved from local/global install) + built-in accessibility/contrast checks.
 * Covers: smoke (chromium/firefox/webkit), responsive widths, keyboard focus, print media,
 * WCAG AA text contrast, HTML semantics, and visual screenshot regression (chromium).
 * Usage: node tests/ui.test.js [--update-baselines]
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const E = require('../main.js');

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    'playwright',
    path.join(process.env.APPDATA || '', 'npm', 'node_modules', 'playwright'),
    path.join(os.homedir(), 'AppData', 'Roaming', 'npm', 'node_modules', 'playwright')
  ].filter(Boolean);
  for (const c of candidates) {
    try { return require(c); } catch (e) { /* try next */ }
  }
  return null;
}

const pw = loadPlaywright();
if (!pw) {
  console.log('UI tests SKIPPED: Playwright not found (install with: npm i -D playwright && npx playwright install chromium firefox webkit)');
  process.exit(0);
}

const UPDATE = process.env.UPDATE_UI_BASELINES === '1' || process.argv.includes('--update-baselines');
const baselineDir = path.join(__dirname, 'ui', 'baselines');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'battery-packer-ui-'));

function buildFixture() {
  const plan = E.buildPlan({ target_voltage: 48, cell_count: 50, cell_capacity_mah: 5000, project_name: 'UI Test Pack' });
  // Pin the date so the visual baselines stay valid: the report prints the generation date.
  plan.project.date = '2026-01-01';
  plan.project.generated_at = '2026-01-01T00:00:00.000Z';
  const pkg = E.buildPackageFiles(plan);
  for (const f of pkg.files) {
    if (['index.html', 'cell-labels.html', 'wiring-diagram.svg', 'mechanical-layout.svg'].includes(f.name)) {
      fs.writeFileSync(path.join(tmpDir, f.name), f.content, 'utf8');
    }
  }
  return plan;
}

function auditPageInBrowser() {
  function parse(c) {
    const m = c && c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1].split(',').map(x => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  }
  function ratio(a, b) { const L1 = lum(a), L2 = lum(b); return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05); }
  function effectiveBg(el) {
    const layers = [];
    let e = el;
    while (e) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c && c.a > 0) layers.push(c);
      if (c && c.a >= 1) break;
      e = e.parentElement;
    }
    let out = { r: 255, g: 255, b: 255 };
    for (let i = layers.length - 1; i >= 0; i--) {
      const c = layers[i];
      out = { r: out.r * (1 - c.a) + c.r * c.a, g: out.g * (1 - c.a) + c.g * c.a, b: out.b * (1 - c.a) + c.b * c.a };
    }
    return out;
  }
  const problems = [];
  const html = document.documentElement;
  if (!html.getAttribute('lang')) problems.push('missing html lang');
  if (!document.title.trim()) problems.push('empty document title');
  if (!document.querySelector('meta[name="viewport"]')) problems.push('missing viewport meta');
  const h1s = document.querySelectorAll('h1');
  if (h1s.length !== 1) problems.push('expected exactly one h1, found ' + h1s.length);
  const headingLevels = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map(h => parseInt(h.tagName[1], 10));
  for (let i = 1; i < headingLevels.length; i++) {
    if (headingLevels[i] - headingLevels[i - 1] > 1) problems.push('heading level skipped: h' + headingLevels[i - 1] + ' -> h' + headingLevels[i]);
  }
  const ids = new Map();
  for (const el of document.querySelectorAll('[id]')) ids.set(el.id, (ids.get(el.id) || 0) + 1);
  for (const [id, n] of ids) if (n > 1) problems.push('duplicate id ' + id);
  for (const el of document.querySelectorAll('button')) {
    if (!((el.innerText || '').trim() || el.getAttribute('aria-label'))) problems.push('button without accessible name');
  }
  for (const el of document.querySelectorAll('a')) {
    if (!((el.innerText || '').trim() || el.getAttribute('aria-label'))) problems.push('link without accessible name');
    if (el.getAttribute('target') === '_blank') {
      const rel = el.getAttribute('rel') || '';
      if (!/noopener/.test(rel) || !/noreferrer/.test(rel)) problems.push('target=_blank link missing rel noopener noreferrer');
    }
    const href = el.getAttribute('href') || '';
    if (/^https?:/i.test(href)) problems.push('unexpected external link: ' + href);
  }
  for (const t of document.querySelectorAll('table')) {
    if (!t.querySelector('th')) problems.push('table without header cells');
  }
  for (const svg of document.querySelectorAll('svg')) {
    if (!svg.querySelector('title') && !svg.getAttribute('aria-hidden')) problems.push('svg missing title/aria-hidden');
  }
  // Contrast (WCAG AA text) on representative visible text elements
  const selectors = 'h1,h2,p,td,th,a,li,.card .v,.card .l,.label .l1,.label .l2,.label .l3,.label .ph,.sub,.note,.files span';
  const seen = new Set();
  for (const el of document.querySelectorAll(selectors)) {
    if (!el.innerText || !el.innerText.trim()) continue;
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    if (!fg) continue;
    const bg = effectiveBg(el);
    const r = ratio(fg, bg);
    const size = parseFloat(cs.fontSize);
    const bold = parseInt(cs.fontWeight, 10) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const req = large ? 3 : 4.5;
    if (r < req) {
      const key = el.tagName + '.' + String(el.className) + cs.color;
      if (!seen.has(key)) {
        seen.add(key);
        problems.push(`low contrast ${r.toFixed(2)} < ${req} on ${el.tagName}.${el.className} (${cs.color}) text="${el.innerText.trim().slice(0, 30)}"`);
      }
    }
  }
  return problems;
}

async function checkPage(browser, file, viewport, opts) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.join(tmpDir, file).replace(/\\/g, '/'));
  await page.waitForLoadState('load');
  assert.equal(errors.length, 0, file + ' browser console/page errors: ' + errors.join('; '));

  const info = await page.evaluate((file2) => {
    const q = s => document.querySelectorAll(s).length;
    const svgs = [...document.querySelectorAll('svg')].map(s => { const b = s.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height) }; });
    return {
      title: document.title,
      lang: document.documentElement.lang,
      h1: document.querySelector('h1') ? document.querySelector('h1').innerText : '',
      svgs,
      tables: q('table'),
      tableWraps: q('.table-wrap'),
      links: q('a'),
      labels: q('.label'),
      buttons: [...document.querySelectorAll('button')].map(b => b.innerText.trim()),
      text: document.body.innerText,
      sw: document.documentElement.scrollWidth,
      iw: window.innerWidth
    };
  }, file);

  if (file === 'index.html') {
    assert.match(info.title, /UI Test Pack/);
    assert.match(info.h1, /UI Test Pack/);
    assert.equal(info.svgs.length, 2, 'expected 2 SVG diagrams');
    for (const s of info.svgs) assert.ok(s.w > 100 && s.h > 80, 'SVG not rendered: ' + JSON.stringify(s));
    assert.ok(info.tables >= 7, 'expected tables in index');
    assert.equal(info.tableWraps, info.tables, 'every table must be wrapped for responsive overflow');
    assert.ok(info.links >= 9, 'expected file links');
    assert.ok(info.text.includes('C001') && info.text.includes('Netlist'));
  } else {
    assert.match(info.title, /UI Test Pack/);
    assert.match(info.h1, /Cell Label Sheet/);
    assert.equal(info.labels, 39, 'one label per used cell');
    assert.ok(info.buttons.includes('Print label sheet'));
    assert.ok(info.text.includes('C001') && info.text.includes('5000 mAh'));
  }
  if (opts && opts.responsive) {
    assert.ok(info.sw <= info.iw + 1, `${file} horizontal overflow at ${viewport.width}px: scrollWidth ${info.sw} > innerWidth ${info.iw}`);
  }
  return { page, info };
}

function loadAxeSource() {
  const candidates = [process.env.AXE_CORE_PATH, 'axe-core', path.join(os.homedir(), 'AppData', 'Local', 'Temp', 'axe-check', 'node_modules', 'axe-core')].filter(Boolean);
  for (const c of candidates) {
    try {
      const resolved = c.endsWith('.js') && fs.existsSync(c) ? c : require.resolve(c + (c.endsWith('.js') ? '' : '/axe.min.js'));
      return fs.readFileSync(resolved, 'utf8');
    } catch (e) { /* try next */ }
  }
  return null;
}
const axeSource = loadAxeSource();

async function testBrowser(name, browserType, runVisual) {
  const browser = await browserType.launch({ headless: true });
  try {
    for (const file of ['index.html', 'cell-labels.html']) {
      // Smoke + semantics/contrast at desktop
      let { page } = await checkPage(browser, file, { width: 1280, height: 900 }, { responsive: true });
      const problems = await page.evaluate(auditPageInBrowser);
      assert.deepEqual(problems, [], `${name} ${file} accessibility/semantic problems: ${problems.join(' | ')}`);
      if (axeSource) {
        await page.addScriptTag({ content: axeSource });
        const axeRes = await page.evaluate(async () => await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
        assert.equal(axeRes.violations.length, 0, `${name} ${file} axe violations: ${axeRes.violations.map(v => v.id).join(', ')}`);
      }
      // Keyboard accessibility: focus page, then Tab focuses an interactive element with a visible outline
      await page.locator('body').click({ position: { x: 5, y: 5 } });
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return { focused: false };
        const cs = getComputedStyle(el);
        return { focused: true, tag: el.tagName, name: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40), outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth };
      });
      if (name === 'webkit' && file === 'index.html' && !focus.focused) {
        // WebKit on Windows does not tab to links by default (platform keyboard-navigation setting); button tabbing is verified on cell-labels.html.
        console.log('  note: WebKit link tabbing disabled by platform default; button focus verified on cell-labels.html');
      } else {
        assert.ok(focus.focused, `${name} ${file}: Tab did not focus an interactive element`);
        assert.ok(focus.outlineStyle !== 'none' && parseFloat(focus.outlineWidth) > 0, `${name} ${file}: no visible focus indicator on ${focus.tag} (${focus.outlineStyle} ${focus.outlineWidth})`);
      }
      // Print media check for label sheet
      if (file === 'cell-labels.html') {
        await page.emulateMedia({ media: 'print' });
        const printed = await page.evaluate(() => ({
          toolbar: getComputedStyle(document.querySelector('.toolbar')).display,
          bodyBg: getComputedStyle(document.body).backgroundColor,
          labelColor: getComputedStyle(document.querySelector('.label')).color
        }));
        assert.equal(printed.toolbar, 'none', 'print mode must hide toolbar');
        assert.equal(printed.bodyBg, 'rgb(255, 255, 255)', 'print body must be white');
        assert.equal(printed.labelColor, 'rgb(0, 0, 0)', 'print label text must be black');
        await page.emulateMedia({ media: 'screen' });
      }
      await page.close();

      // Responsive matrix (640 approximates 200% zoom reflow on a 1280px viewport)
      for (const width of [320, 375, 640, 768, 1280, 1920]) {
        const r = await checkPage(browser, file, { width, height: 720 }, { responsive: true });
        await r.page.close();
      }
    }
    if (runVisual) {
      fs.mkdirSync(baselineDir, { recursive: true });
      const shots = [
        { name: 'index-desktop-1280.png', file: 'index.html', viewport: { width: 1280, height: 720 }, fullPage: false },
        { name: 'labels-desktop-1280.png', file: 'cell-labels.html', viewport: { width: 1280, height: 900 }, fullPage: false },
        { name: 'labels-mobile-375.png', file: 'cell-labels.html', viewport: { width: 375, height: 667 }, fullPage: false }
      ];
      for (const s of shots) {
        const page = await browser.newPage({ viewport: s.viewport });
        await page.goto('file://' + path.join(tmpDir, s.file).replace(/\\/g, '/'));
        await page.waitForLoadState('load');
        const buf = await page.screenshot({ fullPage: s.fullPage });
        await page.close();
        const baseFile = path.join(baselineDir, s.name);
        if (UPDATE || !fs.existsSync(baseFile)) {
          fs.writeFileSync(baseFile, buf);
          console.log('  visual baseline written:', s.name, buf.length, 'bytes');
        } else {
          const base = fs.readFileSync(baseFile);
          assert.ok(Buffer.compare(buf, base) === 0, `visual regression in ${s.name}; review diff and run with UPDATE_UI_BASELINES=1 if intended`);
        }
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`UI tests passed (${name}${runVisual ? ', visual' : ''})`);
}

(async () => {
  const plan = buildFixture();
  assert.equal(plan.usedCells.length, 39);
  try {
    await testBrowser('chromium', pw.chromium, true);
    await testBrowser('firefox', pw.firefox, false);
    await testBrowser('webkit', pw.webkit, false);
    console.log('UI test suite passed: 3 browsers, responsive + a11y + print + visual regression');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch(err => {
  console.error('UI TEST FAILURE:', err && err.stack ? err.stack : err);
  process.exit(1);
});
