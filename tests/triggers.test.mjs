import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, reduce, has } from '../js/engine.js';
import { think } from '../js/bot.js';
import { eventOf, triggers, outcome, chapters } from '../js/triggers.js';
import { rules, minted, counted } from '../js/rules.js';
import { tokenOf } from '../js/tokens.js';
import { aimed, parse } from '../js/spells.js';

const defs = {}, card = (id, name, type, text, p, q) => { defs[id] = { id, name, cost: '{2}', type, text: text || '', p: p == null ? null : String(p), q: q == null ? null : String(q), cmc: 2 }; };
card('land', 'Island', 'Basic Land \u2014 Island', '({T}: Add {U}.)'); card('bear', 'Bear', 'Creature \u2014 Bear', '', 2, 2); card('titan', 'Titan', 'Creature', '', 9, 9); card('bolt', 'Zap', 'Instant', 'Draw a card.');
card('etb', 'Helper', 'Creature', 'When this creature enters, draw a card.', 1, 1); card('atk', 'Raider', 'Creature', 'Whenever this creature attacks, you gain 2 life.', 2, 2); card('blk', 'Guard', 'Creature', 'Whenever this creature blocks, you gain 3 life.', 1, 1); card('die', 'Martyr', 'Creature', 'When this creature dies, draw a card.', 1, 1);
card('watch', 'Mourner', 'Creature', 'Whenever another creature you control dies, each opponent loses 1 life and you gain 1 life.', 1, 5); card('foedie', 'Riches', 'Enchantment', 'Whenever a creature an opponent controls dies, draw a card.'); card('up', 'Shrine', 'Enchantment', 'At the beginning of your upkeep, you gain 1 life.'); card('each', 'Bell', 'Artifact', 'At the beginning of each end step, you gain 1 life.'); card('cmb', 'Drum', 'Artifact', 'At the beginning of combat on your turn, target creature you control gets +1/+0 until end of turn.');
card('hit', 'Thief', 'Creature', 'Whenever this creature deals combat damage to a player, that player loses 1 life.', 2, 2); card('fall', 'Grove', 'Enchantment', 'Landfall \u2014 Whenever a land you control enters, you gain 1 life. This ability triggers only once each turn.'); card('spell', 'Scholar', 'Creature', 'Whenever you cast an instant or sorcery spell, put a +1/+1 counter on this creature.', 1, 1); card('may', 'Asker', 'Creature', 'When this creature enters, you may draw a card.', 1, 1); card('pay', 'Payer', 'Creature', 'When this creature enters, you may pay {2}. If you do, draw a card.', 1, 1);
card('second', 'Tally', 'Enchantment', 'Whenever you draw your second card each turn, you gain 1 life.'); card('mode', 'Moder', 'Creature', 'When this creature enters, choose one \u2014\n\u2022 Draw a card.\n\u2022 You gain 3 life.', 1, 1);
const deck = { commanders: [], main: Array(60).fill('land'), lands: ['land'] }, bot = n => ({ name: n, kind: 'deck', bot: { aggro: 0, inter: 0 }, deck });
const game = () => reduce(newGame([{ name: 'Me', kind: 'deck', deck }, bot('A'), bot('B')], { life: 40, seed: 3 }), { t: 'keep', seat: 0 }, defs);
const put = (s, p, d, z = 'battlefield') => { const i = 'x' + s.nextId++; s.cards[i] = { i, d, o: p, c: p, z, counters: {}, mod: [0, 0], face: 0, since: -1, tapped: false, att: null }; s.seats[p][z].push(i); return i; };
/** Does a move, and names the triggers it set off. */
const move = (s, ...acts) => { const b = acts.reduce((x, a) => reduce(x, a, defs), s), old = new Set((s.trig || []).map(x => x.k)), l = (b.trig || []).filter(x => !old.has(x.k)); return { s: b, l, on: l.map(x => x.d).sort() }; };
const doit = s => { const x = s.trig[0], o = outcome(x, defs, () => 'tok'); return reduce(s, { t: 'fire', k: x.k, seat: x.seat, fx: aimed(s, x.seat, o.r, []), aims: [], left: [], once: o.t.once }, defs); };

