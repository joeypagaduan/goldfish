import test from 'node:test'; import assert from 'node:assert/strict';
import { STEPS, SACS, stopAt, turned, spend, tidyStops, leaves } from '../js/steps.js';
import { newGame, reduce, amount } from '../js/engine.js';
import { parse, aimed } from '../js/spells.js'; import { read } from '../js/read.js'; import { gameOk, moveOk } from '../js/guard.js';
import { newRoom, openRoom } from '../js/room.js';

test('a stop: once, every turn, off', () => {
  let l = turned([], 1, 'end', 5); assert.ok(stopAt(l, 1, 'end', 5)); assert.ok(!stopAt(l, 0, 'end', 5)); l = spend(l, 1, 'end', 5); assert.ok(stopAt(l, 1, 'end', 5), 'taking it back pauses again'); assert.ok(!stopAt(l, 1, 'end', 7)); assert.equal(turned(l, 1, 'end', 5).length, 1); assert.equal(turned(l, 1, 'end', 5)[0].u, undefined, 'used, so a click sets it again');
  l = turned(turned([], 1, 'end', 5), 1, 'end', 5); assert.ok(l[0].e); l = spend(l, 1, 'end', 5); assert.ok(stopAt(l, 1, 'end', 99)); assert.deepEqual(turned(l, 1, 'end', 5), []);
  assert.deepEqual(tidyStops([{ s: 9, p: 'end' }, { s: 0, p: 'x' }, null, { s: 0, p: 'end', e: 1 }, { s: 0, p: 'end' }], 2), [{ s: 0, p: 'end' }]); assert.deepEqual(tidyStops('x', 2), []);
});
const D = {}, C = (id, type, x = {}) => { D[id] = Object.assign({ id, name: id, type, text: '', cost: '{1}', cmc: 1 }, x); return id; };
C('Land', 'Basic Land — Swamp', { cost: '', cmc: 0 }); C('Bear', 'Creature — Bear', { p: '2', q: '2' }); C('Rock', 'Artifact'); C('Golem', 'Artifact Creature — Golem', { p: '3', q: '3', cmc: 3 }); C('Aura', 'Enchantment', { cmc: 4 }); C('Walker', 'Planeswalker — X', { cmc: 4, loyalty: '3' });
const base = bot => { let s = newGame([{ name: 'A', kind: 'deck', deck: { commanders: [], main: Array(60).fill('Land') } }, { name: 'B', kind: 'deck', bot: bot ? { aggro: 1, inter: 0 } : null, deck: { commanders: [], main: Array(60).fill('Land'), lands: ['Land'] } }], { format: 'sixty', life: 20, seed: 3, first: 0 }); [0, 1].forEach(p => { if (!s.seats[p].kept) s = reduce(s, { t: 'keep', seat: p, ids: [] }, D); }); return s; };
const put = (s, p, d) => { s = structuredClone(s); const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z: 'battlefield', tapped: false, face: 0, down: false, counters: {}, mod: [0, 0], att: null, row: null, token: false, cmd: false, since: -1 }; s.seats[p].battlefield.push(i); return [s, i]; };
const field = (s, p) => s.seats[p].battlefield.map(i => s.cards[i].d).sort();

