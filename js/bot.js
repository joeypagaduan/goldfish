// Simulated opponents. Each pilots a real deck: read.js turns its cards into things it can do, and think() looks at the
// state and answers with the next engine action. It needs no screen and no memory, so undo and saved games just work.
import { canBlock, crowd } from './evade.js';
import { reworded, landHeld, isHuman, isCreature, isLand, has, stats, combatResult, drawWaiting, faceOf, facts, wiped, isPermanent, forced, canAttack, nextLevel, offered, amount } from './engine.js';
import { read, fits, playable, effects } from './read.js';
import { abilityOf, outcome } from './triggers.js';
import { aimed, legal } from './spells.js';
import { tokenOf } from './tokens.js';
import { ours, choose, mainMove, react as poolReact, reply, rescue, meddle } from './pool.js';
import { chaff } from './snack.js';

/** An opponent's seat for newGame. deck: { name, commanders, main, cards }. */
export function botSeat(deck, aggro, inter, commander) {
  const main = commander ? deck.main : deck.commanders.concat(deck.main);
  return { name: deck.name, kind: 'deck', bot: { aggro: aggro, inter: inter }, deck: { commanders: commander ? deck.commanders : [], main: main, lands: [...new Set(main)].filter(i => read(deck.cards[i]).land) } };
}

