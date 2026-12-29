import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage = globalThis.localStorage || (() => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; })();
const { study, odds, makes, jobs, kindOf, isLand, alsoLand, hands, judged, forget, shuffled } = await import('../js/study.js');
const c = (id, type, text, cost, cmc, more) => Object.assign({ id, name: id, type, text: text || '', cost: cost || '', cmc: cmc || 0, colors: '' }, more), near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' is not ' + b), ANY = ['G', 'U'], L = (type, text) => [...makes(c('x', type, text), ANY)].sort().join('');

test('the chance of each number of lands is exact', () => {
  const o = odds(99, 37); near(o.reduce((a, b) => a + b, 0), 1); near(o.reduce((a, v, k) => a + v * k, 0), 7 * 37 / 99); near(odds(10, 10)[7], 1); near(odds(8, 1)[1], 7 / 8); near(odds(5, 3)[0], 0); assert.ok(odds(7, 0).slice(1).every(v => v === 0));
});
test('what mana a land makes', () => {
  assert.equal(L('Basic Land — Forest', '({T}: Add {G}.)'), 'G'); assert.equal(L('Land — Forest Island', '({T}: Add {G} or {U}.)'), 'GU'); assert.equal(L('Land', "{T}: Add one mana of any color in your commander's color identity."), 'GU'); assert.equal(L('Land', '{T}: Add {C}.\n{1}, {T}: Add {R} or {W}.'), 'CRW');
  assert.equal(L('Land', '{T}, Pay 1 life, Sacrifice this land: Search your library for a Swamp or Forest card, put it onto the battlefield, then shuffle.'), 'BG'); assert.equal(L('Land', '{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'), 'GU'); assert.equal(L('Land', '{4}, {T}: Draw a card.'), '');
});
test('types, two-sided cards and what cards are for', () => {
  assert.equal(kindOf(c('a', 'Artifact Creature — Golem')), 'Creature'); assert.equal(kindOf(c('a', 'Land Creature — Forest Dryad')), 'Land'); assert.equal(kindOf(c('a', 'Sorcery // Land')), 'Sorcery'); assert.ok(!isLand(c('a', 'Sorcery // Land')));
  assert.ok(alsoLand(c('a', 'Sorcery // Land', 'Draw two cards.', '', 3, { faces: [{}, {}] }))); assert.ok(!alsoLand(c('a', 'Enchantment // Land', 'Then transform it.', '', 3, { faces: [{}, {}] })));
  const j = t => jobs(c('a', 'Sorcery', t)).join();
  assert.equal(j('{T}: Add {C}{C}.'), 'ramp'); assert.equal(j('Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.'), 'ramp'); assert.equal(j('Draw two cards.'), 'draw'); assert.equal(j('{T}: Draw a card, then discard a card.'), 'draw'); assert.equal(j('Target player draws two cards and loses 2 life.'), 'draw'); assert.equal(j('Whenever you draw a card, you gain 1 life.'), ''); assert.equal(j('Exile each opponent’s graveyard.'), ''); assert.equal(j('Whenever an opponent draws a card, that player loses 1 life.'), ''); assert.equal(j('Destroy target creature.'), 'removal'); assert.equal(j('Counter target spell.'), 'removal'); assert.equal(j('Destroy all creatures.'), 'wipe'); assert.equal(j('Exile target card from a graveyard.'), ''); assert.equal(j('You gain 3 life.'), ''); assert.equal(jobs(c('a', 'Land', '{T}: Add {G}.')).length, 0);
});
test('a whole deck adds up', () => {
  const cards = { f: c('f', 'Basic Land — Forest', '({T}: Add {G}.)'), e: c('e', 'Creature — Elf', '{T}: Add {G}.', '{G}', 1), h: c('h', 'Instant', '', '{G/U}{U}', 2), z: c('z', 'Creature', '', '{7}{G}{G}', 9), k: c('k', 'Legendary Creature', '', '{1}{G}{U}', 3, { colors: 'GU' }) }, x = study({ cards, commanders: ['k'], main: [...Array(10).fill('f'), 'e', 'e', 'h', 'z', 'gone'] });
  assert.equal(x.n, 15); assert.equal(x.lands.length, 10); assert.equal(x.curve[7].ids.length, 1); assert.deepEqual(x.curve[1].ids, ['e', 'e']); near(x.average, (1 + 1 + 2 + 9 + 3) / 5); near(x.opening, 7 * 10 / 14);
  assert.equal(x.curve.reduce((a, b) => a + b.ids.length, 0) + x.lands.length, x.n); assert.equal(x.types.reduce((a, b) => a + b.ids.length, 0), x.n); const g = x.colors.find(y => y.key === 'G'), u = x.colors.find(y => y.key === 'U'); assert.equal(g.need, 2 + 1 + 2 + 1); assert.equal(g.lands.length, 10); assert.equal(u.need, 3); assert.equal(u.lands.length, 0); assert.equal(study({ cards: {}, commanders: [], main: [] }).average, 0);
});
test('practice hands are counted by deck, and a shuffle keeps every card', () => {
  judged('d', 3, true); judged('d', 1, false); judged('e', 7, true); assert.equal(hands('d').seen[3], 1); assert.equal(hands('d').kept[1], 0); assert.equal(hands('d').seen[1], 1); forget('d'); assert.ok(hands('d').seen.every(v => v === 0)); assert.equal(hands('e').kept[7], 1);
  localStorage.setItem('gf_hands', '"broken'); assert.ok(hands('e').seen.every(v => v === 0)); let n = 0; assert.deepEqual(shuffled([1, 2, 3, 4], k => n++ % k).sort(), [1, 2, 3, 4]);
});