test('every kind of sacrifice is read from a card', () => {
  const one = t => { const r = parse(t, 0, {}); assert.deepEqual(r.left, [], t); assert.equal(r.fx.length, 1, t); return r.fx[0]; };
  Object.entries({ 'each player sacrifices a land.': ['land', 1], 'target player sacrifices an enchantment.': ['enchantment', 1], 'each opponent sacrifices a nonland permanent of their choice.': ['nonland permanent', 1], 'target opponent sacrifices two lands.': ['land', 2], 'each opponent sacrifices an artifact or enchantment.': ['artifact or enchantment', 1], 'target opponent sacrifices a creature or planeswalker.': ['creature or planeswalker', 1], 'each opponent sacrifices a nontoken creature.': ['nontoken creature', 1], 'each opponent sacrifices two permanents.': ['permanent', 2], 'sacrifice a land.': ['land', 1], 'target player sacrifices a creature.': [undefined, 1], 'each opponent sacrifices three creatures.': [undefined, 3] }).forEach(([t, [w, n]]) => { const f = one(t); assert.equal(f.k, 'edict', t); assert.equal(f.what, w, t); assert.equal(f.n, n, t); });
  const all = read({ name: 'Smallpox', type: 'Sorcery', cost: '{B}{B}', text: 'Each player sacrifices a land.' }).spell[0][0]; assert.deepEqual([all.k, all.what, all.all], ['edict', 'land', true]);
  assert.equal(amount(1, 'enchantment'), 'an enchantment'); assert.equal(amount(2, 'artifact or enchantment'), '2 artifacts or enchantments');
});
test('the computer gives up what fits, and what it needs least', () => {
  let s = base(true); for (const d of ['Land', 'Bear', 'Golem', 'Aura', 'Rock', 'Walker']) [s] = put(s, 1, d); const was = field(s, 1), gone = (what, n = 1) => { const t = reduce(s, { t: 'edict', seat: 1, what, n }, D), l = field(t, 1); assert.ok(gameOk(t)); return was.filter(d => { const k = l.indexOf(d); if (k < 0) return true; l.splice(k, 1); return false; }); };
  assert.deepEqual(gone('land'), ['Land']); assert.deepEqual(gone('enchantment'), ['Aura']); assert.deepEqual(gone('planeswalker'), ['Walker']); assert.deepEqual(gone('creature'), ['Bear']); assert.deepEqual(gone('artifact'), ['Rock']); assert.deepEqual(gone('nonland permanent'), ['Rock']); assert.deepEqual(gone('creature', 2), ['Bear', 'Golem']); assert.deepEqual(gone('token'), []); SACS.forEach(w => { assert.ok(moveOk({ t: 'edict', seat: 1, what: w, n: 1 }, 2), w); gone(w); }); assert.ok(!moveOk({ t: 'edict', seat: 1, what: 'soul', n: 1 }, 2)); assert.ok(!moveOk({ t: 'edict', seat: 1, what: 'land', n: 0 }, 2));
});
test('a person chooses, and only something that fits', () => {
  let s = base(false), a, b, c; [s, a] = put(s, 1, 'Land'); [s, b] = put(s, 1, 'Aura'); [s, c] = put(s, 1, 'Rock'); s = reduce(s, { t: 'edict', seat: 1, what: 'nonland permanent', n: 1 }, D); const q = s.seats[1].owe[0]; assert.equal(q.n, 1); assert.ok(gameOk(s));
  assert.equal(reduce(s, { t: 'sac', seat: 1, ids: [a], owe: q.k }, D), s, 'a land doesn’t count'); assert.equal(reduce(s, { t: 'sac', seat: 1, ids: [b, c], owe: q.k }, D), s, 'one is enough'); const t = reduce(s, { t: 'sac', seat: 1, ids: [b], owe: q.k }, D); assert.equal(t.cards[b].z, 'graveyard'); assert.deepEqual(t.seats[1].owe, []); assert.deepEqual(reduce(s, { t: 'waive', seat: 1, k: q.k }, D).seats[1].owe, []);
  s = base(false); const u = reduce(s, { t: 'edict', seat: 1, what: 'land', n: 2 }, D); assert.equal(u.seats[1].owe, undefined, 'nothing to give up');
  const r = parse('each player sacrifices a land.', 0, {}); assert.deepEqual(aimed(s, 0, r, []).map(f => f.to), [0, 1]);
});

