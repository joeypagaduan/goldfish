import test from 'node:test'; import assert from 'node:assert/strict';
import { newRoom, openRoom, deckOf, DOWN } from '../js/room.js';
import { triggers, outcome } from '../js/triggers.js';
import { aimed } from '../js/spells.js';
const T = { land: ['Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)'], bear: ['Bear', 'Creature \u2014 Bear', '', 2, 2], zap: ['Zap', 'Instant', 'Draw a card.'], helper: ['Helper', 'Creature', 'When this creature enters, draw a card.', 1, 1], guard: ['Guard', 'Creature', 'Whenever this creature blocks, you gain 3 life.', 1, 4], boss: ['Boss', 'Legendary Creature', 'Haste', 3, 3], end: ['Clock', 'Enchantment', 'At the beginning of your end step, you gain 1 life.'] };
/** Everyone's cards have their own ids, so a card that reaches the wrong player shows. */
const deck = k => { const cards = {}; Object.entries(T).forEach(([i, [name, type, text, p, q]]) => { cards[k + i] = { id: k + i, name: k + ' ' + name, type, text, cost: '{1}', cmc: 1, p: p == null ? null : String(p), q: q == null ? null : String(q) }; }); return { id: k, name: k + ' deck', commanders: [k + 'boss'], main: [].concat(Array(35).fill(k + 'land'), Array(30).fill(k + 'bear'), Array(12).fill(k + 'zap'), Array(12).fill(k + 'helper'), Array(5).fill(k + 'guard'), Array(5).fill(k + 'end')), tokens: [], cards }; };
/** Steps that go by on their own do so at once here. */
const quick = (f, ms) => { if (ms < 1000) { f(); return () => {}; } const t = setTimeout(f, ms); return () => clearTimeout(t); };
let seed = 1; const roll = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
function table(names, go = true) {
  const box = {}, out = [], defs = {}, R = newRoom('test', names[0]), all = names.map((n, k) => (k ? 't' + k : 'host'));
  const room = openRoom(R, (t, m) => { const x = JSON.parse(JSON.stringify(m)); (box[t] = box[t] || {})[x.k] = x; out.push([t, x]); if (x.defs) Object.assign(defs[t] = defs[t] || {}, x.defs); }, () => {}, roll, quick);
  all.forEach((t, k) => { room.join(t, names[k]); room.handle(t, { k: 'deck', deck: deck('abcd'[k]) }); }); const o = { R, room, box, out, defs, all, say: (k, m) => room.handle(all[k], m), act: (k, ...a) => room.handle(all[k], { k: 'act', acts: a }), see: k => box[all[k]].state };
  if (go) { room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true }); all.forEach((t, k) => o.act(k, { t: 'keep', seat: k, ids: [] })); R.g.turn.seat = 0; R.g.first = 0; o.act(0, { t: 'draw', seat: 0 }); } return o;
}
const give = (o, p, d, z = 'hand') => { const g = o.R.g = structuredClone(o.R.g), i = 'x' + g.nextId++; g.cards[i] = { i, d, o: p, c: p, z, tapped: false, face: 0, down: false, counters: {}, mod: [0, 0], att: null, row: null, token: false, cmd: false, since: -1 }; g.seats[p][z].push(i); return i; };
const cast = (o, p, d) => { const i = give(o, p, d); o.act(p, { t: 'cast', id: i, seat: p }); return i; }, ok = (o, k) => o.say(k, { k: 'ok', key: o.see(k).live.key }), hand = (o, p) => o.R.g.seats[p].hand.length;

