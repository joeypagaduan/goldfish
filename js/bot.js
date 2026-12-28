// Simulated opponents. Each plays a built-in deck of simple real cards the app fully understands, with a real hand and
// mana. think() only looks at the state and answers with the next engine action, so it needs no screen and no memory.
import { isHuman, isCreature, isLand, has, stats, canBlock, combatResult, drawWaiting, faceOf } from './engine.js';

/* ---------- cards: [mana value, power, toughness, keywords] ---------- */
const BODY = {
  W: { 'Savannah Lions': [1, 2, 1], 'Glory Seeker': [2, 2, 2], 'Assault Griffin': [4, 3, 2, 'Flying'], 'Pillarfield Ox': [4, 2, 4], 'Siege Mastodon': [5, 3, 5], 'Serra Angel': [5, 4, 4, 'Flying, vigilance'] },
  U: { 'Coral Merfolk': [2, 2, 1], 'Wind Drake': [3, 2, 2, 'Flying'], 'Horned Turtle': [3, 1, 4], 'Air Elemental': [5, 4, 4, 'Flying'], 'Vizzerdrix': [7, 6, 6] },
  B: { 'Walking Corpse': [2, 2, 2], 'Child of Night': [2, 2, 1, 'Lifelink'], 'Vampire Nighthawk': [3, 2, 3, 'Flying\nDeathtouch\nLifelink'], 'Zombie Goliath': [5, 4, 3] },
  R: { 'Goblin Piker': [2, 2, 1], 'Hill Giant': [4, 3, 3], 'Fire Elemental': [5, 5, 4], 'Volcanic Dragon': [6, 4, 4, 'Flying, haste'] },
  G: { 'Grizzly Bears': [2, 2, 2], 'Kalonian Tusker': [2, 3, 3], 'Centaur Courser': [3, 3, 3], 'Rumbling Baloth': [4, 4, 4], 'Craw Wurm': [6, 6, 4], 'Colossal Dreadmaw': [6, 6, 6, 'Trample'] }
};
const SPELL = {
  'Swords to Plowshares': [1, { k: 'exile', gain: 1 }], 'Murder': [3, { k: 'kill' }], 'Terminate': [2, { k: 'kill' }], 'Lightning Bolt': [1, { k: 'dmg', n: 3 }], 'Unsummon': [1, { k: 'bounce' }],
  'Disenchant': [2, { k: 'smash' }], 'Naturalize': [2, { k: 'smash' }],
  'Counterspell': [2, { k: 'counter' }], 'Cancel': [3, { k: 'counter' }], 'Essence Scatter': [2, { k: 'counter', only: 'creature' }], 'Negate': [2, { k: 'counter', only: 'other' }],
  'Wrath of God': [4, { k: 'wipe' }], 'Damnation': [4, { k: 'wipe' }], 'Anger of the Gods': [3, { k: 'wipe', n: 3, to: 'exile' }]
};
const SORCERY = { 'Wrath of God': 1, 'Damnation': 1, 'Anger of the Gods': 1 };
const LAND = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
export const STYLES = {
  beatdown: { name: 'Beatdown', about: 'big creatures', colors: 'RG', boss: ['Jerrard of the Closed Fist', 6, 6, 5], spells: ['Lightning Bolt', 'Lightning Bolt', 'Naturalize', 'Anger of the Gods'], aggro: 2, inter: 1 },
  control: { name: 'Control', about: 'counterspells and wipes', colors: 'WU', boss: ['Tobias Andrion', 5, 4, 4], spells: ['Counterspell', 'Cancel', 'Essence Scatter', 'Negate', 'Swords to Plowshares', 'Wrath of God', 'Unsummon'], aggro: 0, inter: 2 },
  attrition: { name: 'Attrition', about: 'removal', colors: 'BR', boss: ['Barktooth Warbeard', 7, 6, 5], spells: ['Murder', 'Terminate', 'Lightning Bolt', 'Damnation'], aggro: 1, inter: 2 },
  midrange: { name: 'Midrange', about: 'a bit of everything', colors: 'GW', boss: ['Jasmine Boreal', 5, 4, 5], spells: ['Swords to Plowshares', 'Disenchant', 'Naturalize', 'Wrath of God'], aggro: 1, inter: 1 },
  tempo: { name: 'Tempo', about: 'fliers and counterspells', colors: 'UB', boss: ['Sivitri Scarzam', 7, 6, 4], spells: ['Counterspell', 'Essence Scatter', 'Unsummon', 'Murder'], aggro: 2, inter: 1 }
};
const ID = n => 'sim:' + n;
/** Every card the opponents use, without pictures; those come from Scryfall when it can be reached. */
export function botCards() {
  const out = {}, add = (name, x) => { out[ID(name)] = Object.assign({ id: ID(name), name: name, cost: '', text: '', p: null, q: null, loyalty: null, img: '' }, x); };
  Object.values(BODY).forEach(g => Object.entries(g).forEach(([n, [c, p, q, k]]) => add(n, { cmc: c, type: 'Creature', p: String(p), q: String(q), text: k || '' })));
  Object.values(STYLES).forEach(({ boss: [n, c, p, q] }) => add(n, { cmc: c, type: 'Legendary Creature', p: String(p), q: String(q) }));
  Object.entries(SPELL).forEach(([n, [c, fx]]) => add(n, { cmc: c, type: SORCERY[n] ? 'Sorcery' : 'Instant', fx: fx }));
  Object.values(LAND).forEach(n => add(n, { cmc: 0, type: 'Basic Land' })); return out;
}
/** An opponent's seat for newGame. inter 0 to 2: how much of the deck is interaction. size: cards besides the commander. */
export function botSeat(style, aggro, inter, commander) {
  const st = STYLES[style], size = commander ? 99 : 60, main = [], cols = [...st.colors], n = Math.round(size * .4), k = Math.round(size * [0, .14, .26][inter]);
  for (let i = 0; i < n; i++) main.push(ID(LAND[cols[i % 2]]));
  for (let i = 0; i < k; i++) main.push(ID(st.spells[i % st.spells.length]));
  const bodies = cols.flatMap(c => Object.keys(BODY[c])); for (let i = 0; main.length < size; i++) main.push(ID(bodies[i % bodies.length]));
  return { name: st.boss[0].split(' ')[0] + ' (' + st.name + ')', kind: 'deck', bot: { style: style, aggro: aggro, inter: inter }, deck: { commanders: commander ? [ID(st.boss[0])] : [], main: main, lands: cols.map(c => ID(LAND[c])) } };
}

