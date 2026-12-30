// Which lands to tap for a spell, so that what's left can still cast the most from your hand. It never sacrifices anything, and never takes damage or life without asking.
import { faceOf, facts, has, isCreature, mayPlay, stats } from './engine.js';
import { kicks } from './spells.js';
const ALL = ['W', 'U', 'B', 'R', 'G'], LAND = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' }, NUM = { one: 1, two: 2, three: 3 };
const syms = t => (t.match(/\{[^}]+\}/g) || []).map(z => z.slice(1, -1).toUpperCase());
/** The colors of a player's commanders, for "any color in your commander's color identity". */
function identity(s, p, defs) { const t = Object.values(s.cards).filter(c => c.cmd && c.o === p).map(c => { const d = defs[c.d] || {}; return [d, ...(d.faces || [])].map(f => (f.cost || '') + String(f.text || '').replace(/\([^)]*\)/g, '')).join(''); }).join(''); return ALL.filter(z => new RegExp('\\{[^}]*' + z + '[^}]*\\}').test(t)); }
/** A chosen color isn't written down anywhere, so it's taken to be one a player would pick: one of their commander's, or any. */
const picked = (s, p, defs) => { const l = identity(s, p, defs); return l.length ? l : ALL; };
/** What the rest of the table does to a land: types it gains, any color, or nonbasics that are now something else. */
function gifts(s, c, defs) {
  const out = { types: [], any: false, only: null }, basic = /\bBasic\b/.test(faceOf(defs[c.d] || {}, c).type || '');
  s.seats.forEach((x, p) => (x.battlefield || []).forEach(i => {
    const o = s.cards[i]; if (!o || o.down) return; const t = String(faceOf(defs[o.d] || {}, o).text || ''); if (!/\blands\b|each land/i.test(t)) return; let m;
    t.replace(/\u2019/g, "'").split('\n').forEach(l => {
      if ((m = l.match(/^Each land is an? (Plains|Island|Swamp|Mountain|Forest) in addition/i))) out.types.push(LAND[m[1]]); if (!basic && (m = l.match(/^Nonbasic lands are (Plains|Island|Swamp|Mountain|Forest)s?\.?$/i))) out.only = LAND[m[1]];
      if (p !== c.c) return; if (/^Lands you control are every basic land type/i.test(l)) out.types.push(...ALL); if (/^Lands you control have ["\u201c]\{T\}: Add one mana of any color\.["\u201d]/i.test(l)) out.any = true;
    });
  })); return out;
}
/** Every color a land could make, whatever it costs or needs. seen: lands already asked, since two of them can ask about each other. */
function could(s, c, defs, seen) {
  if (seen.has(c.i)) return []; seen.add(c.i); const f = faceOf(defs[c.d] || {}, c), out = new Set(), g = gifts(s, c, defs), put = l => l.forEach(z => out.add(z)); if (g.only) return [g.only];
  put(g.types); if (g.any) put(ALL); put(Object.keys(LAND).filter(k => new RegExp('\\b' + k + '\\b').test(f.type || '')).map(k => LAND[k]));
  String(f.text || '').replace(/\u2019/g, "'").split('\n').forEach(l => { const m = l.match(/:\s*Add (.*)/); if (!m) return; const w = m[1]; if (/could produce/.test(w)) return put(borrowed(s, c, defs, w, seen)); put(syms(w).filter(z => /^[WUBRGC]$/.test(z))); if (/commander's color identity/.test(w)) return put(identity(s, c.c, defs)); if (/chosen color/.test(w)) put(picked(s, c.c, defs)); if (/any (?:one )?(?:color|type)|combination of colors/.test(w)) put(ALL); });
  return [...out];
}
/** "Any color that a land an opponent controls could produce", and "any type that a land you control could". An opponent who is only a life total could have any land. */
function borrowed(s, c, defs, w, seen) {
  const foe = /an opponent controls/.test(w), out = new Set(); if (!foe && !/you control/.test(w)) return []; s.seats.forEach((x, p) => { if ((p !== c.c) !== foe || (foe && x.lost)) return; if (foe && x.kind === 'life') return ALL.forEach(z => out.add(z)); (x.battlefield || []).forEach(i => { const o = s.cards[i]; if (o && !o.down && /Land/.test(faceOf(defs[o.d] || {}, o).type || '')) could(s, o, defs, seen || new Set([c.i])).forEach(z => out.add(z)); }); });
  return ALL.concat(/any type/.test(w) ? 'C' : []).filter(z => out.has(z));
}
/** Can mana that's only for some spells pay for this one? of: { type, cost, kind }, a spell being cast. null when that isn't clear. */
function meant(rule, of, c) {
  if (of.ability) return /to activate (?:an )?abilit(?:y|ies)\.?$/i.test(rule);
  const m = rule.match(/^Spend this mana only to cast (?:an? )?(.+?) spells?(?: of the chosen type)?(?:,? or (?:to )?activate .*|, and .*)?\.?$/i); if (!m) return null; const t = of.type.toLowerCase(), chosen = /of the chosen type/.test(rule);
  if (chosen && (!c.kind || !(of.every || new RegExp('\\b' + c.kind + '\\b', 'i').test(of.type)))) return false;
  const fits = m[1].toLowerCase().split(/,? (?:or|and) |, /).map(w => (w === 'multicolored' ? ALL.filter(z => of.cost.includes(z)).length > 1 : /^(legendary |noncreature )?(creature|artifact|enchantment|instant|sorcery|planeswalker)?$/.test(w) ? w.trim().split(' ').every(z => (z === 'noncreature' ? !t.includes('creature') : t.includes(z))) : /^[a-z]+$/.test(w) && w !== 'colorless' ? of.every || new RegExp('\\b' + w + '\\b').test(t) : null)); return fits.includes(true) ? true : fits.includes(null) ? null : false;
}
/** Mana that can't go to nonartifact spells is mana only for artifact spells. */
const plainer = l => l.replace(/\u2019/g, "'").replace(/This mana can't be spent to cast (?:a )?nonartifact spells?\.?/i, 'Spend this mana only to cast artifact spells.');
/** The ways a permanent makes mana just by tapping: each a list of mana, and each mana a list of colors it could be. hurt: the damage one deals you. of: the spell it's for. */
export function modesFor(s, c, defs, of) {
  const f = faceOf(defs[c.d] || {}, c), land = /Land/.test(f.type || ''), out = [], put = (l, hurt) => { if (l.length && l.every(u => u.length) && !out.some(m => m.hurt === hurt && JSON.stringify(m.l) === JSON.stringify(l))) out.push({ l, hurt: hurt || 0 }); }, own = Object.keys(LAND).filter(k => new RegExp('\\b' + k + '\\b').test(f.type || '')).map(k => LAND[k]);
  if (land) { const g = gifts(s, c, defs); if (g.only) return [{ l: [[g.only]], hurt: 0 }]; if (g.any) put([ALL], 0); const l = [...new Set(own.concat(g.types))]; if (l.length) put([l]); }
  const mine = () => s.seats[c.c].battlefield.map(i => s.cards[i]).filter(Boolean), holds = (w, n) => mine().filter(x => faceOf(defs[x.d] || {}, x).type.includes(w)).length >= n;
  String(f.text || '').split('\n').forEach(l => {
    const m = plainer(l).replace(/^\(|\)$/g, '').replace(/\s*\([^)]*\)?$/, '').match(/^\{T\}: Add ([^.]+)\.(.*)$/); if (!m) return; let w = m[1], rest = m[2].trim(), z;
    // what happens because of the mana doesn't change what it can pay for
    if (/^(?:when|if) (?:that|this) mana is spent|^when you (?:next cast|spend this mana)/i.test(rest)) rest = '';
    if ((z = rest.match(/^Activate only if you control (three|four|five|six|seven) or more lands\.?$/i))) { if (!holds('Land', { three: 3, four: 4, five: 5, six: 6, seven: 7 }[z[1].toLowerCase()])) return; rest = ''; }
    if ((z = w.match(/^(\{[WUBRGC]\}) for each (\S+) counter on (?:it|this \w+)$/))) { const n = Math.min(12, c.counters && c.counters[z[2]] || 0); return n && !rest ? put(Array(n).fill(syms(z[1])), 0) : undefined; }
    if (/^spend this mana only/i.test(rest)) { if (!of || !meant(rest, of, c)) return; rest = ''; }
    if ((z = rest.match(/^If (.+), (?:instead )?add ((?:\{C\})+)(?: instead)?\.?$/i))) { const q = z[1].match(/^you control an Urza's (Power-Plant|Mine) and an Urza's (Tower|Power-Plant)$/); if (q && holds(q[1], 1) && holds(q[2], 1)) w = z[2]; rest = ''; }
    if ((z = rest.match(/^If ~?.* has a luck counter on it, instead add one mana of any color\.?$/i))) { if (c.counters && c.counters.luck) w = 'one mana of any color'; rest = ''; }
    if (/^If (?:this creature has|you control) .*\badd (?:two|three) mana .*instead\.?$/i.test(rest)) rest = ''; // at least the smaller amount
    if (/activate only|spend this|can't be spent|only if|for each|equal to|where x|\bx\b/i.test(w + rest)) return;
    const h = rest.match(/deals (\d) damage to you/), hurt = h ? +h[1] : 0; if (rest && !h) return;
    if (/^one mana of any (?:color|type) that a land (?:an opponent controls|you control) could produce$/.test(w)) return put([borrowed(s, c, defs, w)], hurt);
    if ((z = w.match(/^(?:\{([WUBRG])\} or )?one mana of the chosen color$/))) return put([[...new Set((z[1] ? [z[1]] : []).concat(picked(s, c.c, defs)))]], hurt);
    if ((z = w.match(/^(one|two|three) mana of any (?:one )?color$/))) return z[1] === 'one' ? put([ALL], hurt) : ALL.forEach(k => put(Array(NUM[z[1]]).fill([k]), hurt)); if ((z = w.match(/^(two|three) mana in any combination of (?:colors|(\{.*))$/))) return put(Array(NUM[z[1]]).fill(z[2] ? syms(z[2]) : ALL), hurt);
    if (/^one mana of any color in your commander's color identity$/.test(w)) return put([identity(s, c.c, defs)], hurt); if (!/^[{}WUBRGC, or]+$/.test(w)) return;
    if (/ or /.test(w)) { const parts = w.split(/, or |, | or /).map(syms); return parts.every(q => q.length === 1) ? put([parts.flat()], hurt) : parts.forEach(q => put(q.map(k => [k]), hurt)); } put(syms(w).map(k => [k]), hurt);
  }); return out;
}
/** Everything a player could tap for mana now. extra: lands they've already tapped by hand for this. */
export function wells(s, p, defs, extra, of) {
  return s.seats[p].battlefield.map(i => s.cards[i]).filter(c => !c.down && (!c.tapped || (extra && extra.has(c.i)))).map(c => {
    const d = defs[c.d] || {}, body = isCreature(c, d); if (body && c.since === s.clock && !has(c, d, 'haste')) return null; const modes = modesFor(s, c, defs, of); if (!modes.length) return null;
    const more = String(faceOf(d, c).text || '').split('\n').some(l => /\{T\}[^:]*:/.test(l) && !/^\(?\{T\}: Add /.test(l)); return { i: c.i, modes, done: c.tapped, body, more, key: JSON.stringify([modes, c.tapped, body && [stats(c, d).p, c.i], more]) };
  }).filter(Boolean);
}
/** When there doesn't seem to be enough: untapped cards that make mana in a way that isn't understood, and ones with no color to make yet. */
function doubts(s, p, defs, of) {
  const out = { unsure: [], dry: [] }; s.seats[p].battlefield.map(i => s.cards[i]).filter(c => c && !c.down && !c.tapped).forEach(c => {
    const d = defs[c.d] || {}, l = String(faceOf(d, c).text || '').split('\n').map(plainer).filter(z => /^\(?\{T\}: Add /.test(z)); if (!l.length || (isCreature(c, d) && c.since === s.clock && !has(c, d, 'haste')) || modesFor(s, c, defs, of).length) return;
    if (l.some(z => /could produce/.test(z))) out.dry.push(faceOf(d, c).name || d.name); else if (!l.every(z => /Activate only if|for each \S+ counter/.test(z) || (of && /Spend this mana only/i.test(z) && meant(z.slice(z.search(/Spend this mana only/i)), of, c) === false))) out.unsure.push(faceOf(d, c).name || d.name);
  }); return out;
}
/** A cost in pieces: pips with the colors that pay each, and the rest. x: the value of each {X}. */
export function bill(cost, x, more) {
  const out = { pips: [], any: more || 0, two: [] }; syms(String(cost || '')).forEach(t => { if (/^\d+$/.test(t)) out.any += +t; else if (t === 'X') out.any += x || 0; else if (t === 'S') out.any++; else if (/^2\//.test(t)) out.two.push([t.slice(2)]); else { const l = t.replace(/\/P$/, '').split('/').filter(k => /^[WUBRGC]$/.test(k)); if (l.length) out.pips.push(l); else out.any++; } }); return out;
}
/** Can these sources, with this floating mana, pay it? Gives the way each source is used, or null. */
export function settle(list, b, float, hurtOk) {
  if (b.two.length) return settle(list, { pips: b.pips.concat(b.two), any: b.any, two: [] }, float, hurtOk) || settle(list, { pips: b.pips, any: b.any + 2 * b.two.length, two: [] }, float, hurtOk);
  const F = Object.entries(float || {}).flatMap(([k, n]) => Array(Math.max(0, n)).fill(k)), used = F.map(() => false), st = list.map(() => ({ m: -1, u: 0 })), ways = list.map(w => w.modes.filter(m => hurtOk || !m.hurt)), most = ways.map(l => Math.max(0, ...l.map(m => m.l.length)));
  if (F.length + most.reduce((a, n) => a + n, 0) < b.pips.length + b.any) return null; const pips = b.pips.slice().sort((x, y) => x.length - y.length); let steps = 0;
  const spare = () => used.filter(u => !u).length + list.reduce((n, w, k) => n + (st[k].m < 0 ? most[k] : ways[k][st[k].m].l.length - bits(st[k].u)), 0);
  const go = k => {
    if (++steps > 3000) return false; if (k === pips.length) return spare() >= b.any; const want = pips[k];
    for (let j = 0; j < F.length; j++) if (!used[j] && want.includes(F[j]) && F.indexOf(F[j]) <= j) { used[j] = true; if (go(k + 1)) return true; used[j] = false; break; }
    const seen = new Set();
    for (let j = 0; j < list.length; j++) {
      const q = st[j]; if (q.m < 0) { if (seen.has(list[j].key)) continue; seen.add(list[j].key); }
      const choices = q.m < 0 ? ways[j].map((m, n) => n) : [q.m];
      for (const n of choices) { const l = ways[j][n].l; for (let u = 0; u < l.length; u++) { if (q.u & (1 << u) || !l[u].some(z => want.includes(z))) continue; const old = [q.m, q.u]; q.m = n; q.u |= 1 << u; if (go(k + 1)) return true; [q.m, q.u] = old; } }
    }
    return false;
  };
  if (!go(0)) return null;
  // what floated and is now spent: the colors asked for, and then whatever is left over
  let any = b.any; const spent = {}; F.forEach((z, j) => { if (used[j]) spent[z] = (spent[z] || 0) + 1; }); F.forEach((z, j) => { if (!used[j] && any > 0) { any--; spent[z] = (spent[z] || 0) + 1; } });
  return { spent, hurt: list.reduce((n, w, k) => n + (st[k].m < 0 ? 0 : ways[k][st[k].m].hurt), 0) };
}
const bits = n => { let k = 0; while (n) { k += n & 1; n >>= 1; } return k; };
/** What the rest of the hand is worth with what would be left: the most mana's worth of spells it could still pay for. */
function rest(left, hand) {
  if (!hand.length) return 0; const total = left.reduce((n, w) => n + Math.max(...w.modes.map(m => m.l.length)), 0); let best = 0;
  const go = (k, b, v) => { if (v > best) best = v; if (k === hand.length || v + hand.slice(k).reduce((n, h) => n + h.v, 0) <= best) return; const h = hand[k], c = { pips: b.pips.concat(h.b.pips, h.b.two), any: b.any + h.b.any, two: [] }; if (c.pips.length + c.any <= total && settle(left, c, null)) go(k + 1, c, v + h.v); go(k + 1, b, v); };
  go(0, { pips: [], any: 0, two: [] }, 0); return best;
}
/**
 * The best lands to tap: { tap: [ids], mana: { color: how much floating mana goes }, hurt } or null when it can't be paid.
 * hand: the other cards to keep mana for, as { b: bill, v: worth }.
 */
export function choose(list, b, float, hand) {
  for (const hurtOk of [false, true]) {
    const free = settle(list.filter(w => w.done), b, float, hurtOk); if (free) return { tap: [], mana: free.spent, hurt: free.hurt }; if (!settle(list, b, float, hurtOk)) continue;
    const done = list.filter(w => w.done), groups = [...list.filter(w => !w.done).reduce((m, w) => m.set(w.key, (m.get(w.key) || []).concat(w)), new Map()).values()], size = w => Math.max(...w.modes.map(m => m.l.length)), width = w => new Set(w.modes.flatMap(m => m.l.flat())).size;
    // plain lands first, so that a cut-short search has already seen the sensible ways
    groups.sort((x, y) => x[0].body - y[0].body || x[0].more - y[0].more || width(x[0]) - width(y[0])); const need = b.pips.length + b.any + b.two.length * 2 - Object.values(float || {}).reduce((n, k) => n + k, 0) - done.reduce((n, w) => n + size(w), 0), found = []; let seen = 0;
    const go = (k, got, sum) => { if (seen > 2500 || found.length > 500) return; if (sum >= Math.min(need, 1) && (sum >= need || b.two.length)) { seen++; if (settle(done.concat(got), b, float, hurtOk) && !got.some(w => settle(done.concat(got.filter(x => x !== w)), b, float, hurtOk))) return found.push(got); } if (k === groups.length) return; for (let n = 0; n <= groups[k].length; n++) go(k + 1, got.concat(groups[k].slice(0, n)), sum + groups[k].slice(0, n).reduce((m, w) => m + size(w), 0)); };
    go(0, [], 0); if (!found.length) { const got = list.filter(w => !w.done); for (const w of got.slice().sort((x, y) => y.body - x.body || y.more - x.more || width(y) - width(x))) { const l = got.filter(x => x !== w); if (settle(done.concat(l), b, float, hurtOk)) got.splice(got.indexOf(w), 1); } found.push(got); }
    let best = null; const colors = new Set(hand.flatMap(h => h.b.pips.concat(h.b.two).flat()));
    found.forEach(got => { const left = list.filter(w => !w.done && !got.includes(w)), wide = new Set(left.flatMap(w => w.modes.flatMap(m => m.l.flat()))), v = 1000 * rest(left, hand) + 40 * left.reduce((n, w) => n + size(w), 0) + 12 * [...colors].filter(z => wide.has(z)).length + left.reduce((n, w) => n + width(w) + (w.body ? 6 : 0) + (w.more ? 3 : 0), 0) - 15 * (settle(done.concat(got), b, float, hurtOk).hurt); if (!best || v > best.v) best = { v, got }; });
    const r = settle(done.concat(best.got), b, float, hurtOk); return { tap: best.got.map(w => w.i), mana: r.spent, hurt: r.hurt };
  }
  return null;
}
const ODD = /^(convoke|delve|improvise|affinity|emerge|assist|undaunted|waterbend)\b|(?:~|this spell) costs? .*(less|more)|rather than pay|without paying|as an additional cost to cast (?:~|this spell), (?!sacrifice|discard|exile|pay x life|pay \d+ life|return|tap|choose|reveal|you may)/im;
/** How much more or less a spell costs because of what's on the table, or null when that isn't clear. */
export function change(s, p, card, defs) {
  let n = 0; const f = facts(s, card, defs[card.d] || {});
  for (const x of s.seats) for (const i of x.battlefield) {
    const o = s.cards[i]; if (!o || o.down) continue;
    for (const l of String(faceOf(defs[o.d] || {}, o).text || '').split(/\n|(?<=\.)\s/)) {
      if (!/spells?\b.* costs? .*(less|more) to cast/i.test(l) || /^this spell|^activated/i.test(l)) continue;
      const m = l.replace(/\.$/, '').match(/^(?:(.+?) )?spells( you cast| your opponents cast)? cost \{(\d+)\} (less|more) to cast$/i); if (!m) { if (o.c === p) return null; continue; }
      if (m[2] && (/you cast/.test(m[2]) !== (o.c === p))) continue; const w = (m[1] || '').toLowerCase(), t = f.type.toLowerCase(); if (/chosen|other/.test(w)) return null;
      if (w && !w.split(/,? and |, /).some(q => q.split(' ').every(z => (/^non/.test(z) ? !t.includes(z.replace(/^non-?/, '')) : { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[z] ? f.cost.includes({ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[z]) : t.includes(z.replace(/s$/, '')))))) continue; n += m[4] === 'less' ? -+m[3] : +m[3];
    }
  }
  return n;
}
/**
 * How to pay for casting a card: { tap, mana, hurt }, { short: true } when there isn't enough, or { odd: true } when its cost can't be told.
 * way: { cost, text } of the half or face being cast; a: the cast action, for X, kicker and squad.
 */
export function payment(s, p, i, way, a, defs, byHand) {
  const c = s.cards[i], d = defs[c.d] || {}, let_ = mayPlay(c, p) ? c.may : null; if (let_ && (let_.free || let_.life)) return { tap: [], mana: {}, hurt: 0 }; if (let_ && let_.any) way = Object.assign({}, way, { cost: String(way.cost || '').replace(/\{(?!X\}|\d+\})[^}]+\}/gi, '{1}') }); // mana of any type can pay for it
  if (!way.cost && !/^0$|\{0\}/.test(way.cost || '') && d.cmc) return { odd: true }; if (!way.cost) return { tap: [], mana: {}, hurt: 0 }; if (ODD.test(way.text || '')) return { odd: true };
  const off = change(s, p, c, defs); if (off == null) return { odd: true }; const more = [], k = a.kick || {}, l = kicks(way.text || ''); if (k.with && k.with.length) k.with.forEach(z => { const q = l.find(y => y.cost === z); for (let n = 0; n < (q && q.many ? k.n : 1); n++) more.push(z); }); else if (k.n) return { odd: true };
  ['squad', 'offspring'].forEach(w => { const q = l.find(y => y.w === w); for (let n = 0; q && n < +(k[w] || 0); n++) more.push(q.cost); }); if (more.some(z => !/^(\{[^}]+\})+$/.test(z))) return { odd: true };
  const b = bill(way.cost.split(' // ')[0] + more.join(''), a.x, (c.z === 'command' ? (s.seats[p].tax[i] || 0) * 2 : 0)); b.any = Math.max(0, b.any + off);
  return cover(s, p, i, b, Object.assign(facts(s, c, d), { type: way.type || facts(s, c, d).type, cost: way.cost }), defs, byHand);
}
/** How to pay for an ability of a permanent. cost: "{3}{W}". */
export const dues = (s, p, i, cost, defs, byHand) => cover(s, p, i, bill(cost, 0, 0), Object.assign(facts(s, s.cards[i], defs[s.cards[i].d] || {}), { ability: true }), defs, byHand);
function cover(s, p, i, b, of, defs, byHand) {
  const hand = s.seats[p].hand.filter(j => j !== i && s.cards[j]).map(j => { const o = defs[s.cards[j].d] || {}, f = (o.faces || [])[0] || o; return /Land/.test(f.type || '') || !f.cost ? null : { b: bill(String(f.cost).split(' // ')[0], 1), v: (o.cmc || 1) + (/Instant/.test(f.type) || /^Flash\b/m.test(f.text || '') ? 1.5 : 0) }; }).filter(Boolean).sort((x, y) => y.v - x.v).slice(0, 7);
  const r = choose(wells(s, p, defs, byHand, of), b, s.seats[p].mana, hand); if (r) return r;
  const q = doubts(s, p, defs, of); return Object.assign({ short: true }, q.unsure.length ? { unsure: q.unsure } : {}, q.dry.length ? { dry: q.dry } : {});
}
