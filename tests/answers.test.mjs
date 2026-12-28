import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce } from '../js/engine.js';
import { answer, noBlocks, pays } from '../js/answers.js';

const defs = {}, card = (id, name, cost, type, text, p, q, more) => { defs[id] = Object.assign({ id, name, cost, type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: (cost.match(/\{[^}]+\}/g) || []).reduce((n, z) => n + (/\{\d+\}/.test(z) ? +z.slice(1, -1) : 1), 0) }, more); };
card('island', 'Island', '', 'Basic Land \u2014 Island', '({T}: Add {U}.)'); card('forest', 'Forest', '', 'Basic Land \u2014 Forest', '({T}: Add {G}.)'); card('cradle', 'Gaea\u2019s Cradle', '', 'Legendary Land', '{T}: Add {G} for each creature you control.');
card('bear', 'Bear', '{1}{G}', 'Creature \u2014 Bear', '', 2, 2); card('bird', 'Bird', '{G}', 'Creature \u2014 Bird', 'Flying', 1, 1); card('boss', 'Boss', '{3}', 'Legendary Creature', '', 3, 3); card('flashboss', 'Sneaky Boss', '{1}{U}', 'Legendary Creature', 'Flash, flying', 2, 2);
card('counter', 'Counterspell', '{U}{U}', 'Instant', 'Counter target spell.'); card('scatter', 'Essence Scatter', '{1}{U}', 'Instant', 'Counter target creature spell.'); card('sorc', 'Divination', '{2}{U}', 'Sorcery', 'Draw two cards.');
card('fow', 'Force of Will', '{3}{U}{U}', 'Instant', 'You may pay 1 life and exile a blue card from your hand rather than pay this spell\u2019s mana cost.\nCounter target spell.'); card('fierce', 'Fierce Guardianship', '{2}{U}', 'Instant', 'If you control a commander, you may cast this spell without paying its mana cost.\nCounter target noncreature spell.');
card('snap', 'Snapcaster Mage', '{1}{U}', 'Creature', 'Flash\nWhen this creature enters, target instant card gains flashback.', 2, 1); card('grudge', 'Ancient Grudge', '{1}{R}', 'Instant', 'Destroy target artifact.\nFlashback {G} (You may cast this card from your graveyard for its flashback cost. Then exile it.)');
card('giant', 'Bonecrusher Giant // Stomp', '{2}{R}', 'Creature \u2014 Giant // Instant \u2014 Adventure', 'Bonecrusher Giant {2}{R}\nTrample\n\nStomp {1}{U}\nStomp deals 2 damage to any target.', 4, 3);
card('seer', 'Viscera Seer', '{B}', 'Creature', 'Sacrifice a creature: Scry 1.', 1, 1); card('wilds', 'Evolving Wilds', '', 'Land', '{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'); card('hulk', 'Pump', '{R}', 'Creature', '{G}: Pump gets +1/+0 until end of turn.', 1, 1); card('pinger', 'Pinger', '{R}', 'Creature', '{T}: Pinger deals 1 damage to any target.', 1, 1);
card('stage', 'Slow Stage', '', 'Land', '{T}: Add {C}.\n{T}: Destroy target creature. Activate only as a sorcery.'); card('channel', 'Otawara, Soaring City', '', 'Legendary Land', '{T}: Add {U}.\nChannel \u2014 {1}{U}, Discard this card: Return target nonland permanent to its owner\u2019s hand.'); card('split', 'Krosan Grip', '{2}{G}', 'Instant', 'Split second (As long as this spell is on the stack, players can\u2019t cast spells.)\nDestroy target artifact.');
card('sage', 'Orrery', '{4}', 'Artifact', 'You may cast spells as though they had flash.'); card('cycler', 'Cycler', '{4}{G}{G}', 'Creature', 'Cycling {G}', 5, 5); card('shock', 'Bolt', '{R}', 'Instant', 'Bolt deals 3 damage to any target.');

const base = cmd => { const s = reduce(newGame([{ name: 'Me', kind: 'deck', deck: { commanders: [cmd || 'boss'], main: Array(60).fill('sorc') } }, { name: 'Foe', kind: 'deck', bot: { aggro: 1, inter: 1  }, deck: { commanders: [], main: Array(60).fill('forest'), lands: ['forest'] } }], { life: 40, seed: 2, format: 'commander' }), { t: 'keep', seat: 0 }, defs); s.seats[0].hand.splice(0).forEach(i => { delete s.cards[i]; }); s.clock = 9; return s; };
const put = (s, p, z, ...ids) => ids.map(d => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: 0 }; (z === 'stack' ? s.stack : s.seats[p][z]).push(i); return i; });
/** What I could answer with: my hand, my board, the spell on the stack, my graveyard. */
const ask = (hand, field, top, grave, cmd) => { const s = base(cmd); put(s, 0, 'hand', ...hand); put(s, 0, 'battlefield', ...field); put(s, 0, 'graveyard', ...(grave || [])); const t = top && put(s, 1, 'stack', top)[0]; return answer(s, defs, 0, t ? s.cards[t] : null); };

