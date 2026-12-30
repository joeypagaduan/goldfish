import test from 'node:test'; import assert from 'node:assert/strict';
import { newRoom, openRoom } from '../js/room.js';
import { outcome } from '../js/triggers.js'; import { aimed } from '../js/spells.js'; import { isHuman, drawWaiting } from '../js/engine.js';
const T = { land: ['Swamp', 'Basic Land \u2014 Swamp', '({T}: Add {B}.)', ''], bear: ['Bear', 'Creature \u2014 Bear', '', '{1}{B}', 2, 2], wall: ['Guard', 'Creature \u2014 Wall', 'Whenever this creature blocks, you gain 3 life.', '{B}', 2, 4], hunter: ['Hunter', 'Creature', 'When this creature enters, destroy target creature an opponent controls.', '{2}{B}', 2, 2], priest: ['Priest', 'Creature', 'Whenever another creature dies, each opponent loses 1 life and you gain 1 life.', '{1}{B}', 1, 1], drain: ['Drainer', 'Creature', 'When this creature enters, each opponent loses 5 life.', '{2}{B}', 2, 2], murder: ['Murder', 'Instant', 'Destroy target creature.', '{1}{B}'], note: ['Notes', 'Sorcery', 'Draw two cards.', '{2}{B}'], boss: ['Boss', 'Legendary Creature', 'Trample', '{3}{B}', 5, 5] };
const deck = (k, main) => { const cards = {}; Object.entries(T).forEach(([i, [name, type, text, cost, p, q]]) => { cards[k + i] = { id: k + i, name: k + ' ' + name, type, text, cost, cmc: (cost.match(/\d+/g) || []).reduce((n, x) => n + +x, 0) + (cost.match(/B/g) || []).length, p: p == null ? null : String(p), q: q == null ? null : String(q) }; }); return { id: k, name: k + ' deck', commanders: [k + 'boss'], main: (main || [['land', 38], ['bear', 14], ['wall', 8], ['hunter', 8], ['priest', 6], ['drain', 6], ['murder', 12], ['note', 7]]).flatMap(([i, n]) => Array(n).fill(k + i)), tokens: [], cards }; };
let seed = 7; const roll = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
/** A table with some people and some computer opponents. tick() lets the next one move. */
function table(people, bots, o = {}) {
  const box = {}, R = newRoom('test', people[0]), all = people.map((n, k) => (k ? 't' + k : 'host')); let jobs = [];
  const room = openRoom(R, (t, m) => { const x = JSON.parse(JSON.stringify(m)); (box[t] = box[t] || {})[x.k] = x; if (x.k === 'over') (box[t].overs = box[t].overs || []).push(x); }, () => {}, roll, (f, ms) => { const j = { f, ms }; jobs.push(j); return () => { jobs = jobs.filter(x => x !== j); }; });
  all.forEach((t, k) => { assert.equal(room.join(t, people[k]), k); room.handle(t, { k: 'deck', deck: deck('abcd'[k], o.main) }); }); room.handle('host', { k: 'setup', max: 5 }); for (let k = 0; k < bots; k++) room.handle('host', { k: 'bot', deck: deck('wxyz'[k], o.botMain), aggro: 2, inter: o.inter == null ? 2 : o.inter });
  const h = { R, room, box, all, say: (k, m) => room.handle(all[k], m), act: (k, ...a) => room.handle(all[k], { k: 'act', acts: a }), see: k => box[all[k]].state, tick: () => { const j = jobs.shift(); if (j) j.f(); return !!j; }, jobs: () => jobs.length };
  h.ok = k => h.say(k, { k: 'ok', key: h.see(k).live.key }); h.run = (n = 200) => { while (n-- && h.tick()); }; h.go = () => { room.handle('host', { k: 'start' }); room.handle('host', { k: 'begin', yes: true }); all.forEach((t, k) => h.act(k, { t: 'keep', seat: k, ids: [] })); };
  h.turn = p => { const g = R.g = structuredClone(R.g); g.turn.seat = p; g.turn.phase = 'main1'; g.turn.drew = true; g.turn.land = true; g.trig = []; g.hung = []; g.seats.forEach((x, q) => { if (q >= all.length) x.hand.splice(0).forEach(i => { g.cards[i].z = 'library'; x.library.push(i); }); }); R.ending = false; };
  h.put = (p, d, z = 'battlefield') => { const g = R.g = structuredClone(R.g), i = 'x' + g.nextId++; g.cards[i] = { i, d, o: p, c: p, z, tapped: false, face: 0, down: false, counters: {}, mod: [0, 0], att: null, row: null, token: false, cmd: false, since: -1 }; g.seats[p][z].push(i); return i; };
  return h;
}

