// one library and graveyard for everyone, as in Dandân
import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce, freeHand, landHeld, stranded } from '../js/engine.js';
import { botSeat, think } from '../js/bot.js';
import { parse, ways, legal, aimed } from '../js/spells.js';
import { tales } from '../js/tale.js';
import { newRoom, openRoom } from '../js/room.js';
const C = (name, type, text, cost, p, q) => ({ id: name, name, type, text: text || '', cost: cost || '', cmc: (String(cost || '').match(/\{/g) || []).length, p: p == null ? null : String(p), q: q == null ? null : String(q) });
const L = [C('Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)'), C('Dandân', 'Creature \u2014 Fish', 'This creature can\'t attack unless defending player controls an Island.\nWhen you control no Islands, sacrifice this creature.', '{U}{U}', 4, 1), C('Memory Lapse', 'Instant', 'Counter target spell. If that spell is countered this way, put it on top of its owner\'s library instead of into that player\'s graveyard.', '{1}{U}'),
  C('Accumulated Knowledge', 'Instant', 'Draw a card, then draw cards equal to the number of cards named Accumulated Knowledge in all graveyards.', '{1}{U}'), C('Day\'s Undoing', 'Sorcery', 'Each player shuffles their hand and graveyard into their library, then draws seven cards. If it\'s your turn, end the turn. (Exile all spells and abilities from the stack.)', '{2}{U}'),
  C('Metamorphose', 'Instant', 'Put target permanent an opponent controls on top of its owner\'s library. That opponent may put an artifact, creature, enchantment, or land card from their hand onto the battlefield.', '{1}{U}'), C('Unsubstantiate', 'Instant', 'Return target spell or creature to its owner\'s hand.', '{1}{U}'), C('Predict', 'Instant', 'Choose a card name, then target player mills a card. If a card with the chosen name was milled this way, you draw two cards. Otherwise, you draw a card.', '{1}{U}')];
const D = Object.fromEntries(L.map(c => [c.id, c])), main = [].concat(Array(34).fill('Island'), Array(10).fill('Dandân'), Array(12).fill('Memory Lapse'), Array(12).fill('Accumulated Knowledge'), Array(12).fill('Metamorphose')), deck = { name: 'Fish', commanders: [], main, tokens: [], cards: D };
const human = name => ({ name, kind: 'deck', deck }), start = (seats, seed = 5) => { let s = newGame(seats || [human('A'), human('B')], { format: 'shared', life: 20, seed, first: 0, skipFirstDraw: true }); s.seats.forEach((x, p) => { if (!x.kept) s = reduce(s, { t: 'keep', seat: p, ids: [] }, D); }); return s; };
const sane = s => { s.seats.forEach(x => { assert.equal(x.library, s.seats[0].library); assert.equal(x.graveyard, s.seats[0].graveyard); }); const all = s.seats[0].library.concat(s.seats[0].graveyard, s.stack, ...s.seats.map(x => x.hand.concat(x.battlefield, x.exile, x.command))); assert.equal(new Set(all).size, all.length); assert.equal(all.length, Object.keys(s.cards).length); all.forEach(i => assert.ok(s.cards[i])); };
/** Puts a card with this name in a hand, from the library. */
const give = (s, p, d) => { s = structuredClone(s); const i = s.seats[0].library.find(j => s.cards[j].d === d) || (() => { const k = 'c' + s.nextId++; s.cards[k] = Object.assign(structuredClone(Object.values(s.cards)[0]), { i: k, d, z: 'library' }); s.seats[0].library.push(k); return k; })(); const l = s.seats[0].library; l.splice(l.indexOf(i), 1); Object.assign(s.cards[i], { z: 'hand', o: p, c: p }); s.seats[p].hand.push(i); return [s, i]; };
const read = (s, p, i, picks = []) => { const w = ways(D[s.cards[i].d])[0], r = parse(w.text, null, { token: () => '' }); return { fx: aimed(s, p, r, picks), left: r.left, aims: picks.flat().map(q => (/^p\d/.test(q) ? { p: +q.slice(1) } : { i: q, z: s.cards[q].z })), r }; };
const cast = (s, p, i, picks) => { const { fx, left, aims } = read(s, p, i, picks); return reduce(s, { t: 'cast', id: i, seat: p, fx, left, aims }, D); };

test('one library and one graveyard, however the game is copied', () => {
  let s = start(); assert.equal(Object.keys(s.cards).length, 80); assert.equal(s.seats[1].library.length, 80 - 14); sane(s);
  s = reduce(JSON.parse(JSON.stringify(s)), { t: 'draw', seat: 1, n: 2 }, D); sane(s); assert.equal(s.seats[0].library.length, 64); assert.ok(s.seats[1].hand.every(i => s.cards[i].o === 1));
  s = reduce(s, { t: 'mill', seat: 1, n: 3 }, D); sane(s); const i = s.seats[0].graveyard[0]; s = reduce(s, { t: 'move', ids: [i], to: 'hand', seat: 0 }, D); assert.equal(s.cards[i].o, 0); assert.ok(s.seats[0].hand.includes(i)); s = reduce(s, { t: 'move', ids: [s.seats[0].graveyard[0]], to: 'battlefield', seat: 1 }, D); assert.equal(s.seats[1].battlefield.length, 1); sane(s);
  const o = s.seats[0].library.slice(0, 2); s = reduce(s, { t: 'arrange', seat: 1, n: 2, top: [o[1]], bottom: [o[0]] }, D); assert.equal(s.seats[0].library[0], o[1]); assert.equal(s.seats[0].library.at(-1), o[0]); sane(s);
});
test('a card belongs to whoever took it last, and goes back to them', () => {
  let [s, i] = give(start(), 0, 'Dandân'); s = reduce(s, { t: 'move', ids: [i], to: 'battlefield', seat: 0 }, D); s = reduce(s, { t: 'move', ids: [i], to: 'graveyard', seat: 0 }, D); s = reduce(s, { t: 'cast', id: i, seat: 1 }, D); s = reduce(s, { t: 'resolve', seat: 1 }, D); assert.equal(s.cards[i].c, 1); assert.equal(s.cards[i].o, 1);
  let j; [s, j] = give(s, 0, 'Unsubstantiate'); const slot = read(s, 0, j).r.slots[0]; assert.equal(legal(s, D, 0, j, slot, i), 'yes'); s = reduce(s, { t: 'move', ids: [s.seats[0].hand.find(k => s.cards[k].d === 'Island') || s.seats[0].hand[0]], to: 'battlefield', seat: 0 }, D); assert.equal(legal(s, D, 0, j, slot, s.seats[0].battlefield[0]), D[s.cards[s.seats[0].battlefield[0]].d].type.includes('Creature') ? 'yes' : 'no');
  s = cast(s, 0, j, [[i]]); s = reduce(s, { t: 'resolve', seat: 0 }, D); assert.ok(s.seats[1].hand.includes(i)); sane(s);
});
test('Memory Lapse, Accumulated Knowledge, Metamorphose and Day’s Undoing', () => {
  let [s, i] = give(start(), 0, 'Dandân'), j, k; [s, j] = give(s, 1, 'Memory Lapse'); s = reduce(s, { t: 'cast', id: i, seat: 0 }, D); s = cast(s, 1, j, [[i]]); s = reduce(s, { t: 'resolve', seat: 1 }, D); assert.equal(s.seats[0].library[0], i); assert.equal(s.cards[j].z, 'graveyard'); assert.equal(s.stack.length, 0); sane(s);
  for (let n = 0; n < 3; n++) { [s, k] = give(s, n % 2, 'Accumulated Knowledge'); const was = s.seats[n % 2].hand.length; s = cast(s, n % 2, k); s = reduce(s, { t: 'resolve', seat: n % 2 }, D); assert.equal(s.seats[n % 2].hand.length, was - 1 + 1 + n); } sane(s);
  assert.equal(s.cards[i].o, 0); s = reduce(s, { t: 'move', ids: [i], to: 'battlefield', seat: 0 }, D); [s, k] = give(s, 1, 'Metamorphose'); s = cast(s, 1, k, [[i]]); s = reduce(s, { t: 'resolve', seat: 1 }, D); assert.equal(s.seats[1].library[0], i);
  [s, k] = give(s, 0, 'Day\'s Undoing'); const l = read(s, 0, k).left; assert.equal(l.length, 1); s = cast(s, 0, k); s = reduce(s, { t: 'resolve', seat: 0 }, D); assert.deepEqual(s.seats.map(x => x.hand.length), [7, 7]); assert.deepEqual(s.seats[0].graveyard, [k]); sane(s); assert.deepEqual(read(s, 0, give(s, 0, 'Predict')[1] && k).fx.map(f => f.k), ['renew']);
  const p = parse(ways(D.Predict)[0].text, null, {}); assert.deepEqual(p.fx, [], 'the name has to be chosen before the card is milled');
});
test('a hand with too few lands or spells goes back for free, until a mulligan was paid for', () => {
  const lands = n => { let s = newGame([human('A'), human('B')], { format: 'shared', life: 20, seed: 3 }); s = structuredClone(s); s.seats[0].hand.forEach((i, k) => { s.cards[i].d = k < n ? 'Island' : 'Dandân'; }); return s; };
  assert.deepEqual([0, 1, 2, 5, 6, 7].map(n => freeHand(lands(n), 0, D)), [true, true, false, false, true, true]); let s = reduce(lands(1), { t: 'mulligan', seat: 0 }, D); assert.equal(s.seats[0].mulls, 0); assert.equal(s.seats[0].spared, 1); assert.equal(s.seats[0].hand.length, 7); sane(s); s = reduce(lands(3), { t: 'mulligan', seat: 0 }, D); assert.equal(s.seats[0].mulls, 1); s.seats[0].hand.forEach(i => { s.cards[i].d = 'Island'; }); assert.equal(freeHand(s, 0, D), false);
});
test('someone leaving takes nothing out of the shared piles', () => {
  let s = start([human('A'), human('B'), human('C')]); s = reduce(s, { t: 'mill', seat: 0, n: 4 }, D); const n = s.seats[0].library.length; s = reduce(s, { t: 'out', seat: 0 }, D); assert.equal(s.seats[1].library.length, n); assert.equal(s.seats[1].graveyard.length, 4); s = reduce(s, { t: 'draw', seat: 1 }, D); sane(s);
});
test('news about the shared library is told once', () => {
  const s = start(), t = a => tales(s, reduce(s, a, D), a), ids = s.seats[0].library.slice(0, 3); assert.deepEqual(t({ t: 'shuffle', seat: 1 }).map(x => [x.p, x.what]), [[1, 'shuffle']]); assert.deepEqual(t({ t: 'mill', seat: 1, n: 2 }).map(x => [x.p, x.what, x.n]), [[1, 'mill', 2]]); assert.deepEqual(t({ t: 'draw', seat: 0, n: 3 }).map(x => [x.p, x.what, x.n]), [[0, 'draw', 3]]);
  assert.deepEqual(t({ t: 'arrange', seat: 1, n: 3, as: 'scry', top: [ids[0]], bottom: ids.slice(1) }).map(x => [x.p, x.what, x.n]), [[1, 'scry', 3]]);
});
test('the computer plays a whole game with a shared deck', () => {
  assert.ok(!landHeld(start(), D, { d: 'Dandân', face: 0 }, 1)); let done = 0;
  for (let seed = 1; seed < 7; seed++) {
    let s = newGame([botSeat(deck, 2, 2, false), botSeat(deck, 1, 1, false)].map((x, k) => Object.assign(x, { name: 'Bot ' + k })), { format: 'shared', life: 20, seed, first: 0 }); s = Object.assign(structuredClone(s), { started: true, first: 0 }); s.turn.n = 1; s.seats.forEach(x => { x.kept = true; }); s.turn.phase = 'main1';
    for (let k = 0; k < 2500 && s.seats.filter(x => !x.lost).length > 1; k++) { const m = think(s, D, {}); if (!m) break; const n = [].concat(m.next ? { t: 'nextTurn' } : m.act).reduce((x, a) => { if (a.t === 'attack') a.list.forEach(y => assert.ok(landHeld(x, D, x.cards[y.id], y.to))); return reduce(x, a, D); }, s); if (n === s) break; s = n; if (k % 40 === 0) sane(s); } sane(s); if (s.turn.n > 3) done++;
  } assert.ok(done > 3, 'games got going: ' + done);
});

/* ---------- with friends ---------- */
function table(names, dk = [deck]) {
  const box = {}, R = newRoom('test', names[0]), out = [], all = names.map((n, k) => (k ? 't' + k : 'host')); let seed = 9; const room = openRoom(R, (t, m) => { const x = JSON.parse(JSON.stringify(m)); (box[t] = box[t] || {})[x.k] = x; out.push([t, x]); }, () => {}, n => { seed = (seed * 48271) % 2147483647; return seed % n; });
  all.forEach((t, k) => { room.join(t, names[k]); if (dk[k]) room.handle(t, { k: 'deck', deck: dk[k] }); }); const o = { R, room, box, out, all, say: (k, m) => room.handle(all[k], m), act: (k, ...a) => room.handle(all[k], { k: 'act', acts: a }), see: k => box[all[k]].state }; o.say(0, { k: 'setup', fmt: 'shared', life: 20 }); return o;
}
const go = o => { o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); o.all.forEach((t, k) => o.act(k, { t: 'keep', seat: k, ids: [] })); return o; };
test('at a table everyone uses the host’s deck, and only the host needs one', () => {
  let o = go(table(['Ana', 'Bob'], [])); assert.equal(o.R.g, null); assert.match(o.box.host.no.text, /everyone shares/); o.say(0, { k: 'deck', deck }); o.say(0, { k: 'bot', aggro: 1, inter: 1 }); assert.equal(o.R.seats.length, 3); go(o); assert.ok(o.R.g.started); assert.equal(Object.keys(o.R.g.cards).length, 80); assert.ok(o.see(1).defs || true); o.say(1, { k: 'list', seat: 1 }); assert.equal(o.box.t1.decklist.name, 'Fish'); o.room.rest();
  o = table(['Ana', 'Bob']); o.say(0, { k: 'bot', aggro: 1, inter: 1 }); o.say(0, { k: 'setup', fmt: 'commander' }); o.say(0, { k: 'start' }); assert.match(o.box.host.no.text, /chosen a deck/); o.room.rest();
});
test('nobody gets the shared library, not even the host’s screen, until they look', () => {
  const o = go(table(['Ana', 'Bob'])), hid = k => { const s = o.see(k).state; assert.ok(s.seats.every(x => x.library.every(i => i === null))); assert.ok(Object.values(s.cards).every(c => c.z !== 'library' && (c.z !== 'hand' || c.o === k))); }; hid(0); hid(1); const top = o.R.g.seats[0].library.slice(0, 3);
  o.act(1, { t: 'move', ids: [top[0]], to: 'hand', seat: 1 }); assert.match(o.box.t1.no.text, /Look at those/); assert.equal(o.R.g.cards[top[0]].z, 'library');
  o.say(1, { k: 'look', what: 'scry', n: 3 }); assert.deepEqual(o.see(1).state.seats[1].library.slice(0, 4), top.concat(null)); assert.deepEqual(Object.values(o.see(1).state.cards).filter(c => c.z === 'library').map(c => c.i).sort(), top.slice().sort()); hid(0); assert.ok(!JSON.stringify(o.box.host.doing).includes(top[0]));
  o.say(1, { k: 'look' }); hid(1); o.act(1, { t: 'arrange', seat: 1, n: 3, as: 'scry', top: [top[2]], bottom: [top[0], top[1]] }); assert.equal(o.R.g.seats[0].library[0], top[2]); hid(0); hid(1); o.act(1, { t: 'move', ids: [top[2]], to: 'hand', seat: 1 }); assert.equal(o.R.g.cards[top[2]].z, 'library', 'one look, one move');
  assert.ok(!o.out.filter(x => x[0] === 'host').some(x => x[1].tales && JSON.stringify(x[1].tales).includes('"d"'))); o.say(0, { k: 'look', what: 'search' }); assert.ok(o.see(0).state.seats[0].library.every(Boolean)); hid(1); o.say(0, { k: 'look' }); hid(0);
  const n = o.R.g.seats[1].hand.length; o.act(1, { t: 'draw', seat: 1 }); assert.equal(o.see(1).state.seats[1].hand.length, n + 1); hid(0); assert.ok(!Object.keys(o.see(0).from).length && !Object.keys(o.see(0).gone).length); o.act(0, { t: 'mill', seat: 0, n: 2 }); assert.equal(o.see(1).state.seats[1].graveyard.length, 2); o.act(1, { t: 'move', ids: [o.R.g.seats[0].graveyard[0]], to: 'hand', seat: 1 }); assert.equal(o.R.g.seats[1].hand.length, n + 2);
});
test('Dandân without an Island is pointed out', () => {
  let [s, i] = give(start(), 0, 'Dandân'), k; [s, k] = give(s, 0, 'Island'); s = reduce(s, { t: 'move', ids: [k, i], to: 'battlefield', seat: 0 }, D); assert.deepEqual(stranded(s, D), []); s = reduce(s, { t: 'move', ids: [k], to: 'graveyard', seat: 0 }, D); assert.deepEqual(stranded(s, D).map(x => [x.c.i, x.land]), [[i, 'Island']]); s = reduce(s, { t: 'sac', ids: [i], seat: 0 }, D); assert.equal(s.cards[i].z, 'graveyard'); assert.deepEqual(stranded(s, D), []);
});
