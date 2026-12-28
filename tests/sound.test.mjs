import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame, reduce, isHuman } from '../js/engine.js';
import { cues, SOUNDS } from '../js/sound.js';

const defs = { land: { id: 'land', name: 'Island', type: 'Basic Land', text: '' }, bear: { id: 'bear', name: 'Bear', type: 'Creature', text: '', p: '2', q: '2' }, bolt: { id: 'bolt', name: 'Bolt', type: 'Instant', text: '' } };
const deck = { commanders: ['bear'], main: Array(40).fill('land'), lands: ['land'] }, game = () => reduce(newGame([{ name: 'Me', kind: 'deck', deck }, { name: 'A', kind: 'deck', bot: { aggro: 1, inter: 1 }, deck }], { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs);
const put = (s, p, z, d) => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false }; (z === 'stack' ? s.stack : s.seats[p][z]).push(i); return i; };
const hear = (s, ...acts) => { const t = acts.reduce((x, a) => reduce(x, a, defs), s), l = cues(s, t, acts, isHuman, c => c.d === 'land'); l.forEach(x => assert(SOUNDS[x[0]], 'no sound called ' + x[0])); return [l.map(x => x[0]), t, l]; };

test('sound: every move has the right sounds', () => {
  let s = game(); const h = put(s, 0, 'hand', 'land'), c = put(s, 0, 'battlefield', 'bear'), foe = put(s, 1, 'battlefield', 'bear'), cmd = s.seats[0].command[0], b = put(s, 0, 'hand', 'bolt');
  assert.deepEqual(hear(s, { t: 'draw', seat: 0, n: 2 })[0], ['draw', 'draw']); assert.deepEqual(hear(s, { t: 'move', ids: [h], to: 'battlefield', seat: 0 })[0], ['land']); assert.deepEqual(hear(s, { t: 'shuffle', seat: 0 })[0], ['shuffle']);
  assert.deepEqual(hear(s, { t: 'cast', id: cmd, seat: 0 }, { t: 'resolve', id: cmd, seat: 0 })[0], ['chief']); const [n, t] = hear(s, { t: 'cast', id: b, seat: 0, fx: [{ k: 'kill', tgt: foe }] }); assert.deepEqual(n, ['cast']); assert.deepEqual(hear(t, { t: 'resolve', seat: 0 })[0], ['resolve', 'dies']); assert.deepEqual(hear(t, { t: 'move', ids: [b], to: 'graveyard', seat: 0 })[0].includes('fizzle'), true);
  assert.deepEqual(hear(s, { t: 'tap', ids: [c], seat: 0 })[0], ['tap']); assert.deepEqual(hear(s, { t: 'counter', ids: [c], name: '+1/+1', d: 1, seat: 0 })[0], ['count']); assert.deepEqual(hear(s, { t: 'token', def: 'bear', seat: 0 })[0], ['token']); assert.deepEqual(hear(s, { t: 'must', goad: true, ids: [foe], seat: 0 })[0], ['goad']);
  const [a, u] = hear(s, { t: 'attack', seat: 0, list: [{ id: c, to: 1 }] }); assert.deepEqual(a, ['attack']); assert.deepEqual(hear(u, { t: 'damage', seat: 0 })[0], ['hit']); assert.deepEqual(hear(reduce(u, { t: 'block', id: foe, on: c, seat: 1 }, defs), { t: 'damage', seat: 0 })[0], ['dies']);
  assert.deepEqual(hear(s, { t: 'life', seat: 0, d: 3 })[0], ['life']); assert.deepEqual(hear(s, { t: 'life', seat: 0, d: -3 })[0], ['loss']); assert.deepEqual(hear(s, { t: 'phase', to: 'main2', seat: 0 })[0], []);
});
test('sound: your turn rings, theirs is quieter', () => {
  const s = game(), [a, t] = hear(s, { t: 'nextTurn' }); assert(a.includes('pass') && !a.includes('turn')); assert(hear(t, { t: 'nextTurn' })[0].includes('turn')); assert(hear(s, { t: 'draw', seat: 1 })[2][0][2] < hear(s, { t: 'draw', seat: 0 })[2][0][2]);
});
test('sound: every sound the table asks for exists', () => { const src = readFileSync(new URL('../js/table.js', import.meta.url), 'utf8'), l = [...src.matchAll(/\bsound\(([^;]*?)\)/g)].flatMap(m => [...m[1].matchAll(/'([a-z]+)'/g)].map(x => x[1])); assert(l.length > 8); l.forEach(n => assert(SOUNDS[n], n)); });
