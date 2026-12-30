// Other players' libraries, face-down exile, Rooms, one log line for quick clicks, and cards placed by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce, face, mayPlay, seer } from '../js/engine.js';
import { digOf, mayOf } from '../js/dig.js';
import { isRoom, openSides, sideways, glow } from '../js/rooms.js';
import { own, triggers, outcome } from '../js/triggers.js';
import { ways, aimed } from '../js/spells.js';
import { dues } from '../js/tap.js';
import { choose } from '../js/pool.js';
import { gameOk } from '../js/guard.js';
import { newRoom, openRoom, DOWN } from '../js/room.js';

const defs = {}, card = (id, name, type, text, p, q, cost, cmc) => { defs[id] = { id, name, cost: cost == null ? '{2}' : cost, type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: cmc == null ? 2 : cmc }; };
card('land', 'Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)', null, null, '', 0); card('bear', 'Bear', 'Creature \u2014 Bear', '', 2, 2, '{G}{G}'); card('big', 'Giant', 'Creature \u2014 Giant', '', 6, 6, '{4}{R}{R}', 6); card('zap', 'Zap', 'Instant', 'Draw a card.', null, null, '{R}', 1);
card('thief', 'Thief of Sanity', 'Creature \u2014 Specter', 'Flying\nWhenever this creature deals combat damage to a player, look at the top three cards of that player\u2019s library, exile one of them face down, then put the rest into their graveyard. You may cast that card for as long as it remains exiled, and mana of any type can be spent to cast that spell.', 2, 2);
card('kotis', 'Kotis, the Fangkeeper', 'Legendary Creature', 'Indestructible\nWhenever Kotis deals combat damage to a player, exile the top X cards of their library, where X is the amount of damage dealt. You may cast any number of spells with mana value X or less from among them without paying their mana costs.', 2, 1);
card('ragavan', 'Ragavan, Nimble Pilferer', 'Legendary Creature', 'Whenever Ragavan deals combat damage to a player, create a Treasure token and exile the top card of that player\u2019s library. Until end of turn, you may cast that card.', 2, 1);
card('gríma', 'Gríma', 'Legendary Creature', 'Whenever Gríma deals combat damage to a player, that player exiles cards from the top of their library until they exile an instant or sorcery card. You may cast that card without paying its mana cost. Then that player puts the exiled cards that weren\u2019t cast this way on the bottom of their library in a random order.', 1, 4);
const REM = '(You may cast either half. That door unlocks on the battlefield. As a sorcery, you may pay the mana cost of a locked door to unlock it.)';
card('funeral', 'Funeral Room // Awakening Hall', 'Enchantment \u2014 Room // Enchantment \u2014 Room', 'Funeral Room {2}{B}\nWhenever a creature you control dies, you gain 1 life.\n' + REM + '\n\nAwakening Hall {6}{B}{B}\nWhen you unlock this door, draw two cards.\n' + REM, null, null, '{2}{B} // {6}{B}{B}', 11);
card('door', 'Door Watcher', 'Creature', 'Whenever you unlock a door, you gain 1 life.', 1, 1); card('fire', 'Fire // Ice', 'Instant // Instant', 'Fire {1}{R}\nFire deals 2 damage to any target.\n\nIce {1}{U}\nTap target permanent.', null, null, '{1}{R} // {1}{U}', 4);
card('commit', 'Commit // Memory', 'Instant // Sorcery', 'Commit {3}{U}\nPut target spell into its owner\u2019s library.\n\nMemory {4}{U}{U}\nAftermath (Cast this spell only from your graveyard.)\nDraw a card.', null, null, '{3}{U} // {4}{U}{U}', 10); card('swamp', 'Swamp', 'Basic Land \u2014 Swamp', '({T}: Add {B}.)', null, null, '', 0);
card('tok', 'Treasure', 'Token Artifact \u2014 Treasure', ''); card('pride', 'Pridemate', 'Creature', 'Whenever you gain life, put a +1/+1 counter on this creature.', 2, 2);
const deck = { commanders: [], main: Array(60).fill('land'), lands: ['land'] }, game = (o = {}) => { let s = newGame([{ name: 'Me', kind: 'deck', deck }, { name: 'Foe', kind: 'deck', deck, bot: o.bot ? { aggro: 0, inter: 0 } : undefined }], { life: 40, seed: 3 }); [0, 1].forEach(p => { s = reduce(s, { t: 'keep', seat: p, ids: [] }, defs); }); s.turn.seat = 0; s.turn.phase = 'main1'; return s; };
const put = (s, p, d, z = 'battlefield', o) => { const i = 'x' + s.nextId++; s.cards[i] = Object.assign({ i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false, down: false, att: null, row: null }, o); if (z === 'library') s.seats[p][z].unshift(i); else s.seats[p][z].push(i); return i; };
const go = (s, ...l) => l.reduce((x, a) => reduce(x, a, defs), s), last = s => s.log[s.log.length - 1].text;
const fire = (s, x, fx) => { const q = go(s, { t: 'await', list: [x], seat: 0 }); return go(q, { t: 'fire', k: q.trig.at(-1).k, seat: 0, fx, aims: [], left: [] }); };
/** That card connects for n: what its trigger does. */
const connects = (s, i, n) => { const t = triggers(defs[s.cards[i].d], 0).find(x => x.ev), r = outcome({ k: 1, n: t.n, seat: 0, to: 1, amt: n, d: s.cards[i].d, i }, defs, () => 'tok').r; return { r, s: fire(s, { d: s.cards[i].d, seat: 0, i, n: t.n, to: 1, amt: n }, aimed(s, 0, r, [])) }; };

