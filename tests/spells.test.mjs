import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js';
import { ways, modesOf, xOf, parse, legal, aimed, auraOf, startsWith, abilities } from '../js/spells.js';
import { mostX } from '../js/answers.js';

const defs = {}, card = (id, name, cost, type, text, p, q, more) => { defs[id] = Object.assign({ id, name, cost, type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: 2 }, more); };
card('land', 'Island', '', 'Basic Land \u2014 Island', '({T}: Add {U}.)'); card('bear', 'Bear', '{1}{G}', 'Creature \u2014 Bear', '', 2, 2); card('titan', 'Titan', '{6}', 'Creature', '', 6, 6, { cmc: 6 }); card('slip', 'Slippery Bogle', '{G}', 'Creature', 'Hexproof', 1, 1); card('rock', 'Rock', '{2}', 'Artifact', ''); card('walker', 'Jace', '{3}{U}', 'Planeswalker', '+1: Draw a card.\n\u22122: Destroy target creature.', null, null, { loyalty: '4' }); card('treasure', 'Treasure', '', 'Token Artifact \u2014 Treasure', '');
const S = (id, cost, type, text) => card(id, id, cost, type, text);
S('murder', '{1}{B}{B}', 'Instant', 'Destroy target creature.'); S('swords', '{W}', 'Instant', 'Exile target creature. Its controller gains life equal to its power.'); S('bolt', '{R}', 'Instant', 'bolt deals 3 damage to any target.'); S('blaze', '{X}{R}', 'Sorcery', 'blaze deals X damage to any target.'); S('fireball', '{X}{R}', 'Sorcery', 'fireball deals X damage divided as you choose among any number of targets.');
S('rift', '{1}{U}', 'Instant', 'Return target nonland permanent you don\u2019t control to its owner\u2019s hand.\nOverload {6}{U} (You may cast this spell for its overload cost.)'); S('deluge', '{2}{B}', 'Sorcery', 'As an additional cost to cast this spell, pay X life.\nAll creatures get -X/-X until end of turn.'); S('leak', '{1}{U}', 'Instant', 'Counter target spell unless its controller pays {3}.'); S('negate', '{1}{U}', 'Instant', 'Counter target noncreature spell.');
S('preordain', '{U}', 'Sorcery', 'Scry 2, then draw a card.'); S('flicker', '{W}', 'Instant', 'Exile target creature you control, then return it to the battlefield under its owner\u2019s control.'); S('kicked', '{R}', 'Instant', 'Kicker {4}\nkicked deals 2 damage to target creature. If this spell was kicked, it deals 4 damage instead.'); S('charm', '{B}{G}', 'Instant', 'Choose two \u2014\n\u2022 Destroy target artifact.\n\u2022 You gain 3 life.\n\u2022 Return target creature card from your graveyard to your hand.'); S('hexkill', '{X}{B}', 'Instant', 'Destroy target creature with mana value X.'); S('count', '{U}', 'Sorcery', 'Draw cards equal to the number of creatures you control.');

const game = () => { const s = reduce(newGame([{ name: 'Me', kind: 'deck', deck: { commanders: [], main: Array(40).fill('land') } }, { name: 'Foe', kind: 'deck', bot: { aggro: 1, inter: 1 }, deck: { commanders: [], main: Array(40).fill('land'), lands: ['land'] } }], { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs); s.seats[0].hand.splice(0).forEach(i => { delete s.cards[i]; }); return s; };
const put = (s, p, z, d) => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: 0, tapped: false }; (z === 'stack' ? s.stack : s.seats[p][z]).push(i); return i; };
/** Casts and resolves a spell from hand at the given targets. */
const run = (s, d, picks, o = {}) => { const id = put(s, 0, 'hand', d), w = ways(defs[d], 0)[o.way || 0], r = parse(o.text || w.text, o.x, { token: () => 'treasure' }), aims = picks.flat().map(w => (/^p\d/.test(w) ? { p: +w.slice(1) } : { i: w, z: s.cards[w].z })); let t = reduce(s, { t: 'cast', id, seat: 0, fx: aimed(s, 0, r, picks, o.shares), aims, left: r.left, x: o.x, life: o.life }, defs); if (o.between) o.between(t); t = reduce(t, { t: 'resolve', id, seat: 0 }, defs); assert.equal(t.cards[id].aims, null); return t; };
const zone = (s, i) => s.cards[i].z, said = s => s.log.map(l => l.text).join('\n');

