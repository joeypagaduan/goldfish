import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce, has, face, nextLevel, combatResult } from '../js/engine.js';
import { think } from '../js/bot.js';
import { own, triggers } from '../js/triggers.js';
import { rules, inPlay, gaining } from '../js/rules.js';
import { dues } from '../js/tap.js';
import { auraOf, ways, parse } from '../js/spells.js';
import { gameOk } from '../js/guard.js';

const defs = {}, card = (id, name, type, text, p, q, cost) => { defs[id] = { id, name, cost: cost || '{2}', type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: 2 }; };
card('land', 'Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)'); card('plains', 'Plains', 'Basic Land \u2014 Plains', '({T}: Add {W}.)'); card('bear', 'Bear', 'Creature \u2014 Bear', '', 2, 2); card('wall', 'Wall', 'Creature \u2014 Wall', 'Defender', 0, 8);
card('wiz', 'Wizard Class', 'Enchantment \u2014 Class', '(Gain the next level as a sorcery to add its ability.)\nYou have no maximum hand size.\n{2}{U}: Level 2\nWhen this Class becomes level 2, draw two cards.\n{4}{U}: Level 3\nWhenever you draw a card, put a +1/+1 counter on target creature you control.');
card('smith', 'Blacksmith\u2019s Talent', 'Enchantment \u2014 Class', 'When this Class enters, draw a card.\n{1}: Level 2\nCreatures you control have lifelink.\n{2}: Level 3\nDuring your turn, creatures you control have flying.');
card('ghost', 'Sheltered by Ghosts', 'Enchantment \u2014 Aura', 'Enchant creature you control\nEnchanted creature gets +1/+0 and has lifelink and ward {2}.'); card('link', 'Lifelink', 'Enchantment \u2014 Aura', 'Enchant creature\nEnchanted creature has lifelink. (Damage dealt by the creature also causes its controller to gain that much life.)');
card('collar', 'Basilisk Collar', 'Artifact \u2014 Equipment', 'Equipped creature has deathtouch and lifelink.\nEquip {2}'); card('hammer', 'Loxodon Warhammer', 'Artifact \u2014 Equipment', 'Equipped creature gets +3/+0 and has trample and lifelink.\nEquip {3}');
card('whip', 'Whip of Erebos', 'Legendary Enchantment Artifact', 'Creatures you control have lifelink.'); card('lyra', 'Lyra Dawnbringer', 'Legendary Creature \u2014 Angel', 'Flying, first strike, lifelink\nOther Angels you control get +1/+1 and have lifelink.', 5, 5); card('angel', 'Angel', 'Creature \u2014 Angel', 'Flying', 4, 4);
card('priest', 'Battle Priest', 'Creature \u2014 Human', 'Each creature you control with a +1/+1 counter on it has lifelink.', 3, 2); card('yuna', 'Yuna, Hope of Spira', 'Legendary Creature \u2014 Human', 'During your turn, Yuna and enchantment creatures you control have trample, lifelink, and ward {2}.', 3, 5); card('hive', 'Skrelv\u2019s Hive', 'Enchantment', 'Corrupted \u2014 As long as an opponent has three or more poison counters, creatures you control with toxic have lifelink.'); card('mite', 'Mite', 'Creature', 'Toxic 1', 1, 1);
card('torment', 'Everlasting Torment', 'Enchantment', 'Players can\u2019t gain life.\nDamage can\u2019t be prevented.'); card('fiend', 'Archfiend', 'Creature', 'Your opponents can\u2019t gain life.', 6, 6); card('rhox', 'Rhox Faithmender', 'Creature', 'Lifelink\nIf you would gain life, you gain twice that much life instead.', 1, 5); card('vital', 'Angel of Vitality', 'Creature \u2014 Angel', 'If you would gain life, you gain that much life plus 1 instead.', 2, 2); card('sour', 'Tainted Remedy', 'Enchantment', 'If an opponent would gain life, that player loses that much life instead.'); card('wound', 'Grievous Wound', 'Enchantment \u2014 Aura', 'Enchant player\nEnchanted player can\u2019t gain life.');
card('when', 'Ajani\u2019s Pridemate', 'Creature', 'Whenever you gain life, put a +1/+1 counter on this creature.', 2, 2); card('ping', 'Pinger', 'Creature', 'Lifelink', 1, 1); card('sinks', 'Darksteel Mutation', 'Enchantment \u2014 Aura', 'Enchant creature\nEnchanted creature is an Insect artifact creature with base power and toughness 0/1 and has indestructible, and it loses all other abilities, card types, and creature types.');
const deck = { commanders: [], main: Array(60).fill('land'), lands: ['land'] }, bot = n => ({ name: n, kind: 'deck', bot: { aggro: 0, inter: 0 }, deck });
const game = () => reduce(newGame([{ name: 'Me', kind: 'deck', deck }, bot('A'), bot('B')], { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs);
const put = (s, p, d, z = 'battlefield', o) => { const i = 'x' + s.nextId++; s.cards[i] = Object.assign({ i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false, att: null }, o); s.seats[p][z].push(i); return i; };
const go = (s, ...l) => l.reduce((x, a) => reduce(x, a, defs), s), still = s => go(s, { t: 'log' }), k = (s, i, w) => has(s.cards[i], defs[s.cards[i].d], w), onto = (s, i) => go(s, { t: 'move', ids: [i], to: 'battlefield', seat: s.cards[i].o });

test('a Class comes in at level 1, however it gets there, and a copy starts over', () => {
  let s = game(), i = put(s, 0, 'wiz', 'hand'); s = onto(s, i); assert.equal(s.cards[i].counters.level, 1); const j = put(s, 0, 'wiz', 'hand'); s = go(s, { t: 'cast', id: j, seat: 0 }, { t: 'resolve' }); assert.equal(s.cards[j].counters.level, 1);
  s = go(s, { t: 'level', id: i, seat: 0 }, { t: 'copy', ids: [i], seat: 0 }); const c = Object.values(s.cards).find(x => x.token); assert.equal(c.counters.level, 1); assert.equal(s.cards[i].counters.level, 2); s = go(s, { t: 'move', ids: [i], to: 'hand', seat: 0 }); assert(!s.cards[i].counters.level);
});
test('going up: each level once, paid for, only by its controller, and never past the top', () => {
  let s = game(), i = put(s, 0, 'wiz', 'hand'); s = onto(s, i); const l = [put(s, 0, 'land'), put(s, 0, 'land'), put(s, 0, 'land')]; assert.deepEqual(nextLevel(defs.wiz, s.cards[i]), { cost: '{2}{U}', n: 2 }); const r = dues(s, 0, i, '{2}{U}', defs); assert.equal(r.tap.length, 3); assert.equal(dues(s, 0, i, '{4}{U}', defs).short, true);
  assert.equal(go(s, { t: 'level', id: i, seat: 1 }), s); s = go(s, { t: 'level', id: i, seat: 0, tap: r.tap }); assert(l.every(x => s.cards[x].tapped)); assert.equal(nextLevel(defs.wiz, s.cards[i]).n, 3); s = go(s, { t: 'level', id: i, seat: 0 }); assert.equal(s.cards[i].counters.level, 3); assert.equal(nextLevel(defs.wiz, s.cards[i]), null); assert.equal(go(s, { t: 'level', id: i, seat: 0 }), s);
});
test('only the abilities up to its level count', () => {
  let s = game(), i = put(s, 0, 'wiz', 'hand'), b = put(s, 0, 'bear'); s = onto(s, i); assert.equal(own(defs.wiz, s.cards[i]).length, 0); assert.equal(triggers(defs.wiz, 0).length, 2); s = go(s, { t: 'draw', seat: 0 }); assert.equal((s.trig || []).length, 0); assert(!/Level 2|draw two/.test(face(defs.wiz, s.cards[i]).text)); assert(/Level 2/.test(face(defs.wiz, null).text));
  s = go(s, { t: 'level', id: i, seat: 0 }); assert.equal(s.trig.length, 1); s = Object.assign(go(s, { t: 'level', id: i, seat: 0 }), {}); assert.equal(s.trig.length, 1, 'becoming level 2 happens once'); s = go(s, { t: 'draw', seat: 0 }); assert.equal(s.trig.length, 2);
  let q = game(), t = put(q, 0, 'smith', 'hand'); b = put(q, 0, 'bear'); q = onto(q, t); assert(!k(q, b, 'lifelink')); q = go(q, { t: 'level', id: t, seat: 0 }); assert(k(q, b, 'lifelink') && !k(q, b, 'flying')); q = go(q, { t: 'level', id: t, seat: 0 }); assert(k(q, b, 'flying')); q = go(q, { t: 'nextTurn' }); assert(!k(q, b, 'flying') && k(q, b, 'lifelink'), 'only during your turn');
  q = go(q, { t: 'counter', ids: [t], name: 'level', d: -2, seat: 0 }); assert(!k(q, b, 'lifelink'), 'counters by hand work too');
});
test('opponents level their Classes with spare mana', () => {
  let s = game(); s = go(s, { t: 'nextTurn' }); s.seats[1].hand.splice(0).forEach(i => delete s.cards[i]); const i = put(s, 1, 'smith'); for (let n = 0; n < 3; n++) put(s, 1, 'land'); s = still(go(s, { t: 'phase', to: 'main1', seat: 1 })); s.trig = []; let a; for (let n = 0; n < 6; n++) { a = think(s, defs, {}); a = a && a.act || a; if (!a || a.t === 'level') break; s = go(s, a); } assert.equal(a && a.t, 'level', JSON.stringify(a)); s = go(s, a); assert.equal(s.cards[i].counters.level, 2);
});
test('lifelink from an Aura or Equipment, and gone again with it', () => {
  for (const [d, words] of [['ghost', ['lifelink']], ['link', ['lifelink']], ['collar', ['lifelink', 'deathtouch']], ['hammer', ['lifelink', 'trample']]]) {
    let s = game(), b = put(s, 0, 'bear'), x = put(s, 0, d); s = go(s, { t: 'attach', id: x, to: b, seat: 0 }); words.forEach(w => assert(k(s, b, w), d + ' ' + w)); const f = go(s, { t: 'attack', seat: 0, list: [{ id: b, to: 1 }] }); const n = { ghost: 3, hammer: 5 }[d] || 2; assert.equal(combatResult(f, defs).gain[0], n); const e = go(f, { t: 'damage', seat: 0 }); assert.deepEqual([e.seats[0].life, e.seats[1].life], [40 + n, 40 - n]);
    s = go(s, { t: 'move', ids: [x], to: 'graveyard', seat: 0 }); assert(!k(s, b, 'lifelink')); assert(!s.cards[b].got);
  }
});
test('lifelink for a team: everyone, one kind, with a counter, on your turn, corrupted, and as a counter', () => {
  let s = game(), b = put(s, 0, 'bear'), e = put(s, 1, 'bear'), w = put(s, 0, 'whip', 'hand'); s = onto(s, w); assert(k(s, b, 'lifelink') && !k(s, e, 'lifelink')); s = go(s, { t: 'move', ids: [w], to: 'exile', seat: 0 }); assert(!k(s, b, 'lifelink'));
  const a = put(s, 0, 'angel'), l = put(s, 0, 'lyra', 'hand'); s = onto(s, l); assert(k(s, a, 'lifelink') && !k(s, b, 'lifelink')); s = onto(s, put(s, 0, 'priest', 'hand')); s = go(s, { t: 'counter', ids: [b], name: '+1/+1', d: 1, seat: 0 }); assert(k(s, b, 'lifelink')); assert(!k(s, e, 'lifelink')); s = go(s, { t: 'counter', ids: [e], name: 'lifelink', d: 1, seat: 0 }); assert(k(s, e, 'lifelink'));
  let q = game(), y = put(q, 0, 'yuna', 'hand'); q = onto(q, y); assert(k(q, y, 'lifelink')); q = go(q, { t: 'nextTurn' }); assert(!k(q, y, 'lifelink'));
  const h = put(q, 0, 'hive', 'hand'), m = put(q, 0, 'mite'), o = put(q, 0, 'bear'); q = onto(q, h); assert(!k(q, m, 'lifelink')); q = go(q, { t: 'seatCounter', name: 'Poison', seat: 1, d: 3 }); assert(k(q, m, 'lifelink') && !k(q, o, 'lifelink'));
});
test('a creature that loses its abilities keeps only what it\u2019s given', () => {
  let s = game(), a = put(s, 1, 'lyra'), x = put(s, 0, 'sinks'); s = go(s, { t: 'attach', id: x, to: a, seat: 0 }); assert(!k(s, a, 'lifelink') && !k(s, a, 'flying') && k(s, a, 'indestructible'));
});
test('damage outside combat from a source with lifelink', () => {
  let s = game(), p = put(s, 0, 'ping'), e = put(s, 1, 'wall'); s = go(s, { t: 'use', id: p, seat: 0, aims: [], fx: [{ k: 'dmg', n: 3, tgt: e }] }); assert.equal(s.seats[0].life, 43); s = go(s, { t: 'use', id: p, seat: 0, aims: [], fx: [{ k: 'drain', n: 1, dmg: true, foes: true }] }); assert.equal(s.seats[0].life, 45); s = go(s, { t: 'use', id: p, seat: 0, aims: [], fx: [{ k: 'drain', n: 1, foes: true }] }); assert.equal(s.seats[0].life, 45, 'losing life is not damage');
});
test('players can\u2019t gain life: nobody, only opponents, and one player', () => {
  const hit = (s, p) => { const b = put(s, p, 'ping'), w = put(s, p, 'when'); s.turn.seat = p; let q = go(still(s), { t: 'attack', seat: p, list: [{ id: b, to: p ? 0 : 1 }] }, { t: 'damage', seat: p }); return [q.seats[p].life, (q.trig || []).filter(x => x.i === w).length]; }, gain = (s, p) => go(s, { t: 'use', id: put(s, p, 'bear'), seat: p, aims: [], fx: [{ k: 'gain', n: 3, to: p }] }).seats[p].life;
  assert.deepEqual(hit(game(), 0), [41, 1]); let s = game(); put(s, 1, 'torment'); assert.deepEqual(hit(structuredClone(s), 0), [40, 0]); assert.equal(gain(structuredClone(s), 1), 40);
  s = game(); put(s, 1, 'fiend'); assert.equal(gain(structuredClone(s), 0), 40); assert.equal(gain(structuredClone(s), 2), 40); assert.equal(gain(structuredClone(s), 1), 43); assert.deepEqual(hit(structuredClone(s), 0), [40, 0]);
  s = game(); const w = put(s, 0, 'wound', 'hand'); assert.deepEqual(auraOf(ways(defs.wound, 0)[0]).slot.kinds, ['player']); s = go(s, { t: 'cast', id: w, seat: 0, enter: { on: 2 }, aims: [{ p: 2 }] }, { t: 'resolve' }); assert.equal(s.cards[w].upon, 2); assert.equal(s.cards[w].z, 'battlefield'); assert.equal(gain(structuredClone(s), 2), 40); assert.equal(gain(structuredClone(s), 1), 43); assert(gameOk(JSON.parse(JSON.stringify(s)))); s = go(s, { t: 'move', ids: [w], to: 'hand', seat: 0 }); assert.equal(s.cards[w].upon, null);
});
test('gaining more, and losing it instead', () => {
  let s = game(); put(s, 0, 'rhox'); assert.equal(gaining(s, defs, 0, 3).n, 6); assert.equal(gaining(s, defs, 1, 3).n, 3); put(s, 0, 'vital'); assert.equal(gaining(s, defs, 0, 3).n, 8); put(s, 1, 'sour'); assert.equal(gaining(s, defs, 0, 3).n, -8); assert.equal(gaining(s, defs, 1, 3).n, 3); put(s, 2, 'torment'); assert.equal(gaining(s, defs, 0, 3).n, 0);
  const t = parse('your opponents can\'t gain life this turn.', null, { ability: true }); assert.deepEqual(t.fx, [{ k: 'dry', all: false }]); s = game(); const b = put(s, 0, 'bear'); s = go(s, { t: 'use', id: b, seat: 0, aims: [], fx: t.fx }); assert.equal(gaining(s, defs, 1, 3).n, 0); assert.equal(gaining(s, defs, 0, 3).n, 3); assert.equal(gaining(go(s, { t: 'nextTurn' }), defs, 1, 3).n, 3);
});
