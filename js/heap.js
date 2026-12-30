// Creature tokens that are exactly alike can share one place on the board, with a number on them.
import { remains, isCreature } from './engine.js';

/** Where a card is and when it came doesn't make it different. Everything else does, even things added to the game later. */
const SAME = /^(i|at|row|since|fresh|z|out)$/;
const plain = v => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.keys(v).sort().filter(k => solid(v[k])).map(k => [k, plain(v[k])]) : v), solid = v => v != null && v !== false && v !== 0 && !(typeof v === 'object' && !Object.keys(v).length);
/** What a token has to share with another to be stacked with it, or '' for a card that always stands alone. */
export function alike(s, defs, i, held) {
  const c = s.cards[i]; if (!c || !c.token || c.down || c.att || !remains(c.z) || (held && held.has(i)) || !isCreature(c, defs[c.d] || { type: '' })) return '';
  return JSON.stringify([Object.keys(c).sort().filter(k => !SAME.test(k) && solid(c[k])).map(k => [k, plain(c[k])]), c.since === s.clock, c.z]);
}
/** Puts ids that are alike together, in the order they came. note: more that keeps them apart, such as who they attack; null keeps a card on its own. */
export function heaps(s, defs, ids, note) {
  const held = new Set(Object.values(s.cards).map(c => c.att).filter(Boolean)), out = [], by = new Map();
  ids.forEach(i => { const n = note ? note(i) : '', a = n == null ? '' : alike(s, defs, i, held), k = a && a + '/' + n, l = k && by.get(k); if (l) return void l.push(i); const x = [i]; out.push(x); if (k) by.set(k, x); });
  out.forEach(l => { const k = l.findIndex(i => s.cards[i].at != null); if (k > 0) l.unshift(...l.splice(k, 1)); }); return out; // the one its player put somewhere stands for the rest
}
