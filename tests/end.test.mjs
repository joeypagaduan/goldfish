import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js'; import { botSeat } from '../js/bot.js'; import { newRoom, openRoom } from '../js/room.js'; import { gameOk } from '../js/guard.js';
const defs = { land: { id: 'land', name: 'Island', type: 'Basic Land', text: '' }, bear: { id: 'bear', name: 'Bear', type: 'Creature', text: '', p: '2', q: '2' } }, deck = { name: 'D', commanders: [], main: Array(30).fill('land').concat(Array(10).fill('bear')), cards: defs };
const act = (s, ...l) => l.reduce((x, a) => reduce(x, a, defs), s), out = (s, i) => { const c = s.cards[i]; return c && c.z; };
const game = (n, bots) => { let s = newGame(Array.from({ length: n }, (x, k) => (bots && k ? botSeat(Object.assign({}, deck, { name: 'P' + k }), 1, 1, false) : { name: 'P' + k, kind: 'deck', deck })), { life: 20, seed: 7, first: 0, format: 'sixty' }); for (let k = 0; k < n; k++) if (!s.started) s = act(s, { t: 'keep', seat: k, ids: [] }); return s; };
const field = (s, p) => { const i = s.seats[p].library[0]; return [act(s, { t: 'move', ids: [i], to: 'battlefield', seat: p }), i]; };
test('the last one standing wins, and every board stays as it was', () => {
  for (const bots of [false, true]) { let s = game(2, bots), i; [s, i] = field(s, 1); s = act(s, { t: 'life', seat: 1, d: -20 }); assert.deepEqual(s.end, { w: 0 }); assert.ok(s.seats[1].lost); assert.equal(out(s, i), 'battlefield'); assert.ok(gameOk(s)); }
});
test('with others still in, a computer player who dies leaves, and the game goes on', () => {
  let s = game(3, true), i; [s, i] = field(s, 1); s = act(s, { t: 'life', seat: 1, d: -20 }); assert.ok(!s.end); assert.ok(s.seats[1].lost); assert.notEqual(out(s, i), 'battlefield'); s = act(s, { t: 'life', seat: 2, d: -20 }); assert.equal(s.end.w, 0);
});
test('everyone can go at once', () => { let s = game(2, false); s.seats[0].life = 0; s = act(s, { t: 'life', seat: 1, d: -20 }); assert.deepEqual(s.end, { w: null }); assert.ok(gameOk(s)); });
test('keep playing: whoever plays themselves is back in', () => { let s = act(game(2, false), { t: 'life', seat: 1, d: -20 }); s = act(s, { t: 'playon', seat: 0 }); assert.ok(!s.end); assert.ok(!s.seats[1].lost); s = act(s, { t: 'life', seat: 0, d: -1 }); assert.ok(!s.end); });
test('a token that is exiled is remembered for a moment', () => { let s = act(game(2, false), { t: 'token', def: 'bear', seat: 0 }); const c = Object.values(s.cards).find(x => x.token); s = act(s, { t: 'move', ids: [c.i], to: 'exile', seat: 0 }); assert.ok(!s.cards[c.i]); assert.deepEqual(s.turn.ash, [c.i]); assert.ok(gameOk(s)); });
test('a live game ends for everyone, and the host starts the next one', () => {
  const box = {}, R = newRoom('test', 'Ana'), all = ['host', 't1'], room = openRoom(R, (t, m) => { (box[t] = box[t] || {})[m.k] = JSON.parse(JSON.stringify(m)); }, () => {}, n => 0, (f, ms) => { if (ms < 1000) { f(); return () => {}; } const t = setTimeout(f, ms); return () => clearTimeout(t); });
  all.forEach((t, k) => { room.join(t, 'AB'[k]); room.handle(t, { k: 'deck', deck: Object.assign({ id: 'd' + k }, deck) }); }); room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true }); all.forEach((t, k) => room.handle(t, { k: 'act', acts: [{ t: 'keep', seat: k, ids: [] }] })); assert.ok(R.g.started);
  room.handle('t1', { k: 'again' }); assert.ok(!(R.more || []).length, 'not before it ends'); room.handle('t1', { k: 'act', acts: [{ t: 'life', seat: 1, d: -R.g.seats[1].life }] }); assert.equal(box.t1.state.state.end.w, 0); const was = R.g;
  room.handle('t1', { k: 'act', acts: [{ t: 'life', seat: 1, d: 5 }] }); assert.equal(R.g.seats[1].life, 0); room.handle('t1', { k: 'again' }); assert.deepEqual(box.host.state.live.more, [1]); assert.equal(R.g.end.w, 0, 'a guest asks, and only the host starts');
  room.handle('host', { k: 'again' }); assert.ok(R.g && R.g !== was && !R.g.end); assert.equal(R.g.seats.length, 2); assert.deepEqual(box.host.state.live.more, []);
});
