// Sneaky Snacker, the other shared deck: what its cards do step by step, and how the computer plays it.
// The faeries come back for whoever draws a third card in a turn, so discarding them is good, and so is counting draws.
import { isCreature, stats } from './engine.js';
import { ways, parse, aimed, legal } from './spells.js';
import { payFor, sources, luck } from './bot.js';
import { tokenOf } from './tokens.js';
import { want, script, usesOf, usesFx, isClue, cycling, soon, laid } from './pool.js';

const NONE = { name: '', type: '', text: '' }, ALL = { any: [], not: [], all: true }, slot = (kinds, label, o) => Object.assign({ kinds, on: ALL, foe: false, other: false, label, min: 1, max: 1 }, o);
const SPELL = slot(['spell'], 'target spell'), BODY = slot(['perm'], 'target creature', { on: { any: ['creature'], not: [] } }), ANYONE = slot(['player'], 'target player'), FOE = slot(['player'], 'target opponent', { foe: true }), DEAD = (label, on, max) => slot(['card'], label, { on, mine: true, min: 0, max });
const mine = {}, draw = n => ({ k: 'draw', n, who: mine }), ask = (what, o) => Object.assign({ k: 'ask', what }, o), toss = (n, o) => ask('toss', Object.assign({ n }, o)), CORPSES = () => ({ slots: [DEAD('any number of target creature cards from the graveyard', { any: ['creature'], not: [] }, 99)], fx: [{ k: 'heap', bulk: 0 }, draw(1)] });
/** Each card's steps. t: the words of the chosen modes; o: { token(words), dug: cast from the graveyard, nth: the object a trigger is about, foe: the only opponent }. pl, at, bulk: which slot's targets a step is about. */
const CARDS = {
  'Sneaky Snacker': (t, o) => ({ fx: [{ k: 'snack', nth: o.nth }] }),
  'Artistic Refusal': t => { const c = /counter target spell/.test(t), d = /draw (two|2) cards/.test(t); return { slots: c ? [SPELL] : [], fx: (c ? [{ k: 'counter', at: 0 }] : []).concat(d ? [draw(2), toss(1)] : []) }; },
  'Chemister\'s Insight': () => ({ fx: [draw(2)] }),
  'Devious Cover-Up': () => ({ slots: [SPELL, DEAD('up to four target cards from the graveyard', ALL, 4)], fx: [{ k: 'counter', exile: true, at: 0 }, { k: 'mix', bulk: 1 }] }),
  'Dream Salvage': () => ({ slots: [FOE], fx: [{ k: 'dream', pl: 0 }] }), 'Footbottom Feast': CORPSES, Gravepurge: CORPSES,
  'Frantic Search': () => ({ fx: [draw(2), toss(2), ask('wake', { n: 3 })] }),
  'Funeral Charm': t => (/discards/.test(t) ? { slots: [ANYONE], fx: [toss(1, { pl: 0 })] } : /swampwalk/.test(t) ? { slots: [BODY], fx: [{ k: 'lend', words: ['swampwalk'], at: 0 }] } : /gets/.test(t) ? { slots: [BODY], fx: [{ k: 'pump', p: 2, q: -1, at: 0 }] } : { fx: [] }),
  'Otherworldly Gaze': () => ({ fx: [ask('sift', { n: 3, to: 'graveyard' })] }),
  Peppersmoke: () => ({ slots: [BODY], fx: [Object.assign(draw(1), { when: 'faerie' }), { k: 'pump', p: -1, q: -1, at: 0 }] }), // the creature only dies after the spell is done, so the draw comes first
  Plagiarize: () => ({ slots: [ANYONE], fx: [{ k: 'thief', pl: 0 }] }), 'Psychic Spiral': () => ({ fx: [{ k: 'spiral' }] }), 'Pulse of the Grid': () => ({ fx: [draw(2), toss(1), { k: 'pulse' }] }),
  'Secrets of the Key': (t, o) => ({ fx: [{ k: 'token', def: o.token ? o.token('clue') : '', n: o.dug ? 2 : 1 }] }),
  'Tainted Indulgence': () => ({ fx: [draw(2), toss(1, { unless: 'five' })] }), 'Thought Scour': () => ({ fx: [{ k: 'mill', n: 2, who: mine }, draw(1)] }),
  'Cabal Therapy': () => ({ slots: [ANYONE], fx: [ask('name', { pl: 0 }), ask('peek', { pl: 0 })] }),
  'Collective Brutality': t => { const slots = [], fx = []; let n = 0; if (/reveals their hand/.test(t)) { n++; slots.push(FOE); fx.push(ask('pluck', { pl: slots.length - 1 })); } if (/-2\/-2/.test(t)) { n++; slots.push(BODY); fx.push({ k: 'pump', p: -2, q: -2, at: slots.length - 1 }); } if (/loses (two|2) life/.test(t)) { n++; slots.push(FOE); fx.push({ k: 'drain', n: 2, pl: slots.length - 1 }, { k: 'gain', n: 2, who: mine }); } return { slots, fx, more: Math.max(0, n - 1) }; },
  'Soured Springs': (t, o) => (o.foe != null ? { fx: [{ k: 'drain', n: 1, who: { seat: o.foe } }] } : { slots: [FOE], fx: [{ k: 'drain', n: 1, pl: 0 }] }),
  'Dimir Aqueduct': () => ({ fx: [ask('home')] }), 'Temple of Deceit': () => ({ fx: [ask('sift', { n: 1, to: 'bottom' })] }),
};
export const isSnack = d => Object.hasOwn(CARDS, (d || {}).name);
/** Is this a game with the Sneaky Snacker deck? */
export const snacking = (s, defs) => !!s.shared && Object.values(s.cards).some(c => (defs[c.d] || {}).name === 'Sneaky Snacker');
export const steps = (d, text, o) => { if (!isSnack(d)) return null; const f = CARDS[d.name]; const x = f(String(text || '').toLowerCase(), o || {}); return structuredClone(Object.assign({ slots: [], left: [], more: 0 }, x)); };
/** Casting it from the graveyard: { cost, toss: cards to discard, sac: creatures to sacrifice, how }, or null. It's exiled afterwards, wherever else it would go. */
export function again(d) {
  const t = String((d || {}).text || ''), m = t.match(/^Flashback(?: |\u2014)((?:\{[^}]+\})+|Sacrifice a creature)/m); if (m) return /^S/.test(m[1]) ? { cost: '', toss: 0, sac: 1, how: 'Flashback' } : { cost: m[1], toss: 0, sac: 0, how: 'Flashback' };
  return /^Jump-start/m.test(t) ? { cost: d.cost, toss: 1, sac: 0, how: 'Jump-start' } : null;
}