test('reads what sets a trigger off', () => {
  assert.deepEqual(eventOf('when ~ dies').map(e => [e.w, e.self]), [['die', true]]); assert.deepEqual(eventOf('whenever ~ enters or attacks').map(e => e.w), ['enter', 'attack']); assert.deepEqual(eventOf('whenever ~ attacks or blocks').map(e => e.w), ['attack', 'block']); assert.deepEqual(eventOf('at the beginning of combat on your turn'), [{ w: 'combat', whose: 'you' }]); assert.deepEqual(eventOf("at the beginning of each opponent's upkeep"), [{ w: 'upkeep', whose: 'foe' }]);
  const e = eventOf('whenever another goblin you control dies')[0]; assert.deepEqual([e.w, e.sub, e.mine, e.other], ['die', 'goblin', true, true]); assert.equal(eventOf('whenever the moon is full'), null); assert.equal(triggers(defs.bear, 0).length, 0); assert.equal(triggers(defs.may, 0)[0].may, true); assert.equal(triggers(defs.pay, 0)[0].cost, 'pay {2}'); assert.equal(triggers(defs.mode, 0)[0].modes, true);
});
test('entering: only the card that entered, and the effect happens', () => {
  const s = game(); put(s, 0, 'etb'); const h = put(s, 0, 'etb', 'hand'), m = move(s, { t: 'move', ids: [h], to: 'battlefield', seat: 0 }); assert.deepEqual(m.l.map(x => x.i), [h]); const n = m.s.seats[0].hand.length, t = doit(m.s); assert.equal(t.seats[0].hand.length, n + 1); assert.equal(t.trig.length, 0);
});
test('attacking, dealing combat damage and dying', () => {
  let s = game(); const a = put(s, 0, 'atk'), b = put(s, 0, 'die'), h = put(s, 0, 'hit'), T = put(s, 1, 'titan'); put(s, 0, 'watch'); let m = move(s, { t: 'attack', seat: 0, list: [{ id: a, to: 2 }, { id: b, to: 1 }, { id: h, to: 2 }] }); assert.deepEqual(m.on, ['atk']);
  m = move(Object.assign(m.s, { trig: [] }), { t: 'block', id: T, on: b, seat: 1 }, { t: 'blocked', seat: 1 }); assert.deepEqual(m.on, []); m = move(m.s, { t: 'damage', seat: 0 }); assert.deepEqual(m.on, ['die', 'hit', 'watch']); assert.equal(m.l.find(x => x.d === 'hit').to, 2);
  const x = m.s.trig.find(y => y.d === 'hit'), o = outcome(x, defs, () => ''); assert(o.simple); assert.equal(aimed(m.s, 0, o.r, [])[0].to, 2);
});
test('blocking: once your blocks are final', () => {
  let s = game(); s = reduce(s, { t: 'nextTurn' }, defs); const g = put(s, 0, 'blk'), a = put(s, 1, 'titan'); s = reduce(s, { t: 'attack', seat: 1, list: [{ id: a, to: 0 }] }, defs); let m = move(s, { t: 'block', id: g, on: a, seat: 0 }); assert.deepEqual(m.on, []); m = move(m.s, { t: 'told', seat: 0 }); assert.deepEqual(m.on, ['blk']);
});
test('dying: a board wipe, an opponent\u2019s creature, and leaving for hand is not dying', () => {
  let s = game(); const a = put(s, 0, 'die'), b = put(s, 0, 'bear'), w = put(s, 0, 'watch'), e = put(s, 1, 'bear'); put(s, 0, 'foedie'); assert.deepEqual(move(s, { t: 'move', ids: [a, b, w], to: 'graveyard', seat: 0 }).on, ['die', 'watch', 'watch']); assert.deepEqual(move(s, { t: 'move', ids: [a, b], to: 'hand', seat: 0 }).on, []); assert.deepEqual(move(s, { t: 'move', ids: [e], to: 'graveyard', seat: 0 }).on, ['foedie']);
});
test('steps: each once, on the right turn', () => {
  let s = game(); ['up', 'each', 'cmb'].forEach(d => put(s, 0, d)); let m = move(s, { t: 'phase', to: 'combat', seat: 0 }); assert.deepEqual(m.on, ['cmb']); assert.equal(outcome(m.l[0], defs, () => '').r.slots.length, 1); m = move(m.s, { t: 'phase', to: 'main1', seat: 0 }); m = move(m.s, { t: 'phase', to: 'combat', seat: 0 }); assert.deepEqual(m.on, []);
  m = move(m.s, { t: 'phase', to: 'end', seat: 0 }); assert.deepEqual(m.on, ['each']); m = move(m.s, { t: 'nextTurn' }); assert.deepEqual(m.on, []); m = move(m.s, { t: 'nextTurn' }); assert.deepEqual(m.on, ['each']); m = move(m.s, { t: 'nextTurn' }); assert.deepEqual(m.on, ['each', 'up']);
});
test('casting, landfall once a turn, and the second card drawn', () => {
  let s = game(); s.turn.phase = 'main1'; s.turn.drew = true; ['spell', 'fall', 'second'].forEach(d => put(s, 0, d)); const z = put(s, 0, 'bolt', 'hand'), l1 = put(s, 0, 'land', 'hand'), l2 = put(s, 0, 'land', 'hand'); assert.deepEqual(move(s, { t: 'cast', id: z, seat: 0 }).on, ['spell']);
  let m = move(s, { t: 'move', ids: [l1], to: 'battlefield', seat: 0 }); assert.deepEqual(m.on, ['fall']); m = { s: doit(m.s) }; assert.equal(m.s.seats[0].life, 41); assert.deepEqual(move(m.s, { t: 'move', ids: [l2], to: 'battlefield', seat: 0 }).on, []); assert.deepEqual(move(s, { t: 'draw', seat: 0, n: 2 }).on, ['second']);
});
test('what needs you: choices, costs and modes are not done by themselves', () => {
  const one = d => { const s = game(), h = put(s, 0, d, 'hand'); return outcome(move(s, { t: 'move', ids: [h], to: 'battlefield', seat: 0 }).l[0], defs, () => ''); }; assert(one('etb').simple); ['may', 'pay', 'mode'].forEach(d => assert(!one(d).simple, d));
  const s = game(), h = put(s, 0, 'etb', 'hand'), m = move(s, { t: 'move', ids: [h], to: 'battlefield', seat: 0 }); assert.equal(reduce(m.s, { t: 'pass', ks: [m.s.trig[0].k] }, defs).trig.length, 0); const q = move(s, { t: 'quiet', val: true, seat: 0 }).s, h2 = put(q, 0, 'etb', 'hand'); assert.deepEqual(move(q, { t: 'move', ids: [h2], to: 'battlefield', seat: 0 }).on, [], 'turned off in settings');
});
test('opponents: their creature\u2019s dying trigger happens once', () => {
  let s = game(); const d = put(s, 1, 'die'); s = reduce(s, { t: 'move', ids: [d], to: 'graveyard', seat: 0 }, defs); const n = s.seats[1].hand.length, a = think(s, defs, {}); const z = (a && a.act) || a; assert.equal(z && z.t, 'fire', JSON.stringify(a)); s = reduce(s, z, defs); assert.equal(s.seats[1].hand.length, n + 1); assert(!/"fire"/.test(JSON.stringify(think(s, defs, {}) || '')));
});

