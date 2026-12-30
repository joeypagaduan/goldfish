// Time to respond before a turn moves on, fast-forward, and the fuse everyone sees.
import test from 'node:test'; import assert from 'node:assert/strict';
import { newRoom, openRoom } from '../js/room.js'; import { messageOk } from '../js/guard.js'; import { wantsStep as wants, allowed } from '../js/steps.js';
const T = { land: ['Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)', ''], bear: ['Bear', 'Creature \u2014 Bear', '', '{U}'], zap: ['Zap', 'Instant', 'Draw a card.', '{U}'] };
const deck = k => { const cards = {}; Object.entries(T).forEach(([i, [name, type, text, cost]]) => { cards[k + i] = { id: k + i, name, type, text, cost, cmc: cost ? 1 : 0, p: '2', q: '2' }; }); return { id: k, name: k, commanders: [], main: [].concat(Array(60).fill(k + 'land'), Array(38).fill(k + 'bear'), k + 'zap'), cards, tokens: [] }; };
const quick = (f, t) => { if (t < 1000) { f(); return () => {}; } const x = setTimeout(f, t); return () => clearTimeout(x); };
function table(names, prefs = {}) {
  let seed = 1; const roll = n => { seed = (seed * 48271) % 2147483647; return seed % n; }, box = {}, all = names.map((n, k) => (k ? 't' + k : 'host')), R = newRoom('test', names[0]), room = openRoom(R, (t, m) => { const x = JSON.parse(JSON.stringify(m)); (box[t] = box[t] || {})[x.k] = x; }, () => {}, roll, quick);
  all.forEach((t, k) => { room.join(t, names[k]); room.handle(t, { k: 'deck', deck: deck('abc'[k]) }); }); room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true }); const say = (k, m) => room.handle(all[k], m), act = (k, ...a) => say(k, { k: 'act', acts: a }); all.forEach((t, k) => say(k, Object.assign({ k: 'prefs' }, prefs)));
  R.g.first = 0; R.g.turn.seat = 0; all.forEach((t, k) => act(k, { t: 'keep', seat: k, ids: [] })); if (R.g.turn.seat !== 0) { R.g = structuredClone(R.g); R.g.turn.seat = 0; } return { R, box, say, act, live: k => box[all[k]].state.live, phase: () => R.g.turn.phase };
}
/** Gives Bob an instant and a land to cast it with. */
const arm = (o, p) => { const g = o.R.g = structuredClone(o.R.g); [['zap', 'hand'], ['land', 'battlefield']].forEach(([d, z]) => { const i = 'x' + g.nextId++; g.cards[i] = { i, d: 'abc'[p] + d, o: p, c: p, z, tapped: false, face: 0, down: false, counters: {}, mod: [0, 0], att: null, row: null, token: false, cmd: false, since: -1 }; g.seats[p][z].push(i); }); return g.seats[p].hand.at(-1); };
const main = o => { if (o.phase() !== 'main1') { o.R.g = structuredClone(o.R.g); o.R.g.turn.phase = 'main1'; o.R.g.turn.drew = true; o.R.gate = ''; o.R.walk = null; } };