test('computer opponents: only the host seats them, and they can be removed again', () => {
  const o = table(['Ana', 'Bob'], 2), l = () => o.box.t1.room.seats; assert.deepEqual(l().map(x => x.name), ['Ana', 'Bob', 'Computer', 'Computer 2']); assert.deepEqual(l()[2].bot, { aggro: 2, inter: 2 }); assert.ok(l()[2].on);
  o.say(1, { k: 'bot', deck: deck('q'), aggro: 1, inter: 1 }); assert.equal(o.R.seats.length, 4); o.say(0, { k: 'bot', deck: { main: [], cards: {} } }); assert.match(o.box.host.no.text, /empty/); assert.equal(typeof o.room.join('bot:1', 'Eve'), 'string', 'nobody can take its place');
  o.say(0, { k: 'kick', seat: 2 }); assert.deepEqual(l().map(x => x.name), ['Ana', 'Bob', 'Computer 2']); o.say(0, { k: 'bot', deck: deck('w'), aggro: 9, inter: 'x' }); assert.deepEqual(o.R.seats[3].bot, { aggro: 1, inter: 1 }); o.say(0, { k: 'bot', deck: deck('w') }); o.say(0, { k: 'bot', deck: deck('w') }); assert.equal(o.R.seats.length, 5); assert.match(o.box.host.no.text, /free seat/);
});
test('its hand stays hidden, and its spells wait for every person', () => {
  const o = table(['Ana', 'Bob'], 1, { inter: 0 }); o.go(); o.turn(2); for (let k = 0; k < 4; k++) o.put(2, 'wland'); o.put(2, 'wbear', 'hand'); o.say(0, { k: 'hold', on: true }); assert.ok(o.see(1).state.seats[2].hand.every(x => x === null)); assert.ok(!JSON.stringify(o.see(1).state.cards).includes('wbear')); o.run(20); assert.equal(o.R.g.stack.length, 0, 'it waits while someone holds'); o.say(0, { k: 'hold', on: false });
  o.run(); assert.equal(o.R.g.stack.length, 1); assert.deepEqual(o.see(0).live.need, [0]); assert.ok(o.see(1).live.later); o.ok(0); o.run(); assert.equal(o.R.g.stack.length, 1); assert.deepEqual(o.see(1).live.need, [1]); o.ok(1); assert.equal(o.R.g.stack.length, 0); o.act(1, { t: 'discard', seat: 2 }); assert.equal(o.box.t1.no, undefined); o.act(1, { t: 'fire', k: 1, seat: 2 }); assert.match(o.box.t1.no.text, /Only Computer/);
});
test('it blocks, and a person deals the damage', () => {
  const o = table(['Ana', 'Bob'], 1, { inter: 0 }); o.go(); o.turn(0); const a = o.put(0, 'abear'), b = o.put(2, 'wwall'), c = o.put(0, 'abear'); o.act(0, { t: 'attack', seat: 0, list: [{ id: a, to: 2 }, { id: c, to: 1 }] }, { t: 'blocked', seat: 0 }); assert.equal(o.R.g.combat.step, 'declare'); assert.equal(o.see(1).live.what, ''); while (o.R.g.combat.step === 'declare' && o.tick()); assert.equal(o.R.g.combat.step, 'damage'); assert.deepEqual(o.R.g.combat.atk[0].by, [b]);
  o.act(0, { t: 'damage', seat: 0 }); assert.ok(o.R.g.combat); o.run(); assert.equal(o.R.g.seats[2].life, 43, 'its block trigger happened'); o.ok(1); o.act(0, { t: 'damage', seat: 0 }); assert.equal(o.R.g.combat, null); assert.equal(o.R.g.seats[1].life, 38);
});
test('it attacks: everyone answers, then it deals the damage and ends its turn', () => {
  const o = table(['Ana', 'Bob'], 1, { inter: 0 }); o.go(); o.turn(2); o.put(2, 'wbear'); o.put(2, 'wbear'); o.say(0, { k: 'prefs', pace: 2 }); o.say(0, { k: 'hold', on: true }); o.say(0, { k: 'hold', on: false }); o.run(); const g = () => o.R.g; assert.ok(g().combat); const to = g().combat.atk[0].to; assert.deepEqual(o.see(0).live.need, [0, 1]); o.ok(0); o.ok(1); o.run(); assert.equal(g().combat, null); assert.equal(g().seats[to].life, 36); assert.equal(o.see(0).live.what, 'end'); o.ok(0); o.ok(1); assert.equal(g().turn.seat, 0);
});
test('a trigger that affects someone else waits for them, and can be answered or countered', () => {
  const o = table(['Ana', 'Bob', 'Cy'], 0); o.go(); o.turn(0); const v = o.put(1, 'bbear'), fire = (aims) => { const x = o.R.g.trig.find(y => y.seat === 0), r = outcome(x, o.R.defs, () => '').r; o.act(0, { t: 'fire', k: x.k, seat: 0, fx: aimed(o.R.g, 0, r, aims ? [aims] : []), aims: (aims || []).map(i => ({ i, z: 'battlefield' })), left: [] }); };
  const play = d => { const i = o.put(0, d, 'hand'); o.act(0, { t: 'cast', id: i, seat: 0 }); o.ok(1); o.ok(2); return i; };
  play('ahunter'); fire([v]); assert.equal(o.see(1).live.what, 'trig'); assert.deepEqual(o.see(1).live.need, [1]); assert.equal(o.see(1).state.hung.length, 1); assert.equal(o.R.g.cards[v].z, 'battlefield'); o.act(0, { t: 'nextTurn' }); assert.match(o.box.host.no.text, /still waiting/);
  // a response goes first, and then the trigger is asked about again
  const m = o.put(1, 'bmurder', 'hand'); o.act(1, { t: 'cast', id: m, seat: 1 }); assert.equal(o.see(2).live.what, 'stack'); o.ok(0); o.ok(2); assert.equal(o.R.g.stack.length, 0); assert.equal(o.see(1).live.what, 'trig'); o.ok(1); o.ok(2); assert.equal(o.R.g.cards[v].z, 'graveyard'); assert.equal(o.R.g.hung.length, 0);
  const w = o.put(1, 'bbear'); play('ahunter'); fire([w]); o.say(0, { k: 'stop', key: o.see(0).live.key }); assert.equal(o.R.g.hung.length, 1, 'not by its own player'); o.say(2, { k: 'stop', key: o.see(2).live.key }); assert.equal(o.R.g.hung.length, 1, 'not before their turn to answer'); o.ok(1); o.say(2, { k: 'stop', key: o.see(2).live.key }); assert.equal(o.R.g.cards[w].z, 'battlefield'); assert.ok(o.R.g.log.some(l => /Countered the trigger from a Hunter/.test(l.text) && l.p === 2)); o.say(2, { k: 'undo' }); assert.equal(o.R.g.hung.length, 1);
});
test('small triggers happen right away, unless someone asks to see them all', () => {
  const o = table(['Ana', 'Bob'], 0); o.go(); o.turn(0); o.put(0, 'apriest'); const kill = () => { const i = o.put(0, 'abear'); o.act(0, { t: 'sac', ids: [i], seat: 0 }); const x = o.R.g.trig[0], r = outcome(x, o.R.defs, () => '').r; o.act(0, { t: 'fire', k: x.k, seat: 0, fx: aimed(o.R.g, 0, r, []), aims: [], left: [] }); }; kill(); assert.equal(o.R.g.seats[1].life, 39); assert.equal((o.R.g.hung || []).length, 0);
  o.say(1, { k: 'prefs', every: true }); kill(); assert.equal(o.R.g.seats[1].life, 39); assert.deepEqual(o.see(0).live.need, [1]); o.ok(1); assert.equal(o.R.g.seats[1].life, 38);
});
test('its triggers wait for the players they affect', () => {
  const o = table(['Ana', 'Bob'], 1, { inter: 2 }); o.go(); o.turn(2); for (let k = 0; k < 3; k++) o.put(2, 'wland'); o.put(2, 'wdrain', 'hand'); o.say(0, { k: 'hold', on: true }); o.say(0, { k: 'hold', on: false }); o.run(); o.ok(0); o.ok(1); o.run(); assert.equal(o.see(1).live.what, 'trig'); assert.equal(o.R.g.seats[1].life, 40); o.ok(0); o.ok(1); assert.deepEqual(o.R.g.seats.map(x => x.life), [35, 35, 40]);
});
test('a guest who’s away doesn’t hold up a computer’s turn, and closing the table stops them all', () => {
  const o = table(['Ana', 'Bob'], 1, { inter: 0 }); o.go(); o.turn(2); o.put(2, 'wland'); o.put(2, 'wland'); o.put(2, 'wbear', 'hand'); o.say(0, { k: 'hold', on: true }); o.say(0, { k: 'hold', on: false }); o.run(); assert.equal(o.R.g.stack.length, 1); const key = o.see(0).live.key; o.say(0, { k: 'force', key }); assert.equal(o.R.g.stack.length, 1, 'answer it yourself first'); o.ok(0); o.say(0, { k: 'force', key }); assert.equal(o.R.g.stack.length, 0);
  o.room.rest(); o.run(); assert.equal(o.jobs(), 0);
});
test('the last computer dies on its own turn, in the middle of its attack: the turn still passes', () => {
  const o = table(['Ana', 'Bob'], 1, { inter: 0 }); o.go(); o.turn(2); o.put(2, 'wbear'); o.put(2, 'wbear'); o.say(0, { k: 'hold', on: true }); o.say(0, { k: 'hold', on: false }); o.run(); assert.ok(o.R.g.combat); o.act(0, { t: 'life', seat: 2, d: -40 }); assert.ok(o.R.g.seats[2].lost); assert.equal(o.R.g.combat, null); o.run(); o.ok(0); o.ok(1); assert.equal(o.R.g.turn.seat, 0);
});
/** Everyone plays something sensible at random until someone wins. */
function play(people, bots) {
  const o = table(people, bots), R = o.R; o.go(); let idle = 0, moves = 0; const pickOf = l => l[roll(l.length)];
  for (let k = 0; k < 30000 && R.g.seats.filter(x => !x.lost).length > 1; k++) {
    const g = R.g, before = g; people.forEach((n, p) => { const s = o.see(p).state; s.seats.forEach((x, q) => { if (q !== p) assert.ok(x.hand.every(i => i === null)); }); assert.ok(Object.values(s.cards).every(c => (c.z !== 'hand' && c.z !== 'library') || c.o === p)); });
    people.forEach((n, p) => { if (!R.g.seats[p].lost && R.g.seats[p].life <= 0) o.act(p, { t: 'out', seat: p }); });
    people.forEach((n, p) => { (R.g.trig || []).filter(x => x.seat === p).forEach(x => { const r = outcome(x, R.defs, () => '').r, at = r.slots.length ? R.g.seats.flatMap((y, q) => (q === p ? [] : y.battlefield)).filter(i => /Creature/.test(R.defs[R.g.cards[i].d].type)).slice(0, 1) : []; o.act(p, r.slots.length && !at.length ? { t: 'pass', ks: [x.k], seat: p } : { t: 'fire', k: x.k, seat: p, fx: aimed(R.g, p, r, r.slots.length ? [at] : []), aims: at.map(i => ({ i, z: 'battlefield' })), left: [] }); }); });
    people.forEach((n, p) => { const L = o.see(p).live; if (L.need.includes(p) && !R.g.seats[p].lost) { if (L.what === 'trig' && !roll(9)) o.say(p, { k: 'stop', key: L.key }); else o.ok(p); } });
    const T = R.g.turn.seat; if (T < people.length && !R.ending && !R.g.stack.length && !(R.g.hung || []).length && !(R.g.trig || []).length && !R.g.seats[T].lost) {
      const s = R.g, me = s.seats[T], cr = me.battlefield.map(i => s.cards[i]).filter(c => /Creature/.test(R.defs[c.d].type) && !c.tapped && c.since !== s.clock);
      if (s.combat) o.act(T, { t: 'damage', seat: T }); else if (drawWaiting(s)) o.act(T, { t: 'draw', seat: T }); else if (roll(3) && me.hand.length) { const i = pickOf(me.hand); o.act(T, /Land/.test(R.defs[s.cards[i].d].type) ? { t: 'move', ids: [i], to: 'battlefield', seat: T } : { t: 'cast', id: i, seat: T }); }
      else if (cr.length && !s.turn.fought) o.act(T, { t: 'attack', seat: T, list: cr.map(c => ({ id: c.i, to: pickOf(s.seats.map((x, q) => q).filter(q => q !== T && !s.seats[q].lost)) })) }, { t: 'blocked', seat: T }); else o.act(T, { t: 'nextTurn' });
    }
    o.tick(); if (R.g === before) idle++; else { idle = 0; moves++; } assert.ok(idle < 12, 'stuck: ' + JSON.stringify({ turn: R.g.turn, key: R.key, ending: R.ending, stack: R.g.stack.length, combat: R.g.combat, trig: R.g.trig, hung: R.g.hung, no: o.box.host.no, live: o.see(0).live }).slice(0, 1500));
  }
  return Object.assign(o, { moves });
}
test('whole games with computer opponents finish, with nothing hidden getting out', () => {
  [[['Ana', 'Bob'], 2], [['Ana', 'Bob', 'Cy'], 1], [['Ana'], 3], [['Ana', 'Bob'], 3]].forEach(([l, n]) => { const o = play(l, n); assert.equal(o.R.g.seats.filter(x => !x.lost).length, 1); assert.ok(o.R.done); assert.equal(!!o.box.host.over, l.length > 1, 'only games with another person are kept'); assert.ok(o.R.g.seats.every((x, p) => p >= l.length || isHuman(x))); });
});