test('reading what a card does with a library', () => {
  const o = { that: 1 }, r = t => digOf(t.toLowerCase(), () => 0, o);
  assert.deepEqual(r('exile the top two cards of that player\u2019s library.').fx, [{ k: 'dredge', n: 2, who: { seat: 1 } }]);
  assert.equal(r('look at the top four cards of target opponent\u2019s library, then put them back in any order.').fx[0].back, undefined); assert.equal(r('draw a card.'), null); assert.equal(r('exile the top card of your library.'), null);
  assert.deepEqual(mayOf('you may cast that card without paying its mana cost.').may, { play: false, until: 'turn', free: true }); assert.equal(mayOf('until the end of your next turn, you may play that card.').may.until, 'next');
});
test('Thief of Sanity: one face down for me, the rest into the graveyard, and I can cast it with any mana', () => {
  let s = game(); const t = put(s, 0, 'thief'), a = put(s, 1, 'bear', 'library'), b = put(s, 1, 'zap', 'library'), c = put(s, 1, 'big', 'library'); const { r, s: s2 } = connects(s, t, 2); assert.deepEqual(r.left, []); assert.equal(s2.todo.what, 'dig'); assert.deepEqual(s2.todo.ids, [c, b, a]); assert.ok(gameOk(s2, defs) !== false);
  const say = x => reduce(s2, Object.assign({ t: 'decide', k: s2.todo.k, seat: 0 }, x), defs); assert.ok(say({ veil: [a, b], graveyard: [c] }).todo, 'only one may be taken'); assert.ok(say({ veil: [a], graveyard: [b] }).todo, 'every card has to go somewhere'); assert.ok(say({ veil: [a], graveyard: [b, b] }).todo);
  s = say({ veil: [a], graveyard: [b, c] }); assert.equal(s.todo, null); const x = s.cards[a]; assert.deepEqual([x.z, x.down, x.eyes, x.o, x.may.any, x.may.p], ['exile', true, 0, 1, true, 0]); assert.ok(s.seats[1].exile.includes(a)); assert.equal(seer(x), 0); assert.equal(s.cards[c].z, 'graveyard'); assert.ok(!/Bear/.test(s.log.map(l => l.text).join())); assert.match(last(s), /Zap/);
  assert.ok(mayPlay(x, 0) && !mayPlay(x, 1)); put(s, 0, 'land'); put(s, 0, 'land'); const pay = dues(s, 0, a, '{G}{G}', defs); assert.ok(pay); let q = go(s, { t: 'cast', id: a, seat: 0 }); assert.equal(q.cards[a].c, 0); q = go(q, { t: 'resolve', id: a, seat: 0 }); assert.deepEqual([q.cards[a].z, q.cards[a].c, q.cards[a].down, q.cards[a].may], ['battlefield', 0, false, null]);
  q = go(s, { t: 'nextTurn' }); assert.ok(mayPlay(q.cards[a], 0), 'for as long as it stays exiled');
});
test('Kotis: as many as the damage, small ones free, until the turn ends', () => {
  let s = game(); const t = put(s, 0, 'kotis'), a = put(s, 1, 'big', 'library'), b = put(s, 1, 'zap', 'library'), c = put(s, 1, 'bear', 'library'); s = connects(s, t, 3).s; assert.deepEqual([a, b, c].map(i => s.cards[i].z), ['exile', 'exile', 'exile']); assert.deepEqual([a, b, c].map(i => mayPlay(s.cards[i], 0)), [false, true, true]); assert.ok(s.cards[b].may.free);
  let g = game(); const r = put(g, 0, 'ragavan'), z = put(g, 1, 'zap', 'library'); g = connects(g, r, 2).s; assert.ok(mayPlay(g.cards[z], 0)); assert.ok(g.seats[0].battlefield.some(i => g.cards[i].token)); g = go(g, { t: 'nextTurn' }); assert.equal(g.turn.seat, 1); assert.ok(!mayPlay(g.cards[z], 0));
});
test('exiling until a kind of card turns up', () => { let s = game(); const t = put(s, 0, 'gríma'), z = put(s, 1, 'zap', 'library'), b = put(s, 1, 'bear', 'library'); const n = s.seats[1].library.length; s = connects(s, t, 1).s; assert.equal(s.cards[z].z, 'exile'); assert.ok(mayPlay(s.cards[z], 0)); assert.equal(s.cards[b].z, 'library'); assert.equal(s.seats[1].library.length, n - 1); assert.equal(s.seats[1].library.at(-1), b); });
test('looking at a library by hand, and what an absent player gets', () => {
  let s = game(); const a = put(s, 1, 'bear', 'library'), b = put(s, 1, 'zap', 'library'), c = put(s, 1, 'big', 'library'), n = s.seats[1].library.length; const d = go(s, { t: 'dig', seat: 0, foe: 1, n: 3 }); assert.deepEqual(d.todo.ids, [c, b, a]);
  s = go(d, { t: 'decide', k: d.todo.k, seat: 0, free: true, battlefield: [a], bottom: [b], veil: [c], may: true }); assert.deepEqual([s.cards[a].z, s.cards[a].c, s.cards[a].o, s.cards[c].down, s.seats[1].library.at(-1)], ['battlefield', 0, 1, true, b]); assert.equal(s.seats[1].library.length, n - 2); assert.ok(mayPlay(s.cards[c], 0));
  const auto = go(d, choose(d, defs)); assert.equal(auto.todo, null); assert.deepEqual(auto.seats[1].library, d.seats[1].library); assert.equal(go(d, { t: 'out', seat: 1 }).todo || null, null);
});
test('Rooms: each side is cast by itself, does only what is unlocked, and lies on its side', () => {
  const d = defs.funeral; assert.ok(isRoom(d) && !isRoom(defs.fire)); assert.deepEqual(ways(d, 0).map(w => [w.half, w.cost]), [[0, '{2}{B}'], [1, '{6}{B}{B}']]); assert.deepEqual(['funeral', 'fire', 'commit', 'bear'].map(i => sideways(defs[i], { face: 0 })), [true, true, false, false]);
  let s = game(); const i = put(s, 0, 'funeral', 'hand'), w = put(s, 0, 'door'); s = go(s, { t: 'cast', id: i, seat: 0, half: 0 }, { t: 'resolve', id: i, seat: 0 }); assert.equal(openSides(s.cards[i]), 1); assert.equal(face(d, s.cards[i]).name, 'Funeral Room'); assert.ok(!/unlock this door/.test(face(d, s.cards[i]).text)); assert.equal(own(d, s.cards[i]).length, 1);
  assert.ok((s.trig || []).some(t => t.i === w), 'the watcher sees the door open'); const had = (s.trig || []).length; s = go(s, { t: 'unlock', id: i, side: 1, seat: 0 }); assert.equal(openSides(s.cards[i]), 3); assert.equal(face(d, s.cards[i]).name, d.name); assert.ok((s.trig || []).some(t => t.i === i && t.n === 100)); assert.ok(s.trig.length >= had + 2);
  s = go(s, { t: 'unlock', id: i, side: 0, hand: true, seat: 0 }); assert.equal(openSides(s.cards[i]), 2); assert.match(last(s), /Locked Funeral Room/); s = go(s, { t: 'unlock', id: i, side: 1, hand: true, seat: 0 }); assert.equal(own(d, s.cards[i]).length, 0); s = go(s, { t: 'move', ids: [i], to: 'graveyard', seat: 0 }); assert.equal(openSides(s.cards[i]), 0); assert.match(glow(1), /lit_ first.*|shut_ second/); assert.match(glow(3), /whole/);
});
test('quick clicks on a life total are one line, and one gain', () => {
  let s = game(); const w = put(s, 0, 'pride'), n = s.log.length; const hit = (d, run) => { s = go(s, { t: 'life', seat: 0, d, run }); }; hit(-1, 'a'); hit(-1, 'a'); hit(-1, 'a'); assert.equal(s.log.length, n + 1); assert.equal(last(s), 'Life -3 (37)'); hit(3, 'a'); assert.equal(s.log.length, n); hit(1, 'b'); hit(1, 'b'); assert.equal(last(s), 'Life +2 (42)'); assert.equal((s.trig || []).filter(t => t.i === w).length, 1); hit(-1, 'c'); assert.equal(s.log.length, n + 2); s = go(s, { t: 'life', seat: 0, d: -1 }); assert.equal(s.log.length, n + 3);
});
test('cards placed by hand', () => { let s = game(); const a = put(s, 0, 'bear'), b = put(s, 0, 'bear'); s = go(s, { t: 'layout', seat: 0, free: true, at: { [a]: .2, [b]: 7 } }); assert.deepEqual([s.seats[0].free, s.cards[a].at, s.cards[b].at], [true, .2, 1]); s = go(s, { t: 'order', ids: [a], seat: 0, row: 0, at: { [a]: .6 } }); assert.equal(s.cards[a].at, .6); s = go(s, { t: 'layout', seat: 0, free: false, ids: [b, a] }); assert.deepEqual([s.cards[a].at, s.seats[0].battlefield], [null, [b, a]]); });

