// The cards of Dandân (Forgetful Fish), played from one shared library: what each does, step by step, and how the computer plays them.
// The list never changes, so these are written out by name instead of read from the card. engine.js does the steps; a step that needs a choice waits in s.todo.
import { shed, wanted } from './venture.js';
import { settled } from './dig.js';
import { isHuman, isCreature, landHeld, faceOf, nextUp } from './engine.js';
import { ways, parse, aimed, legal } from './spells.js';
import { afford, payFor, sources, luck } from './bot.js';
import { purse, pays } from './answers.js';
import { isSnack, snacking, steps, again, chaff, matters, snackMain, snackReact, snackReply, snackChoice } from './snack.js';

export const LANDS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
/** What happens, in order, for cards whose words need more than spells.js can read. r: what it did read, for the targets. */
const STEPS = {
  'Magical Hack': [{ k: 'ask', what: 'word', at: 0 }], 'Crystal Spray': [{ k: 'ask', what: 'word', at: 0, eot: true }, { k: 'draw', n: 1, who: {} }], Brainstorm: [{ k: 'draw', n: 3, who: {} }, { k: 'ask', what: 'back', n: 2 }],
  'Capture of Jingzhou': [{ k: 'again' }], 'Chart a Course': [{ k: 'draw', n: 2, who: {} }, { k: 'ask', what: 'toss', n: 1, raid: true }], 'Day\'s Undoing': [{ k: 'renew', n: 7 }, { k: 'endTurn' }],
  Metamorphose: [{ k: 'tuck', pos: 'top', at: 0 }, { k: 'ask', what: 'drop', who: { ctl: 0 } }], Predict: [{ k: 'ask', what: 'name' }], 'Telling Time': [{ k: 'ask', what: 'tell', n: 3 }], 'Halimar Depths': [{ k: 'ask', what: 'order', n: 3 }],
};
/** o: what snack.js needs to know, like the words of the chosen modes. */
export const script = (d, r, o) => { const q = steps(d, o && o.text, o); if (q) return q; const l = STEPS[(d || {}).name]; return l ? { slots: l.some(f => f.at != null) ? r.slots : [], fx: structuredClone(l), left: [] } : r; };
/** Abilities a player clicks, with the parts of the cost the app can pay. */
const USES = {
  'The Surgical Bay': { cost: '{1}{U}', tap: true, sac: true, says: 'draw a card', fx: [{ k: 'draw', n: 1 }] }, 'Haunted Fengraf': { cost: '{3}', tap: true, sac: true, says: 'return a creature at random', fx: [{ k: 'salvage' }] }, 'Svyelunite Temple': { cost: '', tap: true, sac: true, says: 'add UU', fx: [{ k: 'mana', list: 'UU' }] },
  'Geier Reach Sanitarium': { cost: '{2}', tap: true, says: 'each player draws, then discards', fx: [{ k: 'draw', n: 1, each: true }, { k: 'ask', what: 'toss', n: 1, each: true }] }, 'Sinister Hideout': { cost: '{4}', tap: true, says: 'surveil 1', fx: [{ k: 'ask', what: 'sift', n: 1, to: 'graveyard' }] },
}, CLUE = { cost: '{2}', sac: true, says: 'draw a card', fx: [{ k: 'draw', n: 1 }] };
export const isClue = d => /^\{2\}, Sacrifice this (token|artifact): Draw a card/m.test((d || {}).text || '');
export const usesOf = d => USES[d.name] || (isClue(d) ? CLUE : null);
/** The effects of using one, for seat p. each: once for every player, starting with whose turn it is. */
export const usesFx = (u, p, s) => { const all = s.seats.map((x, k) => (s.turn.seat + k) % s.seats.length).filter(k => s.seats[k].kind === 'deck' && !s.seats[k].lost); return u.fx.flatMap(f => (f.each ? all : [p]).map(k => { const x = Object.assign({}, f, { to: k }); delete x.each; return x; })); };
export const cycling = d => (String(d.text || '').match(/^Cycling ((?:\{[^}]+\})+)/m) || [])[1] || '';