/* ---------- judging the table ---------- */
/** A steady coin flip: the same moment always gives the same answer, so undo and replays agree. */
function luck(s, salt) { let h = 2166136261; const t = s.rng + '|' + (s.clock || 0) + '|' + salt; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; }
export function worth(c, def) {
  const x = stats(c, def), f = faceOf(def, c), kw = w => (has(c, def, w) ? 1 : 0);
  return x.p + x.q * .5 + (def.cmc || 0) * .5 + kw('flying') * 1.5 + kw('deathtouch') + kw('double strike') * 2 + (c.cmd ? 2 : 0) + (c.token ? -1 : 0) + Math.min(3, String(f.text || '').length / 90);
}
const pile = (s, p, z) => s.seats[p][z].map(i => s.cards[i]);
const crew = (s, defs, p) => pile(s, p, 'battlefield').filter(c => isCreature(c, defs[c.d]));
const mana = (s, defs, p) => pile(s, p, 'battlefield').filter(c => !c.tapped && isLand(c, defs[c.d])).length;
const foes = (s, p) => s.seats.map((x, k) => k).filter(k => k !== p && !s.seats[k].lost);
const fxOf = (c, defs) => (defs[c.d] || {}).fx;
/** The best thing for a removal spell to hit, or null. The people testing decks get a little more attention than other opponents. */
function mark(s, defs, p, fx, among) {
  let best = null;
  foes(s, p).forEach(k => pile(s, k, 'battlefield').forEach(c => {
    if (among && !among.includes(c.i)) return;
    const d = defs[c.d] || {}, cr = isCreature(c, d); if (has(c, d, 'hexproof') || has(c, d, 'shroud')) return;
    if (fx.k === 'smash') { if (cr || c.down || !/Artifact|Enchantment/.test(faceOf(d, c).type)) return; } else if (!cr) return;
    if (/^(kill|smash)$/.test(fx.k) && has(c, d, 'indestructible')) return;
    if (fx.k === 'dmg' && (has(c, d, 'indestructible') || stats(c, d).q - (c.dmg || 0) > fx.n)) return;
    let v = cr ? worth(c, d) : 1 + (d.cmc || 0) + Math.min(3, String(d.text || '').length / 60) - (c.token ? 3 : 0);
    if (fx.k === 'bounce' && c.token) v += 2; if (isHuman(s.seats[k])) v *= 1.25;
    if (!best || v > best.v) best = { c: c, v: v };
  }));
  return best;
}
/** The removal spell this seat would cast now, if any. picky: how good a target has to be. */
function removal(s, defs, p, free, picky, among) {
  let out = null;
  pile(s, p, 'hand').forEach(c => { const d = defs[c.d], fx = d.fx; if (!fx || /counter|wipe/.test(fx.k) || d.cmc > free) return; const m = mark(s, defs, p, fx, among); if (m && m.v >= picky + (fx.k === 'bounce' ? 1.5 : 0) && (!out || m.v - d.cmc * .3 > out.v)) out = { v: m.v - d.cmc * .3, act: { t: 'cast', seat: p, id: c.i, tgt: m.c.i, pay: d.cmc } }; });
  return out && out.act;
}
/** A counterspell for the spell on top of the stack, or null. Also asked before a player's permanent resolves on its own. */
export function counterFor(s, defs, id) {
  const c = s.cards[id]; if (!c || !isHuman(s.seats[c.c])) return null;
  const d = defs[c.d] || {}; if (/can(\u2019|')t be countered/i.test(d.text || '')) return null;
  const cr = isCreature(c, d), v = (d.cmc || 0) + (c.cmd ? 2 : 0) + Math.min(2, String(d.text || '').length / 120);
  for (const p of foes(s, c.c)) {
    const b = s.seats[p].bot; if (!b || ((s.turn.acted || {})[p] || 0) > b.inter) continue;
    if (v < [99, 4, 2.6][b.inter] || luck(s, 'counter' + p + id) > [0, .7, .9][b.inter]) continue;
    const free = mana(s, defs, p), h = pile(s, p, 'hand').filter(x => { const fx = fxOf(x, defs); return fx && fx.k === 'counter' && defs[x.d].cmc <= free && !(fx.only === 'creature' && !cr) && !(fx.only === 'other' && cr); }).sort((x, y) => (fxOf(x, defs).only ? 0 : 1) - (fxOf(y, defs).only ? 0 : 1))[0];
    if (h) return { t: 'cast', seat: p, id: h.i, tgt: id, pay: defs[h.d].cmc };
  }
  return null;
}

/* ---------- combat ---------- */
const beats = (a, ad, b, bd) => { const x = stats(a, ad), y = stats(b, bd); return !has(b, bd, 'indestructible') && x.p > 0 && (x.p >= y.q - (b.dmg || 0) || has(a, ad, 'deathtouch')) && !(has(b, bd, 'first strike') && !has(a, ad, 'first strike') && y.p >= x.q); };
export function chooseAttack(s, defs, p) {
  const D = c => defs[c.d] || {}, me = s.seats[p], g = me.bot.aggro;
  let able = crew(s, defs, p).filter(c => !c.tapped && (c.since !== s.clock || has(c, D(c), 'haste')) && !has(c, D(c), 'defender') && stats(c, D(c)).p > 0);
  let best = null;
  foes(s, p).forEach(k => {
    const walls = crew(s, defs, k).filter(c => !c.tapped), life = s.seats[k].life, total = able.reduce((n, c) => n + stats(c, D(c)).p, 0);
    const go = able.filter(a => {
      const bl = walls.filter(b => canBlock(b, D(b), a, D(a))); if (!bl.length) return true;
      const killers = bl.filter(b => beats(b, D(b), a, D(a))); if (!killers.length) return true;
      const even = killers.every(b => beats(a, D(a), b, D(b)) && worth(b, D(b)) >= worth(a, D(a)) - g * .8);
      return (even && g > 0) || (g === 2 && able.length > walls.length + 1);
    });
    const open = able.filter(a => !walls.some(b => canBlock(b, D(b), a, D(a)))).reduce((n, c) => n + stats(c, D(c)).p, 0);
    const list = open >= life || (able.length > walls.length && total * (1 - walls.length / able.length) >= life) ? able : go, hit = list.reduce((n, c) => n + stats(c, D(c)).p, 0);
    if (!list.length) return;
    const v = hit / Math.max(8, life) * 8 + luck(s, 'foe' + p + k) * 5; if (!best || v > best.v) best = { v: v, to: k, list: list, win: list === able && hit >= life };
  });
  if (!best) return null;
  // stay home with enough blockers when the swing back would be deadly
  if (!best.win) {
    const back = Math.max(0, ...foes(s, p).map(k => crew(s, defs, k).reduce((n, c) => n + stats(c, D(c)).p, 0)));
    if (back * [1.6, 1.1, .7][g] >= me.life) { const l = best.list.slice().sort((a, b) => stats(b, D(b)).q - stats(a, D(a)).q); best.list = best.list.filter(c => !l.slice(0, Math.ceil(l.length / 2)).includes(c) || has(c, D(c), 'vigilance')); }
  }
  return best.list.length ? { t: 'attack', seat: p, list: best.list.map(c => ({ id: c.i, to: best.to })) } : null;
}
/** The blocks one opponent makes, as actions. */
export function chooseBlocks(s, defs, p) {
  const D = c => defs[c.d] || {}, lanes = s.combat.atk.filter(a => a.to === p).map(a => s.cards[a.id]).sort((a, b) => worth(b, D(b)) - worth(a, D(a)));
  let free = crew(s, defs, p).filter(c => !c.tapped); const out = [], held = new Set(), life = s.seats[p].life;
  const put = (b, a) => { out.push({ t: 'block', seat: p, id: b.i, on: a.i }); free = free.filter(x => x !== b); held.add(a.i); };
  const coming = () => lanes.filter(a => !held.has(a.i)).reduce((n, a) => n + stats(a, D(a)).p * (has(a, D(a), 'double strike') ? 2 : 1), 0);
  const ok = a => free.filter(b => canBlock(b, D(b), a, D(a))).sort((x, y) => worth(x, D(x)) - worth(y, D(y)));
  const lone = a => !has(a, D(a), 'menace');
  lanes.filter(lone).forEach(a => { const l = ok(a), safe = l.filter(b => !beats(a, D(a), b, D(b))), b = safe.find(x => beats(x, D(x), a, D(a))) || (coming() >= life * .25 && safe[0]) || l.find(x => beats(x, D(x), a, D(a)) && worth(a, D(a)) >= worth(x, D(x)) - .5); if (b) put(b, a); });
  // about to die: throw anything in front of the biggest attackers
  lanes.filter(a => !held.has(a.i)).sort((a, b) => stats(b, D(b)).p - stats(a, D(a)).p).forEach(a => { if (coming() < life) return; const l = ok(a); if (lone(a) ? l.length : l.length > 1) { put(l[0], a); if (!lone(a)) put(l[1], a); } });
  return out;
}

/* ---------- a turn ---------- */
function mainPlay(s, defs, p) {
  const me = s.seats[p], hand = pile(s, p, 'hand'), D = c => defs[c.d], b = me.bot;
  if (!s.turn.land) { const l = hand.find(c => isLand(c, D(c))); if (l) return { t: 'move', seat: p, ids: [l.i], to: 'battlefield', land: true }; }
  const free = mana(s, defs, p), val = k => crew(s, defs, k).reduce((n, c) => n + Math.max(1, worth(c, D(c))), 0);
  const wipe = hand.find(c => fxOf(c, defs) && fxOf(c, defs).k === 'wipe' && D(c).cmc <= free);
  if (wipe) {
    const n = fxOf(wipe, defs).n, hits = k => crew(s, defs, k).filter(c => !has(c, D(c), 'indestructible') && (!n || stats(c, D(c)).q <= n)), top = Math.max(...foes(s, p).map(k => hits(k).length ? hits(k).reduce((m, c) => m + Math.max(1, worth(c, D(c))), 0) : 0)), own = hits(p).reduce((m, c) => m + worth(c, D(c)), 0);
    if (top > own * 1.3 + [99, 11, 8][b.inter] && val(p) < Math.max(...foes(s, p).map(val))) return { t: 'cast', seat: p, id: wipe.i, pay: D(wipe).cmc };
  }
  const kill = b.inter && removal(s, defs, p, free, [99, 5.5, 4.5][b.inter] - Math.max(0, hand.length - 5) * .5); if (kill && luck(s, 'main' + p + kill.id) < .75) return kill;
  // keep mana up for a counterspell or an instant, once there's a board to protect
  const tricks = hand.filter(c => fxOf(c, defs) && fxOf(c, defs).k !== 'wipe').map(c => D(c).cmc), total = pile(s, p, 'battlefield').filter(c => isLand(c, D(c))).length;
  const hold = b.inter && tricks.length && total >= 4 && crew(s, defs, p).length && luck(s, 'hold' + p) < [0, .5, .8][b.inter] ? Math.min(...tricks) : 0;
  const opts = hand.filter(c => isCreature(c, D(c))).map(c => ({ c: c, n: D(c).cmc })).concat(pile(s, p, 'command').map(c => ({ c: c, n: D(c).cmc + (me.tax[c.i] || 0) * 2 }))).filter(x => x.n <= free - hold).sort((x, y) => y.n - x.n || worth(y.c, D(y.c)) - worth(x.c, D(x.c)));
  return opts.length ? { t: 'cast', seat: p, id: opts[0].c.i, pay: opts[0].n } : null;
}
/** Does this opponent's spell touch a player, so they should be asked before it happens? */
export function concerns(s, defs, c) {
  const fx = fxOf(c, defs); if (!fx) return false;
  if (fx.k === 'wipe') return s.seats.some((x, k) => isHuman(x) && crew(s, defs, k).length);
  const t = s.cards[c.tgt]; return !!t && isHuman(s.seats[t.c]);
}
/**
 * What happens next without a player: { act, ms, who } to do after a pause, { next: true } when a player's turn can end, or null to wait.
 * o.ending: the player whose turn it is wants to end it. o.ask: players want to be asked about every spell.
 */
export function think(s, defs, o) {
  o = o || {}; if (!s.started) return null;
  const bots = s.seats.map((x, p) => p).filter(p => s.seats[p].bot && !s.seats[p].lost), T = s.turn, on = s.seats[T.seat], done = isHuman(on) && o.ending && !s.stack.length && !s.combat ? { next: true, ms: 0 } : null;
  if (!bots.length && !on.bot) return done;
  const say = (p, act, ms) => ({ who: p, act: act, ms: ms });
  // a commander that was destroyed or exiled by a player goes back where it belongs
  const lost = Object.values(s.cards).find(c => c.cmd && s.seats[c.o].bot && (c.z === 'graveyard' || c.z === 'exile')); if (lost) return say(lost.o, { t: 'move', seat: lost.o, ids: [lost.i], to: 'command' }, 300);
  if (s.stack.length) {
    const c = s.cards[s.stack[s.stack.length - 1]];
    if (s.seats[c.c].bot) return concerns(s, defs, c) || o.ask ? null : say(c.c, { t: 'resolve', id: c.i, seat: c.c }, 1100);
    const no = counterFor(s, defs, c.i); return no ? say(no.seat, no, 700) : null;
  }
  const react = (p, picky, among) => { const b = s.seats[p].bot; if (!b.inter || ((T.acted || {})[p] || 0) >= b.inter || luck(s, 'react' + p + T.phase) > [0, .55, .85][b.inter]) return null; return removal(s, defs, p, mana(s, defs, p), picky, among); };
  if (s.combat) {
    const cb = s.combat, by = s.seats[cb.seat], defenders = [...new Set(cb.atk.map(a => a.to))];
    if (cb.step === 'declare') {
      if (isHuman(by)) for (const p of bots) { const a = react(p, 5, cb.atk.filter(x => x.to === p).map(x => x.id)); if (a) return say(p, a, 800); }
      return say(cb.seat, defenders.filter(p => s.seats[p].bot).flatMap(p => chooseBlocks(s, defs, p)).concat({ t: 'blocked', seat: cb.seat }), 700);
    }
    return isHuman(by) || defenders.some(p => isHuman(s.seats[p])) ? null : say(cb.seat, { t: 'damage', seat: cb.seat }, 1300);
  }
  if (isHuman(on)) {
    if (!o.ending) return null;
    for (const p of bots) { const a = react(p, [99, 6, 4.8][s.seats[p].bot.inter]); if (a) return say(p, a, 700); }
    return done;
  }
  const p = T.seat; if (on.lost) return say(p, { t: 'nextTurn', seat: p }, 200);
  if (T.phase === 'untap' || T.phase === 'upkeep') return say(p, { t: 'phase', to: 'draw', seat: p }, 350);
  if (T.phase === 'draw') return say(p, drawWaiting(s) ? { t: 'draw', seat: p } : { t: 'phase', to: 'main1', seat: p }, 450);
  if (T.phase === 'main1') { const a = mainPlay(s, defs, p); return a ? say(p, a, a.t === 'move' ? 550 : 750) : say(p, { t: 'phase', to: 'combat', seat: p }, 350); }
  if (T.phase === 'combat') { const a = !T.fought && chooseAttack(s, defs, p); return say(p, a || { t: 'phase', to: 'main2', seat: p }, a ? 700 : 300); }
  if (T.phase === 'main2') return say(p, { t: 'phase', to: 'end', seat: p }, 450);
  const extra = on.hand.length - 7; return extra > 0 ? say(p, { t: 'discard', n: extra, seat: p }, 350) : say(p, { t: 'nextTurn', seat: p }, 500);
}
/** The creature an opponent would give up when a player makes it sacrifice one. */
export function weakest(s, defs, p) { return crew(s, defs, p).sort((a, b) => worth(a, defs[a.d] || {}) - worth(b, defs[b.d] || {}))[0] || null; }
export { combatResult };