/* ---------- sagas, cards that change triggers, tokens, myriad and mobilize ---------- */
card('saga', 'Test Saga', 'Enchantment \u2014 Saga', '(As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.)\nI, II \u2014 Create a 1/1 white Soldier creature token.\nIII \u2014 Fire Song \u2014 Each opponent loses 3 life.'); card('odd', 'Odd Saga', 'Enchantment \u2014 Saga', 'I \u2014 Something very strange happens.\nII \u2014 Draw a card.');
defs.turn = { id: 'turn', name: 'Kami War // O-Kagachi', cost: '{2}', type: 'Enchantment \u2014 Saga // Legendary Creature', text: '', cmc: 2, faces: [{ name: 'Kami War', type: 'Enchantment \u2014 Saga', cost: '{2}', text: 'I \u2014 Draw a card.\nII \u2014 Exile this Saga, then return it to the battlefield transformed under your control.' }, { name: 'O-Kagachi', type: 'Legendary Creature \u2014 Spirit', cost: '', text: 'Flying', p: '6', q: '6' }] };
card('yarok', 'Yarok, the Desecrated', 'Legendary Creature', 'If a permanent entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.', 3, 5); card('isshin', 'Isshin, Two Heavens as One', 'Legendary Creature', 'If a creature attacking causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.', 3, 4); card('hush', 'Hushbringer', 'Creature', 'Flying, lifelink\nCreatures entering or dying don\u2019t cause abilities to trigger.', 1, 2); card('annie', 'Annie Joins Up', 'Enchantment', 'If a triggered ability of a legendary creature you control triggers, that ability triggers an additional time.'); card('mute', 'Imprison', 'Enchantment \u2014 Aura', 'Enchant creature\nEnchanted creature loses all abilities and can\u2019t attack or block.'); card('norn', 'Elesh Norn, Mother of Machines', 'Legendary Creature', 'Vigilance\nIf a permanent entering causes a triggered ability of a permanent you control to trigger, that ability triggers an additional time.\nPermanents entering don\u2019t cause abilities of permanents your opponents control to trigger.', 4, 7);
card('myr', 'Triad', 'Creature \u2014 Dragon', 'Flying\nMyriad (Whenever this creature attacks, copies.)', 4, 3); card('mob', 'Butcher', 'Creature', 'Mobilize 2 (Whenever this creature attacks, create two tapped and attacking 1/1 red Warrior creature tokens.)', 3, 3); card('blade', 'Blade of Selves', 'Artifact \u2014 Equipment', 'Equipped creature has myriad.\nEquip {4}'); card('dbl', 'Doubling Season', 'Enchantment', 'If an effect would create one or more tokens under your control, it creates twice that many of those tokens instead.\nIf an effect would put one or more counters on a permanent you control, it puts twice that many of those counters on that permanent instead.'); card('scale', 'Hardened Scales', 'Enchantment', 'If one or more +1/+1 counters would be put on a creature you control, that many plus one +1/+1 counters are put on it instead.'); card('chat', 'Chatterfang, Squirrel General', 'Legendary Creature', 'If one or more tokens would be created under your control, those tokens plus that many 1/1 green Squirrel creature tokens are created instead.', 3, 3);
card('six', 'Outcast', 'Enchantment', 'At the beginning of your upkeep, if you control three or more lands, create a 5/5 red Dragon creature token with flying.');
card('sac', 'Korvold', 'Creature', 'Whenever you sacrifice a permanent, put a +1/+1 counter on Korvold and draw a card.', 4, 4); card('ann', 'Eldrazi', 'Creature', 'Annihilator 2', 8, 8); card('ltb', 'Leaver', 'Creature', 'When this creature leaves the battlefield, you gain 4 life.', 1, 1); card('pers', 'Kitchen Finks', 'Creature', 'When this creature enters, you gain 2 life.\nPersist', 3, 2);
const tok = w => tokenOf(w, defs), named = (s, p, n) => s.seats[p].battlefield.filter(i => (defs[s.cards[i].d] || {}).name === n);
/** Plays out everything waiting, for players and opponents alike. */
const settle = s => { for (let k = 0; k < 60 && (s.trig || []).length; k++) { const x = s.trig[0]; if (s.seats[x.seat].bot) { const a = think(s, defs, {}); assert(a && a.act && /^(fire|pass)$/.test(a.act.t), JSON.stringify(a)); s = reduce(s, a.act, defs); } else { const o = outcome(x, defs, tok); s = reduce(s, { t: 'fire', k: x.k, seat: x.seat, fx: aimed(s, x.seat, o.r, []), aims: [], left: o.r.left, once: o.t.once }, defs); } } return s; };
/** To the start of this player's next main phase. */
const round = (s, p) => { do { s = settle(reduce(s, { t: 'nextTurn' }, defs)); } while (s.turn.seat !== p); if (!s.turn.seen.main1) s = settle(reduce(s, { t: 'phase', to: 'main1', seat: p }, defs)); return s; };