/* ---------- the computer: what a card is worth, and who draws next ---------- */
const NONE = { name: '', type: '', text: '' }, KNOWN = new Set(Object.keys(STEPS).concat('Dandân', 'Accumulated Knowledge', 'Memory Lapse', 'Mental Note', 'Unsubstantiate', 'Control Magic'));
/** Cards played from here instead of by bot.js's general rules. */
export const ours = (s, d) => !!s.shared && (KNOWN.has(d.name) || isSnack(d));
const D = (c, defs) => defs[c.d] || NONE, pile = (s, p, z) => s.seats[p][z].map(i => s.cards[i]), land = (c, defs) => /Land/.test(D(c, defs).type), kindOf = (c, defs) => faceOf(D(c, defs), c).type || '';
const foes = (s, p) => s.seats.map((x, k) => k).filter(k => k !== p && !s.seats[k].lost), crew = (s, defs, p) => pile(s, p, 'battlefield').filter(c => isCreature(c, D(c, defs))), theirs = (s, defs, p) => foes(s, p).flatMap(k => crew(s, defs, k));
const islands = (s, defs, p) => pile(s, p, 'battlefield').filter(c => /\bIsland\b/.test(kindOf(c, defs))).length, fields = (s, defs, p) => pile(s, p, 'battlefield').filter(c => land(c, defs)).length, spent = (s, defs) => s.seats[0].graveyard.filter(i => D(s.cards[i], defs).name === 'Accumulated Knowledge').length;
/** How much this seat would like to have a card in hand. */
export function want(s, defs, p, c) {
  const d = D(c, defs), n = fields(s, defs, p), foe = theirs(s, defs, p).length; if (land(c, defs)) return (n + pile(s, p, 'hand').filter(x => x.i !== c.i && land(x, defs)).length < 4 ? 5 : n < 6 ? 2.4 : .8) + (/Island/.test(d.type) ? .3 : 0) + (cycling(d) ? .2 : 0);
  const m = matters(s, defs, p, c); if (m != null) return m; return { 'Dandân': 4.4, 'Accumulated Knowledge': 3 + spent(s, defs), 'Memory Lapse': 4.1, 'Control Magic': foe ? 4.8 : 3.2, 'Capture of Jingzhou': n > 3 ? 4.6 : 2.6, 'Chart a Course': 3.1, 'Telling Time': 2.9, Predict: 2.8, Brainstorm: 2.7, Metamorphose: foe ? 3.6 : 2.3, Unsubstantiate: 2.6, 'Mental Note': 1.9, 'Crystal Spray': foe ? 3 : 2, 'Magical Hack': foe ? 3.7 : 1.7, 'Day\'s Undoing': s.seats[p].hand.length < 3 ? 3.5 : 1.2 }[d.name] || 2 + Math.min(2, (d.cmc || 0) * .4);
}
/** How many cards others take from the top, one each turn, before this seat's next draw. */
export function before(s, p) {
  const T = s.turn; if (T.seat === p) return !T.drew || (s.extra || []).slice(-1)[0] === p ? 0 : foes(s, p).length; let n = T.drew ? 0 : 1; for (let q = (T.seat + 1) % s.seats.length; q !== p; q = (q + 1) % s.seats.length) if (!s.seats[q].lost) n++; return n;
}
/** Whose draw step comes next. */
export const drawsNext = s => (s.turn.drew ? nextUp(s) : s.turn.seat);
const best = (s, defs, p, l) => l.slice().sort((a, b) => want(s, defs, p, b) - want(s, defs, p, a));
const DIG = ['Accumulated Knowledge', 'Telling Time', 'Predict', 'Brainstorm', 'Mental Note'], inHand = (s, defs, p, n) => pile(s, p, 'hand').find(c => D(c, defs).name === n);
/** Can this seat draw before anyone else does? Then the best card goes on top; otherwise it would be a gift. */
export const soon = (s, defs, p) => before(s, p) === 0 || DIG.some(n => { const c = inHand(s, defs, p, n); return c && !!afford(s, defs, p, c); });
/** The order to leave cards in: the best one where this seat will find it, and the worst on the way there. */
export function laid(s, defs, p, l) { const o = best(s, defs, p, l), at = soon(s, defs, p) ? 0 : before(s, p); if (at === 0) return o; if (at >= o.length) return o.reverse(); const gift = o.splice(o.length - at, at).reverse(); return gift.concat(o); }
/** The computer's answer to the choice that's waiting. */
export function choose(s, defs) {
  const t = s.todo, p = t.p, base = { t: 'decide', seat: p, k: t.k }, hand = pile(s, p, 'hand'), C = l => (l || []).map(i => s.cards[i]).filter(Boolean), ids = l => l.map(c => c.i);
  if (t.what === 'dig') return Object.assign(base, settled(t, s, defs));
  if (t.what === 'trek') return Object.assign(base, { ids: wanted(s, p, t.ids[0], defs) ? t.ids.slice() : [] }); if (!s.shared && t.what === 'toss') return Object.assign(base, { ids: shed(s, p, t.n, defs, !!t.at) }); if (!s.shared && t.what === 'sift') return Object.assign(base, { ids: t.ids.slice(), off: [] });
  const q = snackChoice(s, defs, t, base); if (q) return q; if (t.what === 'order') return Object.assign(base, { ids: ids(laid(s, defs, p, C(t.ids))) });
  if (t.what === 'tell') { const o = best(s, defs, p, C(t.ids)), keep = o.shift(), l = soon(s, defs, p) || before(s, p) === 0 ? o : o.reverse(); return Object.assign(base, { ids: ids([keep].concat(l)) }); }
  if (t.what === 'back') return Object.assign(base, { ids: ids(laid(s, defs, p, best(s, defs, p, hand).slice(-t.n))) });
  if (t.what === 'toss') return Object.assign(base, { ids: ids(chaff(s, defs, p).slice(0, t.n)) });
  if (t.what === 'name') { // the top card when this seat has seen it, and otherwise the likeliest of those it hasn't
    const top = s.seats[p].library[0], mine = s.seats[p].knows || [], n = {}; if (top && mine.includes(top)) return Object.assign(base, { name: D(s.cards[top], defs).name });
    Object.values(s.cards).forEach(c => { if ((c.z === 'library' && !mine.includes(c.i)) || (c.z === 'hand' && c.o !== p)) { const k = D(c, defs).name; n[k] = (n[k] || 0) + 1; } }); return Object.assign(base, { name: Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b))[0] || 'Island' });
  }
  if (t.what === 'drop') {
    const foe = theirs(s, defs, p).sort((a, b) => (b.tapped ? 0 : 1) - (a.tapped ? 0 : 1))[0], own = islands(s, defs, p), l = hand.filter(c => droppable(D(c, defs)) && !(D(c, defs).name === 'Dandân' && !own) && !(/Aura/.test(D(c, defs).type) && !(foe && own))), v = c => (/Aura/.test(D(c, defs).type) ? 9 : land(c, defs) ? 2 : 6), c = l.sort((a, b) => v(b) - v(a))[0];
    return Object.assign(base, { ids: c ? [c.i] : [] }, c && /Aura/.test(D(c, defs).type) ? { host: foe.i } : {});
  }
  if (t.what === 'word') { // a land type its controller doesn't have
    const c = s.cards[t.at], from = t.words[0], other = LANDS.filter(w => w !== from), field = c ? pile(s, c.c, 'battlefield').map(x => kindOf(x, defs)).join(' ') : ''; return Object.assign(base, { w: [from, other.find(w => !field.includes(w)) || other[0]] });
  }
  return base;
}
export const droppable = d => /\b(Artifact|Creature|Enchantment|Land)\b/.test(d.type || '');

