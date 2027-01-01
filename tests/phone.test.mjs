// Phones and tablets: the layout, whose board shows, and everything installing needs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, existsSync } from 'node:fs';
import { layoutFor, fingered } from '../js/touch.js'; import { nextSeen, newLines, deed } from '../js/seats.js';
const file = f => new URL('../' + f, import.meta.url), text = f => readFileSync(file(f), 'utf8');

test('phones and tablets get their own layout, and a computer never does', () => {
  assert.deepEqual(layoutFor(false, 400, 300), { touch: false, compact: false, upright: false });
  assert.deepEqual(layoutFor(true, 844, 390), { touch: true, compact: true, upright: false }); assert.deepEqual(layoutFor(true, 390, 844), { touch: true, compact: true, upright: true });
  assert.deepEqual(layoutFor(true, 1180, 820), { touch: true, compact: false, upright: false });
});
test('whose board shows: it follows the game, unless you chose one or you’re busy', () => {
  const o = { seen: 1, alive: [1, 2, 3], turn: 0, newTurn: false, actor: null, pinned: false, follow: true, busy: false }, at = x => nextSeen({ ...o, ...x });
  assert.equal(at({}), 1); assert.equal(at({ actor: 2 }), 2); assert.equal(at({ actor: 2, pinned: true }), 1); assert.equal(at({ actor: 2, busy: true }), 1); assert.equal(at({ actor: 2, follow: false }), 1);
  assert.equal(at({ turn: 3, newTurn: true, pinned: true }), 3); assert.equal(at({ newTurn: true }), 1); assert.equal(at({ actor: 0 }), 1); // your own turn, or your own card
  assert.equal(at({ seen: 1, alive: [2, 3], busy: true }), 2); assert.equal(at({ seen: null, turn: 3 }), 3); assert.equal(at({ alive: [] }), null);
});
test('what another player just did, from the log', () => {
  const l = [{ n: 1, p: 0, text: 'a' }, { n: 1, p: 1, text: 'b' }], more = l.concat([{ n: 2, p: 1, text: 'Turn 2: Ann' }, { n: 2, p: 1, text: 'Cast Bear' }, { n: 2, p: 0, text: 'mine' }]);
  assert.deepEqual(newLines(l, l), []); assert.equal(newLines(l, more).length, 3); assert.deepEqual(deed(newLines(l, more), 0), { p: 1, text: ['Cast Bear'] }); assert.equal(deed([{ n: 1, p: 0, text: 'x' }], 0), null);
  assert.deepEqual(newLines(l, [l[0], { n: 1, p: 1, text: 'b, twice' }]), [{ n: 1, p: 1, text: 'b, twice' }]); // a line that grew
});
test('words for fingers', () => { assert.equal(fingered('Right-click a card, or click it. Clicking counts: two clicks.'), 'Press and hold a card, or tap it. Tapping counts: two taps.'); });
test('it can be installed: the page, its rules and what’s published agree', () => {
  const page = text('index.html'), m = JSON.parse(text('manifest.webmanifest')), yml = text('.github/workflows/publish.yml'), csp = page.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(page, /rel="manifest" href="manifest.webmanifest"/); assert.match(csp, /manifest-src 'self'/); assert.match(page, /viewport-fit=cover/);
  const copied = yml.match(/cp -r (.+?) _site/)[1].split(' '); ['manifest.webmanifest', 'icons', 'index.html', 'privacy.html', 'js', 'css'].forEach(f => assert.ok(copied.includes(f), f));
  assert.ok(m.icons.some(i => i.purpose === 'maskable')); m.icons.map(i => i.src).concat(page.match(/apple-touch-icon" href="([^"]+)"/)[1]).forEach(f => { const b = readFileSync(file(f)), n = b.readUInt32BE(16); assert.equal(b.toString('latin1', 1, 4), 'PNG'); const i = m.icons.find(x => x.src === f); if (i) assert.equal(i.sizes, n + 'x' + n); });
});
test('the privacy page’s looks stay on the privacy page', () => { const own = text('privacy.html').match(/<main class="([^"]+)"/)[1]; assert.ok(!readFileSync(file('js/aim.js'), 'utf8').includes("'" + own + "'"), 'cards you can aim at share its class'); assert.ok(!/(^|\})\s*\.legal\b/m.test(text('css/app.css'))); });