test('answers: instants need their mana, sorceries and creatures don\u2019t count', () => {
  assert.equal(ask(['counter'], ['island', 'island'], 'bear'), 'Counterspell'); assert.equal(ask(['counter'], ['island', 'forest'], 'bear'), ''); assert.equal(ask(['counter'], ['island'], 'bear'), '');
  assert.equal(ask(['sorc', 'bear', 'cycler'], ['island', 'island', 'forest', 'forest'], 'bear'), ''); assert.equal(ask(['snap'], ['island', 'forest'], 'bear'), 'Snapcaster Mage'); assert.equal(ask(['bear'], ['sage', 'forest', 'forest'], 'bear'), 'Bear');
});
test('answers: tapped lands don\u2019t pay, floating and variable mana do', () => {
  const s = base(); put(s, 0, 'hand', 'counter'); const l = put(s, 0, 'battlefield', 'island', 'island'), t = s.cards[put(s, 1, 'stack', 'bear')[0]]; s.cards[l[0]].tapped = true; assert.equal(answer(s, defs, 0, t), ''); s.seats[0].mana.U = 1; assert.equal(answer(s, defs, 0, t), 'Counterspell');
  assert.equal(ask(['split'], ['cradle'], 'bear'), 'Krosan Grip'); assert(pays([{ n: 1, colors: 'WU' }, { n: 1, colors: 'WB' }], '{W}{U}')); assert(!pays([{ n: 1, colors: 'WU' }, { n: 1, colors: 'G' }], '{W}{U}')); assert(pays([], '{U/P}'));
});
test('answers: a counterspell that can\u2019t hit this spell isn\u2019t one', () => {
  assert.equal(ask(['scatter'], ['island', 'island'], 'bear'), 'Essence Scatter'); assert.equal(ask(['scatter'], ['island', 'island'], 'sorc'), ''); assert.equal(ask(['counter'], ['island', 'island'], null), '');
});
test('answers: free spells, flashback, adventures, a commander with flash, split second', () => {
  assert.equal(ask(['fow'], [], 'bear'), 'Force of Will'); assert.equal(ask(['fierce'], [], 'sorc'), ''); assert.equal(ask([], ['forest'], 'bear', ['grudge']), 'Ancient Grudge'); assert.equal(ask([], ['island'], 'bear', ['grudge', 'counter']), '');
  assert.equal(ask(['giant'], ['island', 'island'], 'bear'), 'Bonecrusher Giant'); assert.equal(ask([], ['island', 'island'], 'bear', [], 'flashboss'), 'Sneaky Boss'); assert.equal(ask(['counter'], ['island', 'island'], 'split'), '');
});
test('answers: abilities that matter, and ones that don\u2019t', () => {
  assert.equal(ask([], ['seer'], 'bear'), 'Viscera Seer'); assert.equal(ask([], ['pinger'], 'bear'), 'Pinger'); assert.equal(ask([], ['wilds'], 'bear'), ''); assert.equal(ask([], ['hulk', 'forest'], 'bear'), ''); assert.equal(ask([], ['stage'], 'bear'), '');
  assert.equal(ask(['channel'], ['island', 'island'], 'bear'), 'Otawara, Soaring City'); assert.equal(ask([], ['channel', 'island', 'island'], 'bear'), '');
});
test('answers: lands that wake up can block; quoted abilities don\u2019t hide the real one', () => {
  card('ridge', 'Ridge', '', 'Land', '{T}: Add {G}.\n{G}: Until end of turn, this land becomes a 3/3 creature. It\u2019s still a land.'); card('stadium', 'Stadium', '', 'Land', '{T}: Add {G}.\nGo for the Goal! \u2014 {G}, {T}: Until end of turn, target creature gains \u201cx\u201d and "Whenever this creature deals damage, draw a card."'); card('pain', 'Wastes', '', 'Land', '{T}: Add {W} or {U}. This land deals 1 damage to you.');
  const s = base(); put(s, 0, 'battlefield', 'ridge', 'forest'); assert.equal(answer(s, defs, 0, null, false), ''); assert.equal(answer(s, defs, 0, null, true), 'Ridge');
  assert.equal(ask([], ['stadium', 'forest'], 'bear'), 'Stadium'); assert.equal(ask([], ['pain'], 'bear'), '');
});
test('answers: a cost that needs several creatures counts them', () => {
  card('lathril', 'Lathril', '{2}{B}{G}', 'Legendary Creature \u2014 Elf Noble', '{T}, Tap ten untapped Elves you control: Each opponent loses 10 life.', 2, 3); card('elf', 'Elf', '{G}', 'Creature \u2014 Elf', '', 1, 1);
  assert.equal(ask([], ['lathril', 'elf', 'bear'], 'bear'), ''); assert.equal(ask([], ['lathril', ...Array(10).fill('elf')], 'bear'), 'Lathril');
});
test('answers: an attack carries on only when nothing could block and it isn\u2019t lethal', () => {
  const fight = (atk, mine, life) => { const s = base(); if (life) s.seats[0].life = life; const a = put(s, 1, 'battlefield', atk)[0]; put(s, 0, 'battlefield', ...mine); s.combat = { seat: 1, step: 'damage', atk: [{ id: a, to: 0, by: [] }] }; return noBlocks(s, defs); };
  assert(fight('bear', [])); assert(!fight('bear', ['bear'])); assert(fight('bird', ['bear'])); assert(!fight('bear', [], 2));
});
test('a player\u2019s planeswalker enters with its loyalty, and a Saga with one lore counter', () => {
  card('walker', 'Walker', '{2}{G}', 'Legendary Planeswalker', '+1: Draw a card.', null, null, { loyalty: '4' }); card('saga', 'Tale', '{G}', 'Enchantment \u2014 Saga', 'I \u2014 Draw a card.');
  let s = base(); const [w, t] = put(s, 0, 'hand', 'walker', 'saga'); for (const id of [w, t]) s = [{ t: 'cast', id, seat: 0 }, { t: 'resolve', id, seat: 0 }].reduce((x, a) => reduce(x, a, defs), s);
  assert.deepEqual(s.cards[w].counters, { loyalty: 4 }); assert.deepEqual(s.cards[t].counters, { lore: 1 });
});