test('the lobby: names, decks, a full table, and starting', () => {
  const o = table(['Ana', 'Bob', 'Bob'], false), l = () => o.box.host.room; assert.deepEqual(l().seats.map(x => x.name), ['Ana', 'Bob', 'Bob 2']); assert.equal(l().seats[1].deck.name, 'b deck');
  o.room.join('t3', '<b>Cy</b>'); o.say(1, { k: 'start' }); assert.equal(o.R.g, null); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); assert.match(o.box.host.no.text, /hasn’t chosen a deck/); assert.equal(o.room.join('t9', 'Dee'), 'That table is full.'); o.say(0, { k: 'setup', max: 5 }); assert.equal(o.R.max, 5); o.say(0, { k: 'setup', max: 2 }); assert.equal(o.R.max, 4); o.say(0, { k: 'setup', max: 9 });
  o.say(1, { k: 'kick', seat: 2 }); assert.equal(o.R.seats.length, 4); o.say(0, { k: 'kick', seat: 3 }); assert.equal(o.R.seats.length, 3); assert.ok(o.box.t3.bye); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); assert.ok(o.see(1).state); assert.match(o.room.join('t9', 'Dee'), /already started/); assert.equal(deckOf({ cards: {}, main: ['x'] }), null);
});
test('no one gets another player’s hand, library or face-down cards', () => {
  const o = table(['Ana', 'Bob']), s = o.see(1).state; assert.equal(s.seats[0].hand.length, hand(o, 0)); assert.ok(s.seats[0].hand.concat(s.seats[0].library).every(x => x === null)); assert.equal(s.rng, 0);
  assert.ok(Object.values(s.cards).every(c => c.o === 1 || c.z === 'command')); assert.deepEqual(Object.keys(o.defs.t1).filter(i => i[0] === 'a'), ['aboss']); assert.ok(o.defs.host.aland);
  const i = give(o, 0, 'abear'); o.act(0, { t: 'move', ids: [i], to: 'battlefield', down: true, seat: 0 }); const c = o.see(1).state.cards[i]; assert.equal(c.d, DOWN.id); assert.ok(!o.defs.t1.abear); assert.ok(!/Bear/.test(JSON.stringify(o.see(1)))); assert.equal(o.see(0).state.cards[i].d, 'abear'); assert.deepEqual(o.see(1).from[i], ['hand', 0]);
  o.act(0, { t: 'down', ids: [i], seat: 0 }); assert.equal(o.see(1).state.cards[i].d, 'abear'); assert.ok(o.defs.t1.abear);
  o.act(0, { t: 'move', ids: [i], to: 'hand', seat: 0 }); assert.ok(!o.see(1).state.cards[i]); assert.deepEqual(o.see(1).gone[i], ['hand', 0]);
  o.say(0, { k: 'show', on: true }); assert.equal(o.see(1).state.seats[0].hand.length, hand(o, 0)); assert.ok(o.see(1).state.cards[o.see(1).state.seats[0].hand[0]]); o.say(0, { k: 'show', on: false }); assert.equal(o.see(1).state.seats[0].hand[0], null);
});
test('a spell waits until everyone else has said yes', () => {
  const o = table(['Ana', 'Bob', 'Cy']), n = hand(o, 0), i = cast(o, 0, 'azap'); assert.deepEqual(o.see(1).live.need, [1, 2]); ok(o, 1); assert.equal(o.R.g.stack.length, 1); o.say(1, { k: 'ok', key: 'old' }); assert.equal(o.R.g.stack.length, 1);
  const j = cast(o, 2, 'czap'); assert.deepEqual(o.see(0).live.need, [0, 1]); ok(o, 0); ok(o, 1); assert.deepEqual(o.R.g.stack, [i]); assert.deepEqual(o.see(0).live.need, [1, 2], 'everyone gets another say'); ok(o, 1); ok(o, 2); assert.equal(o.R.g.stack.length, 0); assert.equal(o.R.g.cards[i].z, 'graveyard'); assert.equal(o.R.g.cards[j].z, 'graveyard'); assert.ok(n);
  o.act(1, { t: 'resolve', seat: 0 }); assert.match(o.box.t1.no.text, /can’t be done/);
});
test('triggers belong to their player, and the stack waits for them', () => {
  const o = table(['Ana', 'Bob']), i = cast(o, 0, 'ahelper'); ok(o, 1); assert.equal(o.R.g.cards[i].z, 'battlefield'); const x = o.R.g.trig[0]; assert.equal(x.seat, 0); assert.deepEqual(o.see(1).live.slow, [0]); o.act(1, { t: 'fire', k: x.k, seat: 0, fx: [], aims: [] }); assert.equal(o.R.g.trig.length, 1);
  o.act(0, { t: 'nextTurn' }); assert.match(o.box.host.no.text, /triggers first/); const n = hand(o, 0), r = outcome(x, o.R.defs, () => '').r; o.act(0, { t: 'fire', k: x.k, seat: 0, fx: aimed(o.R.g, 0, r, []), aims: [], left: [] }); assert.equal(hand(o, 0), n + 1);
});
test('combat: blocks, then the block triggers, then damage', () => {
  const o = table(['Ana', 'Bob', 'Cy']), a = give(o, 0, 'abear', 'battlefield'), b = give(o, 1, 'bguard', 'battlefield'); o.act(1, { t: 'attack', seat: 1, list: [{ id: b, to: 0 }] }); assert.equal(o.R.g.combat || null, null); assert.match(o.box.t1.no.text, /Ana’s turn/);
  o.act(0, { t: 'attack', seat: 0, list: [{ id: a, to: 1 }] }, { t: 'blocked', seat: 0 }); assert.equal(o.see(1).live.what, 'fight'); o.act(0, { t: 'damage', seat: 0 }); assert.match(o.box.host.no.text, /Wait for Bob and Cy/); o.act(2, { t: 'block', id: b, on: a, seat: 1 }); assert.equal(o.R.g.combat.atk[0].by.length, 0);
  o.act(1, { t: 'block', id: b, on: a, seat: 1 }); ok(o, 1); ok(o, 2); assert.equal(o.R.g.trig.length, 1); o.act(1, { t: 'block', id: b, seat: 1 }); assert.match(o.box.t1.no.text, /already set/); o.act(0, { t: 'damage', seat: 0 }); assert.match(o.box.host.no.text, /Bob is dealing/); o.act(1, { t: 'pass', ks: [o.R.g.trig[0].k], seat: 1 }); o.act(0, { t: 'damage', seat: 0 }); assert.equal(o.R.g.combat, null); assert.equal(o.R.g.seats[1].life, 40);
});
test('ending a turn, holding on, and each player’s own turn options', () => {
  const o = table(['Ana', 'Bob']); o.say(1, { k: 'prefs', stopAtUpkeep: true }); o.act(1, { t: 'nextTurn' }); assert.equal(o.R.g.turn.seat, 0); o.say(1, { k: 'hold', on: true }); o.act(0, { t: 'nextTurn' }); assert.match(o.box.host.no.text, /hold on/); o.say(0, { k: 'hold', on: false }); assert.equal(o.R.hold, 1); o.say(1, { k: 'hold', on: false });
  o.act(0, { t: 'nextTurn' }); assert.equal(o.see(1).live.what, 'end'); assert.equal(o.R.g.turn.seat, 0); ok(o, 1); assert.equal(o.R.g.turn.seat, 1); assert.equal(o.R.g.turn.phase, 'upkeep');
});
test('you can only take back your own last move', () => {
  const o = table(['Ana', 'Bob']); o.act(0, { t: 'life', seat: 0, d: -3 }); o.act(1, { t: 'life', seat: 0, d: -1 }); assert.equal(o.R.g.log.at(-1).by, 1); assert.equal(o.see(0).live.undo, false); o.say(0, { k: 'undo' }); assert.equal(o.R.g.seats[0].life, 36); o.say(1, { k: 'undo' }); assert.equal(o.R.g.seats[0].life, 37); o.say(0, { k: 'undo' }); assert.equal(o.R.g.seats[0].life, 40);
  const n = hand(o, 0); cast(o, 0, 'azap'); ok(o, 1); assert.equal(o.R.g.stack.length, 0); o.say(0, { k: 'undo' }); assert.equal(hand(o, 0), n + 1, 'the spell and what it did are both undone');
});
test('someone drops out: the game goes on, and the same seat is theirs again', () => {
  const o = table(['Ana', 'Bob', 'Cy']); cast(o, 0, 'azap'); ok(o, 1); assert.equal(o.R.g.stack.length, 1); o.room.left('t2'); assert.equal(o.R.g.stack.length, 0); assert.deepEqual(o.see(0).live.on, [true, true, false]);
  const mine = o.R.g.seats[2].hand; assert.equal(o.room.join('t2', 'whoever'), 2); assert.deepEqual(o.see(2).state.seats[2].hand, mine); assert.ok(o.see(2).defs.cland); assert.deepEqual(o.see(2).toks, []);
  o.act(0, { t: 'nextTurn' }); ok(o, 1); ok(o, 2); assert.equal(o.R.g.turn.seat, 1); o.say(0, { k: 'skip' }); assert.equal(o.R.g.turn.seat, 1); o.room.left('t1'); o.say(0, { k: 'skip' }); assert.equal(o.R.g.turn.seat, 2);
  o.act(2, { t: 'out', seat: 2 }); assert.ok(o.R.g.seats[2].lost); assert.equal(o.R.g.turn.seat, 0); o.say(0, { k: 'lobby' }); assert.equal(o.R.g, null); assert.deepEqual(o.R.seats.map(x => x.name), ['Ana', 'Cy']);
  const p = openRoom(structuredClone(o.R), () => {}, () => {}, roll); assert.equal(p.join('t2', ''), 1, 'a saved room can be opened again');
});
test('leaving before the game starts doesn’t strand the others', () => { const o = table(['Ana', 'Bob', 'Cy'], false); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); o.act(0, { t: 'keep', seat: 0, ids: [] }); o.act(1, { t: 'keep', seat: 1, ids: [] }); assert.equal(o.R.g.started, false); o.say(2, { k: 'leave' }); assert.equal(o.R.g.started, true); assert.ok(!o.R.g.seats[o.R.g.turn.seat].lost); });
test('odd messages change nothing', () => {
  const o = table(['Ana', 'Bob']), i = o.R.g.seats[0].hand[0], was = JSON.stringify(o.R.g); [{ t: 'move', ids: [i], to: 'graveyard', seat: 0 }, { t: 'life', seat: 0, d: '<img>' }, { t: 'counter', ids: [], name: 'x', d: 1 }, { t: 'life', seat: 9, d: 1 }, { t: 'draw', seat: 0 }, { t: 'trigger', seat: 1, fx: [] }, { t: 'constructor' }, { t: 'out', seat: 0 }, { t: 'mana', seat: 0, c: 'U', d: 1 }].forEach(a => o.act(1, a));
  [null, 5, { k: 'constructor' }, { k: 'act' }, { k: 'act', acts: [null, 3] }, { k: 'defs', defs: { '~down': { name: 'x' }, aland: { name: 'x' } } }].forEach(m => o.say(1, m)); assert.equal(JSON.stringify(o.R.g), was); assert.equal(o.R.defs.aland.name, 'a Island');
});
test('random games: nothing hidden gets out, and nobody gets stuck', () => {
  for (let g = 0; g < 9; g++) {
    seed = 99 + g * 7; const o = table(['Ana', 'Bob', 'Cy', 'Dee'].slice(0, 2 + g % 3)), open = new Set(), n = o.all.length; 
    const seen = () => { Object.values(o.R.g.cards).forEach(c => { if (!/^(hand|library)$/.test(c.z) && !c.down) open.add(c.d); }); (o.R.g.dead || []).forEach(x => open.add(x.c.d)); };
    for (let k = 0; k < 400; k++) {
      const p = roll(n), L = o.see(p).live, s = o.see(p).state, S = s.seats[p], T = s.turn.seat, pick = l => l[roll(l.length)]; seen();
      const mine = (s.trig || []).filter(x => x.seat === p); if (mine.length) { const x = mine[0], r = outcome(x, o.defs[o.all[p]], () => 'tok'); if (r && r.simple && roll(4)) o.act(p, { t: 'fire', k: x.k, seat: p, fx: aimed(s, p, r.r, []), aims: [], left: [] }); else o.act(p, { t: 'pass', ks: [x.k], seat: p }); }
      else if (L.need.includes(p)) { if (roll(6) || !S.hand.length) ok(o, p); else o.act(p, { t: 'cast', id: pick(S.hand), seat: p }); }
      else if (T === p && s.combat) o.act(p, { t: 'damage', seat: p }); else if (T === p && !s.stack.length && !L.what) { const b = S.battlefield.filter(i => /bear|boss|guard/.test(s.cards[i].d) && !s.cards[i].tapped), foe = s.seats.findIndex((x, q) => q !== p && !x.lost); if (!s.turn.fought && b.length && foe >= 0 && roll(2)) o.act(p, { t: 'attack', seat: p, list: b.map(id => ({ id, to: foe })) }, { t: 'blocked', seat: p }); else o.act(p, { t: 'nextTurn' }); }
      else if (S.hand.length && roll(3)) { const i = pick(S.hand); o.act(p, /land/.test(s.cards[i].d) ? { t: 'move', ids: [i], to: 'battlefield', seat: p } : roll(5) ? { t: 'cast', id: i, seat: p } : { t: 'move', ids: [i], to: 'battlefield', down: true, seat: p }); }
      else if (!roll(12)) o.say(p, { k: 'undo' }); else if (p && !roll(25)) { o.room.left(o.all[p]); o.room.join(o.all[p]); }
      seen();
    }
    if (o.R.g.end) { o.act(1, { t: 'playon', seat: 1 }); assert.ok(o.R.g.end, 'a game that ended stays ended'); assert.equal(o.room.about(), null); continue; }
    // from any mess, answering what you're asked always gets the game going again
    for (let turn = 0; turn < 4; turn++) { const was = o.R.g.clock; for (let k = 0; k < 400 && o.R.g.clock === was; k++) { const p = k % n, L = o.see(p).live, s = o.see(p).state, x = (s.trig || []).filter(y => y.seat === p); if (x.length) o.act(p, { t: 'pass', ks: x.map(y => y.k), seat: p }); else if (L.need.includes(p)) ok(o, p); else if (s.turn.seat === p && s.combat) o.act(p, { t: 'damage', seat: p }); else if (s.turn.seat === p && !L.what) o.act(p, s.turn.phase === 'draw' && !s.turn.drew ? { t: 'draw', seat: p } : { t: 'nextTurn' }); } assert.notEqual(o.R.g.clock, was, 'stuck in game ' + g); seen(); }
    o.all.forEach((t, p) => { Object.keys(o.defs[t]).forEach(i => assert.ok(i === DOWN.id || i[0] === 'abcd'[p] || open.has(i), t + ' was shown ' + i)); });
    o.out.filter(x => x[1].k === 'state').forEach(([t, m]) => { const p = o.all.indexOf(t); Object.values(m.state.cards).forEach(c => assert.ok(c.o === p || !/^(hand|library)$/.test(c.z))); });
  }
});
test('voice chat: the table introduces the players in it to each other, and nobody else', () => {
  const o = table(['Ana', 'Bob', 'Cy']), at = k => o.box[o.all[k]], ids = k => at(k).voice.list.map(x => x.p + ':' + x.id + (x.mute ? ' mute' : ''));
  o.say(1, { k: 'voice', on: true, id: 'bbbbbbbb' }); assert.deepEqual(ids(0), ['1:bbbbbbbb']); assert.deepEqual(ids(2), ids(0)); assert.equal(at(0).voice.list[0].name, 'Bob');
  o.say(0, { k: 'rtc', to: 'bbbbbbbb', d: { n: 1 } }); assert.equal(at(1).rtc, undefined); // not in voice chat themselves
  o.say(2, { k: 'voice', on: true, id: 'bbbbbbbb' }); o.say(2, { k: 'voice', on: true, id: '<b>nope</b>' }); assert.equal(ids(0).length, 1); // taken, and not an id
  o.say(0, { k: 'voice', on: true, id: 'aaaaaaaa', mute: true }); assert.deepEqual(ids(2), ['1:bbbbbbbb', '0:aaaaaaaa mute']);
  o.say(0, { k: 'rtc', to: 'bbbbbbbb', from: 'cccccccc', d: { n: 1 } }); assert.deepEqual(at(1).rtc, { k: 'rtc', from: 'aaaaaaaa', d: { n: 1 } }); assert.equal(at(2).rtc, undefined);
  delete at(1).rtc; o.say(0, { k: 'rtc', to: 'bbbbbbbb', d: { x: 'y'.repeat(50000) } }); o.say(0, { k: 'rtc', to: 'bbbbbbbb' }); assert.equal(at(1).rtc, undefined);
  o.room.left('t1'); assert.deepEqual(ids(2), ['0:aaaaaaaa mute']); o.room.join('t1', 'Bob'); assert.deepEqual(ids(1), ['0:aaaaaaaa mute']); o.say(0, { k: 'voice', on: false }); assert.deepEqual(ids(1), []);
  assert.ok(!JSON.stringify(o.R).includes('aaaaaaaa')); // not kept with the saved game
});
test('voice chat: seats stay right when someone is removed from the lobby', () => {
  const o = table(['Ana', 'Bob', 'Cy'], false); o.say(1, { k: 'voice', on: true, id: 'bbbbbbbb' }); o.say(2, { k: 'voice', on: true, id: 'cccccccc' }); o.say(0, { k: 'kick', seat: 1 });
  assert.deepEqual(o.box.host.voice.list.map(x => [x.p, x.id, x.name]), [[1, 'cccccccc', 'Cy']]);
});
const fan = (o, t = 'f1', n = 'Fay') => { o.all.includes(t) || o.all.push(t); return o.room.watch(t, n); };
test('people watching see the game, but no hands unless a player says so', () => {
  const o = table(['Ana', 'Bob']); assert.equal(fan(o), -1); const f = () => o.box.f1.state, s = f().state; assert.equal(f().live.watch, true); assert.ok(s.seats.every(x => x.hand.length && x.hand.concat(x.library).every(i => i === null) && x.friend)); assert.equal(f().live.undo, false);
  assert.deepEqual(Object.keys(o.defs.f1).filter(i => !/boss$/.test(i)), []); assert.ok(!/Zap|Bear|Guard/.test(JSON.stringify(f())));
  o.say(1, { k: 'prefs', peek: true }); assert.equal(f().state.seats[1].hand.length, hand(o, 1)); assert.ok(f().state.cards[f().state.seats[1].hand[0]]); assert.equal(f().state.seats[0].hand[0], null); assert.equal(o.see(0).state.seats[1].hand[0], null, 'the other player still can\u2019t'); o.say(1, { k: 'prefs' }); assert.equal(f().state.seats[1].hand[0], null);
  const n = o.R.g; for (const m of [{ k: 'act', acts: [{ t: 'life', seat: 0, d: -9 }] }, { k: 'undo' }, { k: 'hold', on: true }, { k: 'door', lock: true }, { k: 'lobby' }, { k: 'show', on: true }, { k: 'won', seat: 0 }]) o.room.handle('f1', m); assert.equal(o.R.g, n); assert.equal(o.R.lock, false); assert.equal(o.R.hold, null);
  const i = cast(o, 0, 'azap'); assert.deepEqual(o.see(0).live.need, [1]); assert.equal(f().state.cards[i].z, 'stack'); ok(o, 1);
});
test('any player can close the table to spectators, hide it, or remove one', () => {
  const o = table(['Ana', 'Bob']); fan(o); fan(o, 'f2', 'Fay'); assert.deepEqual(o.box.host.room.fans.map(x => x.name), ['Fay', 'Fay 2']); assert.equal(o.room.about().fans, 2); o.say(1, { k: 'eject', name: 'Fay 2' }); assert.ok(o.box.f2.bye); assert.match(o.room.watch('f2', 'Fay'), /removed/);
  o.say(1, { k: 'door', lock: true }); assert.match(o.box.f1.bye.text, /closed/); assert.equal(o.box.host.room.fans.length, 0); assert.match(o.room.watch('f3', 'Gus'), /closed/); assert.equal(o.room.canWatch(), false); o.say(0, { k: 'door', list: false }); assert.equal(o.room.about(), null); o.say(0, { k: 'door', lock: false, list: true }); assert.equal(o.room.watch('f3', 'Gus'), -1); assert.ok(o.room.about().going); assert.ok(!/token|host"/.test(JSON.stringify(o.room.about())));
});
test('someone watching can take a free seat before the game starts', () => { const o = table(['Ana', 'Bob'], false); fan(o); o.room.handle('f1', { k: 'sit' }); assert.deepEqual(o.R.seats.map(x => x.name), ['Ana', 'Bob', 'Fay']); assert.equal(o.box.f1.room.me, 2); o.say(0, { k: 'setup', max: 3 }); fan(o, 'f2', 'Gus'); o.room.handle('f2', { k: 'sit' }); assert.equal(o.R.seats.length, 3); assert.ok(o.box.f2.no); o.say(0, { k: 'kick', seat: 2 }); assert.match(o.room.join('f1', 'Fay'), /removed/); });
test('five can play, and voice and chat reach the people watching', () => {
  const o = table(['Ana', 'Bob', 'Cy', 'Dee'], false); o.say(0, { k: 'setup', max: 5 }); o.room.join('t4', 'Eve'); o.room.handle('t4', { k: 'deck', deck: deck('d') }); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); assert.equal(o.R.g.seats.length, 5); fan(o); o.room.handle('f1', { k: 'chat', text: ' hello <b> ' }); assert.deepEqual(o.box.t4.chat.list.map(x => [x.p, x.who, x.text]), [[-1, 'Fay', 'hello <b>']]);
  o.say(1, { k: 'react', e: 2 }); assert.deepEqual([o.box.f1.react.p, o.box.f1.react.e], [1, 2]); o.box.f1.react = null; o.say(1, { k: 'react', e: 'x' }); assert.equal(o.box.f1.react, null); for (let k = 0; k < 20; k++) o.say(2, { k: 'chat', text: 'spam ' + k }); assert.equal(o.R.chat.filter(x => /spam/.test(x.text)).length, 8);
  o.room.handle('f1', { k: 'voice', on: true, id: 'fanfanfan1' }); assert.deepEqual(o.box.t1.voice.list.map(x => [x.p, x.name]), [[-1, 'Fay']]); o.room.left('f1'); assert.equal(o.box.t1.voice.list.length, 0); o.room.left('t1'); o.room.join('t1', 'Bob'); assert.ok(o.box.t1.chat.all && o.box.t1.chat.list.length > 8);
});
test('how a game ended goes to everyone who played, once they\u2019re there', () => {
  const o = table(['Ana', 'Bob', 'Cy']); fan(o); o.room.left('t2'); o.act(0, { t: 'out', seat: 0 }); assert.ok(!o.box.host.over); o.say(1, { k: 'won', seat: 1 }); assert.equal(o.R.done, null); o.room.join('t2', ''); o.act(2, { t: 'out', seat: 2 }); const r = o.box.host.over.rec; assert.deepEqual([r.me, r.winner, r.players.length, r.players[1].cmd], [0, 1, 3, ['b Boss']]); assert.equal(o.box.t2.over.rec.me, 2); assert.ok(!o.box.f1.over);
  o.say(2, { k: 'undo' }); assert.equal(o.box.host.over.rec, null); assert.equal(o.box.host.over.id, r.id); o.say(0, { k: 'won', seat: 2 }); assert.equal(o.box.t1.over.rec.winner, 2); o.say(0, { k: 'lobby' }); o.box.t1.over = null; o.room.join('t1', ''); assert.equal(o.box.t1.over.rec.winner, 2, 'sent again to someone who may have missed it'); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); assert.equal(o.R.done, null);
});
test('searching your library and choosing a creature type in a live game', () => {
  const o = table(['Ana', 'Bob']), a = give(o, 0, 'abear', 'battlefield'); o.act(0, { t: 'use', id: a, seat: 0, fx: [{ k: 'seek', n: 1, words: 'a card', want: null, to: 'hand' }], aims: [], left: [] }); const q = o.see(0).state.seats[0].find[0], i = o.R.g.seats[0].library[4], n = hand(o, 0); assert.ok(o.see(0).state.cards[i]); assert.equal(o.see(1).state.cards[i], undefined);
  o.act(1, { t: 'found', k: q.k, ids: [i], seat: 0 }); assert.equal(hand(o, 0), n, 'only the one who searches may pick'); o.act(0, { t: 'found', k: q.k, ids: [i], seat: 0 }); assert.equal(o.R.g.cards[i].z, 'hand'); assert.equal(o.see(1).state.cards[i], undefined); assert.match(o.see(1).state.log.map(l => l.text).join('\n'), /found a card and shuffled/);
  o.act(1, { t: 'kind', ids: [a], kind: 'Elf', seat: 1 }); assert.ok(!o.R.g.cards[a].kind); o.act(0, { t: 'kind', ids: [a], kind: 'Elf', seat: 0 }); assert.equal(o.see(1).state.cards[a].kind, 'elf');
});
test('changing decks before the game, for players and for computer opponents', () => {
  const o = table(['Ana', 'Bob'], false), l = () => o.box.host.room; o.say(1, { k: 'busy', on: true }); assert.equal(l().seats[1].busy, true); assert.equal(l().seats[0].busy, false); o.say(1, { k: 'deck', deck: deck('z') }); assert.equal(l().seats[1].deck.name, 'z deck'); assert.equal(l().seats[1].busy, false);
  o.say(0, { k: 'bot', aggro: 0, inter: 0, deck: deck('c') }); o.say(1, { k: 'bot', seat: 2, aggro: 2, inter: 2, deck: deck('d') }); assert.equal(l().seats[2].deck.name, 'c deck', 'only the host may'); o.say(0, { k: 'bot', seat: 2, aggro: 2, inter: 2, deck: deck('d') }); assert.equal(l().seats.length, 3); assert.equal(l().seats[2].deck.name, 'd deck'); assert.equal(l().seats[2].bot.aggro, 2); for (const seat of [1, 9, 'x']) o.say(0, { k: 'bot', seat, deck: deck('e') }); assert.equal(l().seats.length, 3); assert.equal(l().seats[1].deck.name, 'z deck');
  o.say(1, { k: 'busy', on: true }); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); assert.ok(o.R.g, 'the host can start anyway'); o.say(1, { k: 'deck', deck: deck('b') }); assert.equal(o.R.seats[1].deck.name, 'z deck'); assert.match(o.box.t1.no.text, /has started/); o.room.rest();
});
test('deck lists can be seen in a game by players and spectators, and show nothing about the library', () => {
  const o = table(['Ana', 'Bob'], false); o.say(1, { k: 'list', seat: 0 }); assert.equal(o.box.t1.decklist, undefined, 'not before the game'); o.say(0, { k: 'start' }); o.say(0, { k: 'begin', yes: true }); o.say(1, { k: 'list', seat: 0 }); const d = o.box.t1.decklist; assert.equal(d.name, 'a deck'); assert.equal(d.rows.reduce((a, r) => a + r.n, 0), 100); assert.deepEqual(d.rows.map(r => r.name), d.rows.map(r => r.name).sort((a, b) => a.localeCompare(b))); assert.deepEqual(d.rows.filter(r => r.cmd).map(r => r.name), ['a Boss']); assert.ok(!/"i"|"id"|c\d+"/.test(JSON.stringify(d.rows)));
  o.room.watch('fan', 'Fay'); o.room.handle('fan', { k: 'list', seat: 1 }); assert.equal(o.box.fan.decklist.name, 'b deck'); o.room.handle('fan', { k: 'list', seat: 7 }); o.room.handle('fan', { k: 'list' }); assert.equal(o.box.fan.decklist.seat, 1);
});
test('someone who is out stays at the table', () => {
  const o = table(['Ana', 'Bob', 'Cy']); o.act(1, { t: 'out', seat: 1 }); assert.ok(o.see(0).state.seats[1].lost); assert.equal(o.box.host.room.seats.length, 3); o.say(1, { k: 'chat', text: 'good luck' }); assert.equal(o.box.t2.chat.list[0].text, 'good luck'); o.say(0, { k: 'life' }); o.act(0, { t: 'life', seat: 2, d: -1 }); assert.equal(o.see(1).state.seats[2].life, 39, 'and still sees the game'); o.say(1, { k: 'list', seat: 2 }); assert.equal(o.box.t1.decklist.seat, 2); o.room.left('t1'); assert.equal(o.room.join('t1', 'Bob'), 1, 'and can come back'); assert.ok(o.see(1).state.seats[1].lost);
});
test('only the owner says whether their commander goes back to the command zone', () => {
  const o = table(['Ana', 'Bob']), c = o.R.g.seats[0].command[0]; o.act(0, { t: 'move', ids: [c], to: 'battlefield', seat: 0 }); o.act(1, { t: 'move', ids: [c], to: 'exile', seat: 0 }); assert.equal(o.see(0).state.cards[c].back, true); o.act(1, { t: 'stay', ids: [c], seat: 0 }); o.act(1, { t: 'stay', ids: [c], seat: 1 }); assert.equal(o.R.g.cards[c].back, true); o.act(0, { t: 'move', ids: [c], to: 'command', seat: 0 }); assert.equal(o.R.g.cards[c].z, 'command'); assert(!o.R.g.cards[c].back);
  o.act(0, { t: 'move', ids: [c], to: 'graveyard', seat: 0 }); o.act(0, { t: 'stay', ids: [c], seat: 0 }); assert.equal(o.R.g.cards[c].z, 'graveyard'); assert(!o.R.g.cards[c].back);
});
test('no game starts until someone clicks Start game and the host confirms', () => {
  const o = table(['Ana', 'Bob', 'Cy'], false), ask = () => o.box.host.room.ask; assert.equal(ask(), null); o.say(0, { k: 'begin', yes: true }); assert.equal(o.R.g, null, 'nobody clicked Start game');
  o.say(1, { k: 'start' }); assert.equal(o.R.g, null); assert.equal(ask(), 1); assert.equal(o.box.t2.room.ask, 1); o.say(1, { k: 'begin', yes: true }); o.say(2, { k: 'begin', yes: true }); assert.equal(o.R.g, null, 'only the host can confirm');
  o.say(0, { k: 'begin', yes: false }); assert.equal(o.R.g, null); assert.equal(ask(), null); assert.match(o.box.t1.no.text, /Ana isn.t ready/); o.say(2, { k: 'start' }); o.room.left('t2'); assert.equal(ask(), null, 'whoever asked has gone'); o.say(0, { k: 'begin', yes: true }); assert.equal(o.R.g, null); o.room.join('t2', 'Cy');
  o.say(1, { k: 'start' }); o.say(1, { k: 'leave' }); assert.equal(ask(), null); o.say(1, { k: 'start' }); assert.equal(ask(), null, 'that seat is gone'); o.room.handle('t2', { k: 'start' }); assert.equal(ask(), 1); o.room.handle('t2', { k: 'deck', deck: null }); o.say(0, { k: 'begin', yes: true }); assert.equal(o.R.g, null, 'a deck was put away meanwhile'); assert.equal(ask(), null);
  o.room.handle('t2', { k: 'deck', deck: deck('c') }); o.room.watch('w', 'Wes'); o.room.handle('w', { k: 'start' }); assert.equal(ask(), null, 'watching isn\u2019t a seat'); o.say(0, { k: 'start' }); assert.equal(o.R.g, null, 'the host is asked too'); o.say(0, { k: 'begin', yes: true }); assert.ok(o.R.g); assert.equal(ask(), null);
});
test('one player can open a table and play alone', () => {
  const o = table(['Ana']), g = () => o.R.g; assert.ok(g().started); assert.equal(g().seats.length, 1); assert.equal(o.R.done, null, 'being alone isn\u2019t winning'); const i = cast(o, 0, 'abear'); assert.equal(g().cards[i].z, 'battlefield', 'nobody else to wait for'); const n = g().turn.n; o.act(0, { t: 'nextTurn' }); assert.equal(g().turn.n, n + 1); assert.equal(g().turn.seat, 0); assert.match(o.room.join('t9', 'Dee'), /already started/); assert.equal(o.room.watch('w', 'Wes'), -1); assert.equal(o.box.host.over, undefined); o.say(0, { k: 'lobby' }); assert.equal(g(), null); assert.equal(o.room.join('t9', 'Dee'), 1);
});
test('sleeves reach everyone once, and only safe ones', () => {
  const o = table(['Ana', 'Bob']), sent = () => o.out.filter(([t, m]) => m.sleeves).length, n = sent(); o.say(1, { k: 'sleeve', v: '#a62a2a', by: 'me' }); assert.deepEqual(o.box.host.state.sleeves.map(x => x.v), ['', '#a62a2a']); assert.equal(sent(), n + 2); o.say(1, { k: 'sleeve', v: '#a62a2a', by: 'me' }); o.act(0, { t: 'life', seat: 0, d: -1 }); assert.equal(sent(), n + 2);
  o.say(1, { k: 'sleeve', v: 'url(https://example.com/x)' }); assert.equal(o.R.seats[1].sleeve.v, ''); assert.equal(o.see(0).sleeves[1].v, ''); o.say(0, { k: 'sleeve', v: 'data:image/jpeg;base64,/9j/' }); o.room.watch('w1', 'Fay', {}); assert.equal(o.box.w1.state.sleeves[0].v, 'data:image/jpeg;base64,/9j/');
});
test('when a game ends the table comes off the list and closes to spectators, until the next game', () => {
  const o = table(['Ana', 'Bob']); o.R.list = true; fan(o); assert.ok(o.room.about().going); assert.equal(o.room.canWatch(), true); o.act(0, { t: 'life', seat: 1, d: -99 });
  assert.ok(o.R.g.end); assert.equal(o.room.about(), null); assert.equal(o.room.canWatch(), false); assert.equal(o.room.watch('f2', 'Eve'), 'That game is over.');
  const bye = o.box.f1.bye; assert.ok(bye.over); assert.match(bye.text, /Ana won on turn/); assert.ok(o.see(1).live.over, 'the players still see the table');
  o.say(1, { k: 'leave' }); assert.ok(o.R.g.end); assert.equal(o.room.alone(), true); o.say(0, { k: 'lobby' }); assert.equal(o.room.about().going, false); assert.equal(o.room.canWatch(), true);
});
test('taking back the move that ended a game puts the table back on the list', () => {
  const o = table(['Ana', 'Bob']); o.R.list = true; o.act(0, { t: 'life', seat: 1, d: -99 }); assert.equal(o.room.about(), null); o.say(0, { k: 'undo' }); assert.ok(!o.R.g.end); assert.ok(o.room.about().going);
});