/* ---------- the computer ---------- */
const D = (c, defs) => defs[c.d] || NONE, pile = (s, p, z) => s.seats[p][z].map(i => s.cards[i]), foes = (s, p) => s.seats.map((x, k) => k).filter(k => k !== p && !s.seats[k].lost), named = (s, defs, p, z, n) => pile(s, p, z).filter(c => D(c, defs).name === n), SN = 'Sneaky Snacker';
const crew = (s, defs, p) => pile(s, p, 'battlefield').filter(c => isCreature(c, D(c, defs))), land = (c, defs) => /Land/.test(D(c, defs).type), money = (s, defs, p) => sources(s, defs, p).reduce((n, x) => n + x.n, 0), size = z => (z.match(/\{[^}]+\}/g) || []).reduce((n, x) => n + (+x.slice(1, -1) || (/\d/.test(x) ? 0 : 1)), 0);
/** What this seat would rather have in its graveyard than in its hand: faeries, and lands it doesn't need. */
const waste = (s, defs, p) => { const l = pile(s, p, 'hand'), n = pile(s, p, 'battlefield').filter(c => land(c, defs)).length; return l.filter(c => D(c, defs).name === SN).concat(n > 4 ? l.filter(c => land(c, defs)) : []); };
const stolen = (s, p) => (s.turn.thieves || []).some(x => x.from === p && x.to !== p), drawn = (s, p) => (s.turn.drawn || {})[p] || 0;
/** Casts a card at these targets, or null. o: { text: chosen modes, keep: mana to leave, toss, sac: card ids given up } */
function shoot(s, defs, p, c, picks, o = {}) {
  if (!c) return null; const d = D(c, defs), dug = c.z === 'graveyard', way = dug ? again(d) : null; if (dug && !way) return null; let cost = way ? way.cost : d.cost, src = sources(s, defs, p), help = [];
  if (/^Convoke/m.test(d.text)) { help = crew(s, defs, p).filter(x => !x.tapped).slice(0, 4); if (help.length) cost = cost.replace(/\{(\d+)\}/, (z, n) => (n - help.length > 0 ? '{' + (n - help.length) + '}' : '')); }
  if (src.reduce((n, x) => n + x.n, 0) - (o.keep || 0) < size(cost)) return null; const w = cost ? payFor(src, cost, 0) : { tap: [], use: [] }; if (!w) return null;
  const r = script(d, parse(ways(d)[0].text, null, { token: () => '' }), { text: o.text, dug, token: q => tokenOf(q, defs, d.tokens || []) }); if (r.slots.some((z, k) => (picks[k] || []).length < z.min || (picks[k] || []).some(q => legal(s, defs, p, c.i, z, q) !== 'yes'))) return null;
  const flat = picks.flat(), a = { t: 'cast', seat: p, id: c.i, tap: w.tap.concat(help.map(x => x.i)), use: w.use, fx: aimed(s, p, r, picks), left: [], aims: flat.map(q => (/^p\d/.test(q) ? { p: +q.slice(1) } : { i: q, z: s.cards[q].z, nth: s.cards[q].nth })) }; if (o.toss || o.sac) a.costs = { toss: o.toss || [], sac: o.sac || [] }; return a;
}
const DRAWS = { Brainstorm: 3, 'Chemister\'s Insight': 2, 'Frantic Search': 2, 'Pulse of the Grid': 2, 'Tainted Indulgence': 2, 'Artistic Refusal': 2, 'Thought Scour': 1, Predict: 1, 'Footbottom Feast': 1, Gravepurge: 1 };
/** Uses a permanent's or token's own ability. */
function use(s, defs, p, c) {
  const u = usesOf(D(c, defs)); if (!u || (u.tap && c.tapped)) return null; const w = payFor(sources(s, defs, p).filter(x => x.i !== c.i), u.cost, 0); if (!w) return null;
  return [{ t: 'tap', ids: w.tap, val: true, seat: p }, { t: 'use', id: c.i, seat: p, fx: usesFx(u, p, s), aims: [], left: [], tap: u.tap, sac: u.sac }];
}
/** Every way to draw right now: { n: cards, cost: mana, act }. */
function options(s, defs, p, keep) {
  const out = [], M = money(s, defs, p); if (stolen(s, p)) return out;
  Object.keys(DRAWS).forEach(n => { const c = named(s, defs, p, 'hand', n)[0]; if (!c) return; const best = /Feast|purge/.test(n) ? named(s, defs, p, 'graveyard', SN).slice(0, 1).map(x => x.i) : null, a = shoot(s, defs, p, c, best ? [best] : [], { keep, text: 'draw two cards, then discard a card' }); if (a) out.push({ n: DRAWS[n], cost: n === 'Frantic Search' ? 0 : size(D(c, defs).cost), act: a, name: n }); });
  const old = named(s, defs, p, 'graveyard', 'Chemister\'s Insight')[0], spare = waste(s, defs, p)[0]; if (old && spare) { const a = shoot(s, defs, p, old, [], { keep, toss: [spare.i] }); if (a) out.push({ n: 2, cost: 4, act: a, name: 'again' }); }
  pile(s, p, 'battlefield').forEach(c => { if (isClue(D(c, defs))) { const a = M - (keep || 0) >= 2 && use(s, defs, p, c); if (a) out.push({ n: 1, cost: 2, act: a, name: 'Clue' }); } });
  if (pile(s, p, 'battlefield').filter(c => land(c, defs)).length > 3) pile(s, p, 'hand').forEach(c => { const z = cycling(D(c, defs)), w = z && M - (keep || 0) >= size(z) && payFor(sources(s, defs, p), z, 0); if (w) out.push({ n: 1, cost: size(z), act: { t: 'cycle', seat: p, id: c.i, tap: w.tap, use: w.use }, name: 'cycle' }); });
  return out;
}
/** The first of the draws that get this seat to three this turn, when there's a faerie to bring back. */
function third(s, defs, p) {
  const need = 3 - drawn(s, p), l = options(s, defs, p); if (need < 1 || !l.length || !named(s, defs, p, 'graveyard', SN).length) return null; let M = money(s, defs, p), n = 0; const out = [];
  l.sort((a, b) => a.cost / a.n - b.cost / b.n).forEach(x => { if (n < need && x.cost <= M) { M -= x.cost; n += x.n; out.push(x); } }); return n >= need ? out.sort((a, b) => a.cost - b.cost)[0].act : null;
}
/** Kills a small creature at instant speed. */
function swat(s, defs, p, l) {
  const own = crew(s, defs, p).some(c => /Faerie/.test(D(c, defs).type)); for (const c of l.filter(x => stats(x, D(x, defs)).q <= 1)) for (const [n, text] of [['Peppersmoke', ''], ['Funeral Charm', 'target creature gets +2/-1']]) { const h = named(s, defs, p, 'hand', n)[0], a = h && shoot(s, defs, p, h, [[c.i]], { text }); if (a && (n !== 'Funeral Charm' || !own || !named(s, defs, p, 'hand', 'Peppersmoke').length)) return a; } return null;
}
const seenOf = (s, k) => (s.bare || []).filter(i => s.cards[i] && s.cards[i].z === 'hand' && s.cards[i].o === k).map(i => s.cards[i]);
/** The nonland card to name with Cabal Therapy: one that was seen, or else the likeliest. */
export function guess(s, defs, p, k) {
  const known = seenOf(s, k).filter(c => !land(c, defs)).sort((a, b) => want(s, defs, p, b) - want(s, defs, p, a)); if (known.length) return D(known[0], defs).name; const n = {}, eye = s.seats[p].knows || [];
  Object.values(s.cards).forEach(c => { if (land(c, defs) || c.token) return; if ((c.z === 'library' && !eye.includes(c.i)) || (c.z === 'hand' && c.o !== p)) { const q = D(c, defs).name; n[q] = (n[q] || 0) + (q === SN ? .3 : 1); } }); return Object.keys(n).sort((a, b) => n[b] - n[a] || a.localeCompare(b))[0] || SN;
}
/** The computer's own main phase. */
export function snackMain(s, defs, p) {
  const b = s.seats[p].bot, I = n => named(s, defs, p, 'hand', n)[0], rival = foes(s, p).sort((x, y) => s.seats[y].hand.length - s.seats[x].hand.length)[0], M = money(s, defs, p), keep = b.inter && b.aggro < 2 && I('Memory Lapse') && M > 3 ? 2 : 0; let a; if (rival == null) return null;
  if ((a = third(s, defs, p))) return a; const prey = foes(s, p).flatMap(k => crew(s, defs, k)).filter(c => stats(c, D(c, defs)).q <= 2)[0], junk = waste(s, defs, p), full = s.seats[rival].hand.length > 0;
  if (I('Collective Brutality') && (prey || full || s.seats[rival].life <= 2)) { const modes = (prey ? [['target creature gets -2/-2', prey.i]] : []).concat(full ? [['target opponent reveals their hand', 'p' + rival]] : [], [['target opponent loses 2 life', 'p' + rival]]).slice(0, 1 + junk.length), order = ['reveals', '-2/-2', 'loses'], l = modes.sort((x, y) => order.findIndex(q => x[0].includes(q)) - order.findIndex(q => y[0].includes(q))); a = shoot(s, defs, p, I('Collective Brutality'), l.map(x => [x[1]]), { text: l.map(x => x[0]).join('\n'), toss: junk.slice(0, l.length - 1).map(c => c.i), keep }); if (a) return a; }
  if (full && (a = shoot(s, defs, p, I('Cabal Therapy'), [['p' + rival]], { keep }))) return a;
  const dug = named(s, defs, p, 'graveyard', 'Cabal Therapy')[0], fodder = crew(s, defs, p).sort((x, y) => (y.tapped ? 1 : 0) - (x.tapped ? 1 : 0))[0]; if (dug && fodder && seenOf(s, rival).some(c => !land(c, defs) && want(s, defs, p, c) > 2.5) && (a = shoot(s, defs, p, dug, [['p' + rival]], { sac: [fodder.i] }))) return a;
  if (b.inter && crew(s, defs, p).length && (a = swat(s, defs, p, foes(s, p).flatMap(k => crew(s, defs, k)).filter(c => !c.tapped)))) return a; if (!stolen(s, p) && s.seats[p].hand.length < 7) for (const n of ['Frantic Search', 'Tainted Indulgence']) if ((a = shoot(s, defs, p, I(n), [], { keep: n === 'Frantic Search' ? 0 : keep }))) return a;
  if (I(SN) && (a = payFor(sources(s, defs, p), '{U}{B}', 0)) && M - keep >= 2) return { t: 'cast', seat: p, id: I(SN).i, tap: a.tap, use: a.use }; return null;
}
/** On someone else's turn: attackers, and as it ends, drawing, faeries first. */
export function snackReact(s, defs, p, among) {
  if (among) return s.seats[p].bot.inter ? swat(s, defs, p, among.map(i => s.cards[i]).filter(Boolean)) : null; let a = third(s, defs, p); if (a) return a; const I = n => named(s, defs, p, 'hand', n)[0], G = n => named(s, defs, p, 'graveyard', n)[0], hand = s.seats[p].hand.length, M = money(s, defs, p), k = foes(s, p).sort((x, y) => ((s.turn.tossed || {})[y] || 0) - ((s.turn.tossed || {})[x] || 0))[0];
  if (((s.turn.tossed || {})[k] || 0) > 1 && !stolen(s, p) && (a = shoot(s, defs, p, I('Dream Salvage'), [['p' + k]]))) return a;
  if (M > 4 && named(s, defs, p, 'graveyard', SN).length > 1 && (a = shoot(s, defs, p, I('Psychic Spiral'), []))) return a; // before someone else brings them back
  const l = options(s, defs, p).filter(x => !/Feast|purge/.test(x.name) || named(s, defs, p, 'graveyard', SN).length).sort((x, y) => y.n - x.n); if (hand < 8 && l.length) return l[0].act;
  if ((a = shoot(s, defs, p, I('Otherworldly Gaze'), []) || shoot(s, defs, p, I('Secrets of the Key'), []) || shoot(s, defs, p, G('Otherworldly Gaze'), []) || shoot(s, defs, p, G('Secrets of the Key'), []))) return a;
  if (k != null && s.seats[k].hand.length && s.seats[k].hand.length < 3 && (a = shoot(s, defs, p, I('Funeral Charm'), [['p' + k]], { text: 'target player discards a card' }))) return a;
  for (const c of pile(s, p, 'battlefield')) { const n = D(c, defs).name; if ((n === 'Sinister Hideout' || (n === 'Geier Reach Sanitarium' && waste(s, defs, p).length && !stolen(s, p))) && (a = use(s, defs, p, c))) return a; }
  return null;
}
const MATTERS = { 'Sneaky Snacker': 1.8, 'Artistic Refusal': 3.5, 'Chemister\'s Insight': 3, 'Devious Cover-Up': 3.6, 'Dream Salvage': 3, 'Frantic Search': 3.4, 'Funeral Charm': 1.8, 'Footbottom Feast': 2, Gravepurge: 2, 'Otherworldly Gaze': 1.6, Peppersmoke: 2.2, Plagiarize: 3.4, 'Psychic Spiral': 1.5, 'Pulse of the Grid': 3.5, 'Secrets of the Key': 1.8, 'Tainted Indulgence': 3.4, 'Thought Scour': 1.6, 'Cabal Therapy': 3.2, 'Collective Brutality': 3.5 };
export const matters = (s, defs, p, c) => { const n = D(c, defs).name; return n === 'Cabal Therapy' && !foes(s, p).some(k => s.seats[k].hand.length) ? .5 : MATTERS[n]; };
/** The cards this seat would give up first: faeries, which come back, and then whatever it wants least. */
export const chaff = (s, defs, p) => { const v = c => (D(c, defs).name === SN ? -1 : want(s, defs, p, c)); return pile(s, p, 'hand').sort((a, b) => v(a) - v(b)); };
/** Answers a player's spell: steals the cards it draws, or counters it. */
export function snackReply(s, defs, p, id, v) {
  const b = s.seats[p].bot, c = s.cards[id], n = D(c, defs).name, I = q => named(s, defs, p, 'hand', q)[0]; let a; if ((DRAWS[n] || 0) > 1 && !stolen(s, c.c) && luck(s, 'steal' + p + id) < [0, .7, .95][b.inter] && (a = shoot(s, defs, p, I('Plagiarize'), [['p' + c.c]]))) return a;
  if (v < 3) return null; return shoot(s, defs, p, I('Devious Cover-Up'), [[id], []]) || shoot(s, defs, p, I('Artistic Refusal'), [[id]], { text: 'counter target spell\ndraw two cards, then discard a card' });
}
/** The computer's answers to the choices only this deck asks for. */
export function snackChoice(s, defs, t, base) {
  const p = t.p, C = l => (l || []).map(i => s.cards[i]).filter(Boolean), v = c => want(s, defs, p, c), ids = l => l.map(c => c.i);
  if (t.what === 'sift') { // good cards stay for this seat's own draw. Otherwise the next player would get them
    const l = C(t.ids), mineNext = soon(s, defs, p), out = l.filter(c => D(c, defs).name === SN && t.to === 'graveyard' || (mineNext ? v(c) < 2 : v(c) > 2.6)), keep = l.filter(c => !out.includes(c)); return Object.assign(base, { ids: ids(laid(s, defs, p, keep)), off: ids(out) });
  }
  if (t.what === 'peek') return Object.assign(base, { ids: [] });
  if (t.what === 'wake') return Object.assign(base, { ids: C(t.ids).sort((a, b) => (/Aqueduct/.test(D(b, defs).name) ? 1 : 0) - (/Aqueduct/.test(D(a, defs).name) ? 1 : 0)).slice(0, t.n).map(c => c.i) });
  if (t.what === 'home') { const q = c => (/Aqueduct/.test(D(c, defs).name) ? -5 : 0) + (c.tapped ? 2 : 0) + (/Backwater|Springs|Temple|Sanctuary/.test(D(c, defs).name) ? 1 : 0); return Object.assign(base, { ids: [C(t.ids).sort((a, b) => q(b) - q(a))[0].i] }); }
  if (t.what === 'pluck') return Object.assign(base, { ids: !t.ok.length ? [] : [C(t.ok).sort((a, b) => v(b) - v(a))[0].i] });
  if (t.what === 'name' && t.foe != null) return Object.assign(base, { name: guess(s, defs, p, t.foe) }); return null;
}