test('a step waits for someone who could respond, and for nobody else', () => {
  const o = table(['Ana', 'Bob', 'Cy'], { prio: 0 }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(o.phase(), 'main1'); assert.equal(o.live(0).what, 'step'); assert.deepEqual(o.live(0).need, [1], 'Cy has nothing'); assert.deepEqual(o.live(1).halted, [], 'nobody marked it');
  o.say(1, { k: 'ok', key: o.live(1).key }); assert.equal(o.phase(), 'combat'); assert.equal(o.live(0).what, 'step', 'and again before attackers'); o.say(1, { k: 'ok', key: o.live(1).key }); assert.equal(o.live(0).what, '');
});
test('casting something there gives everyone a chance, then the step waits again only if it has to', () => {
  const o = table(['Ana', 'Bob'], { prio: 0 }); main(o); const z = arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); o.act(1, { t: 'tap', ids: [o.R.g.seats[1].battlefield[0]], seat: 1 }, { t: 'cast', id: z, seat: 1 }); assert.equal(o.live(0).what, 'stack'); assert.deepEqual(o.live(0).need, [0]); o.say(0, { k: 'ok', key: o.live(0).key }); assert.equal(o.R.g.stack.length, 0); assert.equal(o.R.g.cards[z].z, 'graveyard'); assert.equal(o.phase(), 'combat', 'nothing left to respond with, so it moved on');
});
test('fast-forward passes the steps, but never a spell or a step you marked', () => {
  const o = table(['Ana', 'Bob'], { prio: 0, ff: true }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(o.phase(), 'combat'); assert.equal(o.live(0).what, ''); const z = arm(o, 0); o.act(0, { t: 'cast', id: z, seat: 0 }); assert.equal(o.live(1).what, 'stack'); assert.deepEqual(o.live(1).need, [1]);
  const q = table(['Ana', 'Bob'], { prio: 0, ff: true }); main(q); q.say(1, { k: 'stops', list: [{ s: 0, p: 'main1' }] }); q.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(q.phase(), 'main1'); assert.deepEqual(q.live(1).halted, [1]);
  const f = table(['Ana', 'Bob'], { prio: 0 }); main(f); arm(f, 1); f.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(f.phase(), 'main1'); f.say(1, { k: 'prefs', prio: 0, ff: true }); assert.equal(f.phase(), 'combat', 'pressing it in the middle of one lets it go on');
});
test('only at combat and the end step, or only where marked', () => { const o = table(['Ana', 'Bob'], { prio: 1 }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(o.phase(), 'combat'); assert.equal(o.live(0).what, 'step'); const n = table(['Ana', 'Bob'], { prio: 2 }); main(n); arm(n, 1); n.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(n.live(0).what, ''); assert.ok(wants(0, 'upkeep') && !wants(0, 'untap') && !wants(0, 'draw') && wants(1, 'end') && !wants(1, 'main1') && !wants(2, 'end')); });
test('everyone sees the fuse of whoever is asked, and nobody can fake one', () => {
  const o = table(['Ana', 'Bob'], { prio: 0 }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); const key = o.live(1).key; o.say(0, { k: 'burn', key, ms: 5000 }); assert.ok(!o.box.t1.burn); o.say(1, { k: 'burn', key: 'x', ms: 5000 }); assert.ok(!o.box.host.burn); o.say(1, { k: 'burn', key, ms: 8000 }); assert.deepEqual(o.box.host.burn, { k: 'burn', p: 1, key, ms: 8000 }); assert.ok(messageOk(o.box.host.burn)); assert.ok(!messageOk({ k: 'burn', p: 1, key, ms: 1e9 })); assert.ok(allowed('idle', 1) > 2550 && allowed('able', 1) > 20000 && allowed('step', 1) > 8000, 'longer than it was');
});
const ok = (o, p, auto) => o.say(p, { k: 'ok', key: o.live(p).key, auto });
test('players answer in turn order, and nobody still to come hears who passed', () => {
  const o = table(['Ana', 'Bob', 'Cy']); main(o); const z = arm(o, 0); arm(o, 2); o.act(0, { t: 'cast', id: z, seat: 0 }); const key = o.live(1).key;
  assert.deepEqual(o.live(0).need, [1]); assert.deepEqual(o.live(1).need, [1]); assert.equal(o.live(1).later, false); assert.deepEqual(o.live(2).need, []); assert.equal(o.live(2).later, true);
  o.say(1, { k: 'burn', key, ms: 5000 }); assert.ok(o.box.host.burn); assert.ok(!o.box.t2.burn, 'not who is thinking either'); o.say(2, { k: 'burn', key, ms: 5000 }); assert.equal(o.box.host.burn.p, 1, 'and not before their turn');
  ok(o, 1); assert.deepEqual(o.live(1).need, [2], 'having passed, Bob sees who is left'); assert.deepEqual(o.live(2).need, [2]); assert.equal(o.R.g.stack.length, 1); ok(o, 2); assert.equal(o.R.g.stack.length, 0);
});
test('passing ahead of time stays hidden until your turn to answer', () => {
  const o = table(['Ana', 'Bob', 'Cy']); main(o); const z = arm(o, 0); o.act(0, { t: 'cast', id: z, seat: 0 }); const seen = JSON.stringify(o.live(1)), rest = JSON.stringify(o.live(0)); ok(o, 2); assert.equal(o.live(2).later, false); assert.equal(o.R.g.stack.length, 1); assert.equal(JSON.stringify(o.live(1)), seen); assert.equal(JSON.stringify(o.live(0)), rest); ok(o, 1); assert.equal(o.R.g.stack.length, 0);
});
test('no answering out of turn, or after passing, and a new spell asks everyone again', () => {
  const o = table(['Ana', 'Bob', 'Cy']); main(o); const z = arm(o, 0), b = arm(o, 1), c = arm(o, 2); o.act(0, { t: 'cast', id: z, seat: 0 }); o.act(2, { t: 'cast', id: c, seat: 2 }); assert.match(o.box.t2.no.text, /first/); assert.equal(o.R.g.stack.length, 1);
  ok(o, 1); o.act(1, { t: 'cast', id: b, seat: 1 }); assert.match(o.box.t1.no.text, /passed/); o.act(2, { t: 'cast', id: c, seat: 2 }); assert.equal(o.R.g.stack.length, 2); assert.deepEqual(o.live(0).need, [0], 'from the player after Cy'); assert.equal(o.live(1).later, true); ok(o, 0); o.act(1, { t: 'cast', id: b, seat: 1 }); assert.equal(o.R.g.stack.length, 3);
});
test('a computer passing for you doesn\u2019t take your chance away', () => { const o = table(['Ana', 'Bob', 'Cy']); main(o); const z = arm(o, 0), b = arm(o, 1); o.act(0, { t: 'cast', id: z, seat: 0 }); ok(o, 1, true); o.act(1, { t: 'cast', id: b, seat: 1 }); assert.equal(o.R.g.stack.length, 2); });
test('tapping lands during a step keeps your place, and removing your mark gives it up', () => {
  const o = table(['Ana', 'Bob'], { prio: 0 }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); o.act(1, { t: 'tap', ids: [o.R.g.seats[1].battlefield[0]], seat: 1 }); assert.equal(o.phase(), 'main1'); assert.deepEqual(o.live(0).need, [1]); o.say(1, { k: 'prefs', prio: 2 }); assert.equal(o.phase(), 'combat');
});
test('the time at a step is the same for everyone', () => { assert.equal(new Set([0, 1, 2, 3].map(r => allowed('step', r))).size, 1); assert.ok(allowed('step', 0) >= 10000); });
test('you can move your own cards around your board at any time, and nobody else\u2019s', () => {
  const o = table(['Ana', 'Bob']); main(o); arm(o, 0); arm(o, 1); arm(o, 1); const g = () => o.R.g, [b, c] = g().seats[1].battlefield, a = g().seats[0].battlefield[0];
  o.act(1, { t: 'layout', seat: 1, free: true, at: { [b]: .2 } }); o.act(1, { t: 'order', ids: [b], row: 1, at: { [b]: .8 }, seat: 1 }); assert.deepEqual([g().cards[b].at, g().cards[b].row], [.8, 1]); assert.equal(o.box.host.state.state.cards[b].at, .8, 'everyone sees it'); assert.ok(!o.box.t1.no);
  o.act(1, { t: 'order', ids: [c], row: 2, before: b, seat: 1 }); assert.deepEqual(g().seats[1].battlefield, [c, b]); o.act(1, { t: 'order', ids: [a], row: 2, at: { [a]: .5 }, seat: 1 }); assert.match(o.box.t1.no.text, /control/); o.act(1, { t: 'order', ids: [b], row: 9, seat: 1 }); assert.equal(g().cards[b].row, 1); assert.equal(g().cards[a].at, undefined);
  const life = g().seats[0].life; o.act(0, { t: 'life', seat: 0, d: -1 }); o.act(1, { t: 'order', ids: [b], row: 1, at: { [b]: .1 }, seat: 1 }); assert.ok(o.live(0).undo, 'Ana can still take back that move'); o.say(0, { k: 'undo' }); assert.equal(g().seats[0].life, life);
});
test('the draw step never waits by itself, only where someone marked it', () => {
  const go = marks => { const o = table(['Ana', 'Bob'], { prio: 0 }); main(o); arm(o, 1); if (marks) o.say(1, { k: 'stops', list: [{ s: 0, p: 'draw' }] }); o.R.g = structuredClone(o.R.g); o.R.g.turn.phase = 'draw'; o.act(0, { t: 'phase', to: 'main1', seat: 0 }); return o; };
  const o = go(false); assert.equal(o.phase(), 'main1'); assert.equal(o.live(0).what, ''); const m = go(true); assert.equal(m.phase(), 'draw'); assert.deepEqual(m.live(1).halted, [1]);
});
test('answering a spell with a card isn\u2019t passing: you are asked about the spell again', () => {
  const o = table(['Ana', 'Bob', 'Cy'], { prio: 0 }); main(o); const a = arm(o, 0), z = arm(o, 1); o.act(0, { t: 'cast', id: a, seat: 0 }); assert.deepEqual(o.live(0).need, [1]); o.act(1, { t: 'cast', id: z, seat: 1 }); assert.equal(o.R.g.stack.length, 2); assert.deepEqual(o.live(2).need, [2]); assert.deepEqual(o.live(1).need, [2], 'not whoever just answered');
  o.say(2, { k: 'ok', key: o.live(2).key }); o.say(0, { k: 'ok', key: o.live(0).key }); assert.deepEqual(o.R.g.stack, [a], 'only the answer resolved'); assert.deepEqual(o.live(0).need, [1], 'asked again'); o.say(1, { k: 'ok', key: o.live(1).key }); o.say(2, { k: 'ok', key: o.live(2).key }); assert.equal(o.R.g.stack.length, 0);
});
