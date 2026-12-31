import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, reduce, combatResult, isHuman } from '../js/engine.js';
import { botSeat, think, chooseBlocks, chooseAttack, counterFor, concerns, payFor } from '../js/bot.js';
import { read, effects, playable } from '../js/read.js';
const defs = {}, card = (id, name, cost, type, text, p, q, more) => { defs[id] = Object.assign({ id, name, cost, type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: (cost.match(/\{[^}]+\}/g) || []).reduce((n, z) => n + (/\{\d+\}/.test(z) ? +z.slice(1, -1) : /X/.test(z) ? 0 : 1), 0) }, more); };
card('land', 'Forest', '', 'Basic Land \u2014 Forest', '({T}: Add {G}.)'); card('island', 'Island', '', 'Basic Land \u2014 Island', '({T}: Add {U}.)'); card('swamp', 'Swamp', '', 'Basic Land \u2014 Swamp', '({T}: Add {B}.)');
card('wilds', 'Evolving Wilds', '', 'Land', '{T}, Sacrifice Evolving Wilds: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.');
card('ring', 'Sol Ring', '{1}', 'Artifact', '{T}: Add {C}{C}.'); card('signet', 'Izzet Signet', '{2}', 'Artifact', '{1}, {T}: Add {U}{R}.'); card('treasure', 'Treasure', '', 'Token Artifact \u2014 Treasure', '{T}, Sacrifice this token: Add one mana of any color.');
card('bear', 'Bear', '{1}{G}', 'Creature', '', 2, 2); card('big', 'Big', '{4}{G}{G}', 'Legendary Creature', 'Trample', 6, 6); card('fly', 'Fly', '{3}{W}', 'Creature', 'Flying', 3, 3); card('fs', 'Fencer', '{1}{W}', 'Creature', 'First strike', 2, 2); card('dt', 'Snake', '{1}{G}', 'Creature', 'Deathtouch, lifelink', 1, 1); card('god', 'God', '{3}{W}{W}', 'Creature', 'Indestructible', 5, 5); card('hex', 'Hexer', '{5}{G}{G}', 'Creature', 'Hexproof', 7, 7);
card('chief', 'Kykar, Wind\u2019s Fury', '{1}{G}{G}', 'Legendary Creature', 'Flying\nWhenever you cast a noncreature spell, create a 1/1 white Spirit creature token with flying.', 3, 3, { tokens: ['spirit'] }); card('spirit', 'Spirit', '', 'Token Creature \u2014 Spirit', 'Flying', 1, 1); card('goblin', 'Goblin', '', 'Token Creature \u2014 Goblin', '', 1, 1);
card('murder', 'Murder', '{1}{B}{B}', 'Instant', 'Destroy target creature.'); card('wrath', 'Damnation', '{2}{B}{B}', 'Sorcery', 'Destroy all creatures. They can\u2019t be regenerated.'); card('counter', 'Essence Scatter', '{1}{U}', 'Instant', 'Counter target creature spell.'); card('growth', 'Rampant Growth', '{1}{G}', 'Sorcery', 'Search your library for a basic land card, put that card onto the battlefield tapped, then shuffle.');
card('nekra', 'Ravenous Chupacabra', '{2}{B}{B}', 'Creature', 'When Ravenous Chupacabra enters, destroy target creature an opponent controls.', 2, 2); card('pw', 'Walker', '{2}{G}', 'Legendary Planeswalker', '+1: Draw a card.\n\u22127: Draw seven cards.', null, null, { loyalty: '4' }); card('sword', 'Bonesplitter', '{1}', 'Artifact \u2014 Equipment', 'Equipped creature gets +2/+0.\nEquip {1}'); card('aura', 'Rancor', '{G}', 'Enchantment \u2014 Aura', 'Enchant creature\nEnchanted creature gets +2/+0 and has trample.');
const n = (k, d) => Array(k).fill(d), deck = { commanders: ['big'], main: n(40, 'land').concat(n(59, 'bear')) }, plain = { name: 'Foe', commanders: ['chief'], main: n(40, 'land').concat(n(59, 'bear')), cards: defs };
const foe = (aggro, inter, d) => botSeat(d || plain, aggro, inter, true);
const game = (bots, seed, extra) => reduce(newGame([{ name: 'Me', kind: 'deck', deck }].concat(bots), Object.assign({ life: 40, seed: seed || 3 }, extra)), { t: 'keep', seat: 0 }, defs);
const go = (s, ...as) => as.reduce((x, a) => reduce(x, a, defs), s);
const add = (s, p, d, k) => { const r = go(s, { t: 'token', seat: p, def: d, n: k || 1 }); r.seats[p].battlefield.forEach(i => { r.cards[i].fresh = 0; r.cards[i].token = false; }); return [r, r.seats[p].battlefield.slice(-(k || 1))]; };
const give = (x, d, p) => { const r = structuredClone(x), i = 'z' + r.nextId++; r.cards[i] = { i, d, o: p || 1, c: p || 1, z: 'hand', counters: {}, mod: [0, 0], face: 0 }; r.seats[p || 1].hand.push(i); return [r, i]; };
const empty = s => { const r = structuredClone(s); r.seats[1].hand.splice(0).forEach(i => { r.cards[i].z = 'library'; r.seats[1].library.push(i); }); return r; };
const theirMain = s => { let r = go(empty(s), { t: 'nextTurn' }); r = empty(r); r.turn.phase = 'main1'; r.turn.drew = true; r.turn.land = true; Object.values(r.cards).forEach(c => { c.since = -1; }); return r; };
/** Lets the opponents act until they wait for a player, or n times. */
const run = (s, k, o) => { for (let j = 0; j < k; j++) { const r = think(s, defs, o); if (!r || r.ask) break; const x = [].concat(r.act).reduce((y, a) => reduce(y, a, defs), s); assert.notEqual(x, s); s = x; } return s; };
function sane(s) { const seen = new Set(); s.seats.forEach((x, p) => ['library', 'hand', 'battlefield', 'graveyard', 'exile', 'command'].forEach(z => x[z].forEach(i => { assert(!seen.has(i)); seen.add(i); assert.equal(s.cards[i].z, z); assert.equal(z === 'battlefield' ? s.cards[i].c : s.cards[i].o, p); }))); s.stack.forEach(i => seen.add(i)); assert.equal(seen.size, Object.keys(s.cards).length); }

