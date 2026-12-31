// Lasting bonuses: what Equipment, Auras and other permanents add to power and toughness, worked out again after every move.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce, stats, ptOf } from '../js/engine.js';
import { swelled } from '../js/rules.js';
import { gameOk } from '../js/guard.js';

const defs = {}; let nth = 0;
const card = (name, type, text = '', p = null, q = null, cost = '{2}') => { const id = 'k' + nth++; defs[id] = { id, name, cost, type, text, p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: 2 }; return id; };
const C = 'Creature \u2014 ', land = card('Wastes', 'Basic Land'), bear = card('Bear', C + 'Bear', '', 2, 2, '{G}'), elf = card('Elf', C + 'Elf Warrior', '', 1, 1, '{G}'), rock = card('Rock', 'Artifact'), deck = { commanders: [], main: Array(60).fill(land), lands: [land] };
const base = () => reduce(reduce(newGame([{ name: 'Me', kind: 'deck', deck }, { name: 'Ann', kind: 'deck', deck }], { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs), { t: 'keep', seat: 1 }, defs);
const put = (s, p, d, z = 'battlefield') => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false, down: false, att: null }; s.seats[p][z].push(i); return i; };
const go = (s, ...as) => as.reduce((x, a) => { const n = reduce(x, Object.assign({ seat: 0 }, a), defs); assert.notEqual(n, x, JSON.stringify(a)); assert.ok(gameOk(n)); return n; }, s), nudge = s => go(s, { t: 'life', d: 1 });
const size = (s, i) => { const x = stats(s.cards[i], defs[s.cards[i].d]); return x.p + '/' + x.q; };
/** The size of a 2/2 Bear beside a permanent with this text. */
const beside = (text, o = {}) => { const s = base(), b = put(s, o.foe ? 1 : 0, o.d || bear), x = put(s, 0, card(o.name || 'Source', o.type || 'Enchantment', text, o.p, o.q)); (o.with || []).forEach(([p, d, z]) => put(s, p, d, z)); Object.assign(s.cards[x].counters, o.on); return size(nudge(s), o.self ? x : b); };
const EQ = 'Artifact \u2014 Equipment', AU = 'Enchantment \u2014 Aura';

