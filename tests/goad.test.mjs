import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce, orders, forced, combatResult } from '../js/engine.js';
import { chooseAttack } from '../js/bot.js';
import { ways, parse, aimed, abilities } from '../js/spells.js';

const defs = {}, card = (id, name, type, text, p, q) => { defs[id] = { id, name, cost: '{2}', type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: 2 }; };
card('land', 'Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)'); card('bear', 'Bear', 'Creature', '', 2, 2); card('wall', 'Wall', 'Creature', 'Defender', 0, 9); card('zero', 'Zero', 'Creature', '', 0, 1); card('titan', 'Titan', 'Creature', '', 9, 9); card('twice', 'Twice', 'Creature', 'Double strike', 2, 2);
card('shiny', 'Shiny Impetus', 'Enchantment \u2014 Aura', 'Enchant creature\nEnchanted creature gets +2/+2 and is goaded. (It attacks each combat if able and attacks a player other than you if able.)');
card('surfer', 'Silver Surfer, Galactus\u2019s Herald', 'Legendary Creature', 'Flying\nWhen Silver Surfer enters, you may search your library for a card named Galactus, Devourer of Worlds, reveal it, put it into your hand, then shuffle.\nWhenever Silver Surfer deals combat damage to a player, until the end of your next turn, target creature attacks that player each combat if able.', 3, 3);
const deck = { commanders: [], main: Array(60).fill('land'), lands: ['land'] }, bot = n => ({ name: n, kind: 'deck', bot: { aggro: 0, inter: 0 }, deck });
const game = (n = 3) => reduce(newGame([{ name: 'Me', kind: 'deck', deck }, bot('A'), bot('B'), bot('C')].slice(0, n + 1), { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs);
const put = (s, p, d) => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z: 'battlefield', counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false, att: null }; s.seats[p].battlefield.push(i); return i; };
const next = s => reduce(s, { t: 'nextTurn' }, defs), go = (s, a) => reduce(s, a, defs), goaded = (s, i) => orders(s, defs, s.cards[i]).length > 0;
const goes = (s, p) => Object.fromEntries(((chooseAttack(s, defs, p) || {}).list || []).map(x => [x.id, x.to]));

