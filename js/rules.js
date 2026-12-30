// Cards that change what other cards do: trigger again, don't trigger, lose their abilities, get new ones, or make more tokens and counters.
import { reading, fits, ofKind, LENDS } from './read.js';
import { limits } from './evade.js';
import { facts, faceOf } from './engine.js';
import { ways } from './spells.js';
import { keyed } from './keywords.js';
import { tokenOf } from './tokens.js';
import { rung, levelOf } from './levels.js';

/** Who some words are about: { self, host, on, sub, mine, foe, other, many }, or null. "another goblin you control" is on: permanents, sub: goblin. */
export function subject(t) {
  t = t.trim(); let m; if (/ of the chosen type\b/.test(t)) { const o = subject(t.replace(/ of the chosen type\b/, '')); return o && Object.assign(o, { chosen: true }); }
  if (/^(~|this [a-z]+)$/.test(t)) return { self: true }; if (/^(equipped|enchanted) (creature|permanent|land|artifact)$/.test(t)) return { host: true };
  if ((m = t.match(/^~ or (.+)$/))) { const o = subject(m[1]); return o && Object.assign(o, { self: true }); }
  const many = /^one or more /.test(t); t = t.replace(/^(one or more|an?|another|each|all) /, z => (/another/.test(z) ? 'other ' : '')); const other = /^other /.test(t); t = t.replace(/^other /, '');
  let on = reading(t), sub = ''; if (!on && (m = t.match(/^((?:nontoken |legendary |nonlegendary )*)([a-z]+?)s?( creatures?| permanents?)?((?: you control| an opponent controls| your opponents control)?(?: with .+)?)$/))) { sub = m[2]; on = reading((m[1].match(/non\w+ /g) || []).join('') + (/creature/.test(m[3] || '') ? 'creature' : 'permanent') + m[4]); if (/\blegendary/.test(m[1])) sub = sub === 'creature' || sub === 'permanent' ? 'legendary' : sub; }
  return on ? { on, sub, mine: !!on.mine, foe: !!on.foe, other, many } : null;
}
const NOT_KIND = /^(aura|equipment|vehicle|legendary|snow|basic|treasure|food|clue|blood|map|gold|saga|shrine|room|class|case|curse|spacecraft|background|forest|island|plains|swamp|mountain|town|gate|desert|cave|token|modified|colorless|multicolored)$/;
/** Is c what e describes, seen from the card me? */
export function suits(e, me, c, s, defs) {
  if (e.self && c.i === me.i) return true; if (e.host) return me.att === c.i; if (!e.on || (c.i === me.i && (e.other || e.self)) || (e.mine && c.c !== me.c) || (e.foe && c.c === me.c)) return false;
  const f = facts(s, c, defs[c.d] || {}), w = f.type.toLowerCase(); return fits(e.on, f) && (!e.chosen || (!!me.kind && ofKind(f, me.kind))) && (!e.sub || (e.sub === 'historic' ? /legendary|artifact|saga/.test(w) : e.sub === 'colorless' ? !/[WUBRG]/.test(f.cost) : w.includes(e.sub) || (f.every && !NOT_KIND.test(e.sub)) || (/ves$/.test(e.sub + 's') && w.includes(e.sub.replace(/ve$/, 'f')))));
}
const WORD = LENDS, HUE = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
/** Who gets keywords from a card: a list of subjects, with what else has to be true of them. */
function whose(t) {
  let m; if ((m = t.match(/^~ and (.+)$/))) return [{ self: true }].concat(whose(m[1]) || []); if ((m = t.match(/^(other )?([a-z]+) and ([a-z]+) you control$/))) return [m[2], m[3]].flatMap(w => whose((m[1] || '') + w + ' you control') || []);
  const more = {}; t = t.replace(/ with (?:an? |one or more )?(?:(\S+) )?counters? on (?:it|them)$/, (_, w) => { more.ctr = w || true; return ''; }).replace(/ with toxic$/, () => { more.tox = true; return ''; }).replace(/^(other |each )?(equipped|enchanted|attacking|commander|modified) (?=.* you control$)/, (_, o, w) => { more.now = w; return o || ''; });
  const o = subject(t); return o && [Object.assign(o, more)];
}
/** "creatures you control get +1/+1 and have lifelink": which keywords a line gives, and to whom. */
function lends(l, need) {
  const more = {}; l = l.replace(/\([^)]*\)/g, '').trim().replace(/^during your turn, | during your turn(?=\.?$)/, () => { more.turn = true; return ''; }).replace(/^as long as an opponent has three or more poison counters, /, () => { more.ill = true; return ''; });
  const m = l.match(/^((?:~ and )?(?:(?:equipped|enchanted) (?:creature|permanent)|[^.:",]+? you control(?: of the chosen type)?(?: with [^.:",]+?)?|all [a-z' -]+?|(?:other )?[a-z' -]*?[a-z]s(?: of the chosen type)?(?: with [^.:",]+?)?)|~) (gets?|has|have|is|are|can't) (.+)$/); if (!m) return [];
  const rest = m[3].replace(/"[^"]*"/g, '').replace(/\.(?: .*)?$/, ''); if (/\b(as long as|if|unless|until|this turn)\b/.test(rest.replace(/ if it's (white|blue|black|red|green)\b/g, ''))) return [];
  const words = ((m[2] === "can't" ? "can't " : '') + rest).replace(/(protection from [a-z ]+?),? and from /g, '$1, protection from ').split(/,? and |, /).map(w => w.trim().replace(/^it (?=can't )/, '').replace(/^(?:has|have) /, '')).flatMap(w => (/^can't |^can block/.test(w) ? limits(w).filter(x => m[1] !== '~' || need) : [w])).map(w => w.match(/^(.+?)(?: if it's (white|blue|black|red|green))?$/)).filter(w => w && WORD.test(w[1])).map(w => [w[1], HUE[w[2]] || '']);
  return words.length ? (whose(m[1]) || []).map(on => Object.assign({ k: 'lend', on, words }, more)) : [];
}
/** What a line says about gaining life: who can't, who gains more, and who loses it instead. */
function living(l) {
  return l.replace(/\([^)]*\)/g, '').split(/(?<=\.)\s+/).flatMap(x => {
    let m; if (/this turn/.test(x)) return []; if ((m = x.match(/^(players|your opponents|each opponent|you|enchanted player) can't (?:[^.]*? (?:or|and) )?gain life\b/))) return [{ k: 'dry', who: { p: 'all', e: m[1] === 'enchanted player' ? 'host' : 'foe' }[m[1][0]] || (m[1] === 'you' ? 'me' : 'foe') }];
    if ((m = x.match(/^if you would gain life, you gain (?:(twice)|(three times)) that much(?: life)? instead/)) || (m = x.match(/^if you would gain life, you gain that much(?: life)? plus ()()(\d+)(?: life)? instead/))) return [Object.assign({ k: 'more', who: 'me' }, m[3] ? { plus: +m[3] } : { x: m[1] ? 2 : 3 })];
    if ((m = x.match(/^if (an opponent|a player|enchanted player) would gain life, (?:that player|they) loses? that much life instead/))) return [{ k: 'sour', who: { 'an opponent': 'foe', 'a player': 'all' }[m[1]] || 'host' }]; return [];
  });
}
const memo = new WeakMap();
/** What a card's face changes: [{ k: 'again' | 'never' | 'mute' | 'give' | 'lend' | 'tokens' | 'counters' | 'dry' | 'more' | 'sour', lv, ... }]. lv: the level a Class has to be at. */
export function rules(def, side) {
  let kept = memo.get(def); if (!kept) memo.set(def, kept = []); side = side || 0; if (kept[side]) return kept[side]; const out = [], own_ = String((faceOf(def, { face: side }) || {}).name || '').toLowerCase(); let lv = 1, need = 0; // an Aura can be named Lifelink
  ways(def, side)[0].text.split('\n').forEach(raw => {
    const up = rung(raw); if (up) { lv = up.n; return; } const full = raw.trim().match(/^(\d+)\+/); if (full) need = +full[1]; let l = raw.trim().replace(/^\u2022 /, '').replace(/^[^\u2014:.{"]{3,40} \u2014 (?=\S)/, ''), m, worn = false; if (/^(when|whenever|at) /.test(l) || /^[^"]*:/.test(l) || /until end of turn/.test(l)) return; l = l.replace(/^as long as ~ is equipped, /, () => { worn = true; return ''; });
    const add = o => out.push(Object.assign(o, worn ? { worn } : {}, lv > 1 ? { lv } : {}, need ? { need } : {})); if (!/^\s*\u2022/.test(raw)) lends(WORD.test(own_) ? l.replace(/\b(has|have) ~/, '$1 ' + own_) : l, need).concat(living(l)).forEach(add);
    if ((m = l.match(/^if (.+?) causes? a triggered ability of a permanent you control to trigger, (?:that ability|it) triggers an additional time/))) {
      const c = m[1]; let z; if ((z = c.match(/^you casting (?:or copying )?(?:an? )?(.*?) ?spells?$/))) { const on = z[1] ? reading(z[1] + ' spell') : { any: [], not: [], all: true }; if (on) add({ k: 'again', by: { w: ['cast'], on, sub: '', cast: true } }); return; }
      if ((z = c.match(/^(.+?) (entering or leaving|entering|leaving|attacking|dying)(?: the battlefield)?( under your control)?$/))) { const o = subject(z[1]); if (o) { if (z[3]) o.mine = true; add({ k: 'again', by: Object.assign(o, { w: { a: ['attack', 'swing'], d: ['die'], l: ['leave', 'die'], e: / or /.test(z[2]) ? ['enter', 'leave', 'die'] : ['enter'] }[z[2][0]] }) }); } } return;
    }
    if ((m = l.match(/^if a triggered ability of (.+?) triggers, (?:that ability|it) triggers an additional time/))) { m[1].split(/ or (?=an? |another )/).forEach(w => { const o = /^~/.test(w) || /you control|equipped|enchanted/.test(w) ? subject(w) : / you control$/.test(m[1]) && subject(w + ' you control'); if (o) add({ k: 'again', of: o }); }); return; }
    if ((m = l.match(/^(.+?) (entering or dying|entering|dying)(?: the battlefield)?(?: under [^ ]+ control)? (?:don't|doesn't) cause abilities(?: of (.+?))? to trigger/))) { const o = subject(m[1]); if (o) add({ k: 'never', by: Object.assign(o, { w: { 'entering or dying': ['enter', 'die'], entering: ['enter'], dying: ['die'] }[m[2]] }), foe: /opponents? control/.test(m[3] || '') }); return; }
    if ((m = l.match(/^if (?:one or more tokens would be created under your control|an effect would create one or more tokens under your control|you would create one or more tokens), .*?(?:(twice|three times) that many|those tokens plus (that many|an?) (.+?) tokens?\b)/))) return add(m[1] ? { k: 'tokens', x: m[1] === 'twice' ? 2 : 3 } : { k: 'tokens', plus: m[3], each: m[2] === 'that many' }); if (/^if you would create a clue, food, or treasure token, instead create one of each/.test(l)) return add({ k: 'tokens', trio: true });
    if ((m = l.match(/^if (an effect would put |you would put )?one or more (\S+ )?counters (?:would be put )?on (.+?), .*?(twice that many|that many plus one)/))) { const o = subject(m[3].replace(/ or (?:player|on yourself)$/, '')); if (o) add({ k: 'counters', on: o, name: (m[2] || '').trim(), x: /^twice/.test(m[4]), mine: !!m[1] }); return; }
    if (/\blos(e|es) all (other )?abilities/.test(l) && (m = l.match(/^(enchanted (?:creature|permanent)|(?:all )?[a-z -]+?) (?:loses?|have|has|is|are) /))) { const o = subject(m[1]); if (o) add({ k: 'mute', on: o }); return; }
    if ((m = l.match(/^(equipped creature|enchanted creature|[^.:",]+? you control) (?:gets [^"]*? and )?(?:have|has) (.+)$/))) {
      const o = subject(m[1]); if (!o) return; const words = m[2].replace(/"[^"]*"/g, '').split(/,? and |, /).map(w => w.replace(/, where x is its power/, '').replace(/\.$/, '').trim()), keys = words.filter(w => keyed(w).length), said = (m[2].match(/"[^"]+"/g) || []).map(q => q.slice(1, -1)).filter(q => /^(when|whenever|at) /.test(q)); if (keys.length || said.length) add({ k: 'give', on: o, keys, said });
    }
  });
  return (kept[side] = out);
}
/** Every rule in play: [{ me: the card, r }]. Cards that lost their abilities change nothing. */
export function inPlay(s, defs) {
  const all = []; s.seats.forEach(x => x.battlefield.forEach(i => { const c = s.cards[i], d = defs[c.d]; if (!d || c.down) return; const l = rules(d, d.faces ? c.face : 0); l.forEach(r => { if (r.lv > levelOf(c) || r.need > (c.counters.charge || 0)) return; if (!r.worn || Object.values(s.cards).some(q => q.att === c.i && q.z === 'battlefield')) all.push({ me: c, r }); }); }));
  const mutes = all.filter(x => x.r.k === 'mute'); return mutes.length ? all.filter(x => x.r.k === 'mute' || !mutes.some(z => suits(z.r.on, z.me, x.me, s, defs))) : all;
}
export const muted = (l, c, s, defs) => l.some(x => x.r.k === 'mute' && x.me.i !== c.i && suits(x.r.on, x.me, c, s, defs));
/** The names of the cards that give c a keyword. */
export const lenders = (s, defs, c, w) => { const by = []; lending(s, defs, (i, x, me) => { if (i === c.i && x === w && me.i !== i) by.push(faceOf(defs[me.d], me).name); }); return by; };
/** The keywords every permanent has from other cards, as { id: [words] }, and the ids of those that lost their own. */
export function lending(s, defs, tell) {
  const all = inPlay(s, defs), l = all.filter(x => x.r.k === 'lend'), mute = all.some(x => x.r.k === 'mute'), got = {}, hush = new Set(); if (!l.length && !mute) return { got, hush };
  const worn = (c, w) => (w === 'commander' ? !!c.cmd : w === 'modified' && Object.entries(c.counters).some(([k, n]) => n > 0 && k) ? true : w === 'attacking' ? !!s.combat && s.combat.atk.some(x => x.id === c.i) : Object.values(s.cards).some(q => q.att === c.i && q.z === 'battlefield' && (w === 'equipped' ? /Equipment/ : w === 'modified' ? /Equipment|Aura/ : /Aura/).test(faceOf(defs[q.d], q).type || '')));
  s.seats.forEach(x => x.battlefield.forEach(i => {
    const c = s.cards[i], d = defs[c.d]; if (!d) return; if (mute && muted(all, c, s, defs)) hush.add(i);
    l.forEach(({ me, r }) => { const e = r.on; if ((r.turn && s.turn.seat !== me.c) || (r.ill && !s.seats.some((q, p) => p !== me.c && !q.lost && (q.counters.Poison || 0) > 2)) || !suits(e, me, c, s, defs)) return; if (!e.self || c.i !== me.i) { if ((e.ctr && !(e.ctr === true ? Object.values(c.counters).some(n => n > 0) : c.counters[e.ctr] > 0)) || (e.now && !worn(c, e.now)) || (e.tox && !/\btoxic \d/i.test(faceOf(d, c).text || ''))) return; } r.words.forEach(([w, hue]) => { if (hue && !String(faceOf(d, c).cost || '').includes(hue)) return; if (tell) tell(i, w, me); if (!(got[i] || []).includes(w)) (got[i] = got[i] || []).push(w); }); });
  })); return { got, hush };
}
/** What seat p really gains when it would gain n life: { n, by: the card that changed it }. Less than nothing means it's lost instead. l: the rules in play, when they're already known. */
export function gaining(s, defs, p, n, l) {
  if (!(n > 0)) return { n }; const on = (l || inPlay(s, defs)).filter(({ me, r }) => /^(dry|more|sour)$/.test(r.k) && (r.who === 'all' || (r.who === 'me' ? me.c === p : r.who === 'host' ? me.upon === p : me.c !== p))), by = x => faceOf(defs[x.me.d], x.me).name, no = on.find(x => x.r.k === 'dry');
  if (no) return { n: 0, by: by(no) }; if ((s.turn.dry || []).includes(p)) return { n: 0, by: 'a spell' }; on.forEach(({ r }) => { if (r.plus) n += r.plus; }); on.forEach(({ r }) => { if (r.x) n *= r.x; }); const sour = on.find(x => x.r.k === 'sour'), more = on.find(x => x.r.k === 'more'); return sour ? { n: -n, by: by(sour) } : { n, by: more ? by(more) : '' };
}
/** The names of the cards that make this trigger happen once more each. h: what set it off; c: the card whose ability it is. */
export function again(l, h, c, s, defs) {
  return l.filter(({ me, r }) => r.k === 'again' && me.c === c.c && (r.of ? suits(r.of, me, c, s, defs) : r.by.w.includes(h.w) && (h.w === 'swing' ? h.seat === c.c || !r.by.mine : h.c && (!r.by.cast || h.seat === me.c) && suits(r.by, me, h.c, s, defs)))).map(x => faceOf(defs[x.me.d], x.me).name);
}
/** The card that keeps this from triggering, if there is one. */
export function never(l, h, c, s, defs) { const x = h.c && l.find(({ me, r }) => r.k === 'never' && r.by.w.includes(h.w) && (!r.foe || me.c !== c.c) && suits(r.by, me, h.c, s, defs)); return x ? faceOf(defs[x.me.d], x.me).name : ''; }
/** What really gets made when seat p would make n tokens: [[def, n]]. */
export function minted(s, defs, p, def, n) {
  const l = inPlay(s, defs).filter(x => x.r.k === 'tokens' && x.me.c === p).map(x => x.r); if (!l.length) return [[def, n]]; let out = [[def, n]];
  if (l.some(r => r.trio) && /^(clue|food|treasure)$/i.test((defs[def] || {}).name || '')) out = ['clue', 'food', 'treasure'].map(w => [tokenOf(w, defs), n]);
  l.filter(r => r.plus).forEach(r => { const d = tokenOf(r.plus, defs); if (d) out.push([d, r.each ? out.reduce((k, x) => k + x[1], 0) : 1]); }); l.filter(r => r.x).forEach(r => { out = out.map(([d, k]) => [d, k * r.x]); }); return out;
}
/** How many counters really go on c when seat p would put n there. */
export function counted(s, defs, p, c, name, n) {
  const l = inPlay(s, defs).filter(({ me, r }) => r.k === 'counters' && (!r.name || r.name === name) && (!r.mine || me.c === p) && (r.on.mine ? true : r.mine) && suits(r.on, me, c, s, defs)).map(x => x.r); l.filter(r => !r.x).forEach(() => { n++; }); l.filter(r => r.x).forEach(() => { n *= 2; }); return n;
}