/* ---------- judging the table ---------- */
/** A steady coin flip: the same moment always gives the same answer, so undo and replays agree. */
export function luck(s, salt) { let h = 2166136261; const t = s.rng + '|' + (s.clock || 0) + '|' + salt; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
export function worth(c, def) {
  const x = stats(c, def), f = faceOf(def, c), kw = w => (has(c, def, w) ? 1 : 0);
  return x.p + x.q * .5 + (def.cmc || 0) * .5 + kw('flying') * 1.5 + kw('deathtouch') + kw('double strike') * 2 + (c.cmd ? 2 : 0) + (c.token ? -1 : 0) + Math.min(3, String(f.text || '').length / 90);
}
const NONE = { name: '', type: '', text: '', cost: '', cmc: 0 };
const pile = (s, p, z) => s.seats[p][z].map(i => s.cards[i]);
const crew = (s, defs, p) => pile(s, p, 'battlefield').filter(c => isCreature(c, defs[c.d] || NONE));
const foes = (s, p) => s.seats.map((x, k) => k).filter(k => k !== p && !s.seats[k].lost);
const know = (c, defs) => read(c.hack ? reworded(defs[c.d] || NONE, c) : defs[c.d] || NONE, c.z === 'battlefield' && c.face);
const value = (s, defs, c) => { const d = defs[c.d] || NONE; return isCreature(c, d) ? worth(c, d) : isLand(c, d) ? 1 : 1 + (d.cmc || 0) + Math.min(3, String(d.text || '').length / 60) - (c.token ? 3 : 0); };
/** The best thing for a removal effect to hit, or null. The people testing decks get a little more attention than other opponents. */
function mark(s, defs, p, fx, among) {
  let best = null;
  foes(s, p).forEach(k => pile(s, k, 'battlefield').forEach(c => {
    if (among && !among.includes(c.i)) return;
    const d = defs[c.d] || NONE, cr = isCreature(c, d); if (has(c, d, 'hexproof') || has(c, d, 'shroud') || !fits(fx.on, facts(s, c, d))) return;
    if (fx.k === 'kill' && has(c, d, 'indestructible')) return;
    if (/^(dmg|shrink)$/.test(fx.k) && (!cr || (fx.k === 'dmg' && has(c, d, 'indestructible')) || stats(c, d).q - (fx.k === 'dmg' ? c.dmg || 0 : 0) > fx.n)) return;
    let v = value(s, defs, c); if (fx.k === 'bounce' && c.token) v += 2; if (isHuman(s.seats[k])) v *= 1.25;
    if (!best || v > best.v) best = { c: c, v: v };
  }));
  return best;
}

/* ---------- mana ---------- */
export function sources(s, defs, p) {
  return pile(s, p, 'battlefield').filter(c => !c.tapped).map(c => { const r = know(c, defs), d = defs[c.d] || NONE; return !r.mana || c.down || (isCreature(c, d) && c.since === s.clock && !has(c, d, 'haste')) ? null : { i: c.i, n: r.mana.n, colors: r.mana.colors, sac: r.mana.sac }; }).filter(Boolean).sort((a, b) => a.sac - b.sac || a.colors.length - b.colors.length || a.n - b.n);
}
const total = l => l.reduce((n, x) => n + x.n, 0);
/** Which lands and rocks pay for a cost like "{2}{W}{U}", or null. extra: commander tax, or the value of X. */
export function payFor(src, cost, extra) {
  let any = extra || 0; const pips = []; (cost.match(/\{[^}]+\}/g) || []).forEach(z => { const t = z.slice(1, -1); if (/^\d+$/.test(t)) any += +t; else if (/\/P/.test(t)) pips.push(t.replace(/\/P/, '').replace(/\//g, '')); else if (/^2\//.test(t)) any += 2; else if (!/^[XYZ]$/.test(t)) pips.push(t.replace(/\//g, '')); });
  const left = src.slice(), out = { tap: [], use: [] }; let float = [];
  const take = x => { left.splice(left.indexOf(x), 1); (x.sac ? out.use : out.tap).push(x.i); for (let k = 0; k < x.n; k++) float.push(x.colors); };
  for (const q of pips) {
    const ok = c => [...q].some(z => c.includes(z)); let f = float.findIndex(ok);
    if (f === -1) { const x = left.find(y => ok(y.colors)); if (!x) return null; take(x); f = float.findIndex(ok); } float.splice(f, 1);
  }
  while (any > 0) { if (float.length) { float.pop(); any--; continue; } const x = left.filter(y => !y.sac && y.n <= any).sort((a, b) => b.n - a.n)[0] || left.find(y => !y.sac) || left[0]; if (!x) return null; take(x); }
  return out;
}
const taxOf = (s, p, c) => (c.z === 'command' ? (s.seats[p].tax[c.i] || 0) * 2 : 0);
/** How a card would be paid for now: { tap, use, x, spent }, or null. keep: mana to leave untapped. */
export function afford(s, defs, p, c, keep) {
  const r = know(c, defs), src = sources(s, defs, p), have = total(src) - (keep || 0), base = r.cmc + taxOf(s, p, c); if ((!r.cost && !r.cmc) || base > have) return null;
  const x = r.x ? have - base : 0; if (r.x && x < 2) return null; const w = payFor(src, r.cost, taxOf(s, p, c) + x); return w && Object.assign(w, { x: x, spent: base + x });
}

/* ---------- making a card's effects ready: numbers, targets, tokens ---------- */
const bare = t => t.replace(/^[\dx*]+\/[\dx*]+ /, '');
/** Fills in a list of effects, or gives null when a target it needs isn't there. loose: skip what can't be done (triggers). */
function ready(s, defs, p, src, list, o) {
  o = o || {}; const out = [], D = c => defs[c.d] || NONE; let hit = 0;
  for (const f0 of list) {
    const f = Object.assign({}, f0); if (f.n === 'x') f.n = o.x || 0; let ok = true;
    if (f.k === 'counter') ok = false;
    else if (/^(kill|exile|bounce|dmg|shrink)$/.test(f.k)) {
      const m = mark(s, defs, p, f, o.among), low = f.face && foes(s, p).find(k => s.seats[k].life <= f.n); if (low != null && low !== false && low !== undefined) { f.k = 'drain'; f.to = low; hit = 99; } else if (m && m.v >= (o.picky || 0) + (f.k === 'bounce' ? 1.5 : 0)) { f.tgt = m.c.i; hit = Math.max(hit, m.v); } else ok = false;
    } else if (f.one) { const l = foes(s, p).sort((a, b) => crew(s, defs, b).length - crew(s, defs, a).length || luck(s, 'one' + a) - .5); f.to = l[0]; if (f.to == null) ok = false; else if (f.k === 'edict' && !offered(s, f.to, f.what || 'creature', defs).length) ok = false; }
    else if (f.k === 'edict') ok = foes(s, p).some(k => offered(s, k, f.what || 'creature', defs).length);
    else if (f.k === 'token') { f.def = tokenOf(f.what, defs, (defs[src.d] || NONE).tokens); ok = !!f.def; }
    else if (f.k === 'raise') { const l = pile(s, p, 'graveyard').filter(c => isCreature(c, D(c)) && playable(D(c))).sort((a, b) => (D(b).cmc || 0) - (D(a).cmc || 0)); ok = l.length > 0; if (ok) f.tgt = l[0].i; }
    else if (f.k === 'ramp') { const own = pile(s, p, 'battlefield').map(c => D(c).name), l = pile(s, p, 'library').filter(c => know(c, defs).land && (!f.basic || /Basic/.test(D(c).type)) && (f.basic || /Forest|Plains|Island|Swamp|Mountain/.test(D(c).type))).sort((a, b) => own.filter(n => n === D(a).name).length - own.filter(n => n === D(b).name).length); f.ids = l.slice(0, f.n).map(c => c.i); ok = l.length > 0; }
    else if (f.k === 'tutor') { const l = pile(s, p, 'library').filter(c => !isLand(c, D(c)) && playable(D(c)) && (!f.any.length || f.any.some(t => D(c).type.toLowerCase().includes(t)))).sort((a, b) => Math.abs(D(a).cmc - 5) - Math.abs(D(b).cmc - 5)); ok = l.length > 0; f.ids = l.slice(0, 1).map(c => c.i); }
    else if (f.k === 'drop') f.ids = spare(s, defs, p, f.n, src.i);
    else if (f.k === 'grow' && f.who === 'best') { const l = crew(s, defs, p).sort((a, b) => worth(b, D(b)) - worth(a, D(a))); ok = l.length > 0; if (ok) f.tgt = l[0].i; }
    else if (/^(grow|rally)$/.test(f.k) && f.who !== 'self') ok = crew(s, defs, p).length > 0;
    if (ok) out.push(f); else if (!o.loose) return null;
  }
  return out.length ? Object.assign(out, { hit: hit }) : null;
}
/** The cards an opponent would miss least from its hand. */
function spare(s, defs, p, n, not) {
  if (s.shared) return chaff(s, defs, p).filter(c => c.i !== not).slice(0, n).map(c => c.i); const lands = pile(s, p, 'battlefield').filter(c => isLand(c, defs[c.d] || NONE)).length;
  return pile(s, p, 'hand').filter(c => c.i !== not).map(c => { const d = defs[c.d] || NONE; return { i: c.i, v: !playable(d) ? 0 : isLand(c, d) ? (lands < 5 ? 9 : 1) : 3 + Math.min(d.cmc || 0, lands + 1) }; }).sort((a, b) => a.v - b.v).slice(0, n).map(x => x.i);
}
const tgtOf = fx => (fx.find(f => f.tgt && f.k !== 'raise') || {}).tgt;
const castFx = (p, c, w, fx) => ({ t: 'cast', seat: p, id: c.i, tap: w.tap, use: w.use, fx: fx.slice(), tgt: tgtOf(fx) });
const AIMED = /^(kill|exile|bounce|dmg|shrink)$/;
/** The removal spell this seat would cast now, if any. picky: how good a target has to be. */
function removal(s, defs, p, picky, among, instant) {
  let out = null;
  pile(s, p, 'hand').forEach(c => {
    const r = know(c, defs); if (!r.spellType || ours(s, defs[c.d] || NONE) || (instant && r.sorcery)) return; const modes = r.spell.filter(l => l.some(f => AIMED.test(f.k))); if (!modes.length) return; const w = afford(s, defs, p, c); if (!w) return;
    modes.forEach(l => { const fx = ready(s, defs, p, c, l, { x: w.x, picky: picky, among: among }); if (fx && fx.hit && (!out || fx.hit - w.spent * .3 > out.v)) out = { v: fx.hit - w.spent * .3, act: castFx(p, c, w, fx) }; });
  });
  return out && out.act;
}
export const kindFits = (what, type) => !what || (what === 'noncreature' ? !/creature/i.test(type) : what === 'nonland' ? !/land/i.test(type) : what === 'historic' ? /legendary|artifact|saga/i.test(type) : what === 'permanent' || what.split(/ or |, /).some(w => type.toLowerCase().includes(w.replace(/^(other|nontoken) /, ''))));
/** A counterspell for the spell on top of the stack, or null. Also asked before a player's permanent resolves on its own. */
export function counterFor(s, defs, id) {
  const c = s.cards[id]; if (!c || !isHuman(s.seats[c.c])) return null; if (s.shared) { const a = reply(s, defs, id); if (a) return a; }
  const d = defs[c.d] || NONE; if (/can(\u2019|')t be countered/i.test(d.text || '')) return null;
  const v = (d.cmc || 0) + (c.cmd ? 2 : 0) + Math.min(2, String(d.text || '').length / 120), type = String((faceOf(d, c) || d).type || '').split(' // ')[0];
  for (const p of foes(s, c.c)) {
    const b = s.seats[p].bot; if (!b || ((s.turn.acted || {})[p] || 0) > b.inter) continue;
    if (v < [99, 4, 2.6][b.inter] || luck(s, 'counter' + p + id) > [0, .7, .9][b.inter]) continue;
    for (const h of pile(s, p, 'hand')) {
      const r = know(h, defs); if (!r.spellType || ours(s, defs[h.d] || NONE)) continue; const l = r.spell.find(m => m.some(f => f.k === 'counter' && kindFits(f.only, type) && (f.max == null || d.cmc <= f.max) && (f.min == null || d.cmc >= f.min))); if (!l) continue;
      const w = afford(s, defs, p, h); if (!w) continue; const rest = l.filter(f => f.k !== 'counter'); return castFx(p, h, w, [Object.assign({ k: 'counter', tgt: id }, l.some(f => f.k === 'counter' && f.top) ? { top: true } : {})].concat((rest.length && ready(s, defs, p, h, rest, { loose: true, x: w.x })) || []));
    }
  }
  return null;
}

/* ---------- combat ---------- */
const beats = (a, ad, b, bd) => { const x = stats(a, ad), y = stats(b, bd); return !has(b, bd, 'indestructible') && x.p > 0 && (x.p >= y.q - (b.dmg || 0) || has(a, ad, 'deathtouch')) && !(has(b, bd, 'first strike') && !has(a, ad, 'first strike') && y.p >= x.q); };
export function chooseAttack(s, defs, p) {
  const D = c => defs[c.d] || NONE, me = s.seats[p], g = me.bot.aggro;
  // goaded creatures, and ones that have to attack someone, go whether it's wise or not
  const can = crew(s, defs, p).filter(c => canAttack(s, c, D(c))), made = new Map(); can.forEach(c => { const l = forced(s, defs, c); if (l) made.set(c, l); });
  const free = can.filter(c => !made.has(c) && stats(c, D(c)).p > 0 && !(know(c, defs).mana && stats(c, D(c)).p < 2));
  let best = null;
  foes(s, p).forEach(k => {
    const able = free.concat([...made.keys()].filter(c => made.get(c).includes(k))).filter(c => landHeld(s, defs, c, k)), walls = crew(s, defs, k).filter(c => !c.tapped), life = s.seats[k].life, total = able.reduce((n, c) => n + stats(c, D(c)).p, 0);
    const go = able.filter(a => {
      if (made.has(a)) return true;
      const bl = walls.filter(b => canBlock(s, defs, b, a)); if (bl.length < crowd(s, defs, a, k).min) return true;
      const killers = bl.filter(b => beats(b, D(b), a, D(a))); if (!killers.length) return true;
      const even = killers.every(b => beats(a, D(a), b, D(b)) && worth(b, D(b)) >= worth(a, D(a)) - g * .8);
      return (even && g > 0) || (g === 2 && able.length > walls.length + 1);
    });
    const open = able.filter(a => walls.filter(b => canBlock(s, defs, b, a)).length < crowd(s, defs, a, k).min).reduce((n, c) => n + stats(c, D(c)).p, 0);
    const list = open >= life || (able.length > walls.length && total * (1 - walls.length / able.length) >= life) ? able : go, hit = list.reduce((n, c) => n + stats(c, D(c)).p, 0);
    if (!list.length) return;
    const v = hit / Math.max(8, life) * 8 + luck(s, 'foe' + p + k) * 5; if (!best || v > best.v) best = { v: v, to: k, list: list, win: list === able && hit >= life };
  });
  if (!best) return null;
  // stay home with enough blockers when the swing back would be deadly
  if (!best.win) {
    const back = Math.max(0, ...foes(s, p).map(k => crew(s, defs, k).reduce((n, c) => n + stats(c, D(c)).p, 0)));
    if (back * [1.6, 1.1, .7][g] >= me.life) { const l = best.list.filter(c => !made.has(c)).sort((a, b) => stats(b, D(b)).q - stats(a, D(a)).q); best.list = best.list.filter(c => !l.slice(0, Math.ceil(l.length / 2)).includes(c) || has(c, D(c), 'vigilance')); }
  }
  // those that aren't allowed to join the main attack go after the weakest player they may
  const rest = [...made.keys()].filter(c => !best.list.includes(c)).map(c => ({ id: c.i, to: made.get(c).slice().sort((a, b) => s.seats[a].life - s.seats[b].life || luck(s, 'made' + a) - luck(s, 'made' + b))[0] }));
  const list = best.list.map(c => ({ id: c.i, to: best.to })).concat(rest); return list.length ? { t: 'attack', seat: p, list: list } : null;
}
/** The blocks one opponent makes, as actions. */
export function chooseBlocks(s, defs, p) {
  const D = c => defs[c.d] || NONE, lanes = s.combat.atk.filter(a => a.to === p).map(a => s.cards[a.id]).sort((a, b) => worth(b, D(b)) - worth(a, D(a)));
  let free = crew(s, defs, p).filter(c => !c.tapped); const out = [], held = new Set(), life = s.seats[p].life;
  const put = (b, a) => { out.push({ t: 'block', seat: p, id: b.i, on: a.i }); free = free.filter(x => x !== b); held.add(a.i); };
  const coming = () => lanes.filter(a => !held.has(a.i)).reduce((n, a) => n + stats(a, D(a)).p * (has(a, D(a), 'double strike') ? 2 : 1), 0);
  const ok = a => free.filter(b => canBlock(s, defs, b, a)).sort((x, y) => worth(x, D(x)) - worth(y, D(y)));
  const need = new Map(lanes.map(a => [a, crowd(s, defs, a, p).min])), lone = a => need.get(a) < 2;
  lanes.filter(lone).forEach(a => { const l = ok(a), safe = l.filter(b => !beats(a, D(a), b, D(b))), b = safe.find(x => beats(x, D(x), a, D(a))) || (coming() >= life * .25 && safe[0]) || l.find(x => beats(x, D(x), a, D(a)) && worth(a, D(a)) >= worth(x, D(x)) - .5); if (b) put(b, a); });
  // about to die: throw anything in front of the biggest attackers
  lanes.filter(a => !held.has(a.i)).sort((a, b) => stats(b, D(b)).p - stats(a, D(a)).p).forEach(a => { if (coming() < life) return; const l = ok(a); if (l.length >= need.get(a)) l.slice(0, need.get(a)).forEach(b => put(b, a)); });
  return out;
}

/* ---------- triggers ---------- */
const HARM = /^(kill|exile|bounce|dmg|shrink|steal|goad|must|counter|tuck)$/;
/** Targets for an ability read by spells.js: the best of theirs for something nasty, the best of its own for something nice. */
function points(s, defs, p, id, r) {
  const picks = []; for (let k = 0; k < r.slots.length; k++) {
    const slot = r.slots[k], fx = r.fx.filter(f => f.at === k || (f.who && (f.who.slot === k || f.who.ctl === k))), bad = slot.foe || fx.some(f => HARM.test(f.k) || (f.k === 'turn' && f.val) || (f.k === 'count' && /^(-1|stun)/.test(f.name)) || (f.k === 'pump' && f.p + f.q < 0) || (f.who && /^(drain|mill|discard|edict)$/.test(f.k))), used = picks.flat(), D = c => defs[c.d] || NONE;
    const seats = slot.kinds.includes('player') ? s.seats.map((x, q) => q).filter(q => legal(s, defs, p, id, slot, 'p' + q) === 'yes' && (q !== p) === !!bad).sort((a, b) => s.seats[b].life - s.seats[a].life) : [];
    const all = (slot.kinds.includes('perm') ? s.seats.flatMap(x => x.battlefield) : []).concat(slot.kinds.includes('card') ? [...new Set(s.seats.flatMap(x => x.graveyard))] : []).filter(i => !used.includes(i) && legal(s, defs, p, id, slot, i, used) === 'yes').map(i => s.cards[i]).filter(c => c.z === 'graveyard' || (c.c !== p) === !!bad), v = c => (c.z === 'graveyard' ? (D(c).cmc || 0) : value(s, defs, c) + (isCreature(c, D(c)) ? worth(c, D(c)) / 10 : 0));
    const l = all.sort((a, b) => v(b) - v(a)).map(c => c.i).concat(fx.some(f => f.k === 'dmg') || !all.length ? seats.map(q => 'p' + q) : []).slice(0, Math.min(slot.max, 3)); if (l.length < slot.min) return null; picks.push(l);
  }
  return picks.some(l => l.length) ? picks : null;
}
/** What an opponent does with one of its triggers, as effects ready to happen, or null when it can't or won't. */
function answer(s, defs, p, x) {
  const t = abilityOf(x, defs); if (!t || t.cost || (/^(if|unless) /.test(t.text) && !x.met)) return null; const src = s.cards[x.i] || { i: x.i, d: x.d, c: p, o: p, z: 'gone', face: x.face, counters: {}, mod: [0, 0] }, near = (defs[x.d] || NONE).tokens; if (x.pool && (defs[x.d] || NONE).name === 'Mystic Sanctuary') { const i = rescue(s, defs, p); return i ? [{ k: 'tuck', pos: 'top', tgt: i }] : null; } const  tok = w => tokenOf(w, defs, near);
  for (const text of t.modes ? t.text.split('\n').filter(l => /^\u2022/.test(l)).map(l => l.replace(/^\u2022\s*(?:[^\u2014.]{2,40}\u2014 )?/, '')) : [null]) {
    const o = outcome(x, defs, tok, text == null ? undefined : text), whole = !o.r.left.length && o.r.fx.length; if (whole && !o.r.slots.length) return aimed(s, p, o.r, []); if (o.r.fx.some(f => /^(connive|explore)$/.test(f.k))) { const at = o.r.slots.length ? points(s, defs, p, x.i, o.r) : []; if (at) return aimed(s, p, o.r, at); }
    const l = ready(s, defs, p, src, effects(o.text.replace(/%/g, 'it')).filter(f => f.n !== 'x' && !(f.k === 'grow' && f.who === 'self' && x.at)), { loose: true }); if (l) return l.slice();
    if (o.r.fx.length) { const at = o.r.slots.length ? points(s, defs, p, x.i, o.r) : []; if (at) { const fx = aimed(s, p, o.r, at); if (fx.length) return fx; } }
  }
  return null;
}
/** The next trigger this opponent has waiting, as an action. The same one happens at most eight times a turn, so nothing runs away. */
function trigger(s, defs, p) {
  const x = (s.trig || []).find(y => y.seat === p && !(s.stack.length > y.sl)); if (!x) return null; const f = s.turn.fires || {}, t = abilityOf(x, defs), saga = !!t && (t.ev || []).some(e => e.w === 'lore'), tired = (f[x.i + ':' + x.n] || 0) >= 8 || (!saga && Object.values(f).reduce((a, b) => a + b, 0) > 80), fx = tired ? null : answer(s, defs, p, x);
  if (t && t.unless) return { t: 'pass', seat: p, ks: [x.k] }; // they pay for it
  if (!fx && !saga) return { t: 'pass', seat: p, ks: [x.k] };
  return { t: 'fire', seat: p, k: x.k, key: 'f' + x.k, id: x.i, d2: x.d, face: x.face, fx: fx || [], once: !!t.once, left: fx ? [] : ['Chapter not played out: ' + t.text.replace(/~/g, 'this').replace(/\n/g, ' ')] };
}

/* ---------- a turn ---------- */
function landDrop(s, defs, p) {
  const got = new Set(pile(s, p, 'battlefield').flatMap(c => [...((know(c, defs).mana || {}).colors || '')])), bf = pile(s, p, 'battlefield').filter(c => know(c, defs).land).length, need = pile(s, p, 'hand').concat(pile(s, p, 'command')).flatMap(c => know(c, defs).cost.match(/[WUBRG]/g) || []);
  let best = null; pile(s, p, 'hand').forEach(c => { const d = defs[c.d] || NONE, back = !read(d).land && !!d.faces && read(d, 1).land, r = back ? read(d, 1) : read(d); if (!r.land || (back && bf > 4) || (!bf && d.name === 'Dimir Aqueduct')) return; const v = [...((r.mana || {}).colors || (r.fetch ? 'WUBRG' : ''))].filter(z => !got.has(z) && need.includes(z)).length * 3 + (r.tapped ? (bf < 2 || bf > 5 ? 1 : -1) : 1) - (back ? 6 : 0); if (!best || v > best.v) best = { v: v, act: { t: 'move', seat: p, ids: [c.i], to: 'battlefield', land: true, face: back ? 1 : 0 } }; });
  return best && best.act;
}
function mainPlay(s, defs, p) {
  const me = s.seats[p], b = me.bot, hand = pile(s, p, 'hand'), D = c => defs[c.d] || NONE, bf = pile(s, p, 'battlefield'), done = s.turn.done || [];
  for (const c of bf) { const r = know(c, defs); if (r.fetch && !c.tapped) { const fx = ready(s, defs, p, c, [r.fetch]); if (fx) return { t: 'trigger', seat: p, id: c.i, key: c.i + ':f', fx: fx.slice(), sac: true, life: r.fetch.pay }; } }
  if (!s.turn.land) { const l = landDrop(s, defs, p); if (l) return l; } if (s.shared) { const a = mainMove(s, defs, p); if (a) return a; }
  const src = sources(s, defs, p), free = total(src), lands = bf.filter(c => know(c, defs).land).length, sum = l => l.reduce((n, c) => n + Math.max(1, value(s, defs, c)), 0);
  if (b.inter) {
    for (const c of hand) {
      const r = know(c, defs); if (!r.spellType) continue; const l = r.spell.find(m => m.some(f => f.k === 'wipe')); if (!l) continue; const w = afford(s, defs, p, c); if (!w) continue; const f = Object.assign({}, l.find(x => x.k === 'wipe')); if (f.n === 'x') f.n = w.x;
      const hit = wiped(s, p, f, defs), top = Math.max(0, ...foes(s, p).map(k => sum(hit.filter(x => x.c === k)))), own = sum(hit.filter(x => x.c === p)); if (top > own * 1.3 + [99, 11, 8][b.inter]) { const fx = ready(s, defs, p, c, l, { x: w.x, loose: true }); if (fx) return castFx(p, c, w, fx); }
    }
    const kill = removal(s, defs, p, [99, 5.5, 4.5][b.inter] - Math.max(0, hand.length - 5) * .5); if (kill && luck(s, 'main' + p + kill.id) < .75) return kill;
  }
  for (const c of bf) { // planeswalkers, once a turn each
    const r = know(c, defs), key = c.i + ':pw'; if (!r.pw || !r.pw.length || done.includes(key)) continue; const have = c.counters.loyalty || 0; let best = null;
    r.pw.forEach(x => { if (have + x.d < 0) return; const fx = x.fx.length ? ready(s, defs, p, c, x.fx, { loose: true }) : null, v = (fx ? 3 + (x.d < -4 ? 6 : 0) : 0) + (x.d > 0 ? 1.5 : have + x.d < 1 && x.d > -5 ? -3 : 0); if ((fx || x.d > 0) && (!best || v > best.v)) best = { v: v, d: x.d, fx: fx ? fx.slice() : [] }; });
    if (best) return { t: 'trigger', seat: p, id: c.i, key: key, d: best.d, fx: best.fx };
  }
  // keep mana up for a counterspell or an instant, once there's a board to protect
  const tricks = b.inter ? hand.filter(c => { const r = know(c, defs); return r.spellType && !r.sorcery && r.spell.some(l => l.some(f => f.k === 'counter' || AIMED.test(f.k))); }).map(c => D(c).cmc) : [];
  const keep = tricks.length && lands >= 4 && crew(s, defs, p).length && luck(s, 'hold' + p) < [0, .5, .8][b.inter] ? Math.min(...tricks) : 0, names = bf.filter(c => /Legendary/.test(D(c).type)).map(c => D(c).name);
  let best = null;
  hand.concat(pile(s, p, 'command')).forEach(c => {
    const r = know(c, defs), d = D(c); if (r.land || ours(s, d) || !playable(d) || names.includes(d.name)) return; const w = afford(s, defs, p, c, keep); if (!w) return; let act = castFx(p, c, w, []), v = w.spent + (c.cmd ? 3 : 0) + (r.mana && !r.mana.sac ? Math.max(0, 7 - lands) * 1.2 : 0) + r.on.length; delete act.fx; delete act.tgt;
    if (r.spellType) { let l = null; r.spell.forEach(m => { if (l || m.some(f => f.k === 'counter' || f.k === 'wipe' || AIMED.test(f.k))) return; l = ready(s, defs, p, c, m, { x: w.x }); }); if (!l) return; act = castFx(p, c, w, l); v += l.some(f => f.k === 'ramp') ? Math.max(-3, 6 - lands) * 1.2 : l.some(f => f.k === 'draw') ? Math.max(-2, 5 - hand.length) : l.some(f => /^(rally|grow)$/.test(f.k)) ? -3 : 0; }
    else {
      const e = {}; if (r.pw) e.count = { loyalty: +((r.front || {}).loyalty) || w.x || 3 }; else if (r.counters) e.count = { '+1/+1': r.counters === 'x' ? w.x : r.counters };
      if (r.creature && /\*/.test(r.front.p + '' + r.front.q)) { const z = stats({ counters: {}, mod: [0, 0] }, d); e.mod = [Math.max(0, (d.cmc || 1) - z.p), Math.max(0, (d.cmc || 1) - z.q)]; } // size that depends on the game: a fair guess
      if (r.aura) { const h = crew(s, defs, p).sort((x, y) => worth(y, D(y)) - worth(x, D(x)))[0]; if (!h) return; Object.assign(e, { host: h.i }, r.aura); act.tgt = h.i; } if (r.equip && !crew(s, defs, p).length) v -= 3; act.enter = e;
    }
    if (!best || v > best.v) best = { v: v, act: act };
  });
  if (best) return best.act;
  for (const c of bf) { const n = nextLevel(D(c), c), w = n && total(src) - keep > 0 && payFor(src, n.cost, 0); if (w && total(src) - keep >= w.tap.length) return { t: 'level', seat: p, id: c.i, tap: w.tap, use: w.use }; } // a Class goes up a level
  for (const c of bf) { // leftover mana moves equipment onto the best creature
    const r = know(c, defs), key = c.i + ':eq'; if (!r.equip || done.includes(key)) continue; const h = crew(s, defs, p).sort((x, y) => (y.cmd ? 5 : 0) + worth(y, D(y)) - (x.cmd ? 5 : 0) - worth(x, D(x)))[0]; if (!h || c.att === h.i || (c.att && s.cards[c.att] && s.cards[c.att].c === p)) continue; const w = total(src) - keep > 0 && payFor(src, r.equip.cost, 0); if (w) return { t: 'equip', seat: p, id: c.i, to: h.i, p: r.equip.p, q: r.equip.q, tap: w.tap, use: w.use, key: key };
  }
  return null;
}
/** Would these effects touch a player, so they should be asked first? */
export function touches(s, defs, p, list) {
  const human = k => isHuman(s.seats[k]) && !s.seats[k].lost;
  return list.some(f => (f.k === 'wipe' ? wiped(s, p, f, defs).some(c => human(c.c)) : f.tgt ? s.cards[f.tgt] && f.k !== 'raise' && human(s.cards[f.tgt].c) : /^(edict|discard)$/.test(f.k) || (f.k === 'drain' && f.n > 2) ? (f.to != null ? human(f.to) : s.seats.some((x, k) => human(k))) : false));
}
export const concerns = (s, defs, c) => touches(s, defs, c.c, c.fx || []);
/** A trigger in words, for asking the player about it. */
export function describe(s, defs, fx) {
  const nm = i => { const c = s.cards[i]; return c ? (faceOf(defs[c.d] || NONE, c) || NONE).name : 'its target'; }, who = f => (f.to == null ? 'each opponent' : s.seats[f.to].name);
  return fx.map(f => ({ kill: 'destroy ' + nm(f.tgt), exile: 'exile ' + nm(f.tgt), bounce: 'return ' + nm(f.tgt) + ' to hand', dmg: f.n + ' damage to ' + nm(f.tgt), shrink: nm(f.tgt) + ' gets -' + f.n + '/-' + f.n, wipe: 'board wipe', drain: who(f) + ' loses ' + f.n + ' life', edict: who(f) + ' sacrifices ' + amount(f.n || 1, f.what || (f.any ? 'permanent' : 'creature')), discard: who(f) + ' discards ' + f.n, draw: 'draw ' + f.n, gain: (f.n > 0 ? 'gain ' : 'lose ') + Math.abs(f.n) + ' life', token: 'make ' + f.n + ' ' + (defs[f.def] || NONE).name, clone: 'copy ' + (f.tgt ? nm(f.tgt) : 'itself'), myriad: 'myriad', connive: (f.tgt ? nm(f.tgt) : 'creatures') + ' connives' + (f.n > 1 ? ' ' + f.n : ''), explore: (f.tgt ? nm(f.tgt) : 'creatures') + ' explores', turn: (f.val ? 'tap ' : 'untap ') + nm(f.tgt), steal: 'take ' + nm(f.tgt), count: f.n + ' ' + f.name + ' on ' + nm(f.tgt), goad: 'goad ' + (f.tgt ? nm(f.tgt) : 'creatures') })[f.k]).filter(Boolean).join(', ');
}
/**
 * What happens next without a player: { act, ms, who } to do after a pause, { next: true } when a player's turn can end, or null to
 * wait for a player. With ask set, it's something to show the player and only do once they agree.
 * o.ending: the player whose turn it is wants to end it. o.all: players are asked about every spell and attack, not only what affects them.
 */
export function think(s, defs, o) {
  o = o || {}; if (!s.started || s.end) return null;
  const bots = s.seats.map((x, p) => p).filter(p => s.seats[p].bot && !s.seats[p].lost), T = s.turn, on = s.seats[T.seat], done = isHuman(on) && o.ending && !s.stack.length && !s.combat ? { next: true, ms: 0 } : null;
  const say = (p, act, ms) => ({ who: p, act: act, ms: ms });
  if (s.todo) return s.seats[s.todo.p].bot ? say(s.todo.p, choose(s, defs), 1200) : null; if (T.over) return say(T.seat, { t: 'nextTurn', seat: T.seat }, 1200); // a choice in the middle of a spell, and a turn that a spell ended
  if (!bots.length && !on.bot) return done;
  // a commander that was destroyed or exiled by a player goes back where it belongs
  const lost = Object.values(s.cards).find(c => c.cmd && s.seats[c.o].bot && (c.z === 'graveyard' || c.z === 'exile')); if (lost) return say(lost.o, { t: 'move', seat: lost.o, ids: [lost.i], to: 'command' }, 300);
  // a trigger someone is responding to: it happens once the stack is back where it was
  const h = (s.hung || []).slice(-1)[0]; if (h && s.stack.length <= h.sl) return Object.assign(say(h.seat, { t: 'land', seat: h.seat, key: 'h' + h.k, id: h.i, d2: h.d, face: h.face, fx: h.fx }, 900), { ask: describe(s, defs, h.fx) });
  for (const p of bots) { const a = trigger(s, defs, p); if (a) return Object.assign(say(p, a, 900), a.fx && touches(s, defs, p, a.fx) ? { ask: describe(s, defs, a.fx) } : {}); }
  if (s.stack.length) {
    const c = s.cards[s.stack[s.stack.length - 1]];
    if (s.seats[c.c].bot) return concerns(s, defs, c) || o.all ? null : say(c.c, { t: 'resolve', id: c.i, seat: c.c }, 1100);
    const no = counterFor(s, defs, c.i); return no ? say(no.seat, no, 700) : null;
  }
  const react = (p, picky, among) => { const b = s.seats[p].bot; if (s.shared) { const a = poolReact(s, defs, p, among); if (a) return a; } if (!b.inter || ((T.acted || {})[p] || 0) >= b.inter || luck(s, 'react' + p + T.phase) > [0, .55, .85][b.inter]) return null; return removal(s, defs, p, picky, among, true); };
  if (s.combat) {
    const cb = s.combat, by = s.seats[cb.seat], defenders = [...new Set(cb.atk.map(a => a.to))];
    if (cb.step === 'declare') {
      if (isHuman(by)) for (const p of bots) { const a = react(p, 5, cb.atk.filter(x => x.to === p).map(x => x.id)); if (a) return say(p, a, 800); }
      return say(cb.seat, defenders.filter(p => s.seats[p].bot).flatMap(p => chooseBlocks(s, defs, p)).concat({ t: 'blocked', seat: cb.seat }), 700);
    }
    return isHuman(by) || o.all || defenders.some(p => isHuman(s.seats[p])) ? null : say(cb.seat, { t: 'damage', seat: cb.seat }, 1300);
  }
  if (isHuman(on)) {
    if (!o.ending) return null;
    for (const p of bots) { const a = react(p, [99, 6, 4.8][s.seats[p].bot.inter]); if (a) return say(p, a, 700); }
    return done;
  }
  const p = T.seat; if (on.lost) return say(p, { t: 'nextTurn', seat: p }, 200);
  if (T.phase === 'untap' || T.phase === 'upkeep') return say(p, { t: 'phase', to: 'draw', seat: p }, 350);
  if (T.phase === 'draw' && s.shared && drawWaiting(s)) { const c = meddle(s, defs); return Object.assign(say(p, { t: 'draw', seat: p, key: 'd' + s.clock }, c ? 1600 : 450), c && o.all ? { ask: 'is about to draw for the turn', may: c } : {}); } // the next card is everyone's business
  if (T.phase === 'draw') return say(p, drawWaiting(s) ? { t: 'draw', seat: p } : { t: 'phase', to: 'main1', seat: p }, 450);
  if (T.phase === 'main1') { const a = mainPlay(s, defs, p); return a ? say(p, a, a.t === 'cast' ? 750 : 600) : say(p, { t: 'phase', to: 'combat', seat: p }, 350); }
  if (T.phase === 'combat') { const a = !T.fought && chooseAttack(s, defs, p); return say(p, a || { t: 'phase', to: 'main2', seat: p }, a ? 900 : 300); }
  if (T.phase === 'main2') return say(p, { t: 'phase', to: 'end', seat: p }, 450);
  const extra = on.hand.length - 7; return extra > 0 ? say(p, { t: 'discard', ids: spare(s, defs, p, extra), seat: p }, 350) : say(p, { t: 'nextTurn', seat: p }, 500);
}
/** The creature an opponent would give up when a player makes it sacrifice one. */
export function weakest(s, defs, p) { return crew(s, defs, p).sort((a, b) => worth(a, defs[a.d] || NONE) - worth(b, defs[b.d] || NONE))[0] || null; }
