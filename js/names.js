// Usernames: what's allowed, and the ones people get from their Google account until they pick their own.
/** Names that look alike count as the same one. */
export const keyOf = n => n.toLowerCase().replace(/[ ._'\-]/g, '');
/** A username as it will be kept, or '' when it won't do. */
export const tidy = t => { const n = String(t || '').normalize('NFKC').replace(/\s+/g, ' ').trim(); return /^[\p{L}\p{N}][\p{L}\p{N} ._'\-]{1,19}$/u.test(n) && keyOf(n).length > 1 ? n : ''; };
/** Cuts a name to size: whole words where that works, then "First L". */
function fit(n, max) { if (n.length <= max) return n; const w = n.split(' '), short = w.length > 1 && w[0] + ' ' + [...w[w.length - 1]][0]; if (short && short.length <= max) return short; let s = ''; for (const c of n) { if (s.length + c.length > max) break; s += c; } return s.replace(/[ ._'\-]+$/, ''); }
/** A Google name as a username, or '' when nothing in it can be used. An address isn't a name, so it's never shown. */
export function fromGoogle(name, max = 20) { const t = String(name || ''); if (t.includes('@')) return ''; return tidy(fit(t.normalize('NFKC').replace(/\u2019/g, '\'').replace(/[^\p{L}\p{N} ._'\-]/gu, ' ').replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+/u, '').trim(), max)); }
/** What to try, in order: the name itself, then with a number when someone already has it. roll(): 0 up to 1. */
export function tries(name, roll = Math.random) { const n = fromGoogle(name), base = fromGoogle(name, 15) || 'Player', num = k => Math.floor(10 ** (k - 1) + roll() * 9 * 10 ** (k - 1)); return (n ? [n] : []).concat([2, 3, 4].map(k => (n ? base + ' ' + k : 'Player ' + num(4))), [base + ' ' + num(3), base + ' ' + num(4), base + ' ' + num(4)]); }
