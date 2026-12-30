import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js';
import { parse, legal } from '../js/spells.js';
import { fired } from '../js/triggers.js';
import { gameOk, moveOk } from '../js/guard.js';
import { think } from '../js/bot.js';

const D = {}, def = (id, type, text = '', more = {}) => (D[id] = Object.assign({ id, name: id, type, text, cost: '', cmc: 1, colors: [], pt: /Creature/.test(type) ? '2/2' : undefined }, more));
def('Bear', 'Creature \u2014 Bear'); def('Forest', 'Basic Land \u2014 Forest'); def('Rancor', 'Enchantment \u2014 Aura', 'Enchant creature\nEnchanted creature gets +2/+0 and has trample.'); def('Watcher', 'Creature \u2014 Human', 'Whenever another creature enters, you gain 1 life.\nWhenever another creature dies, you gain 1 life.');
def('Drake', 'Creature \u2014 Drake', 'Flying\nPhasing'); def('Oubliette', 'Enchantment', 'When this enchantment enters, target creature phases out until this enchantment leaves the battlefield.'); def('Signpost', 'Artifact', 'Flash\nWhen this artifact enters during the declare attackers step, you may reselect which player or permanent target attacking creature is attacking. (It can\'t attack its controller or their permanents.)\n{T}: Add {U}.');
const seat = (name, bot) => ({ name, kind: 'deck', deck: { commanders: [], main: Array(40).fill('Forest'), lands: ['Forest'] }, bot: bot ? { aggro: 0, inter: 0 } : null });
const run = (s, ...l) => l.reduce((x, a) => reduce(x, a, D), s);
/** A started game with these cards on each side; gives the state and the ids by name. */
function table(sides, bots = []) {
  let s = newGame(sides.map((x, p) => seat('P' + p, bots.includes(p))), { format: 'commander', seed: 3, life: 40 }); sides.forEach((x, p) => { s = run(s, { t: 'keep', seat: p, ids: [] }); }); const id = {};
  sides.forEach((l, p) => l.forEach(n => { const old = new Set(Object.keys(s.cards)); s = run(s, { t: 'token', def: n, n: 1, seat: p }); const i = Object.keys(s.cards).find(x => !old.has(x)); id[n + p] = i; })); return { s, id };
}
const turn = s => { let n = 0; const c = s.clock; while (s.clock === c && n++ < 9) s = run(s, { t: 'nextTurn', seat: s.turn.seat }); return s; };

