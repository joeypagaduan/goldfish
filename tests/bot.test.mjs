import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce, combatResult, isHuman } from '../js/engine.js';
import { botCards, botSeat, STYLES, think, chooseBlocks, chooseAttack, counterFor, concerns } from '../js/bot.js';
const cre = (name, p, q, text, cmc) => ({ name, type: 'Creature', p: String(p), q: String(q), text: text || '', cmc: cmc || 2 });
const defs = Object.assign(botCards(), { land: { name: 'Forest', type: 'Basic Land', cmc: 0 }, bear: cre('Bear', 2, 2), big: cre('Big', 6, 6, 'Trample', 6), fly: cre('Fly', 3, 3, 'Flying', 4), fs: cre('Fencer', 2, 2, 'First strike'), dt: cre('Snake', 1, 1, 'Deathtouch, lifelink'), god: cre('God', 5, 5, 'Indestructible', 5), hex: cre('Hex', 7, 7, 'Hexproof', 7), shy: cre('Shy', 1, 1, 'Creatures with flying can\u2019t block. (Not flying.)') });
const deck = { commanders: ['big'], main: Array(40).fill('land').concat(Array(59).fill('bear')) };
const game = (bots, seed, extra) => reduce(newGame([{ name: 'Me', kind: 'deck', deck }].concat(bots), Object.assign({ life: 40, seed: seed || 3 }, extra)), { t: 'keep', seat: 0 }, defs);
const go = (s, ...as) => as.reduce((x, a) => reduce(x, a, defs), s);
const add = (s, p, d, n) => { const r = go(s, { t: 'token', seat: p, def: d, n: n || 1 }); return [r, r.seats[p].battlefield.slice(-(n || 1))]; };
function sane(s) { const seen = new Set(); s.seats.forEach((x, p) => ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command'].forEach(z => x[z].forEach(i => { assert(!seen.has(i)); seen.add(i); assert.equal(s.cards[i].z, z); assert.equal(z === 'battlefield' ? s.cards[i].c : s.cards[i].o, p); }))); s.stack.forEach(i => seen.add(i)); assert.equal(seen.size, Object.keys(s.cards).length); }

test('combat: trample, first strike, deathtouch, lifelink, indestructible, two blockers', () => {
  const fight = (atk, bl) => { let s = game([{ name: 'L', kind: 'life' }, botSeat('control', 1, 1, true)]), a, b; [s, [a]] = add(s, 0, atk); s = go(s, { t: 'attack', seat: 0, list: [{ id: a, to: 2 }] }); const ids = []; bl.forEach(d => { [s, [b]] = add(s, 2, d); ids.push(b); s = go(s, { t: 'block', id: b, on: a, seat: 2 }); }); const r = combatResult(s, defs); return { hit: r.life[2] || 0, gain: r.gain, a: r.dies.includes(a), b: ids.map(i => r.dies.includes(i)), s }; };
  let r = fight('big', ['bear']); assert.deepEqual([r.hit, r.a, r.b], [4, false, [true]]);
  r = fight('fs', ['bear']); assert.deepEqual([r.hit, r.a, r.b], [0, false, [true]]);
  r = fight('dt', ['big']); assert.deepEqual([r.a, r.b, r.gain[0]], [true, [true], 1]);
  r = fight('god', ['big']); assert.deepEqual([r.a, r.b], [false, [false]]);
  r = fight('big', ['bear', 'bear', 'bear']); assert.deepEqual([r.hit, r.a, r.b], [0, true, [true, true, true]]);
  r = fight('bear', []); assert.equal(r.hit, 2); const e = go(r.s, { t: 'damage', seat: 0 }); assert.equal(e.seats[2].life, 38); assert.equal(e.turn.phase, 'main2'); assert.equal(e.combat, null);
  assert.equal(go(r.s, { t: 'damage', seat: 0, over: { 2: 9 } }).seats[2].life, 31);
});
test('commander damage counts, and 21 knocks an opponent out; its cards leave with it', () => {
  let s = game([botSeat('beatdown', 1, 1, true), botSeat('control', 1, 1, true)]); const c = s.seats[0].command[0]; s = go(s, { t: 'cast', id: c, seat: 0 }, { t: 'resolve', seat: 0 });
  for (let k = 0; k < 4; k++) s = go(s, { t: 'attack', seat: 0, list: [{ id: c, to: 1 }] }, { t: 'damage', seat: 0 });
  assert(s.seats[1].lost); assert.equal(Object.values(s.cards).filter(x => x.o === 1).length, 0); assert(!s.seats[2].lost); sane(s); assert.equal(go(s, { t: 'nextTurn' }).turn.seat, 2);
});
test('blocks: good trades, no hopeless ones, chump only when dying, respects flying', () => {
  let s = game([botSeat('control', 0, 1, true)]), a, w; [s, [a]] = add(s, 0, 'big'); [s, [w]] = add(s, 1, 'bear');
  let c = go(s, { t: 'attack', seat: 0, list: [{ id: a, to: 1 }] }); assert.equal(chooseBlocks(c, defs, 1).length, 0);
  c = go(c, { t: 'life', seat: 1, d: -35 }); assert.equal(chooseBlocks(c, defs, 1).length, 1);
  let f; [s, [f]] = add(s, 0, 'fly'); c = go(s, { t: 'life', seat: 1, d: -38 }, { t: 'attack', seat: 0, list: [{ id: f, to: 1 }] }); assert.equal(chooseBlocks(c, defs, 1).length, 0);
});
test('attacks: not into a wall, yes into an open board; new creatures wait', () => {
  let s = game([botSeat('midrange', 0, 0, true)]), a; [s, [a]] = add(s, 1, 'bear'); assert.equal(chooseAttack(s, defs, 1), null); s = go(s, { t: 'nextTurn' });
  assert.equal(chooseAttack(s, defs, 1).list.length, 1); [s] = add(s, 0, 'big'); assert.equal(chooseAttack(s, defs, 1), null);
});
test('spells do what they say, and leave hexproof and indestructible alone', () => {
  let s = game([botSeat('attrition', 1, 2, true)]); const give = (x, n) => { const r = structuredClone(x), i = 'z' + n; r.cards[i] = { i, d: 'sim:' + n, o: 1, c: 1, z: 'hand', counters: {}, mod: [0, 0], face: 0 }; r.seats[1].hand.push(i); return [r, i]; };
  let t, m; [s, [t]] = add(s, 0, 'fly'); [s, m] = give(s, 'Swords to Plowshares'); let r = go(s, { t: 'cast', id: m, seat: 1, tgt: t }); assert(concerns(r, defs, r.cards[m])); r = go(r, { t: 'resolve', seat: 1 }); assert.equal(r.seats[0].life, 43); assert(!r.cards[t]); assert.equal(r.cards[m].z, 'graveyard'); sane(r);
  r = go(s, { t: 'cast', id: m, seat: 1, tgt: t }, { t: 'move', ids: [t], to: 'hand', seat: 0 }, { t: 'resolve', seat: 1 }); assert.match(r.log.at(-1).text, /target is gone/);
  let w; [r, w] = give(add(s, 0, 'god')[0], 'Damnation'); r = go(r, { t: 'cast', id: w, seat: 1 }, { t: 'resolve', seat: 1 }); assert.deepEqual(r.seats[0].battlefield.map(i => r.cards[i].d), ['god']);
  let h = game([botSeat('attrition', 1, 2, true)]); h = go(add(h, 0, 'hex')[0], { t: 'nextTurn' }); for (let k = 0; k < 6; k++) [h] = give(h, 'Murder'); [h] = add(h, 1, 'sim:Swamp', 6); h.turn.phase = 'main1'; const a = think(h, defs).act; assert(!a.tgt);
});
test('counterspells: need mana and the right kind of spell', () => {
  let s = game([botSeat('control', 1, 2, true)]); s.seats[1].hand.splice(0).forEach(i => { s.cards[i].z = 'library'; s.seats[1].library.push(i); }); const i = 'zz'; s.cards[i] = { i, d: 'sim:Essence Scatter', o: 1, c: 1, z: 'hand', counters: {}, mod: [0, 0], face: 0 }; s.seats[1].hand.push(i);
  const c = s.seats[0].command[0]; let r = go(s, { t: 'cast', id: c, seat: 0 }); assert.equal(counterFor(r, defs, c), null); let yes = 0;
  for (let k = 0; k < 20; k++) { const x = structuredClone(s); x.rng = k * 7919; const y = go(add(x, 1, 'sim:Island', 2)[0], { t: 'cast', id: c, seat: 0 }), a = counterFor(y, defs, c); if (a) { yes++; const z = go(y, a, { t: 'resolve', seat: 1 }); assert.equal(z.cards[c].z, 'graveyard'); sane(z); } } assert(yes > 12 && yes < 21, String(yes));
});
/** A stand-in player with an ordinary creature deck: plays on curve, attacks and blocks sensibly, lets everything resolve. */
const curve = { commanders: ['big'], main: Array(40).fill('land').concat(Array(20).fill('bear'), Array(15).fill('fly'), Array(12).fill('god'), Array(12).fill('fs')) };
function playOut(s, max) {
  const c = { spells: 0, hit: 0, countered: 0, wipes: 0, steps: 0 }; let ending = false;
  while (c.steps++ < 6000 && s.turn.n <= max) {
    const live = s.seats.filter(x => !x.lost); if (live.length < 2 || s.seats[0].life <= 0) break;
    const r = think(s, defs, { ending }); let a;
    if (r && r.next) { ending = false; a = { t: 'nextTurn' }; } else if (r) a = r.act;
    else if (s.stack.length) { if (s.cards[s.stack.at(-1)].c === 0) c.mine = (c.mine || 0) + 1; const x = s.cards[s.stack.at(-1)]; if (x.c) { c.spells++; if (defs[x.d].fx.k === 'counter') c.countered++; if (defs[x.d].fx.k === 'wipe') c.wipes++; } a = { t: 'resolve', seat: 0 }; }
    else if (s.combat) { if (s.combat.seat) { c.hit++; s = go(s, ...chooseBlocks(s, defs, 0)); } a = { t: 'damage', seat: 0 }; }
    else if (isHuman(s.seats[s.turn.seat])) { const me = s.seats[0], land = me.hand.find(i => s.cards[i].d === 'land'), lands = me.battlefield.filter(i => s.cards[i].d === 'land').length, bear = me.hand.concat(me.command).filter(i => s.cards[i].d !== 'land' && defs[s.cards[i].d].cmc + (me.tax[i] || 0) * 2 <= lands).sort((x, y) => defs[s.cards[y].d].cmc - defs[s.cards[x].d].cmc)[0]; if (s.turn.phase === 'draw' && !s.turn.drew) a = { t: 'draw', seat: 0 }; else if (land && !s.turn.land) a = { t: 'move', ids: [land], to: 'battlefield', seat: 0, land: true }; else if (bear && !s.turn.bear) { a = { t: 'cast', id: bear, seat: 0 }; } else if (!s.turn.fought && !ending && (a = chooseAttack({ ...s, seats: s.seats.map((x, i) => (i ? x : { ...x, bot: { aggro: 1, inter: 0 } })) }, defs, 0))) { } else { ending = true; continue; } if (a.t === 'cast') { s = reduce(s, a, defs); s.turn.bear = 1; continue; } }
    else assert.fail('stuck in ' + JSON.stringify([s.turn, s.combat]));
    if (a.t === 'cast' && a.seat === 0) c.cast = (c.cast || 0) + 1; const n = [].concat(a).reduce((x, y) => reduce(x, y, defs), s); assert.notEqual(n, s, 'no progress: ' + JSON.stringify(a)); s = n; if (a.t === 'nextTurn') s.turn.bear = 0;
  }
  assert(c.steps < 6000, 'never ended'); sane(s); return Object.assign(c, { won: s.seats[0].life > 0 ? 1 : 0, turn: s.turn.n, life: s.seats[0].life });
}
const keys = Object.keys(STYLES);
for (let g = 0; g < 3; g++) test('whole games, interaction level ' + g, () => {
  const l = []; for (let k = 0; k < 14; k++) { const b = [0, 1, 2].map(j => botSeat(keys[(k + j) % 5], (k + j) % 3, g, true)); l.push(playOut(reduce(newGame([{ name: 'Me', kind: 'deck', deck: curve }].concat(b), { life: 40, seed: 100 + k, first: k % 4 }), { t: 'keep', seat: 0 }, defs), 40)); }
  const avg = f => (l.reduce((n, x) => n + x[f], 0) / l.length).toFixed(1); console.log('level ' + g + ': over by turn ' + avg('turn') + ', player won ' + Math.round(avg('won') * 100) + '%' + ', spells aimed at the player ' + avg('spells') + ' (counterspells ' + avg('countered') + ', wipes ' + avg('wipes') + '), attacks on the player ' + avg('hit'));
  if (!g) assert.equal(+avg('spells'), 0); else assert(+avg('spells') > 1);
});
