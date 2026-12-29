import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce, ptOf, drawWaiting } from '../js/engine.js';
import { fromText, fromArchidekt } from '../js/decks.js';
const defs = { cmdr: { name: 'Boss', type: 'Legendary Creature', p: '3', q: '3', cmc: 4 }, land: { name: 'Forest', type: 'Basic Land', cmc: 0 }, bear: { name: 'Bear', type: 'Creature', p: '2', q: '2', cmc: 2 }, bolt: { name: 'Bolt', type: 'Instant', cmc: 1 }, tok: { name: 'Treasure', type: 'Token Artifact' },
  wolf: { name: 'Day // Night', type: 'Creature', faces: [{ name: 'Day', type: 'Creature', p: '1', q: '1' }, { name: 'Night', type: 'Creature', p: '4', q: '4' }] } };
const deck = { commanders: ['cmdr'], main: [].concat(Array(40).fill('land'), Array(30).fill('bear'), Array(28).fill('bolt'), ['wolf']) };
const game = (o, extra) => newGame([{ name: 'A', kind: 'deck', deck }].concat(extra || []), Object.assign({ life: 40, seed: 7 }, o));
const go = (s, ...as) => as.reduce((x, a) => reduce(x, a, defs), s);
const find = (s, d, z, p = 0) => s.seats[p][z].find(i => s.cards[i].d === d);
/** Every card is in exactly one place, and it's the place it says it's in. */
function sane(s) {
  const seen = {};
  s.seats.forEach((x, p) => ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command'].forEach(z => x[z].forEach(i => { assert(!seen[i], 'twice ' + i); seen[i] = 1; assert.equal(s.cards[i].z, z); assert.equal(z === 'battlefield' ? s.cards[i].c : s.cards[i].o, p); })));
  s.stack.forEach(i => { assert(!seen[i]); seen[i] = 1; }); assert.equal(Object.keys(seen).length, Object.keys(s.cards).length);
  Object.values(s.cards).forEach(c => { if (c.att) assert.equal(s.cards[c.att].z, 'battlefield'); });
}
test('deal, London mulligan, keep, first turn', () => {
  let s = game(); assert.equal(s.seats[0].hand.length, 7); assert.equal(s.seats[0].library.length, 92);
  s = go(s, { t: 'mulligan' }); assert.equal(s.seats[0].hand.length, 7);
  s = go(s, { t: 'keep', ids: [s.seats[0].hand[0]] }); sane(s);
  assert.equal(s.seats[0].hand.length, 6); assert.equal(s.turn.n, 1); assert(drawWaiting(s)); // turn one waits for you to draw
  const w = go(s, { t: 'draw' }); assert.equal(w.seats[0].hand.length, 7); assert.equal(w.turn.phase, 'main1'); assert(!drawWaiting(w));
  assert.equal(go(w, { t: 'phase', to: 'draw' }).seats[0].hand.length, 7); // no second draw
  assert.equal(go(w, { t: 'nextTurn' }).seats[0].hand.length, 8); assert(drawWaiting(go(w, { t: 'nextTurn', manualDraw: true })));
  assert.equal(go(w, { t: 'nextTurn', stopAtUpkeep: true }).turn.phase, 'upkeep');
  assert.equal(go(s, { t: 'mulligan' }), s);
  const t = go(game({ skipFirstDraw: true }), { t: 'keep' }); assert.equal(t.seats[0].hand.length, 7); assert.equal(go(t, { t: 'nextTurn' }).seats[0].hand.length, 8);
});
test('same seed, same shuffle; the old state is untouched', () => {
  assert.deepEqual(game().seats[0].library, game().seats[0].library); assert.notDeepEqual(game().seats[0].library, game({ seed: 8 }).seats[0].library);
  const s = game(), j = JSON.stringify(s); go(s, { t: 'draw', n: 3 }, { t: 'shuffle' }); assert.equal(JSON.stringify(s), j);
});
test('commander tax, zones and resetting', () => {
  let s = go(game(), { t: 'keep' }); const c = s.seats[0].command[0];
  s = go(s, { t: 'cast', id: c }); assert.deepEqual(s.stack, [c]); s = go(s, { t: 'resolve' }); assert.equal(s.cards[c].z, 'battlefield');
  s = go(s, { t: 'counter', ids: [c], name: '+1/+1', d: 2 }, { t: 'tap', ids: [c] }); assert.deepEqual(ptOf(s.cards[c], defs.cmdr), { p: '5', q: '5', changed: true });
  s = go(s, { t: 'move', ids: [c], to: 'command' }); assert.deepEqual(s.cards[c].counters, {}); assert(!s.cards[c].tapped); assert.equal(s.seats[0].tax[c], 1);
  s = go(s, { t: 'cast', id: c }); assert.equal(s.seats[0].tax[c], 2); sane(s);
});
test('instants go to the graveyard, tokens vanish, attachments fall off', () => {
  let s = go(game(), { t: 'keep' }); const b = find(s, 'bolt', 'library'), x = find(s, 'bear', 'library');
  s = go(s, { t: 'cast', id: b }, { t: 'resolve' }); assert.equal(s.cards[b].z, 'graveyard');
  s = go(s, { t: 'move', ids: [x], to: 'battlefield' }, { t: 'token', def: 'tok', n: 3 }); const k = find(s, 'tok', 'battlefield');
  s = go(s, { t: 'attach', id: k, to: x }); assert.equal(s.cards[k].att, x); s = go(s, { t: 'move', ids: [x], to: 'graveyard' }); assert.equal(s.cards[k].att, null);
  s = go(s, { t: 'move', ids: [k], to: 'graveyard' }); assert(!s.cards[k]); sane(s);
});
test('attaching a host moves what it carries; no loops', () => {
  let s = go(game(), { t: 'keep' }, { t: 'token', def: 'tok', n: 3 }); const [a, b, c] = s.seats[0].battlefield;
  s = go(s, { t: 'attach', id: a, to: b }, { t: 'attach', id: b, to: c }); assert.equal(s.cards[a].att, c); assert.equal(s.cards[b].att, c); assert.equal(go(s, { t: 'attach', id: c, to: a }), s);
});
test('looking at the top', () => {
  let s = go(game(), { t: 'keep' }); const [a, b, c, d] = s.seats[0].library;
  s = go(s, { t: 'arrange', n: 4, top: [c, a], bottom: [b], graveyard: [d] }); assert.deepEqual(s.seats[0].library.slice(0, 2), [c, a]); assert.equal(s.seats[0].library.at(-1), b); assert.equal(s.cards[d].z, 'graveyard'); sane(s);
});
test('two decks: turns alternate, control changes, cards return to their owner', () => {
  let s = go(game({}, [{ name: 'Dummy', kind: 'life' }, { name: 'B', kind: 'deck', deck }]), { t: 'keep', seat: 0 }); assert(!s.started);
  s = go(s, { t: 'keep', seat: 2 }); assert(s.started); s = go(s, { t: 'nextTurn' }); assert.equal(s.turn.seat, 2); assert.equal(s.turn.n, 1); s = go(s, { t: 'nextTurn' }); assert.equal(s.turn.seat, 0); assert.equal(s.turn.n, 2);
  const x = find(s, 'bear', 'library'); s = go(s, { t: 'move', seat: 0, ids: [x], to: 'battlefield' }, { t: 'control', ids: [x], to: 2 }); assert.equal(s.cards[x].c, 2); sane(s);
  s = go(s, { t: 'move', ids: [x], to: 'graveyard' }); assert(s.seats[0].graveyard.includes(x)); sane(s);
});
test('two-sided cards, commander damage, empty library', () => {
  let s = go(game(), { t: 'keep' }); const w = find(s, 'wolf', 'library') || find(s, 'wolf', 'hand');
  s = go(s, { t: 'move', ids: [w], to: 'battlefield' }, { t: 'flip', ids: [w] }); assert.equal(ptOf(s.cards[w], defs.wolf).p, '4');
  s = go(s, { t: 'cmdDamage', from: 'x', d: 5 }); assert.equal(s.seats[0].life, 35); s = go(s, { t: 'cmdDamage', from: 'x', d: -9 }); assert.equal(s.seats[0].life, 40);
  s = go(s, { t: 'draw', n: 500 }); assert.equal(s.seats[0].library.length, 0); assert.match(s.log.at(-1).text, /empty/); sane(s);
});
test('2,000 random actions never lose or double a card', () => {
  let s = go(game({}, [{ name: 'B', kind: 'deck', deck }]), { t: 'keep', seat: 0 }, { t: 'keep', seat: 1 }), r = 1; const R = n => (r = (r * 48271) % 2147483647) % n;
  const zs = ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command'], ts = ['move', 'move', 'move', 'cast', 'resolve', 'control', 'copy', 'attach', 'draw', 'mill', 'nextTurn', 'token', 'order', 'flip', 'shuffle'];
  for (let k = 0; k < 2000; k++) { const ids = Object.keys(s.cards), pick = () => ids[R(ids.length)], t = ts[R(ts.length)];
    s = reduce(s, { t, seat: R(2), ids: [pick()], to: t === 'attach' ? pick() : t === 'control' ? R(2) : t === 'move' ? zs[R(6)] : undefined, def: 'tok', pos: R(2) ? 'bottom' : 0, row: R(3) }, defs); if (k % 20 === 0) sane(s); } sane(s);
});
test('pasted lists', () => {
  const l = fromText('1x Atraxa, Praetors\' Voice (cm2) 10 *F* [Commander{top}]\n2 Sol Ring\nFire // Ice\n1x Thing (abc) 5 [Maybeboard{noDeck}{noPrice},Ramp]\n1x Forest (cmr) 12a [Land] ^Have,#37d67a^\n\nSideboard\n3 Duress\nSB: 1 Negate');
  assert.deepEqual(l.rows.map(r => [r.qty, r.name, r.commander]), [[1, "Atraxa, Praetors' Voice", true], [2, 'Sol Ring', false], [1, 'Fire // Ice', false], [1, 'Forest', false]]); assert.deepEqual(l.rows[0].ident, { set: 'cm2', collector_number: '10' }); assert.deepEqual(l.rows[2].ident, { name: 'Fire' }); assert.deepEqual(l.side.map(r => r.qty), [3, 1]);
  assert(fromText('Commander\n1 Krenko, Mob Boss\n\nDeck\n30 Mountain').rows[0].commander);
});
test('Archidekt decks', () => {
  const l = fromArchidekt({ id: 5, name: 'D', categories: [{ name: 'Cut', includedInDeck: false }], cards: [{ quantity: 1, categories: ['Commander'], card: { uid: 'u1' } }, { quantity: 4, categories: ['Ramp', 'Cut'], card: { uid: 'u2' } }, { quantity: 1, categories: ['Cut'], card: { uid: 'u3' } }] });
  assert.deepEqual(l.rows.map(r => [r.ident.id, r.qty, r.commander]), [['u1', 1, true], ['u2', 4, false]]);
});
test('a commander that goes to the graveyard or exile waits for its owner to say where it goes', () => {
  for (const to of ['graveyard', 'exile']) {
    let s = go(game(), { t: 'keep' }); const c = s.seats[0].command[0]; s = go(s, { t: 'cast', id: c }, { t: 'resolve' }); assert(!s.cards[c].back); s = go(s, { t: 'move', ids: [c], to }); assert.equal(s.cards[c].back, true); assert.equal(s.cards[c].z, to);
    const home = go(s, { t: 'move', ids: [c], to: 'command' }); assert.equal(home.cards[c].z, 'command'); assert(!home.cards[c].back); sane(home);
    const left = go(s, { t: 'stay', ids: [c] }); assert.equal(left.cards[c].z, to); assert(!left.cards[c].back); assert.equal(go(left, { t: 'stay', ids: [c] }), left); sane(left);
    assert.equal(go(left, { t: 'move', ids: [c], to: to === 'exile' ? 'graveyard' : 'exile' }).cards[c].back, true, 'asked again when it moves on');
  }
  let s = go(game(), { t: 'keep' }); const c = s.seats[0].command[0], x = find(s, 'bear', 'library'); s = go(s, { t: 'move', ids: [x], to: 'graveyard' }, { t: 'move', ids: [c], to: 'hand' }); assert(!s.cards[x].back && !s.cards[c].back, 'only commanders, only those two places');
  s = go(game({}, [{ name: 'Bot', kind: 'deck', bot: { aggro: 1, inter: 1 }, deck: { ...deck, lands: ['land'] } }]), { t: 'keep' }); const b = s.seats[1].command[0]; assert(!go(s, { t: 'move', ids: [b], to: 'exile', seat: 1 }).cards[b].back, 'the computer sees to its own');
});
test('two commanders: separate tax, separate damage, and 21 has to come from one of them', () => {
  const D = { ...defs, a: { name: 'Kratos', type: 'Legendary Creature', p: '6', q: '6', cmc: 4 }, b: { name: 'Atreus', type: 'Legendary Creature', p: '6', q: '6', cmc: 3 } }, two = { ...deck, commanders: ['a', 'b'], lands: ['land'] }, act = (s, ...as) => as.reduce((x, y) => reduce(x, y, D), s);
  let s = act(newGame([{ name: 'A', kind: 'deck', deck: two }, { name: 'Bot', kind: 'deck', bot: { aggro: 1, inter: 1 }, deck: two }], { life: 90, seed: 7, first: 0, format: 'commander' }), { t: 'keep' }); const [a, b] = s.seats[0].command; assert.equal(s.seats[0].command.length, 2);
  s = act(s, { t: 'cast', id: a, seat: 0 }, { t: 'resolve' }); assert.deepEqual(s.seats[0].command, [b]); s = act(s, { t: 'move', ids: [a], to: 'command', seat: 0 }, { t: 'cast', id: a, seat: 0 }, { t: 'resolve' }, { t: 'cast', id: b, seat: 0 }, { t: 'resolve' }); assert.equal(s.seats[0].tax[a], 2); assert.equal(s.seats[0].tax[b], 1);
  const swing = ids => { s = act(s, { t: 'attack', seat: 0, list: ids.map(id => ({ id, to: 1 })) }, { t: 'blocked', seat: 0 }, { t: 'damage', seat: 0 }); }; swing([a, b]); swing([a, b]); swing([a, b]); assert.equal(s.seats[1].cmd[a], 18); assert.equal(s.seats[1].cmd[b], 18); assert.equal(s.seats[1].life, 54); assert(!s.seats[1].lost, '36 from both together is not enough');
  const back = act(s, { t: 'move', ids: [a], to: 'command', seat: 0 }); assert.equal(back.seats[1].cmd[a], 18, 'it still counts after a trip to the command zone'); swing([b]); assert.equal(s.seats[1].cmd[b], 24); assert(s.seats[1].lost);
});
