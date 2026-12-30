// Who can block whom: flying, fear, landwalk, "can't be blocked except by...", and so on, whether it's the creature's own text, an effect until end of turn, or another card that gives it.
// Whatever a card says that isn't understood never stops a block; it's shown on the attacker instead.
import { low } from './read.js';
import { subject, suits, lenders } from './rules.js';
import { faceOf, facts, has, stats, isCreature, words } from './engine.js';
import { bearer } from './marks.js';

const NONE = {}, BASIC = ['plains', 'island', 'swamp', 'mountain', 'forest'], HUES = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }, COUNT = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };
const num = w => COUNT[w] || +w || 1, nameOf = (c, d) => (c.down ? 'The face-down creature' : faceOf(d, c).name || d.name || 'That creature'), colorsOf = f => Object.values(HUES).filter(h => f.cost.includes(h));

/* ---------- what a creature says about blocking ---------- */
/** "can't block or be blocked by walls" as separate limits. "unblockable" is short for "can't be blocked". */
export function limits(t) {
  t = t.replace(/\.$/, '').trim(); let m; if ((m = t.match(/^can't block or be blocked by (.+)$/))) return ["can't block " + m[1], "can't be blocked by " + m[1]];
  if (/^can't (?:attack or block|block or attack|attack, block)\b/.test(t)) return /^can't (?:attack or block|block or attack)( alone)?$/.test(t) && !/alone$/.test(t) ? ["can't block"] : []; if (/ alone$/.test(t)) return [];
  if (/^can't be blocked(?: by creatures (?:your opponents control|defending player controls))?$/.test(t)) return ['unblockable']; return /^can't be blocked (?:except )?by .+|^can't block(?: (?!an? |this |and |or |but ).+)?$|^can block only .+/.test(t) ? [t] : [];
}
const told = new Map();
/** The limits printed on a card for itself: [{ w, when, not }]. when: something that has to be true first, or with not, something that mustn't be. */
function stated(text, name) {
  const key = name + '\n' + text; let out = told.get(key); if (out) return out; told.set(key, out = []);
  low(text, name).split(/^\d+\+/m)[0].replace(/"[^"]*"?/g, '"').split('\n').forEach(l => {
    l = l.trim().replace(/^[^\u2014:.{"\u2022]{3,40} \u2014 (?=\S)/, ''); if (/^(\u2022|when|whenever|at) ?/.test(l) || /^[^.]*:/.test(l)) return;
    l.split(/\.\s+|\.$/).forEach(x => {
      let when = '', not = false, m; x = x.replace(/^(?:as long as|if) (.+?), (?=~ |it )/, (_, w) => { when = w; return ''; }).replace(/^during your turn, | during your turn$/, () => { when = "it's your turn"; return ''; });
      if (!(m = x.match(/^(?:~|it) (?:(?:has|gets|is) .*? and )?(can't (?:be blocked|block|attack).*|can block only .+)$/))) return; let t = m[1]; if ((m = t.match(/^(.+?) (if|as long as|unless) (.+)$/))) { t = m[1]; when = m[3]; not = m[2] === 'unless'; }
      if (/this turn|until |this combat/.test(t)) return; // that's an effect, not something it always has
      t.split(/ and (?=can't |has |gets |is |must |attacks )/).forEach(p => limits(p).forEach(w => out.push(when ? { w, when, not } : { w })));
    });
  }); return out;
}
/** Is a card's condition true right now? Null when it isn't understood. foe: the defending player. */
function holds(t, s, defs, c, foe) {
  let m; if (t === "it's your turn") return s.turn.seat === c.c; if ((m = t.match(/^(?:~|it)(?: is|'s) (equipped|enchanted)$/))) return Object.values(s.cards).some(q => q.att === c.i && q.z === 'battlefield' && (m[1] === 'equipped' ? /Equipment/ : /Aura/).test(faceOf(defs[q.d] || NONE, q).type || ''));
  if ((m = t.match(/^(?:~|it) has (?:an?|one or more) (?:(\S+) )?counters? on it$/))) return m[1] ? c.counters[m[1]] > 0 : Object.values(c.counters).some(n => n > 0); if ((m = t.match(/^(you control|defending player controls) (?:(an?|another|no)|(\w+) or more(?: other)?) (.+)$/))) {
    if (/ that | named |chosen/.test(m[4])) return null; const p = m[1][0] === 'y' ? c.c : foe, e = subject(m[4]); if (!e || p == null) return null; const other = m[2] === 'another' || / other /.test(t), n = s.seats[p].battlefield.map(i => s.cards[i]).filter(x => !(other && x.i === c.i) && suits(e, c, x, s, defs)).length; return m[2] === 'no' ? !n : n >= (m[3] ? num(m[3]) : 1);
  } return null;
}
/** Everything that limits a creature's blocking or being blocked: { sure: [words], maybe: [{ w, when, not }] }. */
function bounds(s, defs, c, foe) {
  const d = defs[c.d] || NONE, f = faceOf(d, c) || NONE, sure = words(c, d), maybe = []; if (bearer(c)) sure.push("can't be blocked by creatures with greater power");
  if (!c.down && !c.hush) stated(f.text || '', f.name || d.name || '').forEach(x => { const on = x.when ? holds(x.when, s, defs, c, foe) : true; if (on === null) maybe.push(x); else if (on !== !!x.not) sure.push(x.w); }); return { sure, maybe };
}

/* ---------- which creatures some words mean ---------- */
const ABLE = '(?:flying|reach|haste|shadow|horsemanship|fear|intimidate|skulk|defender|vigilance|trample|deathtouch|lifelink|menace|first strike|double strike|islandwalk|swampwalk|forestwalk|mountainwalk|plainswalk)', seen = new Map();
/** "artifact creatures and/or black creatures" as a list of tests (creature, the card that says so, s, defs), or null. */
function sift(t) {
  if (seen.has(t)) return seen.get(t); let m; const keep = v => { seen.set(t, v); return v; };
  if (/^creatures(?: your opponents control| (?:that|defending) player controls)?$/.test(t)) return keep([() => true]);
  if ((m = t.match(new RegExp('^(?:(.+?) )?with(out)? (' + ABLE + '(?:(?:,? and/or |,? or |, )' + ABLE + ')*)$')))) { const of = !m[1] || m[1] === 'creatures' ? null : sift(m[1]), l = m[3].split(/,? and\/or |,? or |, /); return keep(m[1] && m[1] !== 'creatures' && !of ? null : [(b, a, s, defs) => (!of || of.some(q => q(b, a, s, defs))) && l.some(w => has(b, defs[b.d] || NONE, w)) !== !!m[2]]); }
  const l = t.split(/,? and\/or |, and |, or |, | and | or (?!greater|less|more)/).map(p => (HUES[p] || /^(artifact|legendary|enchantment|multicolored|monocolored|colorless)$/.test(p) || /^non-?\w+$/.test(p) ? p + ' creatures' : p)).map(p => {
    if ((m = p.match(/^creatures with (greater|lesser|less) power$/))) return (b, a, s, defs) => { const x = stats(b, defs[b.d] || NONE).p, y = stats(a, defs[a.d] || NONE).p; return m[1] === 'greater' ? x > y : x < y; };
    if (/^(?:creatures )?that share a color(?: with it)?$/.test(p)) return (b, a, s, defs) => { const x = colorsOf(facts(s, b, defs[b.d] || NONE)); return colorsOf(facts(s, a, defs[a.d] || NONE)).some(h => x.includes(h)); };
    if ((m = p.match(/^(multi|mono)colored creatures$/)) || (m = p.match(/^(colorless) creatures$/))) { const k = m[1]; return (b, a, s, defs) => { const n = colorsOf(facts(s, b, defs[b.d] || NONE)).length; return k === 'multi' ? n > 1 : k === 'mono' ? n === 1 : !n; }; }
    if (/\b(that|chosen|named|player|same|other than)\b/.test(p.replace(/ of the chosen type\b/, ''))) return null; const e = subject(p); return e && ((b, a, s, defs) => suits(e, a, b, s, defs));
  }); return keep(l.every(Boolean) ? l : null);
}
const among = (t, b, a, s, defs) => { const l = sift(t); return l && l.some(q => q(b, a, s, defs)); };
const AMOUNT = /^can't be blocked except by (\w+) or more creatures$/;

/* ---------- lands and protection ---------- */
/** Does this player control a land that some landwalk works on? */
function walks(s, defs, p, w) {
  const kind = w.replace(/^landwalk$| landwalk$|walk$/, ''), l = s.seats[p].battlefield.map(i => s.cards[i]).filter(c => !c.down).map(c => [c, String(faceOf(defs[c.d] || NONE, c).type || '').toLowerCase()]).filter(([, t]) => /\bland\b/.test(t)); if (!l.length) return false; if (!kind) return true;
  const own = (c, t) => t.split(/[^a-z'-]+/), extra = new Set(); let moon = ''; // lands that are something else because of another card
  s.seats.forEach((x, k) => x.battlefield.forEach(i => { const c = s.cards[i], t = c.down || c.hush ? '' : String(faceOf(defs[c.d] || NONE, c).text || '').toLowerCase(); let m; if (!/\blands?\b/.test(t)) return; if ((m = t.match(/^each land is an? (\w+) in addition to its other land types/m))) extra.add(m[1]); if ((m = t.match(/^nonbasic lands are (\w+?)s?\.?$/m))) moon = m[1] === 'plain' ? 'plains' : m[1]; if (k === p && /^lands you control are every basic land type/m.test(t)) BASIC.forEach(b => extra.add(b)); if ((m = t.match(/^enchanted land is an? (\w+)/m)) && l.some(([q]) => q.i === c.att)) extra.add(m[1]); }));
  return kind.split(' ').length === 1 && extra.has(kind) ? true : l.some(([c, t]) => { const basic = /\bbasic\b/.test(t), has_ = moon && !basic ? [moon] : own(c, t); return kind.split(' ').every(k => (k === 'nonbasic' ? !basic : /^(basic|legendary|snow|artifact)$/.test(k) ? t.includes(k) && own(c, t).includes(k) : has_.includes(k))); });
}
/** Is a creature kept off by "protection from ..."? Null when it isn't understood. */
function warded(t, b, a, s, defs) {
  const f = facts(s, b, defs[b.d] || NONE), hues = colorsOf(f); return t.replace(/^protection from /, '').split(/,? and from |, from |,? and |, /).map(w => {
    if (/^(everything|creatures)$/.test(w)) return true; if (HUES[w]) return hues.includes(HUES[w]); if (/^(each color|all colors)$/.test(w)) return hues.length > 0; if (w === 'multicolored') return hues.length > 1; if (w === 'monocolored') return hues.length === 1; if (w === 'colorless') return !hues.length;
    if (/^ring-bearers$/.test(w)) return bearer(b); if (/\b(spells|sources|color|chosen|that|player|opponents?|abilities)\b/.test(w)) return false; const e = subject(w); return !!e && suits(e, a, b, s, defs);
  }).some(Boolean);
}

/* ---------- blocks ---------- */
/** Why b can't block a, as { t: a sentence, w: the ability behind it, on: whose it is }, or null when it can. */
export function barred(s, defs, b, a) {
  const bd = defs[b.d] || NONE, ad = defs[a.d] || NONE, no = (t, w, on) => ({ t, w, on: on || a }), N = () => nameOf(a, ad), M = () => nameOf(b, bd); if (b.tapped) return no(M() + ' is tapped', 'tapped', b);
  const mine = bounds(s, defs, b, b.c).sure, x = bounds(s, defs, a, b.c).sure, can = w => mine.includes(w); let m;
  for (const w of mine) {
    if (w === "can't block") return no(M() + ' can\u2019t block', w, b); if ((m = w.match(/^can't block (.+)$/)) && among(m[1], a, b, s, defs)) return no(M() + ' can\u2019t block ' + m[1], w, b);
    if ((m = w.match(/^can block only (.+)$/)) && among(m[1], a, b, s, defs) === false) return no(M() + ' can block only ' + m[1], w, b);
  } if (can('shadow') && !x.includes('shadow')) return no(M() + ' has shadow, so it can block only creatures with shadow', 'shadow', b);
  for (const w of x) {
    if (w === 'unblockable') return no(N() + ' can\u2019t be blocked', w); if (w === 'flying') { if (!can('flying') && !can('reach')) return no(N() + ' has flying', w); continue; }
    if (w === 'shadow' || w === 'horsemanship') { if (!can(w)) return no(N() + ' has ' + w, w); continue; }
    if (w === 'fear') { if (!among('artifact creatures and/or black creatures', b, a, s, defs)) return no(N() + ' has fear: only artifact creatures and black creatures can block it', w); continue; }
    if (w === 'intimidate') { if (!among('artifact creatures and/or creatures that share a color', b, a, s, defs)) return no(N() + ' has intimidate: only artifact creatures and creatures that share a color with it can block it', w); continue; }
    if (w === 'skulk') { if (among('creatures with greater power', b, a, s, defs)) return no(N() + ' has skulk: creatures with greater power can\u2019t block it', w); continue; }
    if (/walk$/.test(w)) { if (walks(s, defs, b.c, w)) return no(N() + ' has ' + w + ', and ' + landed(s, b.c, w), w); continue; }
    if (/^protection from /.test(w)) { if (warded(w, b, a, s, defs)) return no(N() + ' has ' + w, w); continue; } if (AMOUNT.test(w) || /by more than/.test(w)) continue;
    if ((m = w.match(/^can't be blocked except by (.+)$/))) { if (among(m[1], b, a, s, defs) === false) return no(N() + ' can\u2019t be blocked except by ' + m[1], w); } else if ((m = w.match(/^can't be blocked by (.+)$/)) && among(m[1], b, a, s, defs)) return no(N() + ' can\u2019t be blocked by ' + m[1], w);
  } return null;
}
const landed = (s, p, w) => { const k = w.replace(/walk$/, ''), t = k.split(' ').map(z => (/^(land|nonbasic|basic|legendary|snow|artifact)$/.test(z) ? z : z[0].toUpperCase() + z.slice(1))).join(' '); return s.seats[p].name + ' controls ' + (k === 'plains' ? '' : /^[aeiou]/.test(k) ? 'an ' : 'a ') + t; };
export const canBlock = (s, defs, b, a) => !barred(s, defs, b, a);
/** How many creatures have to block it together, and how many can at most. */
export function crowd(s, defs, a, foe) { let min = 1, max = 99; bounds(s, defs, a, foe).sure.forEach(w => { const m = w.match(AMOUNT); if (w === 'menace') min = Math.max(min, 2); else if (m) min = Math.max(min, num(m[1])); else if (/^can't be blocked by more than one creature$/.test(w)) max = 1; }); return { min, max }; }
/** Which cards, or what, gives a creature an ability it doesn't have itself: "Whispersilk Cloak", "until end of turn", or ''. */
export function giver(s, defs, c, w) { if (w === "can't be blocked by creatures with greater power" && bearer(c)) return 'the Ring'; const l = lenders(s, defs, c, w); return l.length ? [...new Set(l)].join(' and ') : (c.lent || []).includes(w) ? 'until end of turn' : ''; }
/** The sentence for a block that can't happen, with the card that's behind it. */
export const because = (s, defs, no) => { const by = giver(s, defs, no.on, no.w); return no.t + (by ? ' (' + by + ')' : ''); };
/** What matters about blocking an attacker, for its place in the attack: { all: nobody can block it, t: the words, by: the card behind it, maybe }. */
export function notes(s, defs, a, foe) {
  const { sure, maybe } = bounds(s, defs, a, foe), out = [], put = (w, t, o) => { if (!out.some(x => x.t === t)) out.push(Object.assign({ t, by: giver(s, defs, a, w) }, o)); }, cap = t => t[0].toUpperCase() + t.slice(1).replace(/'/g, '\u2019');
  if (sure.includes('unblockable')) { put('unblockable', 'Can\u2019t be blocked', { all: true }); return out; } const w = sure.find(x => /walk$/.test(x) && walks(s, defs, foe, x)); if (w) { put(w, cap(w) + ': no blocks', { all: true }); return out; }
  sure.forEach(x => { if (/^(flying|fear|intimidate|skulk|shadow|horsemanship)$/.test(x) || /^can't be blocked |^protection from /.test(x)) put(x, cap(x)); else if (x === 'menace') put(x, 'Menace'); }); maybe.filter(x => /be blocked|unblockable/.test(x.w)).forEach(x => put(x.w, cap(x.w === 'unblockable' ? "can't be blocked" : x.w) + (x.not ? ' unless ' : ' if ') + x.when.replace(/~/g, 'it').replace(/'/g, '\u2019'), { maybe: true })); return out;
}
/** Attackers with too few or too many creatures in front of them: [{ a, min, max, n }]. */
export const crowded = (s, defs, p) => (s.combat ? s.combat.atk.filter(x => x.by.length && (p == null || x.to === p)).map(x => Object.assign({ a: s.cards[x.id], n: x.by.length }, crowd(s, defs, s.cards[x.id], x.to))).filter(x => x.n < x.min || x.n > x.max) : []);
/** Could anything of player p's block one of these attackers? */
export function blockers(s, defs, p, l) { const own = s.seats[p].battlefield.map(i => s.cards[i]).filter(c => isCreature(c, defs[c.d] || NONE)); return l.some(a => { const n = crowd(s, defs, a, p).min; let k = 0; return own.some(b => !b.tapped && canBlock(s, defs, b, a) && ++k >= n); }); }