test('sagas: a counter each turn, every chapter once, then sacrificed, for you and for opponents', () => {
  assert.equal(chapters(defs.saga, 0), 3); for (const p of [0, 1]) {
    let s = game(); while (s.turn.seat !== p) s = settle(reduce(s, { t: 'nextTurn' }, defs)); if (!s.turn.seen.main1) s = settle(reduce(s, { t: 'phase', to: 'main1', seat: p }, defs)); const g = put(s, p, 'saga', 'hand'), foe = p ? 0 : 1;
    s = reduce(s, { t: 'move', ids: [g], to: 'battlefield', seat: p }, defs); assert.equal(s.cards[g].counters.lore, 1); s = settle(s); assert.equal(named(s, p, 'Soldier').length, 1); s = reduce(s, { t: 'phase', to: 'main2', seat: p }, defs); assert.equal(s.cards[g].counters.lore, 1);
    s = round(s, p); assert.equal(s.cards[g].counters.lore, 2); assert.equal(named(s, p, 'Soldier').length, 2); assert.equal(s.cards[g].z, 'battlefield'); const life = s.seats[foe].life; s = round(s, p); assert.equal(s.seats[foe].life, life - 3, 'chapter III'); assert.equal(s.cards[g].z, 'graveyard'); assert(s.log.some(l => /Sacrificed Test Saga/.test(l.text)));
  }
});
test('sagas: stay until the last chapter is dealt with, turn into creatures, and say so when a chapter can\u2019t be played out', () => {
  let s = game(); const g = put(s, 0, 'saga'); s = reduce(s, { t: 'counter', ids: [g], name: 'lore', d: 3, seat: 0 }, defs); assert.equal(s.cards[g].counters.lore, 3); assert.equal(s.trig.length, 3); assert.equal(s.cards[g].z, 'battlefield'); s = settle(s); assert.equal(s.cards[g].z, 'graveyard');
  s = game(); const k = put(s, 0, 'turn', 'hand'); s = settle(reduce(s, { t: 'move', ids: [k], to: 'battlefield', seat: 0 }, defs)); s = round(s, 0); assert.equal(s.cards[k].z, 'battlefield'); assert.equal(s.cards[k].face, 1); s = round(s, 0); assert.equal(s.cards[k].counters.lore, undefined);
  s = game(); const o = put(s, 1, 'odd', 'hand'); s = settle(reduce(s, { t: 'move', ids: [o], to: 'battlefield', seat: 1 }, defs)); assert(s.log.some(l => /Chapter not played out: something very strange/i.test(l.text))); const n = s.seats[1].hand.length; s = round(s, 1); assert(s.seats[1].hand.length > n); assert.equal(s.cards[o].z, 'graveyard');
});
test('cards that make triggers happen again', () => {
  const inn = (more, d) => { const s = game(); more.forEach(([p, x]) => put(s, p, x)); const h = put(s, 0, d, 'hand'); return move(s, { t: 'move', ids: [h], to: 'battlefield', seat: 0 }).l; }; assert.equal(inn([], 'etb').length, 1); const two = inn([[0, 'yarok']], 'etb'); assert.equal(two.length, 2); assert.equal(two[1].by, 'Yarok, the Desecrated'); assert.equal(inn([[0, 'yarok'], [0, 'norn']], 'etb').length, 3); assert.equal(inn([[1, 'yarok']], 'etb').length, 1);
  const s = game(), a = put(s, 0, 'atk'); put(s, 0, 'isshin'); const m = move(s, { t: 'attack', seat: 0, list: [{ id: a, to: 1 }] }); assert.deepEqual(m.on, ['atk', 'atk']); assert.equal(settle(m.s).seats[0].life, 44); assert.equal(inn([[0, 'isshin']], 'etb').length, 1); assert.equal(rules(defs.annie, 0)[0].k, 'again');
});
test('cards that stop triggers', () => {
  const inn = (p, x) => { const s = game(); put(s, p, x); const h = put(s, 0, 'etb', 'hand'); return move(s, { t: 'move', ids: [h], to: 'battlefield', seat: 0 }); }; let m = inn(1, 'hush'); assert.equal(m.l.length, 0); assert(m.s.log.some(l => /Hushbringer kept Helper from triggering/.test(l.text))); assert.equal(inn(1, 'norn').l.length, 0); assert.equal(inn(0, 'norn').l.length, 2);
  let s = game(); const d = put(s, 0, 'die'); put(s, 2, 'hush'); assert.equal(move(s, { t: 'move', ids: [d], to: 'graveyard', seat: 0 }).l.length, 0); s = game(); const a = put(s, 0, 'atk'), u = put(s, 1, 'mute'); s.cards[u].att = a; assert.equal(move(s, { t: 'attack', seat: 0, list: [{ id: a, to: 1 }] }).l.length, 0);
});
test('myriad and mobilize: tokens join the attack and leave on time, for you and for opponents', () => {
  for (const p of [0, 1]) {
    let s = game(); while (s.turn.seat !== p) s = settle(reduce(s, { t: 'nextTurn' }, defs)); const a = put(s, p, 'myr'), b = put(s, p, 'mob'), foe = p ? 0 : 1; s = settle(reduce(s, { t: 'attack', seat: p, list: [{ id: a, to: foe }, { id: b, to: foe }] }, defs));
    assert.deepEqual(s.combat.atk.map(x => x.to).sort(), [foe, foe, foe, foe, 2].sort()); const copy = s.combat.atk.find(x => x.to === 2).id; assert.equal(s.cards[copy].d, 'myr'); assert(s.cards[copy].tapped && s.cards[copy].token); assert.equal(named(s, p, 'Warrior').length, 2);
    const life = s.seats[2].life; s = settle(reduce(reduce(s, { t: 'blocked', seat: p }, defs), { t: 'damage', seat: p }, defs)); assert.equal(s.seats[2].life, life - 4); assert.equal(s.cards[copy], undefined, 'exiled after combat'); assert.equal(named(s, p, 'Warrior').length, 2); s = settle(reduce(s, { t: 'phase', to: 'end', seat: p }, defs)); assert.equal(named(s, p, 'Warrior').length, 0, 'sacrificed at the end step');
  }
  let s = game(); const c = put(s, 0, 'bear'), e = put(s, 0, 'blade'); s.cards[e].att = c; s = settle(reduce(s, { t: 'attack', seat: 0, list: [{ id: c, to: 1 }] }, defs)); assert.equal(s.combat.atk.length, 2, 'myriad from an Equipment');
});
test('tokens: found, made up when missing, and multiplied', () => {
  const t = defs[tok('1/1 red goblin creature with haste')]; assert.deepEqual([t.name, t.p, t.q, /Goblin/.test(t.type), t.text], ['Goblin', '1', '1', true, 'Haste']); assert.equal(tok('1/1 red goblin creature with haste'), t.id); assert(/Add one mana/.test(defs[tok('treasure')].text)); assert.equal(tok('x/x green ooze creature'), ''); assert.equal(tok('something odd'), '');
  const s = game(), g = tok('treasure'); assert.deepEqual(minted(s, defs, 0, g, 1), [[g, 1]]); put(s, 0, 'dbl'); assert.deepEqual(minted(s, defs, 0, g, 1), [[g, 2]]); assert.deepEqual(minted(s, defs, 1, g, 1), [[g, 1]]); put(s, 0, 'chat'); const l = minted(s, defs, 0, g, 2); assert.deepEqual(l.map(x => [defs[x[0]].name, x[1]]), [['Treasure', 4], ['Squirrel', 4]]); const b = put(s, 0, 'bear'); put(s, 0, 'scale'); assert.equal(counted(s, defs, 0, s.cards[b], '+1/+1', 1), 4); assert.equal(counted(s, defs, 0, s.cards[b], 'charge', 1), 2);
});
test('sacrificing, annihilator, leaving, and persist', () => {
  let s = game(); const k = put(s, 0, 'sac'), b = put(s, 0, 'bear'), n = s.seats[0].hand.length; s = settle(reduce(s, { t: 'sac', ids: [b], seat: 0 }, defs)); assert.equal(s.cards[k].counters['+1/+1'], 1); assert.equal(s.seats[0].hand.length, n + 1); assert.equal(move(s, { t: 'move', ids: [put(s, 0, 'bear')], to: 'graveyard', seat: 0 }).l.length, 0, 'dying is not being sacrificed');
  s = game(); const e = put(s, 0, 'ann'); ['bear', 'bear', 'titan'].forEach(d => put(s, 1, d)); s = settle(reduce(s, { t: 'attack', seat: 0, list: [{ id: e, to: 1 }] }, defs)); assert.equal(s.seats[1].battlefield.length, 1);
  s = game(); const l = put(s, 0, 'ltb'), f = put(s, 0, 'pers'); s = settle(reduce(s, { t: 'move', ids: [l], to: 'exile', seat: 0 }, defs)); assert.equal(s.seats[0].life, 44); s = settle(reduce(s, { t: 'sac', ids: [f], seat: 0 }, defs)); assert.equal(s.cards[f].z, 'battlefield'); assert.equal(s.cards[f].counters['-1/-1'], 1); assert.equal(s.seats[0].life, 46); s = settle(reduce(s, { t: 'sac', ids: [f], seat: 0 }, defs)); assert.equal(s.cards[f].z, 'graveyard');
});
test('conditions: checked when the app understands them', () => {
  let s = game(); put(s, 0, 'six'); s = round(s, 0); assert.equal(named(s, 0, 'Dragon').length, 0); for (let k = 0; k < 3; k++) put(s, 0, 'land'); s = round(s, 0); assert.equal(named(s, 0, 'Dragon').length, 1);
});
test('keywords gained until end of turn', () => {
  let s = game(); const b = put(s, 0, 'bear'), r = parse('creatures you control gain trample and haste until end of turn.', null, {}); assert.deepEqual(r.left, []); s = reduce(s, { t: 'use', id: b, seat: 0, fx: aimed(s, 0, r, []), aims: [], left: [] }, defs); assert(has(s.cards[b], defs.bear, 'trample')); s = settle(reduce(s, { t: 'nextTurn' }, defs)); assert(!has(s.cards[b], defs.bear, 'trample'));
});