/* ---------- with friends ---------- */
const quick = (f, ms) => { if (ms < 1000) { f(); return () => {}; } const t = setTimeout(f, ms); return () => clearTimeout(t); };
function table(names) {
  const own_ = k => { const cards = {}; [['land', 'Island', 'Basic Land', ''], ['bear', 'Bear', 'Creature', 'Haste'], ['thief', 'Thief of Sanity', 'Creature', defs.thief.text]].forEach(([i, name, type, text]) => { cards[k + i] = { id: k + i, name: k + ' ' + name, type, text, cost: '{1}', cmc: 1, p: '2', q: '2' }; }); return { id: k, name: k, commanders: [], main: [].concat(Array(35).fill(k + 'land'), Array(64).fill(k + 'bear')), cards, tokens: [] }; };
  let seed = 1; const roll = n => { seed = (seed * 48271) % 2147483647; return seed % n; }, box = {}, all = names.map((n, k) => (k ? 't' + k : 'host')), R = newRoom('test', names[0]), raw = [], room = openRoom(R, (t, m) => { const x = JSON.parse(JSON.stringify(m)); (box[t] = box[t] || {})[x.k] = x; raw.push([t, JSON.stringify(m)]); }, () => {}, roll, quick);
  all.forEach((t, k) => { room.join(t, names[k]); room.handle(t, { k: 'deck', deck: own_('abc'[k]) }); }); room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true }); const act = (k, ...a) => room.handle(all[k], { k: 'act', acts: a }); all.forEach((t, k) => act(k, { t: 'keep', seat: k, ids: [] })); return { R, box, all, act, raw, room, say: (k, m) => room.handle(all[k], m), see: k => box[all[k]].state };
}
test('with friends: only the one who may look sees the cards, after the owner says yes', () => {
  const o = table(['Ana', 'Bob', 'Cy']), top = () => o.R.g.seats[1].library.slice(0, 3); o.act(0, { t: 'dig', seat: 0, foe: 1, n: 3 }); assert.ok(!o.R.g.todo, 'not without asking'); o.say(0, { k: 'delve', seat: 1, n: 3 }); assert.deepEqual(o.box.t1.want, { k: 'want', p: 0, n: 3 }); assert.ok(!o.box.t2.want); o.say(2, { k: 'grant', p: 0, yes: true }); assert.ok(!o.R.g.todo, 'only the owner can answer');
  o.say(1, { k: 'grant', p: 0, yes: false }); assert.ok(!o.R.g.todo); assert.match(o.box.host.no.text, /said no/); o.say(1, { k: 'grant', p: 0, yes: true }); assert.ok(!o.R.g.todo, 'an old request can\u2019t be answered twice');
  const T = Date.now; Date.now = () => T() + 60000; o.say(0, { k: 'delve', seat: 1, n: 3 }); Date.now = T; const ids = top(); o.say(1, { k: 'grant', p: 0, yes: true }); assert.equal(o.R.g.todo.what, 'dig'); assert.deepEqual(o.see(0).state.todo.ids, ids); assert.ok(ids.every(i => o.see(0).state.cards[i])); assert.ok([1, 2].every(k => !(o.see(k).state.todo.ids || []).length)); assert.ok(ids.every(i => !o.see(2).state.cards[i]));
  o.act(1, { t: 'decide', k: o.R.g.todo.k, seat: 1, free: true, top: ids }); assert.ok(o.R.g.todo); o.act(0, { t: 'decide', k: o.R.g.todo.k, seat: 0, free: true, veil: [ids[0]], graveyard: ids.slice(1), may: true }); assert.ok(!o.R.g.todo); const i = ids[0], at = k => o.see(k).state.cards[i]; assert.notEqual(at(0).d, DOWN.id); assert.equal(at(1).d, DOWN.id, 'not even its owner'); assert.equal(at(2).d, DOWN.id); assert.ok(at(1).down);
  o.act(1, { t: 'mill', n: 2, to: 'exile', down: true, seat: 0, by: 1 }); assert.equal(o.R.g.seats[0].exile.length, 0); const h = o.R.g.seats[1].hand[0]; o.act(1, { t: 'move', ids: [h], to: 'exile', down: true, by: 2, seat: 1 }); assert.equal(o.R.g.cards[h].eyes, 1, 'who did it is up to the host'); assert.equal(o.see(2).state.cards[h].d, DOWN.id); const x = o.R.g.seats[1].hand[0]; o.act(1, { t: 'ability', id: x, seat: 1, fx: [{ k: 'ask', what: 'dig', n: 5, to: 0, who: { seat: 0 } }], text: 'x' }); assert.ok(!o.R.g.todo);
});
test('face down for nobody: not even someone watching sees it', () => {
  const o = table(['Ana', 'Bob']); o.room.handle('host', { k: 'door', lock: false }); const g = o.R.g = structuredClone(o.R.g), i = g.seats[0].hand.pop(); Object.assign(g.cards[i], { z: 'exile', down: true, eyes: -1 }); g.seats[0].exile.push(i); o.room.watch && o.room.watch('fan', 'Fay'); o.act(0, { t: 'life', seat: 0, d: 1 });
  ['host', 't1', 'fan'].forEach(t => { if (t !== 'fan' || o.box.fan) assert.equal(o.box[t].state.state.cards[i].d, DOWN.id, t); }); assert.ok(o.box.fan && o.box.fan.state, 'someone is watching');
});
test('undo takes back a whole run of clicks', () => { const o = table(['Ana', 'Bob']), l = o.R.g.seats[0].life; [1, 1, 1].forEach(() => o.act(0, { t: 'life', seat: 0, d: -1, run: 'r' })); assert.equal(o.R.g.seats[0].life, l - 3); o.say(0, { k: 'undo' }); assert.equal(o.R.g.seats[0].life, l); });
