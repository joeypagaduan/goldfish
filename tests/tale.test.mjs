import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js';
import { tales, tell, during } from '../js/tale.js';
import { newRoom, openRoom } from '../js/room.js';
import { messageOk } from '../js/guard.js';
const defs = {}; for (let k = 0; k < 40; k++) defs['c' + k] = { id: 'c' + k, name: 'Card ' + k, type: 'Creature', text: '', cost: '', cmc: 1, p: '1', q: '1' };
const deck = { commanders: [], main: Object.keys(defs) }, start = () => { let s = newGame([{ name: 'Ana', kind: 'deck', deck }, { name: 'Bob', kind: 'deck', deck }], { life: 20, seed: 5 }); [0, 1].forEach(p => { s = reduce(s, { t: 'keep', seat: p, ids: [] }, defs); }); return s; };
const go = (s, a) => { const n = reduce(s, a, defs); return [tales(s, n, a), n]; }, top = (s, n) => s.seats[0].library.slice(0, n), flat = t => t.parts.map(x => x.n + ' ' + x.to).join(', ');
test('scry, surveil and other looks say how many went where, and name nothing hidden', () => {
  const s = start(), [a, b, c, d, e] = top(s, 5);
  let [t] = go(s, { t: 'arrange', seat: 0, n: 5, top: [b], bottom: [a, c, d], hand: [e] }); assert.equal(t.length, 1); assert.equal(t[0].what, 'look'); assert.equal(flat(t[0]), '1 top, 3 bottom, 1 hand'); assert.ok(!/"d"/.test(JSON.stringify(t))); assert.deepEqual(tell(t[0]), ['looked at the top 5', '1 on top, 3 on the bottom, 1 to hand']);
  let n; [t, n] = go(s, { t: 'arrange', as: 'scry', seat: 0, n: 2, bottom: [a, b] }); assert.equal(t[0].what, 'scry'); assert.equal(flat(t[0]), '2 bottom'); assert.match(n.log.at(-1).text, /^Scried 2: 2 bottom/);
  [t] = go(s, { t: 'arrange', as: 'surveil', seat: 0, n: 2, top: [a], graveyard: [b, b, 'nope'] }); assert.equal(flat(t[0]), '1 top, 1 graveyard'); assert.deepEqual(t[0].parts[1].d, [s.cards[b].d]);
});
test('searching: hidden unless it has to be shown', () => {
  const q = { k: 1, by: 'Tutor', n: 2, words: 'a card', want: null, to: 'hand', show: false }, s = start(), ids = top(s, 2), f = to => { const x = structuredClone(s); x.seats[0].find = [Object.assign({}, q, to)]; return go(x, { t: 'found', seat: 0, k: 1, ids })[0]; };
  let t = f({}); assert.equal(t.length, 1); assert.equal(flat(t[0]), '2 hand'); assert.equal(t[0].by, 'Tutor'); assert.ok(t[0].shuffled && !t[0].parts[0].d); assert.equal(f({ show: true })[0].parts[0].d.length, 2); t = f({ to: 'top' }); assert.equal(flat(t[0]), '2 top'); assert.ok(!t[0].parts[0].d); assert.equal(flat(f({ to: 'split' })[0]), '1 hand, 1 battlefield');
  const x = structuredClone(s); x.seats[0].find = [q]; assert.match(tell(go(x, { t: 'found', seat: 0, k: 1, ids: [] })[0][0])[1], /found nothing, then shuffled/);
});
test('shuffles, mills, draws, discards, and cards moved by hand', () => {
  const s = start(), [a, b] = top(s, 2), h = s.seats[0].hand; const one = (x, a_) => { const t = go(x, a_)[0]; assert.equal(t.length, 1, JSON.stringify(t)); return t[0]; };
  assert.equal(one(s, { t: 'shuffle', seat: 0 }).what, 'shuffle'); assert.equal(one(s, { t: 'mill', n: 3, seat: 0 }).parts[0].d.length, 3); assert.equal(one(s, { t: 'mill', n: 3, to: 'exile', seat: 0 }).what, 'exile');
  assert.equal(tell(one(s, { t: 'draw', n: 3, seat: 0 }))[0], 'drew 3 cards'); assert.equal(go(s, { t: 'draw', n: 1, seat: 0 })[0].length, 0); assert.equal(one(s, { t: 'discard', ids: [h[0]], seat: 0 }).parts[0].d.length, 1);
  let t = one(s, { t: 'move', ids: [b], to: 'hand', seat: 0 }); assert.equal(t.what, 'take'); assert.ok(!t.parts[0].d); t = one(s, { t: 'move', ids: [h[0]], to: 'library', pos: 'bottom', seat: 0 }); assert.equal(flat(t), '1 bottom'); assert.equal(flat(one(s, { t: 'move', ids: [h[0]], to: 'library', seat: 0 })), '1 top'); assert.equal(flat(one(s, { t: 'move', ids: [a], to: 'library', pos: 'bottom', seat: 0 })), '1 bottom');
  t = one(s, { t: 'move', ids: [a], to: 'battlefield', down: true, seat: 0 }); assert.ok(!t.parts[0].d, 'face down stays unnamed'); ['tap', 'sortHand', 'life'].forEach(k => assert.equal(go(s, { t: k, ids: [], d: 1, seat: 0 })[0].length, 0));
});
test('a live table hears that someone is looking, then what became of the cards, and never which cards', () => {
  const box = {}, R = newRoom('x', 'Ana'), room = openRoom(R, (t, m) => { const x = JSON.parse(JSON.stringify(m)); assert.ok(!/^(state|doing)$/.test(x.k) || messageOk(x), x.k); (box[t] = box[t] || {})[x.k] = x; }, () => {}, n => 3 % n), mine = k => { const cards = {}; Object.values(defs).forEach(d => { cards[k + d.id] = Object.assign({}, d, { id: k + d.id, name: k + d.name }); }); return { id: k, name: k, commanders: [], main: Object.keys(cards), tokens: [], cards }; };
  ['host', 't1'].forEach((t, k) => { room.join(t, ['Ana', 'Bob'][k]); room.handle(t, { k: 'deck', deck: mine('ab'[k]) }); }); room.watch('f1', 'Fay'); room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true }); ['host', 't1'].forEach((t, k) => room.handle(t, { k: 'act', acts: [{ t: 'keep', seat: k, ids: [] }] }));
  room.handle('t1', { k: 'look', what: 'scry', n: 3 }); for (const t of ['host', 'f1']) assert.deepEqual(box[t].doing.list, [{ p: 1, what: 'scry', n: 3 }]); assert.equal(during(box.host.doing.list[0]), 'is scrying 3');
  room.handle('t1', { k: 'look', what: '<b>' }); room.handle('t1', { k: 'look', what: 'look', n: 1e9 }); assert.ok(box.host.doing.list[0].n < 41); room.handle('f1', { k: 'look', what: 'search' }); assert.equal(box.host.doing.list.length, 1); room.handle('t1', { k: 'look', what: '' }); assert.deepEqual(box.host.doing.list, []);
  const l = R.g.seats[1].library.slice(0, 3); room.handle('t1', { k: 'act', acts: [{ t: 'arrange', as: 'scry', n: 3, seat: 1, top: [l[1]], bottom: [l[0], l[2]] }] }); const m = box.host.state; assert.deepEqual(m.tales, [{ p: 1, what: 'scry', n: 3, parts: [{ to: 'top', n: 1 }, { to: 'bottom', n: 2 }] }]); l.forEach(i => { assert.ok(!JSON.stringify(m).includes('"' + i + '"')); }); assert.ok(!Object.keys(m.defs).some(i => i[0] === 'b'));
  room.handle('t1', { k: 'act', acts: [{ t: 'move', ids: [l[1]], to: 'hand', seat: 1 }] }); assert.deepEqual(box.host.state.acts[0].ids, []); assert.equal(box.host.state.tales[0].what, 'take');
  room.handle('t1', { k: 'act', acts: [{ t: 'mill', n: 2, seat: 1 }] }); assert.equal(box.f1.state.tales[0].parts[0].d.length, 2); room.handle('t1', { k: 'look', what: 'search' }); room.left('t1'); assert.deepEqual(box.host.doing.list, []);
  const bad = structuredClone(box.host.state); bad.tales = [{ p: 9, what: 'mill', n: 1, parts: [] }]; assert.ok(!messageOk(bad)); bad.tales = [{ p: 1, what: 'mill', n: 1, parts: [{ to: 'hand', n: 1e9 }] }]; assert.ok(!messageOk(bad));
});
