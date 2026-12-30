// The steps of a turn, and the places where a player wants the game to pause.
// A stop is { s: whose turn, p: which step, e: every turn, u: the turn it was used on }. One without e works once.
export const STEPS = ['upkeep', 'draw', 'main1', 'combat', 'main2', 'end'];
export const stepName = { upkeep: 'upkeep', draw: 'draw step', main1: 'first main phase', combat: 'combat', main2: 'second main phase', end: 'end step' };
export const at = phase => STEPS.indexOf(phase);
/** Still waiting to be used? On the turn it was used it still counts, so taking that back pauses there again. */
export const live = (x, clock) => !!x.e || x.u == null || x.u >= (clock || 0);
export const stopAt = (stops, seat, phase, clock) => (stops || []).find(x => x.s === seat && x.p === phase && live(x, clock)) || null;
/** One click further: nothing, once, every turn, nothing. how: go straight to 'once', 'every' or 'off'. */
export function turned(stops, seat, phase, clock, how) {
  const old = stopAt(stops, seat, phase, clock), used = old && !old.e && old.u != null, to = how || (!old || used ? 'once' : old.e ? 'off' : 'every'), rest = (stops || []).filter(x => live(x, clock) && !(x.s === seat && x.p === phase));
  return to === 'off' ? rest : rest.concat(Object.assign({ s: seat, p: phase }, to === 'every' ? { e: true } : {}));
}
/** A stop that just did its work. */
export const spend = (stops, seat, phase, clock) => (stops || []).map(x => (x.s === seat && x.p === phase && !x.e && live(x, clock) ? Object.assign({}, x, { u: clock }) : x));
/** What another player sent, made safe. */
export const tidyStops = (l, seats) => { const seen = new Set(); return (Array.isArray(l) ? l : []).slice(0, 60).filter(x => { if (!x || typeof x !== 'object' || !Number.isInteger(x.s) || x.s < 0 || x.s >= seats || !STEPS.includes(x.p) || seen.has(x.s + x.p)) return false; seen.add(x.s + x.p); return true; }).map(x => Object.assign({ s: x.s, p: x.p }, x.e === true ? { e: true } : Number.isInteger(x.u) ? { u: x.u } : {})); };
/** Has everyone already agreed to go on from this step? */
export const waved = s => (s.turn.past || []).includes(s.turn.phase);
/** Would this move leave the step we're in? Attacking leaves the beginning of combat. */
export const leaves = (s, act) => { const a = [].concat(act)[0] || {}, T = s.turn; return a.t === 'nextTurn' || (a.t === 'phase' && at(a.to) > at(T.phase)) || (T.phase === 'combat' && !T.fought && (a.t === 'attack' || a.t === 'endCombat')); };
/** The next step on the way to a later one, as a move. */
export const onward = (s, o) => ({ t: 'phase', to: STEPS[Math.max(0, at(s.turn.phase) + 1)], seat: s.turn.seat, manualDraw: !!(o && o.manualDraw) });
/** Kinds of permanents a player can be told to sacrifice. */
export const SACS = ['creature', 'permanent', 'nonland permanent', 'land', 'artifact', 'enchantment', 'planeswalker', 'creature or planeswalker', 'artifact or enchantment', 'noncreature, nonland permanent', 'nontoken creature', 'token', 'battle'];
/** Seconds to respond, for Short, Normal, Long and No limit. idle: nothing in hand or on the board that could. able: something could. step: before the turn moves on, the same for everyone. 0 waits for an answer. */
const SECS = { idle: [3, 5, 9, 5], able: [15, 30, 60, 0], step: [10, 10, 10, 10] };
export const allowed = (kind, reply) => (SECS[kind][reply] == null ? SECS[kind][1] : SECS[kind][reply]) * 1000;
/** Whether someone wants to be asked before this step ends, on another player's turn. prio: 0 for every step but the draw, 1 for combat and the end step, 2 for none. */
export const wantsStep = (prio, phase) => (prio === 0 ? !/^(untap|draw)$/.test(phase) : prio === 1 && /^(combat|end)$/.test(phase));
