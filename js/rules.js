// Cards that change what other cards do: trigger again, don't trigger, lose their abilities, get new ones, or make more tokens and counters.
import { reading, fits, ofKind } from './read.js';
import { facts, faceOf } from './engine.js';
import { ways } from './spells.js';
import { keyed } from './keywords.js';
import { tokenOf } from './tokens.js';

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
const memo = new WeakMap();
/** What a card's face changes: [{ k: 'again' | 'never' | 'mute' | 'give' | 'tokens' | 'counters', ... }]. */
export function rules(def, side) {
  let kept = memo.get(def); if (!kept) memo.set(def, kept = []); side = side || 0; if (kept[side]) return kept[side]; const out = [];
  ways(def, side)[0].text.split('\n').forEach(raw => {
    let l = raw.trim().replace(/^\u2022 /, '').replace(/^[^\u2014:.{"]{3,40} \u2014 (?=\S)/, ''), m, worn = false; if (/^(when|whenever|at) /.test(l) || /^[^"]*:/.test(l) || /until end of turn/.test(l)) return; l = l.replace(/^as long as ~ is equipped, /, () => { worn = true; return ''; });
    const add = o => out.push(worn ? Object.assign(o, { worn }) : o);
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
  const all = []; s.seats.forEach(x => x.battlefield.forEach(i => { const c = s.cards[i], d = defs[c.d]; if (!d || c.down) return; const l = rules(d, d.faces ? c.face : 0); l.forEach(r => { if (!r.worn || Object.values(s.cards).some(q => q.att === c.i && q.z === 'battlefield')) all.push({ me: c, r }); }); }));
  const mutes = all.filter(x => x.r.k === 'mute'); return mutes.length ? all.filter(x => x.r.k === 'mute' || !mutes.some(z => suits(z.r.on, z.me, x.me, s, defs))) : all;
}
export const muted = (l, c, s, defs) => l.some(x => x.r.k === 'mute' && x.me.i !== c.i && suits(x.r.on, x.me, c, s, defs));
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