test('goad: attacks someone else even when it is a bad idea, until your next turn', () => {
  let s = game(); const b = put(s, 1, 'bear'), z = put(s, 1, 'zero'), home = put(s, 1, 'bear'); [0, 2, 3].forEach(p => { put(s, p, 'titan'); put(s, p, 'titan'); put(s, p, 'titan'); });
  assert.deepEqual(goes(s, 1), {}); s = go(s, { t: 'must', goad: true, ids: [b, z], seat: 0 }); s = next(s); const g = goes(s, 1); assert.deepEqual(Object.keys(g).sort(), [b, z].sort()); Object.values(g).forEach(k => assert.notEqual(k, 0)); assert(!(home in g));
  s = next(next(s)); assert(goaded(s, b)); s = next(s); assert.equal(s.turn.seat, 0); assert(!goaded(s, b));
});
test('goad: the only opponent left can still be attacked; the tapped, the new and defenders stay home', () => {
  let s = game(1); const l = ['bear', 'bear', 'bear', 'wall'].map(d => put(s, 1, d)); put(s, 0, 'titan'); s = go(s, { t: 'must', goad: true, ids: l, seat: 0 }); s = next(s); s.cards[l[1]].tapped = true; s.cards[l[2]].since = s.clock; assert.deepEqual(goes(s, 1), { [l[0]]: 0 });
});
test('goad: two goads leave only the third player; an aura goads while it is attached', () => {
  let s = game(); const b = put(s, 1, 'bear'); s = go(s, { t: 'must', goad: true, ids: [b], seat: 0 }); s = go(s, { t: 'must', goad: true, ids: [b], seat: 2 }); assert.deepEqual(forced(s, defs, s.cards[b]), [3]);
  let t = game(); const c = put(t, 1, 'bear'), a = put(t, 0, 'shiny'); t = go(t, { t: 'attach', id: a, to: c, seat: 0 }); assert.deepEqual(forced(t, defs, t.cards[c]), [2, 3]); t = next(next(next(next(t)))); assert(goaded(t, c)); t = go(t, { t: 'move', ids: [a], to: 'graveyard' }); assert(!goaded(t, c));
  s = go(s, { t: 'move', ids: [b], to: 'hand' }); s = go(s, { t: 'move', ids: [b], to: 'battlefield' }); assert(!goaded(s, b));
});
test('must attack: one player, with attackers split between players, and freed when that player is out', () => {
  let s = game(); const x = put(s, 1, 'bear'), y = put(s, 1, 'bear'), z = put(s, 1, 'bear'); [0, 2, 3].forEach(p => { put(s, p, 'titan'); put(s, p, 'titan'); put(s, p, 'titan'); put(s, p, 'titan'); });
  s = go(s, { t: 'must', ids: [x], to: 2, until: 'next', seat: 0 }); s = go(s, { t: 'must', ids: [y], to: 3, until: 'stay', seat: 0 }); s = next(s); const g = goes(s, 1); assert.deepEqual(g, { [x]: 2, [y]: 3 });
  const t = go(s, chooseAttack(s, defs, 1)); assert.equal(t.combat.atk.length, 2); assert.deepEqual(forced(go(s, { t: 'life', seat: 2, d: -40 }), defs, s.cards[x]), null); assert(!goaded(go(s, { t: 'must', off: true, ids: [y], seat: 0 }), y)); assert.equal(go(s, { t: 'must', ids: [z], to: 1, seat: 0 }), s);
  let u = game(); const w = put(u, 0, 'bear'); u = go(u, { t: 'must', ids: [w], to: 2, until: 'turn', seat: 0 }); assert(goaded(u, w)); assert(!goaded(next(u), w));
});
test('Silver Surfer: the creature you choose attacks the player it hit, until the end of your next turn', () => {
  const a = abilities(ways(defs.surfer, 0)[0]); assert.equal(a.length, 1); assert(a[0].hits); let s = game(); const sf = put(s, 0, 'surfer'), b = put(s, 1, 'bear'), r = parse(a[0].text, null, { ability: true, that: 2 }); assert.deepEqual([r.slots.length, r.left], [1, []]);
  s = go(s, { t: 'use', id: sf, seat: 0, fx: aimed(s, 0, r, [[b]]), aims: [{ i: b, z: 'battlefield' }], left: [] }); assert.deepEqual(forced(s, defs, s.cards[b]), [2]); s = next(s); assert.deepEqual(goes(s, 1), { [b]: 2 });
  s = next(next(next(s))); assert.equal(s.turn.seat, 0); assert(goaded(s, b)); s = next(s); assert(!goaded(s, b));
  const q = parse(a[0].text.replace('that player', 'target player'), null, { ability: true }); assert.equal(q.slots.length, 2); assert.equal(aimed(s, 0, q, [[b], ['p3']])[0].to, 3); assert.equal(parse(a[0].text, null, { ability: true }).left.length, 1);
});
test('goad and forced attacks end on time when whoever made them is out', () => {
  let s = game(); const b = put(s, 1, 'bear'); s = go(s, { t: 'must', goad: true, ids: [b], seat: 2 }); s = go(s, { t: 'life', seat: 2, d: -40 }); assert(goaded(s, b)); s = next(s); assert(goaded(s, b)); s = next(s); assert.equal(s.turn.seat, 3); assert(!goaded(s, b));
});
test('goad spells, and which attackers hit', () => {
  const read = t => { const r = parse(t, null, {}); return [r.slots.length, r.fx, r.left]; }; assert.deepEqual(read('goad target creature.'), [1, [{ k: 'goad', at: 0 }], []]); assert.equal(read("goad all creatures you don't control.")[1][0].on.foe, true); assert.deepEqual(read('tap target creature. goad it.')[1].map(f => f.k), ['turn', 'goad']);
  assert.deepEqual(read('until your next turn, target creature an opponent controls attacks each combat if able and attacks a player other than you if able.')[1], [{ k: 'goad', at: 0 }]); assert.deepEqual(read('target creature attacks this turn if able.')[1], [{ k: 'must', at: 0, until: 'turn' }]);
  let s = game(); const mine = put(s, 0, 'bear'), a = put(s, 1, 'bear'), b = put(s, 2, 'bear'), c = put(s, 0, 'twice'), t = go(s, { t: 'use', id: mine, seat: 0, fx: aimed(s, 0, parse("goad all creatures you don't control.", null, {}), []), aims: [], left: [] }); assert.deepEqual([mine, a, b].map(i => goaded(t, i)), [false, true, true]);
  s = go(s, { t: 'attack', seat: 0, list: [{ id: mine, to: 1 }, { id: c, to: 2 }] }); s = go(s, { t: 'block', id: a, on: mine, seat: 1 }); assert.deepEqual(combatResult(s, defs).hits, [{ to: 2, from: c, n: 2 }, { to: 2, from: c, n: 2 }]);
});