test('combat: trample, first strike, deathtouch, lifelink, indestructible, two blockers', () => {
  const fight = (atk, bl) => { let s = game([{ name: 'L', kind: 'life' }, foe(1, 1)]), a, b; [s, [a]] = add(s, 0, atk); s = go(s, { t: 'attack', seat: 0, list: [{ id: a, to: 2 }] }); const ids = []; bl.forEach(d => { [s, [b]] = add(s, 2, d); ids.push(b); s = go(s, { t: 'block', id: b, on: a, seat: 2 }); }); const r = combatResult(s, defs); return { hit: r.life[2] || 0, gain: r.gain, a: r.dies.includes(a), b: ids.map(i => r.dies.includes(i)), s }; };
  let r = fight('big', ['bear']); assert.deepEqual([r.hit, r.a, r.b], [4, false, [true]]);
  r = fight('fs', ['bear']); assert.deepEqual([r.hit, r.a, r.b], [0, false, [true]]);
  r = fight('dt', ['big']); assert.deepEqual([r.a, r.b, r.gain[0]], [true, [true], 1]);
  r = fight('god', ['big']); assert.deepEqual([r.a, r.b], [false, [false]]);
  r = fight('big', ['bear', 'bear', 'bear']); assert.deepEqual([r.hit, r.a, r.b], [0, true, [true, true, true]]);
  r = fight('bear', []); assert.equal(r.hit, 2); const e = go(r.s, { t: 'damage', seat: 0 }); assert.equal(e.seats[2].life, 38); assert.equal(e.turn.phase, 'main2'); assert.equal(e.combat, null);
  assert.equal(go(r.s, { t: 'damage', seat: 0, over: { 2: 9 } }).seats[2].life, 31);
});
test('commander damage counts, and 21 knocks an opponent out; its cards leave with it', () => {
  let s = game([foe(1, 1), foe(1, 1)]); const c = s.seats[0].command[0]; s = go(s, { t: 'cast', id: c, seat: 0 }, { t: 'resolve', seat: 0 });
  for (let k = 0; k < 4; k++) s = go(s, { t: 'attack', seat: 0, list: [{ id: c, to: 1 }] }, { t: 'damage', seat: 0 });
  assert(s.seats[1].lost); assert.equal(Object.values(s.cards).filter(x => x.o === 1).length, 0); assert(!s.seats[2].lost); sane(s); assert.equal(go(s, { t: 'nextTurn' }).turn.seat, 2);
});
test('blocks: good trades, no hopeless ones, chump only when dying, respects flying', () => {
  let s = game([foe(0, 1)]), a, w; [s, [a]] = add(s, 0, 'big'); [s, [w]] = add(s, 1, 'bear');
  let c = go(s, { t: 'attack', seat: 0, list: [{ id: a, to: 1 }] }); assert.equal(chooseBlocks(c, defs, 1).length, 0);
  c = go(c, { t: 'life', seat: 1, d: -35 }); assert.equal(chooseBlocks(c, defs, 1).length, 1);
  let f; [s, [f]] = add(s, 0, 'fly'); c = go(s, { t: 'life', seat: 1, d: -38 }, { t: 'attack', seat: 0, list: [{ id: f, to: 1 }] }); assert.equal(chooseBlocks(c, defs, 1).length, 0);
});
test('attacks: not into a wall, yes into an open board; new creatures wait', () => {
  let s = game([foe(0, 0)]), a; [s, [a]] = add(s, 1, 'bear'); assert.equal(chooseAttack(s, defs, 1), null); s = go(s, { t: 'nextTurn' });
  assert.equal(chooseAttack(s, defs, 1).list.length, 1); [s] = add(s, 0, 'big'); assert.equal(chooseAttack(s, defs, 1), null);
});
test('reading cards: spells, targets, mana, and leaving alone what it can\u2019t read', () => {
  const k = t => effects(t.toLowerCase()).map(f => f.k + (f.n != null ? f.n : ''));
  assert.deepEqual(k('Exile target nonland permanent. You lose 3 life.'), ['exile', 'gain-3']); assert.deepEqual(k('Draw two cards, then discard a card.'), ['draw2', 'drop1']); assert.deepEqual(k('Each opponent loses 2 life and you gain 2 life.'), ['drain2', 'gain2']);
  assert.deepEqual(k('Exile target creature you control, then return that card to the battlefield.'), []); assert.deepEqual(k('Destroy target creature with a strange condition.'), []); assert.deepEqual(k('Destroy all lands.'), []);
  assert.deepEqual([read(defs.ring).mana.n, read(defs.signet).mana.n, read(defs.treasure).mana.sac, read(defs.wilds).fetch.n], [2, 1, true, 1]); assert.equal(read(defs.chief).on[0].what, 'noncreature'); assert(read(defs.land).land && playable(defs.murder));
  card('odd', 'Odd', '{1}', 'Instant', 'Exchange control of two target creatures.'); assert(!playable(defs.odd));
});
test('paying: colors count, and mana isn\u2019t made up', () => {
  const src = [{ i: 'a', n: 1, colors: 'G' }, { i: 'b', n: 1, colors: 'GU' }, { i: 'r', n: 2, colors: 'C' }];
  assert.equal(payFor(src, '{2}{G}{U}', 0).tap.length, 3); assert.equal(payFor(src, '{U}{U}', 0), null); assert.equal(payFor(src, '{3}{G}{U}', 0), null); assert.equal(payFor(src, '{G}', 2).tap.length, 2);
});
test('an opponent casts its commander, triggers fire, and tax goes up', () => {
  let s = theirMain(add(game([foe(1, 1)]), 1, 'land', 5)[0]); const c = s.seats[1].command[0]; s = run(s, 1); assert.equal(s.stack[0], c); assert.equal(s.seats[1].battlefield.filter(i => s.cards[i].tapped).length, 3);
  assert.equal(think(s, defs, { all: true }), null, 'waits for the player'); s = go(s, { t: 'resolve', id: c, seat: 1 }); assert.equal(s.cards[c].z, 'battlefield');
  let m; [s, m] = give(s, 'growth'); s = run(s, 1); assert.equal(s.stack[0], m); s = run(s, 1); const sp = s.seats[1].battlefield.map(i => s.cards[i]).filter(x => x.token); assert.deepEqual(sp.map(x => x.d), ['spirit']);
  const lands = s.seats[1].battlefield.length; s = go(s, { t: 'resolve', seat: 1 }); assert.equal(s.seats[1].battlefield.length, lands + 1); sane(s);
  s = go(s, { t: 'move', ids: [c], to: 'graveyard', seat: 1 }); s = run(s, 1); assert.equal(s.cards[c].z, 'command'); assert.equal(s.seats[1].tax[c], 1); sane(s);
});
test('removal picks real targets, and asks before a trigger hits you', () => {
  let s = theirMain(add(add(game([foe(1, 2)]), 1, 'swamp', 6)[0], 0, 'hex')[0]), i; s.seats[1].command.splice(0).forEach(x => { s.cards[x].z = 'exile'; s.cards[x].cmd = false; s.seats[1].exile.push(x); });
  let a; for (let k = 0; k < 3; k++) [a] = give(k ? a : s, 'murder'); assert(!/cast/.test(JSON.stringify(think(a, defs).act)), 'hexproof');
  let t; [s, [t]] = add(s, 0, 'fly'); s.cards[t].since = -1; [s, i] = give(s, 'nekra'); s = run(s, 1); s = go(s, { t: 'resolve', seat: 1 }); const r = think(s, defs); assert.equal(r.ask, 'destroy Fly'); assert.equal(r.act.fx[0].tgt, t);
  assert.equal(go(s, Object.assign({}, r.act, { fx: [] })).cards[t].z, 'battlefield'); const d = go(s, r.act); assert(d.cards[t] == null || d.cards[t].z === 'graveyard'); assert(!(think(d, defs) || {}).ask, 'only once');
});
test('wipes hit when you\u2019re ahead', () => { let s = theirMain(add(add(game([foe(1, 2)]), 1, 'swamp', 4)[0], 0, 'fly', 5)[0]), i; [s, i] = give(s, 'wrath'); s = run(s, 1); assert.equal(s.stack[0], i); assert(concerns(s, defs, s.cards[i])); s = go(s, { t: 'resolve', seat: 1 }); assert.equal(s.seats[0].battlefield.length, 0); assert.equal(s.seats[0].graveyard.length, 5); sane(s); });
test('counterspells: need mana and the right kind of spell', () => {
  let s = empty(game([foe(1, 2)])); [s] = give(s, 'counter'); const c = s.seats[0].command[0]; let r = go(s, { t: 'cast', id: c, seat: 0 }); assert.equal(counterFor(r, defs, c), null); let yes = 0;
  for (let k = 0; k < 20; k++) { const x = structuredClone(s); x.rng = k * 7919; const y = go(add(x, 1, 'island', 2)[0], { t: 'cast', id: c, seat: 0 }), a = counterFor(y, defs, c); if (a) { yes++; const z = go(y, a, { t: 'resolve', seat: 1 }); assert.equal(z.cards[c].z, 'graveyard'); sane(z); } } assert(yes > 12 && yes < 21, String(yes));
});
test('fetch lands, planeswalkers, equipment and auras', () => {
  let s = theirMain(add(add(game([foe(1, 1)]), 1, 'wilds')[0], 1, 'bear')[0]); s.seats[1].command.splice(0).forEach(x => { s.cards[x].z = 'exile'; s.cards[x].cmd = false; s.seats[1].exile.push(x); }); s = run(s, 1); assert(s.seats[1].battlefield.some(i => s.cards[i].d === 'land')); sane(s);
  let i, b = s.seats[1].battlefield.find(x => s.cards[x].d === 'bear'); s = add(s, 1, 'land', 3)[0]; Object.values(s.cards).forEach(c => { c.tapped = false; }); [s, i] = give(s, 'pw'); s = go(run(s, 1), { t: 'resolve', seat: 1 }); assert.equal(s.cards[i].counters.loyalty, 4); s = run(s, 1); assert.equal(s.cards[i].counters.loyalty, 5); assert.equal(s.seats[1].hand.length, 1);
  s = empty(s); Object.values(s.cards).forEach(c => { c.tapped = false; }); s = add(s, 1, 'sword')[0]; s = run(s, 1); assert.deepEqual(s.cards[b].plus, [2, 0]); [s, i] = give(s, 'aura'); s = go(run(s, 1), { t: 'resolve', seat: 1 }); assert.equal(s.cards[i].att, b); assert.deepEqual(s.cards[b].plus, [4, 0]); assert.deepEqual(s.cards[b].mod, [0, 0]);
  const sw = s.seats[1].battlefield.find(x => s.cards[x].d === 'sword'); assert.deepEqual(go(s, { t: 'move', ids: [sw], to: 'graveyard', seat: 1 }).cards[b].plus, [2, 0]); s = go(s, { t: 'move', ids: [b], to: 'graveyard', seat: 1 }); assert.equal(s.cards[i].z, 'graveyard'); assert.equal(s.cards[sw].z, 'battlefield'); sane(s);
});
test('attacks on you wait for you; attacks on others wait too, unless you\u2019d rather not', () => {
  let s = theirMain(add(game([foe(2, 0), foe(1, 0)]), 1, 'fly', 3)[0]); s.turn.phase = 'combat'; const on = to => run(go(s, { t: 'attack', seat: 1, list: [{ id: s.seats[1].battlefield[0], to }] }), 1);
  assert.equal(think(on(0), defs, {}), null); assert.equal(think(on(2), defs, { all: true }), null); assert.equal(think(on(2), defs, {}).act.t, 'damage');
});
test('whole games with every kind of card end, and lose nothing', () => {
  const mix = { name: 'Mix', commanders: ['chief'], main: n(18, 'land').concat(n(10, 'island'), n(10, 'swamp'), ...['wilds', 'ring', 'signet', 'fly', 'fs', 'dt', 'god', 'murder', 'wrath', 'counter', 'growth', 'nekra', 'pw', 'sword', 'aura'].map(d => n(4, d))), cards: defs }; let spells = 0;
  for (let g = 0; g < 9; g++) {
    let s = game([0, 1, 2].map(k => foe((g + k) % 3, g % 3, mix)), 50 + g, { first: g % 4 }), ending = false, k = 0;
    while (k++ < 6000 && s.turn.n < 25 && s.seats[0].life > 0 && s.seats.filter(x => !x.lost).length > 1) {
      const r = think(s, defs, { ending, all: g % 2 > 0 }); let a; if (r && r.next) { ending = false; a = { t: 'nextTurn' }; sane(s); } else if (r) a = r.act; else if (s.stack.length) { spells++; a = { t: 'resolve', seat: 0 }; } else if (s.combat) a = { t: 'damage', seat: s.combat.seat }; else if (isHuman(s.seats[s.turn.seat])) { if (s.turn.phase === 'draw' && !s.turn.drew) a = { t: 'draw', seat: 0 }; else { ending = true; continue; } }
      const x = [].concat(a).reduce((y, z) => reduce(y, z, defs), s); assert.notEqual(x, s, JSON.stringify(a)); s = x;
    } assert(k < 6000); sane(s);
  } assert(spells > 20);
});
