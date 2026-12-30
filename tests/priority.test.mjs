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
test('only at combat and the end step, or only where marked', () => { const o = table(['Ana', 'Bob'], { prio: 1 }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(o.phase(), 'combat'); assert.equal(o.live(0).what, 'step'); const n = table(['Ana', 'Bob'], { prio: 2 }); main(n); arm(n, 1); n.act(0, { t: 'phase', to: 'combat', seat: 0 }); assert.equal(n.live(0).what, ''); assert.ok(wants(0, 'upkeep') && !wants(0, 'untap') && wants(1, 'end') && !wants(1, 'main1') && !wants(2, 'end')); });
test('everyone sees the fuse of whoever is asked, and nobody can fake one', () => {
  const o = table(['Ana', 'Bob'], { prio: 0 }); main(o); arm(o, 1); o.act(0, { t: 'phase', to: 'combat', seat: 0 }); const key = o.live(1).key; o.say(0, { k: 'burn', key, ms: 5000 }); assert.ok(!o.box.t1.burn); o.say(1, { k: 'burn', key: 'x', ms: 5000 }); assert.ok(!o.box.host.burn); o.say(1, { k: 'burn', key, ms: 8000 }); assert.deepEqual(o.box.host.burn, { k: 'burn', p: 1, key, ms: 8000 }); assert.ok(messageOk(o.box.host.burn)); assert.ok(!messageOk({ k: 'burn', p: 1, key, ms: 1e9 })); assert.ok(allowed('idle', 1) > 2550 && allowed('able', 1) > allowed('step', 1) && allowed('step', 1) > allowed('idle', 1), 'longer than it was');
});