test('a card phases out with its aura and counters, and comes back the same at its player\u2019s next turn', () => {
  let { s, id } = table([['Bear', 'Rancor', 'Forest'], ['Watcher']]);
  s = run(s, { t: 'attach', id: id.Rancor0, to: id.Bear0, seat: 0 }, { t: 'counter', ids: [id.Bear0], name: '+1/+1', d: 2, seat: 0 }, { t: 'tap', ids: [id.Bear0], val: true, seat: 0 }); const was = s, order = s.seats[0].battlefield.join();
  s = run(s, { t: 'phaseout', ids: [id.Bear0], seat: 0 }); assert.deepEqual(s.seats[0].battlefield, [id.Forest0]); assert.equal(s.cards[id.Bear0].z, 'phased'); assert.equal(s.cards[id.Rancor0].z, 'phased'); assert.equal(s.cards[id.Rancor0].att, id.Bear0); assert.equal(gameOk(s), true);
  assert.deepEqual(fired(was, s, [{ t: 'phaseout' }], D).list.filter(x => x.i === id.Watcher1), []);
  s = turn(s); assert.equal(s.cards[id.Bear0].z, 'phased'); s = turn(s); const c = s.cards[id.Bear0]; assert.equal(c.z, 'battlefield'); assert.equal(c.counters['+1/+1'], 2); assert.equal(c.tapped, false); assert.equal(s.cards[id.Rancor0].att, id.Bear0); assert.equal(s.seats[0].battlefield.join(), order); assert.deepEqual(s.seats[0].phased, []);
  assert.equal(s.cards[id.Bear0].since, was.cards[id.Bear0].since);
});
test('by hand it can come back sooner, and a phased card can still be moved', () => {
  let { s, id } = table([['Bear', 'Forest'], []]); s = run(s, { t: 'phaseout', ids: [id.Bear0, id.Forest0], seat: 0 }); assert.equal(s.seats[0].battlefield.length, 0);
  s = run(s, { t: 'phaseout', ids: [id.Bear0], in: true, seat: 0 }); assert.equal(s.cards[id.Bear0].z, 'battlefield'); s = run(s, { t: 'move', ids: [id.Forest0], to: 'exile', seat: 0 }); assert.equal((s.seats[0].phased || []).length, 0);
});
test('an attacker that phases out leaves the fight', () => {
  let { s, id } = table([['Bear'], []]); s = run(s, { t: 'phase', to: 'combat', seat: 0 }, { t: 'attack', list: [{ id: id.Bear0, to: 1 }], seat: 0 }); assert.equal(s.combat.atk.length, 1); s = run(s, { t: 'phaseout', ids: [id.Bear0], seat: 1 }); assert.ok(!s.combat);
});
test('phasing itself goes and comes back turn by turn', () => { let { s, id } = table([['Drake'], []]); s = turn(turn(s)); assert.equal(s.cards[id.Drake0].z, 'phased'); s = turn(turn(s)); assert.equal(s.cards[id.Drake0].z, 'battlefield'); });
test('cards that phase things out are read', () => {
  const fx = t => parse(t.toLowerCase(), null).fx; assert.equal(fx('All permanents you control phase out.')[0].k, 'fadeAll'); const r = parse('any number of target creatures you control phase out.', null); assert.equal(r.fx[0].k, 'fade'); assert.equal(r.slots[0].max, 99); assert.equal(r.left.length, 0);
});
test('a card that holds another away gives it back when it leaves', () => {
  let { s, id } = table([['Oubliette'], ['Bear']]); s = run(s, { t: 'use', id: id.Oubliette0, seat: 0, fx: [{ k: 'fade', tgt: id.Bear1, hold: true }], aims: [], left: [] }); assert.equal(s.cards[id.Bear1].z, 'phased'); s = turn(turn(s)); assert.equal(s.cards[id.Bear1].z, 'phased');
  s = run(s, { t: 'move', ids: [id.Oubliette0], to: 'exile', seat: 0 }); assert.equal(s.cards[id.Bear1].z, 'battlefield');
});
test('an attacker goes for someone else, and a computer opponent then gets to block', () => {
  let { s, id } = table([[], ['Bear'], ['Watcher']], [1, 2]); s = turn(s); s = run(s, { t: 'phase', to: 'combat', seat: 1 }, { t: 'attack', list: [{ id: id.Bear1, to: 0 }], seat: 1 }, { t: 'blocked', seat: 1 }); assert.equal(s.combat.step, 'damage');
  assert.equal(run(s, { t: 'redirect', ids: [id.Bear1], to: 1, seat: 0 }), s, 'not its own player'); s = run(s, { t: 'redirect', ids: [id.Bear1], to: 2, seat: 0 }); assert.equal(s.combat.atk[0].to, 2); assert.equal(s.combat.step, 'declare'); const m = think(s, D, {}); assert.ok([].concat(m.act).some(a => a.t === 'blocked')); s = run(s, ...[].concat(m.act)); assert.equal(s.combat.step, 'damage');
  assert.equal(moveOk({ t: 'redirect', ids: [id.Bear1], to: 2, seat: 0 }, 3), true); assert.equal(moveOk({ t: 'redirect', ids: [id.Bear1], to: 'x', seat: 0 }, 3), false);
});
test('Misleading Signpost asks only while there\u2019s an attack, and not for its own player', () => {
  let { s, id } = table([[], ['Bear'], []]); const enter = x => { const y = run(x, { t: 'token', def: 'Signpost', n: 1, seat: 0 }); return fired(x, y, [{ t: 'token' }], D).list.filter(z => D[z.d].name === 'Signpost'); }; assert.equal(enter(s).length, 0);
  s = turn(s); s = run(s, { t: 'phase', to: 'combat', seat: 1 }, { t: 'attack', list: [{ id: id.Bear1, to: 0 }], seat: 1 }); assert.equal(enter(s).length, 1);
  const r = parse('reselect which player or permanent target attacking creature is attacking.', null, { ability: true }); assert.equal(r.slots.length, 2); const ok = k => legal(s, D, 0, 'x', r.slots[1], 'p' + k, [id.Bear1]); assert.deepEqual([ok(0), ok(1), ok(2)], ['no', 'no', 'yes']);
});
test('quick clicks on counters are one line, and none when they cancel out', () => {
  let { s, id } = table([['Bear'], []]); const n = s.log.length, c = (d, run_) => ({ t: 'counter', ids: [id.Bear0], name: '+1/+1', d, seat: 0, run: run_ });
  s = run(s, c(1, 'a'), c(1, 'a'), c(1, 'a')); assert.equal(s.log.length, n + 1); assert.equal(s.log[n].text, '+3 +1/+1 on Bear'); s = run(s, c(1, 'b'), c(-1, 'b')); assert.equal(s.log.length, n + 1);
  const p = (d, r) => ({ t: 'seatCounter', name: 'Energy', d, seat: 0, run: r }); s = run(s, p(1, 'c'), p(1, 'c'), p(1, 'c')); assert.equal(s.log.length, n + 2); assert.match(s.log[n + 1].text, /Energy \+3 \(3\)/);
});
test('tapping one after another is one line, without what ended up as it was', () => {
  let { s, id } = table([['Bear', 'Forest'], []]); const n = s.log.length, t = (i, r) => ({ t: 'tap', ids: [id[i]], seat: 0, line: r }); s = run(s, t('Bear0', 'a'), t('Forest0', 'a')); assert.equal(s.log.length, n + 1); assert.equal(s.log[n].text, 'Tapped Bear, Forest');
  s = run(s, t('Bear0', 'a')); assert.equal(s.log[n].text, 'Tapped Forest'); s = run(s, t('Forest0', 'a')); assert.equal(s.log.length, n); s = run(s, t('Forest0', 'a')); assert.equal(s.log[n].text, 'Tapped Forest');
});
test('drawing again and again is one line', () => { let { s } = table([[], []]); const n = s.log.length, d = { t: 'draw', seat: 0, line: 'a' }; s = run(s, d, d, d, d); assert.deepEqual(s.log.slice(n).map(x => x.text), ['Drew 1 card', 'Drew 3 cards']); /* the draw for the turn stands on its own */ });
