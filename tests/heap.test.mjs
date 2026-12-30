import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js'; import { heaps } from '../js/heap.js';
const D = { sol: { id: 'sol', name: 'Soldier', type: 'Token Creature \u2014 Soldier', text: '', cost: '', p: '1', q: '1', cmc: 0 }, tre: { id: 'tre', name: 'Treasure', type: 'Token Artifact \u2014 Treasure', text: '', cost: '', cmc: 0 }, cap: { id: 'cap', name: 'Cap', type: 'Artifact \u2014 Equipment', text: '', cost: '', cmc: 1 }, forest: { id: 'forest', name: 'Forest', type: 'Basic Land \u2014 Forest', text: '', cost: '', cmc: 0 } };
const deck = { commanders: [], main: Array(40).fill('forest'), side: [], cards: D };
const go = (s, ...l) => l.reduce((x, a) => reduce(x, Object.assign({ seat: 0 }, a), D), s);
const start = n => go(newGame([{ name: 'A', kind: 'deck', deck }, { name: 'B', kind: 'deck', deck }], { format: 'free', life: 20, seed: 3 }), { t: 'keep', ids: [] }, { t: 'keep', ids: [], seat: 1 }, { t: 'token', def: 'sol', n });
const sizes = (s, note) => heaps(s, D, s.seats[0].battlefield, note).map(l => l.length);
test('the same creature tokens share a place, and anything that changes one sets it apart', () => {
  let s = start(6); const l = s.seats[0].battlefield.slice(); assert.deepEqual(sizes(s), [6]);
  s = go(s, { t: 'tap', ids: [l[0]] }); assert.deepEqual(sizes(s), [1, 5]); s = go(s, { t: 'tap', ids: [l[1]] }); assert.deepEqual(sizes(s), [2, 4], 'tapped ones stack too');
  s = go(s, { t: 'counter', ids: [l[2]], name: '+1/+1', d: 1 }); assert.deepEqual(sizes(s), [2, 1, 3]); s = go(s, { t: 'counter', ids: [l[2]], name: '+1/+1', d: -1 }); assert.deepEqual(sizes(s), [2, 4], 'and back again');
  s = go(s, { t: 'hurt', ids: [l[3]], n: 1 }); assert.ok(sizes(s).length > 2 || !s.cards[l[3]], 'damage');
});
test('tokens that came this turn stay apart from those that can attack, and only creature tokens stack', () => {
  let s = start(3); s = go(s, { t: 'nextTurn' }, { t: 'nextTurn', seat: 1 }, { t: 'token', def: 'sol', n: 2 }, { t: 'token', def: 'tre', n: 2 }); assert.deepEqual(sizes(s), [3, 2, 1, 1]);
});
test('a token with something attached, and one the table keeps apart, stand alone', () => {
  let s = start(4); s = go(s, { t: 'token', def: 'cap', n: 1 }); const b = s.seats[0].battlefield; s = go(s, { t: 'attach', id: b[4], to: b[0] }); assert.deepEqual(sizes(s).slice(0, 2), [1, 3]);
  s = start(4); const c = s.seats[0].battlefield; assert.deepEqual(sizes(s, i => (i === c[1] ? null : '')), [3, 1]); assert.deepEqual(sizes(s, i => (c.indexOf(i) < 2 ? 'a' : 'b')), [2, 2]);
});
test('the token its player put somewhere stands for the stack', () => { let s = start(3); const b = s.seats[0].battlefield; s = go(s, { t: 'order', ids: [b[2]], row: 0, at: { [b[2]]: .2 } }); assert.equal(heaps(s, D, s.seats[0].battlefield)[0][0], b[2]); });