/** A live table. Steps that go by on their own do so at once. */
function table(n) {
  const box = {}, names = ['Ana', 'Bob', 'Cy'].slice(0, n), all = names.map((x, k) => (k ? 't' + k : 'host')), R = newRoom('test', 'Ana'), trail = []; let r = 0;
  const room = openRoom(R, (t, m) => { if (m.k === 'state' && t === 'host') { const x = m.state.turn, k = x.seat + x.phase; if (m.state.started && trail[trail.length - 1] !== k) trail.push(k); } (box[t] = box[t] || {})[m.k] = JSON.parse(JSON.stringify(m)); }, () => {}, () => 0, (f, ms) => { if (ms < 1000) f(); return () => {}; });
  const deck = { id: 'd', name: 'D', commanders: [], main: Array(40).fill('Land').concat(Array(20).fill('Bear')), tokens: [], cards: D }; all.forEach((t, k) => { room.join(t, names[k]); room.handle(t, { k: 'deck', deck }); }); room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true });
  const o = { R, room, trail, act: (k, ...a) => room.handle(all[k], { k: 'act', acts: a }), say: (k, m) => room.handle(all[k], m), see: k => box[all[k]].state, no: k => (box[all[k]].no || {}).text, ok: k => room.handle(all[k], { k: 'ok', key: box[all[k]].state.live.key }), stop: (k, ...l) => room.handle(all[k], { k: 'stops', list: l }) };
  all.forEach((t, k) => o.act(k, { t: 'keep', seat: k, ids: [] })); return o;
}
test('live: every turn goes through every step', () => {
  const o = table(2), T = () => o.R.g.turn; assert.equal(T().phase, 'main1', 'two players: no first draw'); o.trail.length = 0; o.act(0, { t: 'nextTurn' }); assert.equal(o.see(1).live.what, 'end'); o.ok(1); assert.deepEqual(o.trail, ['0combat', '0main2', '0end', '1upkeep', '1draw']); assert.equal(T().drew, false, 'turn one is drawn by hand'); o.act(1, { t: 'nextTurn' }); assert.match(o.no(1), /Draw/);
  o.act(1, { t: 'draw', seat: 1 }); assert.equal(T().phase, 'main1'); o.trail.length = 0; o.act(1, { t: 'phase', to: 'end', seat: 1 }); assert.deepEqual(o.trail, ['1combat', '1main2', '1end']); assert.equal(o.see(0).live.what, ''); o.act(1, { t: 'nextTurn' }); o.ok(0); assert.deepEqual([T().seat, T().phase], [0, 'main1']); assert.ok(T().drew);
});
test('live: a pause holds that step open for one player', () => {
  const o = table(3), T = () => o.R.g.turn, now = () => T().seat + T().phase; o.stop(1, { s: 0, p: 'main2' }, { s: 0, p: 'end' }); assert.equal(o.see(1).live.stops.length, 2); assert.deepEqual(o.see(2).live.stops, [], 'nobody else is told'); o.act(0, { t: 'draw', seat: 0 }); o.act(0, { t: 'nextTurn' });
  assert.equal(now(), '0main2'); assert.equal(o.see(1).live.what, 'step'); assert.deepEqual(o.see(1).live.need, [1]); assert.deepEqual(o.see(1).live.halted, [1]); o.act(0, { t: 'phase', to: 'end', seat: 0 }); assert.match(o.no(0), /Bob paused/); o.ok(2); assert.equal(now(), '0main2'); o.act(1, { t: 'life', seat: 1, d: 1 }); assert.equal(now(), '0main2'); o.ok(1);
  assert.equal(now(), '0end'); assert.deepEqual(o.see(1).live.halted, [1]); o.ok(2); assert.equal(now(), '0end'); o.ok(1); assert.deepEqual([T().seat, T().phase], [1, 'draw']); assert.ok(o.R.seats[1].stops.every(x => x.u != null), 'both used up');
  // the next player's upkeep, before they draw
  o.stop(0, { s: 1, p: 'draw' }, { s: 2, p: 'upkeep', e: true }); const hand = p => o.R.g.seats[p].hand.length; o.act(1, { t: 'draw', seat: 1 }); assert.equal(now(), '1draw'); o.ok(0); assert.equal(now(), '1main1'); o.act(1, { t: 'nextTurn' }); o.ok(0); const n = hand(2); o.ok(2); assert.equal(now(), '2upkeep'); assert.equal(hand(2), n); assert.equal(o.see(0).live.what, 'step'); o.ok(0); assert.equal(now(), '2draw'); assert.ok(o.R.seats[0].stops.some(x => x.e));
});
test('live: combat, taking a move back, and changing your mind', () => {
  const o = table(2), now = () => o.R.g.turn.seat + o.R.g.turn.phase; o.stop(1, { s: 0, p: 'combat' }); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(now(), '0combat'); assert.equal(o.see(1).live.what, 'step'); o.act(0, { t: 'attack', seat: 0, list: [] }); assert.match(o.no(0), /paused/); o.stop(1); assert.equal(o.see(1).live.what, '', 'no longer wanted');
  o.act(0, { t: 'nextTurn' }); assert.equal(now(), '0end'); o.say(0, { k: 'undo' }); assert.equal(now(), '0combat', 'back to before the click'); o.stop(1, { s: 0, p: 'main2' }); o.act(0, { t: 'nextTurn' }); assert.equal(now(), '0main2'); o.ok(1); assert.equal(now(), '0end'); o.say(0, { k: 'undo' }); o.act(0, { t: 'nextTurn' }); assert.equal(now(), '0main2', 'and it pauses there again');
  o.stop(0, { s: 1, p: 'end' }, { s: 0, p: 'main1' }); o.stop(1); assert.equal(now(), '0end'); o.ok(1); o.act(1, { t: 'draw', seat: 1 }); o.stop(1, { s: 1, p: 'combat' }); o.act(1, { t: 'nextTurn' }); assert.equal(now(), '1combat', 'your own mark stops your own turn'); o.act(1, { t: 'nextTurn' }); assert.equal(now(), '1end');
});
test('live: what a card makes you sacrifice, the table waits for', () => {
  const o = table(2), [g, i] = put(o.R.g, 1, 'Bear'); o.R.g = g; o.act(0, { t: 'edict', seat: 1, what: 'creature', n: 1 }); const q = o.see(1).state.seats[1].owe[0]; assert.ok(q); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(o.R.g.turn.phase, 'main1'); assert.match(o.no(0), /Bob is/); o.act(0, { t: 'sac', seat: 1, ids: [i], owe: q.k }); o.act(0, { t: 'waive', seat: 1, k: q.k }); assert.match(o.no(0), /Only Bob/); o.act(1, { t: 'sac', seat: 1, ids: [i], owe: q.k }); assert.equal(o.R.g.cards[i].z, 'graveyard'); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(o.R.g.turn.phase, 'combat', 'and then the turn goes on');
});
test('leaving a step', () => { const s = { turn: { phase: 'combat', fought: false } }; assert.ok(leaves(s, { t: 'attack' })); assert.ok(leaves(s, [{ t: 'phase', to: 'main2' }])); assert.ok(!leaves(s, { t: 'phase', to: 'main1' })); assert.ok(!leaves(s, { t: 'cast' })); assert.equal(STEPS.length, 6); });