test('attaching by hand gives the bonus; moving or detaching takes it along', () => {
  for (const [type, text] of [[EQ, 'Equipped creature gets +2/+1 and has trample.\nEquip {2}'], [AU, 'Enchant creature\nEnchanted creature gets +2/+1.']]) {
    let s = base(); const a = put(s, 0, bear), b = put(s, 0, bear), x = put(s, 0, card('Gear', type, text));
    s = go(s, { t: 'attach', id: x, to: a }); assert.deepEqual([size(s, a), size(s, b)], ['4/3', '2/2']); assert.equal(ptOf(s.cards[a], defs[bear]).changed, true); assert.deepEqual(swelled(s, defs, s.cards[a]), [{ name: 'Gear', p: 2, q: 1 }]);
    s = go(s, { t: 'attach', id: x, to: b }); assert.deepEqual([size(s, a), size(s, b)], ['2/2', '4/3']);
    s = go(s, { t: 'detach', ids: [x] }); assert.deepEqual([size(s, a), size(s, b)], ['2/2', '2/2']); assert.equal(s.cards[b].plus, null);
    s = go(s, { t: 'attach', id: x, to: a }, { t: 'move', ids: [x], to: 'graveyard' }); assert.equal(size(s, a), '2/2');
  }
});
test('equipping through the app counts once, also in a game saved by an older version', () => {
  let s = base(); const a = put(s, 0, bear), x = put(s, 0, card('Blade', EQ, 'Equipped creature gets +3/+0.\nEquip {1}')); s = go(s, { t: 'equip', id: x, to: a, p: 3, q: 0, key: 'e' }); assert.equal(size(s, a), '5/2'); assert.deepEqual(s.cards[a].mod, [0, 0]);
  const old = structuredClone(s); old.cards[a].mod = [3, 0]; old.cards[a].plus = undefined; old.cards[x].boost = { to: a, p: 3, q: 0 }; s = nudge(old); assert.equal(size(s, a), '5/2'); assert.equal(size(go(s, { t: 'detach', ids: [x] }), a), '2/2');
});
test('changes made by hand, counters and turn effects add up with it, and stay when it goes', () => {
  let s = base(); const a = put(s, 0, bear), x = put(s, 0, card('Anthem', 'Enchantment', 'Creatures you control get +1/+1.')); s = go(s, { t: 'mod', ids: [a], p: 2, q: 0 }, { t: 'counter', ids: [a], name: '+1/+1', d: 1 }); assert.equal(size(s, a), '6/4');
  assert.equal(size(go(s, { t: 'clearMod', ids: [a] }), a), '4/4'); assert.equal(size(go(s, { t: 'move', ids: [x], to: 'exile' }), a), '5/3');
});
test('who it reaches', () => {
  const T = [['Creatures you control get +1/+1.', '3/3'], ['Other creatures you control get +1/+0.', '3/2'], ['Bears you control get +1/+1.', '3/3'], ['Other Elves you control get +1/+1.', '2/2'], ['All creatures get -1/-1.', '1/1'], ['Green creatures get +1/+1.', '3/3'], ['White creatures get +1/+1.', '2/2'], ['Nontoken creatures you control get +1/+1.', '3/3'], ['Creature tokens you control get +1/+1.', '2/2'], ['Untapped creatures you control get +0/+2.', '2/4'], ['Attacking creatures you control get +1/+0.', '2/2'], ['Creatures your opponents control get -1/-1.', '2/2'], ['Other Rabbits, Bears, and Mice you control get +1/+1.', '3/3']];
  T.forEach(([t, want]) => assert.equal(beside(t), want, t)); assert.equal(beside('Creatures you control get +1/+1.', { foe: true }), '2/2'); assert.equal(beside('Creatures your opponents control get -1/-1.', { foe: true }), '1/1');
  assert.equal(beside('Other Elf and Warrior creatures you control get +1/+1.', { d: elf }), '2/2', 'both kinds, one bonus'); assert.equal(beside('Rats you control get +1/+1.', { d: card('Buccaneer', C + 'Pirate', '', 2, 2) }), '2/2', 'a Pirate is no Rat'); assert.equal(beside('Allies you control get +1/+1.', { d: card('Friend', C + 'Ally', '', 2, 2) }), '3/3');
  assert.equal(beside('Other Elves you control get +1/+1.', { self: true, type: C + 'Elf', p: 2, q: 2 }), '2/2', 'not itself');
});
test('for each, and where X is', () => {
  const two = [[0, rock], [0, rock], [1, rock]], self = { self: true, type: C + 'Golem', p: 1, q: 1 };
  assert.equal(beside('This creature gets +1/+1 for each artifact you control.', { ...self, with: two }), '3/3'); assert.equal(beside('This creature gets +1/+0 for each creature your opponents control.', { ...self, with: [[1, bear]] }), '2/1'); assert.equal(beside('This creature gets +1/+1 for each creature card in your graveyard.', { ...self, with: [[0, bear, 'graveyard'], [0, rock, 'graveyard']] }), '2/2');
  assert.equal(beside('This creature gets +1/+1 for each oil counter on it.', { ...self, on: { oil: 3 } }), '4/4'); assert.equal(beside('Creatures you control get +1/+1 for each unity counter on Source.', { on: { unity: 2 } }), '4/4');
  assert.equal(beside('Creatures you control get +X/+1, where X is the number of artifacts you control.', { with: two }), '4/3'); assert.equal(beside('This creature gets +1/+1 for each land you control and each land card in your graveyard.', { ...self, with: [[0, land], [0, land, 'graveyard']] }), '3/3');
  let s = base(); const a = put(s, 0, bear), x = put(s, 0, card('Plating', EQ, 'Equipped creature gets +1/+0 for each artifact you control.\nEquip {1}')); s = go(s, { t: 'attach', id: x, to: a }); assert.equal(size(s, a), '3/2'); const r = put(s = structuredClone(s), 0, rock); s = nudge(s); assert.equal(size(s, a), '4/2'); assert.equal(size(go(s, { t: 'move', ids: [r], to: 'graveyard' }), a), '3/2');
});
test('conditions it can check', () => {
  const three = [[0, rock], [0, rock], [0, rock]]; for (const t of ['Metalcraft \u2014 Creatures you control get +3/+0 as long as you control three or more artifacts.', 'As long as you control three or more artifacts, creatures you control get +3/+0.']) { assert.equal(beside(t), '2/2'); assert.equal(beside(t, { with: three }), '5/2'); }
  const q = 'As long as this enchantment has seven or more quest counters on it, creatures you control get +5/+5.'; assert.equal(beside(q, { on: { quest: 6 } }), '2/2'); assert.equal(beside(q, { on: { quest: 7 } }), '7/7');
  let s = base(); const a = put(s, 0, bear); put(s, 0, card('Dawn', 'Enchantment', 'During your turn, creatures you control get +2/+0.')); s = nudge(s); assert.equal(size(s, a), '4/2'); assert.equal(size(go(s, { t: 'nextTurn' }), a), '2/2');
});
test('anything else is left alone', () => {
  for (const t of ['Creatures you control get +2/+2 as long as you have the city\u2019s blessing.', 'As long as the moon is full, creatures you control get +2/+2.', 'Creatures you control get +1/+1 for each time you\u2019ve cast your commander from the command zone this game.', '{2}: Creatures you control get +1/+1 until end of turn.', 'Whenever you gain life, creatures you control get +1/+1 until end of turn.', '\u22122: You get an emblem with "Creatures you control get +1/+0."', 'Creatures you control with power 2 or less get +1/+1.', 'Creatures you control have "This creature gets +1/+1."']) assert.equal(beside(t), '2/2', t);
  let s = base(); const a = put(s, 0, bear), x = put(s, 0, card('Axe', EQ, 'Equipped creature gets +2/+0 and has "Whenever this creature attacks, it gains trample until end of turn."\nEquip {1}')); assert.equal(size(go(s, { t: 'attach', id: x, to: a }), a), '4/2', 'a quoted ability doesn\u2019t hide the bonus');
});
test('losing abilities stops the source, not the bonus; phasing pauses it', () => {
  let s = base(); const a = put(s, 0, bear), l = put(s, 0, card('Lord', C + 'Bear', 'Other Bears you control get +1/+1.', 2, 2)), h = put(s, 0, card('Hush', AU, 'Enchant creature\nEnchanted creature loses all abilities.')); s = go(s, { t: 'attach', id: h, to: a }); assert.equal(size(s, a), '3/3'); s = go(s, { t: 'attach', id: h, to: l }); assert.equal(size(s, a), '2/2');
  s = go(s, { t: 'detach', ids: [h] }); assert.equal(size(s, a), '3/3'); assert.equal(size(go(s, { t: 'phaseout', ids: [l] }), a), '2/2');
});