test('spells: destroy, exile with life, damage to creatures, players and planeswalkers', () => {
  let s = game(); const b = put(s, 1, 'battlefield', 'titan'), w = put(s, 1, 'battlefield', 'walker'); s.cards[w].counters.loyalty = 4;
  let t = run(s, 'murder', [[b]]); assert.equal(zone(t, b), 'graveyard'); assert.match(said(t), /Cast murder on Titan/); t = run(s, 'swords', [[b]]); assert.equal(zone(t, b), 'exile'); assert.equal(t.seats[1].life, 46);
  t = run(s, 'bolt', [['p1']]); assert.equal(t.seats[1].life, 37); t = run(s, 'bolt', [['p0']]); assert.equal(t.seats[0].life, 37); t = run(s, 'bolt', [[w]]); assert.equal(t.cards[w].counters.loyalty, 1); t = run(t, 'bolt', [[w]]); assert.equal(zone(t, w), 'graveyard');
});
test('spells: a target that left makes the spell do nothing', () => {
  const s = game(), b = put(s, 1, 'battlefield', 'bear'), t = run(s, 'swords', [[b]], { between: x => { x.seats[1].battlefield = x.seats[1].battlefield.filter(i => i !== b); x.cards[b].z = 'hand'; x.seats[1].hand.push(b); } }); assert.equal(t.seats[1].life, 40); assert.match(said(t), /does nothing: its target is gone/);
});
test('spells: X in damage, in what can be targeted, divided, and paid with life', () => {
  const s = game(), b = put(s, 1, 'battlefield', 'bear'), g = put(s, 1, 'battlefield', 'titan'); let t = run(s, 'blaze', [['p1']], { x: 7 }); assert.equal(t.seats[1].life, 33); assert.match(said(t), /Cast blaze, X = 7, on Foe/);
  t = run(s, 'fireball', [[b, 'p1']], { x: 5, shares: [2, 3] }); assert.equal(zone(t, b), 'graveyard'); assert.equal(t.seats[1].life, 37);
  const slot = x => parse(ways(defs.hexkill, 0)[0].text, x).slots[0]; assert.equal(legal(s, defs, 0, '', slot(2), b), 'yes'); assert.equal(legal(s, defs, 0, '', slot(2), g), 'no'); assert.equal(legal(s, defs, 0, '', slot(6), g), 'yes');
  assert.deepEqual(xOf('{2}{B}', ways(defs.deluge, 0)[0].text), { per: 0, life: true }); t = run(s, 'deluge', [], { x: 3, life: 3 }); assert.equal(t.seats[0].life, 37); assert.equal(zone(t, b), 'graveyard'); assert.equal(zone(t, g), 'battlefield'); assert.deepEqual(t.cards[g].mod, [-3, -3]);
  const l = game(); for (let k = 0; k < 6; k++) put(l, 0, 'battlefield', 'land'); assert.equal(mostX(l, defs, 0, '{X}{U}', 0, 1), 5); assert.equal(mostX(l, defs, 0, '{X}{X}{U}', 0, 2), 2); assert.equal(mostX(l, defs, 0, '{X}{U}', 2, 1), 3);
});
test('spells: overload, modes and counting the board', () => {
  const s = game(), mine = put(s, 0, 'battlefield', 'bear'), a = put(s, 1, 'battlefield', 'bear'), r = put(s, 1, 'battlefield', 'rock'); put(s, 0, 'battlefield', 'bear'); const n = s.seats[1].hand.length;
  assert.equal(ways(defs.rift, 0).length, 2); let t = run(s, 'rift', [], { way: 1 }); assert.equal(t.seats[1].hand.length, n + 2); assert.equal(zone(t, mine), 'battlefield'); t = run(s, 'rift', [[r]]); assert.equal(zone(t, r), 'hand'); assert.equal(zone(t, a), 'battlefield');
  const m = modesOf(ways(defs.charm, 0)[0].text); assert.deepEqual([m.min, m.max, m.modes.length], [2, 2, 3]); t = run(s, 'charm', [[r]], { text: m.modes.slice(0, 2).join('\n') }); assert.equal(zone(t, r), 'graveyard'); assert.equal(t.seats[0].life, 43); const h = s.seats[0].hand.length; t = run(s, 'count', []); assert.equal(t.seats[0].hand.length, h + 2);
});
test('spells: whatever isn\u2019t certain is left to the player', () => {
  const s = game(), b = put(s, 1, 'battlefield', 'titan'), k = parse(ways(defs.kicked, 0)[0].text); assert.equal(k.slots.length, 1); assert.deepEqual(k.fx, []); assert.equal(k.left.length, 2);
  const l = parse(ways(defs.leak, 0)[0].text); assert.deepEqual(l.fx, []); assert.equal(l.slots[0].kinds[0], 'spell'); const t = run(s, 'preordain', []); assert.equal(t.seats[0].hand.length, 0); assert(t.log.some(x => x.seq && /scry 2/.test(x.text)));
  const own = put(s, 0, 'battlefield', 'bear'); s.cards[own].counters.stun = 1; const f = run(s, 'flicker', [[own]]); assert.equal(zone(f, own), 'battlefield'); assert.deepEqual(f.cards[own].counters, {}); assert.equal(zone(s, b), 'battlefield');
});
test('spells: who can be targeted', () => {
  const s = game(), mine = put(s, 0, 'battlefield', 'bear'), bog = put(s, 1, 'battlefield', 'slip'), sp = put(s, 1, 'stack', 'bolt'), cr = put(s, 1, 'stack', 'bear'), L = (d, w) => legal(s, defs, 0, '', parse(ways(defs[d], 0)[0].text).slots[0], w);
  assert.equal(L('murder', bog), 'guard'); assert.equal(L('murder', mine), 'yes'); assert.equal(L('murder', 'p1'), 'no'); assert.equal(L('bolt', 'p1'), 'yes'); assert.equal(L('rift', mine), 'no'); assert.equal(L('negate', sp), 'yes'); assert.equal(L('negate', cr), 'no');
});
test('permanents: auras, counters they enter with, and their abilities', () => {
  const h = (type, text) => ({ type, text }), a = auraOf(h('Enchantment \u2014 Aura', 'enchant creature\nenchanted creature gets +2/+1 and has flying.')); assert.deepEqual([a.p, a.q, a.slot.on.any], [2, 1, ['creature']]); assert.deepEqual(startsWith(h('Creature', '~ enters with x +1/+1 counters on it.'), 4, {}), { '+1/+1': 4 }); assert.equal(startsWith(h('Creature', ''), 0, {}), null);
  const s = game(), w = put(s, 0, 'battlefield', 'walker'), b = put(s, 1, 'battlefield', 'titan'), l = abilities(ways(defs.walker, 0)[0]); s.cards[w].counters.loyalty = 4; assert.equal(l.length, 1); const r = parse(l[0].text, null, { ability: true }), t = reduce(s, { t: 'use', id: w, seat: 0, d: +l[0].d, fx: aimed(s, 0, r, [[b]]), aims: [{ i: b, z: 'battlefield' }], left: [] }, defs); assert.equal(zone(t, b), 'graveyard'); assert.equal(t.cards[w].counters.loyalty, 2);
});