/* ---------- the computer: casting ---------- */
const aim = (s, i) => ({ i, z: s.cards[i].z, nth: s.cards[i].nth });
/** The action that casts one of these cards, at tgt if it has a target, or null when it can't be paid for. */
function cast(s, defs, p, c, tgt, keep) {
  if (!c) return null; const w = afford(s, defs, p, c, keep), d = D(c, defs); if (!w) return null; const base = { t: 'cast', seat: p, id: c.i, tap: w.tap, use: w.use }; if (tgt) base.aims = [aim(s, tgt)];
  if (!/Instant|Sorcery/.test(d.type)) return Object.assign(base, tgt ? { enter: { host: tgt, p: 0, q: 0 }, tgt } : {});
  const r = script(d, parse(ways(d)[0].text, null, { token: () => '' })); if (r.slots.length && (!tgt || legal(s, defs, p, c.i, r.slots[0], tgt) !== 'yes')) return null; return Object.assign(base, { fx: aimed(s, p, r, r.slots.length ? [[tgt]] : []), left: [] });
}
const fishy = (c, defs) => /When you control no Island/.test(faceOf(D(c, defs), c).text || '');
/** The cheapest way to be rid of a creature, or null. */
function away(s, defs, p, l, own) {
  for (const c of l) for (const n of ['Magical Hack', 'Crystal Spray', 'Unsubstantiate', 'Metamorphose']) { if (/Hack|Spray/.test(n) && !fishy(c, defs)) continue; if (own && n === 'Unsubstantiate') continue; const a = cast(s, defs, p, inHand(s, defs, p, n), c.i); if (a) return a; } return null;
}
/** Draws with an instant, or by cycling a land there's no use for. */
function dig(s, defs, p, keep) {
  for (const n of DIG) { const a = cast(s, defs, p, inHand(s, defs, p, n), null, keep); if (a) return a; }
  if (fields(s, defs, p) > 4) for (const c of pile(s, p, 'hand')) { const z = cycling(D(c, defs)), src = sources(s, defs, p), w = z && src.reduce((n, x) => n + x.n, 0) - (keep || 0) > 0 && payFor(src, z, 0); if (w) return { t: 'cycle', seat: p, id: c.i, tap: w.tap, use: w.use }; } return null;
}
/** Gives up a land for a card once there are plenty of them: The Surgical Bay, or Haunted Fengraf with a creature to find. */
function trade(s, defs, p) {
  if (fields(s, defs, p) < 7) return null; for (const c of pile(s, p, 'battlefield')) {
    const d = D(c, defs), u = usesOf(d); if (!u || !u.cost || !u.tap || !u.sac || c.tapped || (d.name === 'Haunted Fengraf' && !pile(s, p, 'graveyard').some(x => isCreature(x, D(x, defs))))) continue; const w = payFor(sources(s, defs, p).filter(x => x.i !== c.i), u.cost, 0);
    if (w) return [{ t: 'tap', ids: w.tap, val: true, seat: p }, { t: 'use', id: c.i, seat: p, fx: usesFx(u, p, s), aims: [], left: [], tap: true, sac: true }];
  } return null;
}
/** The computer's own main phase, once it has played a land. */
export function mainMove(s, defs, p) {
  const b = s.seats[p].bot, n = fields(s, defs, p), own = islands(s, defs, p), I = x => inHand(s, defs, p, x), hand = s.seats[p].hand.length, keep = b.inter && b.aggro < 2 && I('Memory Lapse') && n > 3 ? 2 : 0, foe = theirs(s, defs, p); let a; if (snacking(s, defs)) { if ((a = snackMain(s, defs, p))) return a; if (n < 4 && !pile(s, p, 'hand').some(c => land(c, defs))) return dig(s, defs, p, keep); return null; }
  if (own && (a = cast(s, defs, p, I('Dandân'), null, keep))) return a; if (foe.length && (own || foe.some(c => !fishy(c, defs))) && (a = cast(s, defs, p, I('Control Magic'), (own ? foe[0] : foe.find(c => !fishy(c, defs))).i))) return a;
  if (b.inter && foe.length && (a = away(s, defs, p, foe, true)) && !(a.fx[0].k === 'tuck')) return a; // Metamorphose waits for their turn, so they don't simply draw it again
  if ((a = cast(s, defs, p, I('Capture of Jingzhou')))) return a; if (hand < 3 && foes(s, p).some(k => s.seats[k].hand.length > hand + 1) && (a = cast(s, defs, p, I('Day\'s Undoing')))) return a;
  if ((a = cast(s, defs, p, I('Chart a Course'), null, keep))) return a; const short = n < 4 && !pile(s, p, 'hand').some(c => land(c, defs)); return short || hand > 7 ? dig(s, defs, p, keep) : null;
}
const calmly = (s, p) => ((s.turn.acted || {})[p] || 0) < 4;
/** On someone else's turn: rid of attackers, or drawing as it ends. */
export function react(s, defs, p, among) {
  const b = s.seats[p].bot; if (!calmly(s, p)) return null; if (snacking(s, defs)) return snackReact(s, defs, p, among); if (among) return b.inter ? away(s, defs, p, among.map(i => s.cards[i]).filter(c => c && landHeld(s, defs, c, p))) : null;
  return dig(s, defs, p) || (() => { const c = inHand(s, defs, p, 'Crystal Spray'), at = s.seats.flatMap(x => x.battlefield).find(i => !LANDS.some(w => (kindOf(s.cards[i], defs) + (faceOf(D(s.cards[i], defs), s.cards[i]).text || '')).includes(w))); return c && at ? cast(s, defs, p, c, at) : null; })() || trade(s, defs, p);
}
/** How much a player's spell matters to seat p. */
function threat(s, defs, p, c) {
  const n = D(c, defs).name, at = (c.aims || []).map(x => s.cards[x.i]).filter(Boolean), mine = at.some(x => x.c === p);
  if (n === 'Accumulated Knowledge') return 1.6 + spent(s, defs); if (n === 'Day\'s Undoing') return 3 + s.seats[p].hand.length - s.seats[c.c].hand.length; if (mine) return n === 'Memory Lapse' || n === 'Unsubstantiate' ? 1 + Math.max(...at.map(x => (x.c === p ? want(s, defs, p, x) : 0))) : 4.6;
  return { 'Dandân': 4.4, 'Capture of Jingzhou': 6, 'Control Magic': 3, 'Chart a Course': 3, Brainstorm: 2.5, 'Telling Time': 2.5, Predict: 2.4, 'Mental Note': 1.5 }[n] || matters(s, defs, p, c) || 1;
}
/** The computer's answer to a player's spell on top of the stack, another Memory Lapse included, or null. */
export function reply(s, defs, id) {
  const c = s.cards[id]; if (!c || c.z !== 'stack' || !isHuman(s.seats[c.c])) return null;
  for (const p of foes(s, c.c)) { const b = s.seats[p].bot; if (!b || !b.inter || !calmly(s, p)) continue; const v = threat(s, defs, p, c), z = snacking(s, defs) && snackReply(s, defs, p, id, 0); if (z) return z; if (v < [99, 3.4, 2.4][b.inter] || luck(s, 'reply' + p + id) > [0, .8, .95][b.inter]) continue; const a = cast(s, defs, p, inHand(s, defs, p, 'Memory Lapse'), id) || (snacking(s, defs) && snackReply(s, defs, p, id, v)) || (v > 4 && cast(s, defs, p, inHand(s, defs, p, 'Unsubstantiate'), id)); if (a) return a; }
  return null;
}
/** Which spell Mystic Sanctuary should put back, or null: only when this seat draws it, not the next player. */
export function rescue(s, defs, p) { if (!soon(s, defs, p)) return null; const l = best(s, defs, p, pile(s, p, 'graveyard').filter(c => /Instant|Sorcery/.test(D(c, defs).type)))[0]; return l && want(s, defs, p, l) > 2.7 ? l.i : null; }
/** Instants that change what's on top, or who gets it. */
const STIR = /^(Accumulated Knowledge|Brainstorm|Crystal Spray|Mental Note|Metamorphose|Predict|Telling Time|Artistic Refusal|Chemister's Insight|Footbottom Feast|Frantic Search|Gravepurge|Otherworldly Gaze|Plagiarize|Psychic Spiral|Pulse of the Grid|Tainted Indulgence|Thought Scour)$/;
/** Something a player holds that could change what the next draw is, by name, or ''. */
export function meddle(s, defs) {
  for (let p = 0; p < s.seats.length; p++) { const x = s.seats[p]; if (x.kind !== 'deck' || x.bot || x.lost) continue; const money = purse(s, defs, p), hand = pile(s, p, 'hand'), can = z => pays(money, z), c = hand.find(h => STIR.test(D(h, defs).name) && can(D(h, defs).cost)) || pile(s, p, 'graveyard').find(h => { const w = again(D(h, defs)); return w && /^(Otherworldly Gaze|Chemister's Insight)$/.test(D(h, defs).name) && hand.length >= w.toss && can(w.cost); }) || pile(s, p, 'battlefield').find(h => isClue(D(h, defs)) && can('{2}')) || (snacking(s, defs) && hand.find(h => cycling(D(h, defs)) && can(cycling(D(h, defs))))); if (c) return D(c, defs).name; } return '';
}
