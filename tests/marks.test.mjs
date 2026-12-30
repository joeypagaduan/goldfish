import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js';
import { canBlock } from '../js/evade.js';
import { bearer } from '../js/marks.js';
import { parse, aimed } from '../js/spells.js';
import { gameOk, moveOk } from '../js/guard.js';

const defs = {}, card = (id, name, type, p, q, cmc = 2) => { defs[id] = { id, name, cost: '{2}', type, text: '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc }; };
card('land', 'Island', 'Basic Land \u2014 Island'); card('bear', 'Bear', 'Creature \u2014 Bear', 2, 2); card('ox', 'Ox', 'Creature \u2014 Ox', 1, 4); card('spell', 'Zap', 'Instant');
const deck = { commanders: [], main: Array(60).fill('land'), lands: ['land'] }, bot = n => ({ name: n, kind: 'deck', bot: { aggro: 0, inter: 0 }, deck });
const game = () => reduce(newGame([{ name: 'Me', kind: 'deck', deck }, bot('A'), bot('B')], { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs), go = (s, ...l) => l.reduce((x, a) => reduce(x, a, defs), s);
const put = (s, p, d) => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z: 'battlefield', counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false, att: null }; s.seats[p].battlefield.push(i); return i; };
const fight = (s, ids, to, by) => go(s, { t: 'attack', seat: 0, list: ids.map(id => ({ id, to })) }, ...(by ? [{ t: 'block', id: by, on: ids[0], seat: to }] : []), { t: 'blocked', seat: to }, { t: 'damage', seat: 0 });

test('the monarch changes with combat damage, and draws at the end of their turn', () => {
  let s = game(); const a = put(s, 0, 'bear'), w = put(s, 1, 'ox'); s = go(s, { t: 'title', what: 'crown', seat: 1 }, { t: 'title', what: 'lead', seat: 1 }); assert.equal(s.crown, 1); assert.ok(gameOk(JSON.parse(JSON.stringify(s))));
  assert.equal(fight(s, [a], 1, w).crown, 1, 'a blocked creature takes nothing'); assert.equal(fight(s, [a], 2).crown, 1, 'nor does hitting someone else'); const t = fight(s, [a], 1); assert.equal(t.crown, 0); assert.equal(t.lead, 0);
  const n = t.seats[0].hand.length, e = go(t, { t: 'phase', to: 'end' }); assert.equal(e.seats[0].hand.length, n + 1); assert.equal(go(e, { t: 'nextTurn' }).seats[0].hand.length, n + 1, 'once'); assert.equal(go(t, { t: 'nextTurn' }).seats[0].hand.length, n + 1, 'also when the end step is passed over');
  assert.equal(go(t, { t: 'out', seat: 0 }).crown, 1, 'passes on when the monarch leaves on their own turn'); assert.equal(go(s, { t: 'out', seat: 1 }).crown, 0, 'and to the active player otherwise'); assert.equal(go(t, { t: 'title', what: 'crown', seat: 0, off: true }).crown, null);
});
test('rad counters: mill, and lose life for each nonland card', () => {
  let s = game(); s.seats[1].counters.Rad = 3; const l = s.seats[1].library; s.cards[l[0]].d = 'spell'; s.cards[l[1]].d = 'land'; s.cards[l[2]].d = 'spell'; s.cards[l[3]].d = 'spell'; s = go(s, { t: 'nextTurn' }, { t: 'phase', to: 'main1' });
  assert.equal(s.seats[1].graveyard.length, 3); assert.equal(s.seats[1].counters.Rad || 0, 3 - (40 - s.seats[1].life)); assert.ok(s.seats[1].life < 40); assert.equal(go(s, { t: 'phase', to: 'main2' }).seats[1].graveyard.length, 3, 'once a turn');
});
test('the Ring: four steps, one bearer', () => {
  let s = game(); const a = put(s, 0, 'bear'); s = go(s, { t: 'tempt', seat: 0, d: 1 }); assert.equal(s.seats[0].ring, 1); assert.ok(bearer(s.cards[a]), 'the only creature carries it'); const b = put(s, 0, 'ox'); s = go(s, { t: 'tempt', seat: 0, d: 1 }); assert.equal(s.seats[0].bear, true, 'with two, the player chooses'); s = go(s, { t: 'bearer', ids: [b], seat: 0 }); assert.ok(bearer(s.cards[b]) && !bearer(s.cards[a]) && !s.seats[0].bear);
  const big = put(s, 1, 'bear'), small = put(s, 1, 'ox'); assert.equal(canBlock(s, defs, s.cards[big], s.cards[b]), false); assert.equal(canBlock(s, defs, s.cards[small], s.cards[b]), true); const n = s.seats[0].hand.length, t = go(s, { t: 'attack', seat: 0, list: [{ id: b, to: 1 }] }); assert.equal(t.seats[0].hand.length, n + 1);
  s = go(s, { t: 'tempt', seat: 0, d: 1 }, { t: 'bearer', ids: [b], seat: 0 }); assert.equal(fight(s, [b], 1, small).cards[small].z, 'graveyard'); s = go(s, { t: 'tempt', seat: 0, d: 1 }, { t: 'bearer', ids: [b], seat: 0 }, { t: 'tempt', seat: 0, d: 1 }); assert.equal(s.seats[0].ring, 4); const h = fight(s, [b], 1); assert.deepEqual(h.seats.map(x => x.life), [40, 36, 37]);
  assert.equal(go(s, { t: 'control', ids: [b], to: 1 }).cards[b].c === 1 && bearer(go(s, { t: 'control', ids: [b], to: 1 }).cards[b]), false); s = go(s, ...Array(4).fill({ t: 'tempt', seat: 0, d: -1 })); assert.ok(!bearer(s.cards[b])); assert.equal(go(game(), { t: 'tempt', seat: 1, d: 1 }).seats[1].ring, 1); assert.ok(!moveOk({ t: 'tempt', seat: 0, d: 9 }, 3) && !moveOk({ t: 'title', what: 'seats', seat: 0 }, 3));
});
test('cards that hand these out do it themselves', () => {
  const s = game(); put(s, 1, 'bear'); const run = (text, picks = []) => { const r = parse(text, null); assert.deepEqual(r.left, [], text); const x = structuredClone(s), i = put(x, 0, 'spell'); x.seats[0].battlefield.pop(); x.cards[i].z = 'hand'; x.seats[0].hand.push(i); return go(x, { t: 'cast', id: i, seat: 0, fx: aimed(x, 0, r, picks), aims: [], left: [] }, { t: 'resolve', id: i }); };
  assert.equal(run('you become the monarch.').crown, 0); assert.equal(run('you take the initiative.').lead, 0); assert.equal(run('the ring tempts you.').seats[0].ring, 1); assert.equal(run('you get {e}{e}{e}.').seats[0].counters.Energy, 3); assert.equal(run('you get an experience counter.').seats[0].counters.Experience, 1);
  const r = run('each opponent gets two rad counters.'); assert.deepEqual(r.seats.map(x => x.counters.Rad || 0), [0, 2, 2]); assert.equal(run('target player gets a poison counter.', [['p2']]).seats[2].counters.Poison, 1); const d = run('draw a card. you become the monarch.'); assert.equal(d.crown, 0); assert.equal(d.seats[0].hand.length, s.seats[0].hand.length + 1);
});
