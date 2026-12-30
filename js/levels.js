// Classes and Talents: enchantments that come in at level 1 and gain the abilities of a level once it's paid for.
const RUNG = /^((?:\{[^}]+\})+): level (\d+)/i;
export const isClass = type => /\bClass\b/i.test(String(type || ''));
/** The level a line of text starts, as { cost, n }, or null. */
export const rung = line => { const m = String(line).trim().match(RUNG); return m && { cost: m[1].toUpperCase(), n: +m[2] }; };
export const levelOf = c => Math.max(1, (c && c.counters && c.counters.level) || 1);
/** The text up to and including a level. */
export function upTo(text, n) { const l = String(text || '').split('\n'), k = l.findIndex(x => { const r = rung(x); return r && r.n > n; }); return k === -1 ? l.join('\n') : l.slice(0, k).join('\n'); }
/** The level after n, as { cost, n }, or null at the top. */
export const after = (text, n) => String(text || '').split('\n').map(rung).find(r => r && r.n === n + 1) || null;
