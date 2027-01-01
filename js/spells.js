// Reads a card the way the player casting it needs: what it targets, its modes, X, and which effects are certain.
// Stricter than read.js: an effect only happens by itself when its whole wording is understood. The rest is handed back in words.
import { reading, fits, sought, lapse, LENDS } from './read.js';
import { limits } from './evade.js';
import { facts, has, common } from './engine.js';
import { halves } from './answers.js';
import { keyed } from './keywords.js';
import { rung } from './levels.js';
import { digOf } from './dig.js';
import { isRoom } from './rooms.js';

const NUMS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], LATER = 990001; // LATER stands for a number that is counted when the spell resolves
const digits = t => t.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g, w => NUMS.indexOf(w)).replace(/\u2212/g, '-');
const Q = '(a|an|\\d+)', n = w => (/^\d/.test(w) ? +w : 1);
const SILENT = /^(flashback|aftermath|cycling|kicker|multikicker|squad|offspring|encore|echo|unearth|eternalize|embalm|overload|as an additional cost|buyback|escape|foretell|convoke|delve|storm|split second|cascade|affinity|improvise|escalate|entwine|spree|tiered|rebound|retrace|jump-start|miracle|madness|suspend|casualty|fuse|bargain|devoid|enchant |~ can't be countered|~ costs|it can't be regenerated|they can't be regenerated|activate |it has "|(?:if .*, )?you may .* rather than pay ~'s mana cost|if you control a commander, you may cast|choose )/;

/* ---------- ways to cast it, modes and X ---------- */
/** The ways a spell can be cast: { label, type, cost, text }. More than one for split cards and overload. */
export function ways(d, k) {
  const h = halves(d), spell = x => /Instant|Sorcery/.test(x.type), names = String(d.name || '').split(' // ');
  if (!d.faces && h.length > 1 && h.every(spell)) return h.map((x, j) => Object.assign({ label: names[j] || 'Half ' + (j + 1), half: j }, x));
  if (!d.faces && h.length > 1 && !spell(h[0]) && h.slice(1).every(spell)) return h.map((x, j) => Object.assign({ label: (/Land/.test(x.type) ? 'Play ' : 'Cast ') + names[j] }, j ? Object.assign({ half: j }, /Adventure|Omen/.test(x.type) ? {} : { copy: true }) : {}, x)); // an adventure or an omen. copy: a creature that has to be prepared first, and then casts a copy from the battlefield
  if (isRoom(d) && h.length > 1) return h.map((x, j) => Object.assign({ label: 'Cast ' + names[j], half: j }, x));
  const one = Object.assign({ label: 'Cast it normally' }, h[d.faces ? k || 0 : 0]), over = spell(one) && one.text.match(/^overload (\{.*\})/m);
  return over ? [one, { label: 'Overload ' + over[1].toUpperCase(), type: one.type, cost: over[1].toUpperCase(), text: one.text.replace(/\btarget\b/g, 'each') }] : [one];
}
/** { rest, modes, min, max, again } or null when there's nothing to choose. again: a mode can be chosen more than once. */
export function modesOf(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean), is = l => /^(\u2022|\+ \{)/.test(l), modes = lines.filter(is).map(l => l.replace(/^(\u2022|\+)\s*/, '').replace(/^(?:[^\u2014.]{1,40}\u2014\s*)+/, '')); if (!modes.length) return null;
  const rest = lines.filter(l => !is(l)), t = digits((rest.find(l => /^choose /.test(l)) || rest.find(l => /choose/.test(l)) || '')), m = t.match(/choose (up to )?(\d)( or more| or both)?/), k = m ? +m[2] : 1, all = modes.length;
  const free = !m || m[3] || /escalate|entwine|spree|instead|any number/.test(text);
  return { rest: rest.filter(l => !/^choose /.test(l)).join('\n'), modes: modes, min: m && m[1] ? 0 : Math.min(k, all), max: /any number/.test(t) ? all : free ? all : k, again: /same mode more than once/.test(text) };
}
/** What can be paid on top: [{ w: 'kicker' | 'squad' | 'offspring', cost, many: any number of times }]. */
export const kicks = text => text.split('\n').flatMap(l => { const m = l.trim().match(/^(multikicker|kicker|squad|offspring)(?: |\u2014)\s*(.+?)\.?$/); return m ? m[2].split(' and/or ').map(c => ({ w: m[1].replace('multi', ''), cost: c.trim(), many: /^(multi|squad)/.test(m[1]) })) : []; });
/** The text of a spell once it's known whether it was kicked. k: { n: times, with: [costs] }. A line it can't rework stays as it is, for the player. */
export function kicked(text, k) {
  const on = !!k && k.n > 0;
  return text.split('\n').map(line => {
    if (!/\bif (?:~|it) was kicked, /.test(line) || /^(when|whenever|at) /.test(line)) return line; const out = [];
    line.split(/(?<=\.)\s+/).forEach(p => {
      const m = p.match(/^if (?:~|it) was kicked, (.+)$/); if (!m) return out.push(p); if (!on) return; if (!/\binstead\b/.test(m[1])) return out.push(m[1]);
      const x = m[1].replace(/ instead\b|\binstead /, ''), was = out[out.length - 1] || ''; let z;
      if ((z = x.match(/^(?:it|~) deals (\w+) damage\.?$/)) && /deals \w+ damage/.test(was)) out[out.length - 1] = was.replace(/deals \w+ damage/, 'deals ' + z[1] + ' damage');
      else if ((z = x.match(/^create (\w+) of those tokens\.?$/)) && /^create an? .*token/.test(was)) out[out.length - 1] = was.replace(/^create an? token that's a copy of/, 'create ' + z[1] + ' tokens that are copies of').replace(/^create an? (.*?)token\b/, 'create ' + z[1] + ' $1tokens');
      else if (was && x.split(' ')[0] === was.split(' ')[0]) out[out.length - 1] = x; else if (/\b(those|that|it|them)\b/.test(x)) out.push(p); else if (was) out[out.length - 1] = x; else out.push(x);
    }); return out.join(' ');
  }).join('\n');
}
/** A spell that asks for a creature type as it's cast, and its text once one is chosen. */
export const asksType = text => /^choose a creature type\b/m.test(text);
export const withType = (text, kind) => text.replace(/^choose a creature type\.\s*/gm, '').replace(/ of (?:the chosen|that) type\b/g, ' of type ' + kind);
/** What X asks for: { per: how many times it's in the cost, life: it's paid with life }, or null. */
export function xOf(cost, text) { const per = (String(cost).match(/\{X\}/gi) || []).length, life = /as an additional cost to cast ~, pay x life/.test(text); return per || life ? { per: per, life: life } : null; }

/* ---------- targets ---------- */
const perm = on => ({ kinds: ['perm'], on: on, mine: !!on.mine, foe: !!on.foe });
/** What the words after "target" allow: [slot, how many characters it took], or null. */
function phrase(t) {
  let m; const typed = w => (w.trim() ? reading(w.trim()) || reading(w.trim() + ' permanent') : { any: [], not: [], all: true });
  if ((m = t.match(/^(player|opponent)s?\b( or planeswalker)?/))) return [{ kinds: m[2] ? ['player', 'perm'] : ['player'], foe: m[1] === 'opponent', on: { any: ['planeswalker'], not: [] } }, m[0].length];
  if ((m = t.match(/^spell or (creature|permanent|nonland permanent)\b/))) return [{ kinds: ['spell', 'perm'], on: { any: [], not: [], all: true }, on2: reading(m[1]) || undefined }, m[0].length];
  if ((m = t.match(/^creature or player\b/))) return [{ kinds: ['player', 'perm'], on: { any: ['creature'], not: [] } }, m[0].length];
  if ((m = t.match(/^([a-z\-, ]*?)cards?( with mana value \d+(?: or (?:less|greater))?)? (?:from|in) (your|an opponent's|a|any|a single)(?: \w+)?? graveyards?/))) { const on = typed(m[1] + (m[2] ? (m[1].trim() ? '' : 'permanent') + m[2] : '')); if (on) return [{ kinds: ['card'], on: on, mine: m[3] === 'your', foe: /opponent/.test(m[3]) }, m[0].length]; }
  if ((m = t.match(/^([a-z\-, ]*?)spells?\b(?! or permanent)( you don't control| an opponent controls)?( with mana value \d+(?: or (?:less|greater))?)?/))) { const on = typed(m[1] + (m[3] ? (m[1].trim() ? '' : 'spell') + m[3] : '')); if (on) return [{ kinds: ['spell'], on: on, foe: !!m[2] }, m[0].length]; }
  const words = t.match(/^[^.;:"]*/)[0].split(' ');
  for (let k = Math.min(14, words.length); k; k--) { const w = words.slice(0, k).join(' ').replace(/,$/, ''); if (/\b(and|or|with)$/.test(w)) continue; const on = reading(w); if (on) return [perm(on), w.length]; }
  if ((m = t.match(/^(another |other )?([a-z-]+)(?: creatures?)? (you control|an opponent controls|you don't control)\b/)) && !/^(attacking|blocking|legendary|equipped|enchanted|modified|commander|untapped|token|colorless|multicolored|basic|snow)$/.test(m[2])) { const on = reading('permanent ' + m[3] + ' of type ' + m[2]); if (on) return [perm(on), m[0].length]; } // a creature type: "target Villain you control"
  return null;
}
const ANY = { any: ['creature', 'planeswalker', 'battle'], not: [] };
const SLOT = /\b(?:(any number of|(?:each of )?up to \d+|each of \d+|\d+|each of) )?(?:(another|other) )?(any (?:other )?target|targets?)\b/g;
/** Swaps every "target ..." in a clause for @0, @1 and so on, adding what they allow to slots. */
function mark(t, slots) {
  t = t.replace(/\b1, 2, or 3 (other )?target/, 'up to 3 target').replace(/\b1 or 2 (other )?target/, 'up to 2 target'); let out = '', at = 0, m; SLOT.lastIndex = 0;
  while ((m = SLOT.exec(t))) {
    const q = m[1] || '', any = /^any/.test(m[3]), rest = t.slice(m.index + m[0].length).replace(/^ /, ''); let got = any || (m[3] === 'targets' && q) ? [{ kinds: ['perm', 'player'], on: ANY }, 0] : null;
    if (!got) { if (/\b(the|new|that|its|becomes a|single) $/.test(t.slice(0, m.index)) || m[3] === 'targets') continue; got = phrase(rest); if (!got && !/^(activated|triggered|of|ability)/.test(rest)) { const w = (rest.match(/^[a-z-]+(?:, [a-z-]+)*,? or [a-z-]+(?= (?:can't|gains?|gets?)\b)/) || rest.match(/^[a-z' -]*?(?:creature|artifact|enchantment|land|planeswalker|permanent)s?\b/) || [rest.split(/[ ,]/)[0]])[0]; got = [{ kinds: ['perm'], on: { any: [], not: [], all: true }, loose: true }, w.length]; } if (!got) continue; }
    const end = m.index + m[0].length + (got[1] ? got[1] + 1 : 0), num = +(q.match(/\d+/) || [1])[0];
    out += t.slice(at, m.index) + (/^each of/.test(q) ? '' : '') + '@' + slots.length; at = end; SLOT.lastIndex = Math.max(end, SLOT.lastIndex);
    slots.push(Object.assign(got[0], { label: t.slice(m.index, end).replace(/^each of /, ''), other: !!m[2] || /other/.test(m[3]), min: /up to|any number/.test(q) ? 0 : num, max: /any number/.test(q) ? 99 : num }));
  }
  return out + t.slice(at);
}
/** 'yes', 'guard' (hexproof or shroud) or 'no'. what: a card's id, or 'p' and a seat number. */
export function legal(s, defs, p, src, slot, what, picked) {
  if (/^p\d/.test(what)) { const k = +what.slice(1); return slot.kinds.includes('player') && s.seats[k] && !s.seats[k].lost && !(slot.foe && k === p) && !(slot.turn && (picked || []).some(i => s.cards[i] && (s.cards[i].c === k || (s.combat && s.combat.atk.some(a => a.id === i && a.to === k))))) ? 'yes' : 'no'; }
  const c = s.cards[what]; if (!c || (what === src && c.z !== 'battlefield') || (slot.other && (what === src || (picked || []).includes(what)))) return 'no'; const kind = { battlefield: 'perm', stack: 'spell', graveyard: 'card' }[c.z], own = c.z !== 'graveyard' ? c.c : common(s, 'graveyard') ? (slot.foe ? -1 : p) : c.o, d = defs[c.d] || {};
  if (!slot.kinds.includes(kind) || (slot.mine && own !== p) || (slot.foe && own === p) || !fits(kind === 'perm' && slot.on2 || slot.on, facts(s, c, d))) return 'no';
  return kind === 'perm' && (has(c, d, 'shroud') || (own !== p && has(c, d, 'hexproof'))) ? 'guard' : 'yes';
}

/* ---------- effects ---------- */
/** "the number of creatures you control" as something the engine can count, or null. it: the target "its power" is about. */
function tally(t, it) {
  let m; t = t.trim();
  if (t === "~'s power") return { own: true }; if (t === 'the number of times its squad cost was paid') return { paid: 'squad' }; if (t === 'the number of opponents you attacked') return { fought: true }; if (t === 'the number of opponents you have') return { rivals: true }; if (t === 'the number of +1/+1 counters on ~') return { ctr: true }; if ((m = t.match(/^the number of ([a-z]+) counters on ~$/))) return { ctr: m[1] };
  if (/^the number of cards in your hand$/.test(t)) return { hand: true }; if (/^(its|that creature's|@\d+'s) power$/.test(t) && it >= 0) return { power: it }; if (/^the greatest power among creatures you control$/.test(t)) return { best: true };
  if ((m = t.match(/^the number of ([a-z\-, ]*?) ?cards in your graveyard$/))) { const on = m[1] ? reading(m[1]) : { any: [], not: [], all: true }; return on && { grave: true, on: on }; }
  if (t === 'the number of attacking creatures') return { war: true }; if (t === 'the number of creatures that died this turn') return { fell: true };
  if (t === 'the number of cards named ~ in all graveyards') return { namesake: true };
  if ((m = t.match(/^the number of (.*?)( on the battlefield)?$/))) { const on = reading(m[1]); return on && (on.mine || on.foe || m[2]) ? { field: true, on: on } : null; } return null;
}
/** Who a sentence is about, and the rest of it. */
function who(t, that) {
  let m; if ((m = t.match(/^@(\d+)'s controller (.*)$/))) return [{ ctl: +m[1] }, m[2]]; if ((m = t.match(/^@(\d+) (draws?|gains? \d|loses? \d|mills?|discards?|sacrifices?|creates?|becomes? the monarch|takes? the initiative|gets? (?:an?|\d+) (?:poison|rad|experience|energy) counters?)\b/))) return [{ slot: +m[1] }, t.slice(t.indexOf(' ') + 1)];
  if ((m = t.match(/^that player (.*)$/)) && that != null) return [{ seat: that }, m[1]]; if ((m = t.replace(/^each other player /, 'each opponent ').match(/^(each opponent|each player|you) (.*)$/))) return [m[1] === 'you' ? {} : m[1] === 'each player' ? { all: true } : { foes: true }, m[2]]; return [{}, t];
}
const LEND = LENDS;
/** "search your library for a card, put it into your hand, then shuffle": the player picks the cards when it happens. */
function hunt(t) {
  const IT = '(?:it|them|that card|those cards|the card)', m = t.slice(24).replace(new RegExp(',? (?:and )?reveal ' + IT + '\\b'), '').match(/^(.+?)(?:,| and) ((?:put|exile|then shuffle and put) .+)$/); if (!m) return null; const show = /\breveal\b/.test(t); let z;
  const end = m[2].replace(/,? then shuffle$/, ''), is = r => (z = end.match(new RegExp('^' + r + '$'))), to = is('put ' + IT + ' into your (hand|graveyard)') ? { to: z[1] } : is('put ' + IT + ' onto the battlefield( tapped)?(?: under your control)?') ? { to: 'battlefield', tapped: !!z[1] } : is('then shuffle and put ' + IT + ' on top(?: of your library)?') ? { to: 'top' } : is('exile ' + IT) ? { to: 'exile' } : is('put 1 onto the battlefield( tapped)? and the other into your hand') ? { to: 'split', tapped: !!z[1] } : null;
  if (!to) return null; const w = sought(m[1]), q = m[1].match(/^(?:up to )?(\d+)/); return Object.assign({ k: 'seek', n: q ? +q[1] : 1, words: m[1], want: w && { any: w.any, name: w.name, stat: w.stat } }, to, show ? { show } : {});
}
/** One clause as a list of effects, or null when any of it isn't understood. */
function does(t, o) {
  let m; const A = '@(\\d+)', is = r => (m = t.match(new RegExp('^' + r + '$'))), DMG = '(?:~ deals |it deals )?(\\d+) damage ', card = k => o.slots[k].kinds[0] === 'card', EOT = '(?: until end of turn)?';
  if (is('counter ' + A + ' to the top')) return [{ k: 'counter', top: true, at: +m[1] }]; if (is('put ' + A + " on (?:the )?(top|bottom) of (?:its|their|your) (?:owners?'?s? )?library")) return [{ k: 'tuck', pos: m[2], at: +m[1] }]; if (is('each player shuffles their hand and graveyard into their library, then draws (\\d+) cards')) return [{ k: 'renew', n: +m[1] }];
  if (is('choose ' + A)) return []; if (is('exile ' + A + ' until ~ leaves the battlefield')) return o.self ? [{ k: 'exile', at: +m[1], hold: true }] : null; if (is('counter ' + A)) return [{ k: 'counter', at: +m[1] }]; if (is('destroy ' + A)) return [{ k: 'kill', at: +m[1] }]; if (is('exile ' + A)) return [{ k: 'exile', at: +m[1], pile: card(+m[1]) }]; if (is('(tap|untap) ' + A)) return [{ k: 'turn', val: m[1] === 'tap', at: +m[2] }];
  if (is('return ' + A + " to (?:its|their) owners?'?s? hands?")) return [{ k: card(+m[1]) ? 'raise' : 'bounce', hand: true, at: +m[1] }]; if (is('return ' + A + ' to your hand') && card(+m[1])) return [{ k: 'raise', hand: true, at: +m[1] }];
  if (is('(?:return|put) ' + A + ' (?:to|onto) the battlefield( tapped)?(?: under your control)?( tapped)?') && card(+m[1])) return [{ k: 'raise', at: +m[1], tapped: !!(m[2] || m[3]) }]; if (is('return ' + A + " to the battlefield( tapped)? under (?:its|their) owners?'?s? control") && !card(+m[1])) return [{ k: 'back', at: +m[1], tapped: !!m[2] }];
  if (is(DMG + 'to ' + A)) return [{ k: 'dmg', n: +m[1], at: +m[2] }]; if (is(DMG + 'divided as you choose among ' + A)) return [{ k: 'dmg', split: +m[1], at: +m[2] }]; if (is(DMG + "to @(\\d+)'s controller")) return [{ k: 'drain', n: +m[1], dmg: true, who: { ctl: +m[2] } }];
  // connive and explore
  if ((m = t.match(/^(?:each (?:of )?)?(~|%|@\d+)(?: that crewed it this turn)? (connive|explore)s?(?: (\d+))?(?: times)?$/)) && !(m[1] === '~' && !o.self) && !(m[1] === '%' && !o.it)) return [Object.assign({ k: m[2], n: m[3] ? +m[3] : 1 }, m[1][0] === '@' ? { at: +m[1].slice(1) } : { tgt: m[1] === '~' ? o.self : o.it })];
  if (o.self && is('~ explores x times')) return [{ k: 'explore', n: 0, tgt: o.self, count: { f: 'n', ex: true } }];
  if ((m = t.match(/^each ((?:[a-z-]+ )?)creatures? you control (connive|explore)s?$/))) { const on = reading(m[1] + 'creature you control') || reading('creature you control of type ' + m[1].trim()); return on && [{ k: m[2], n: 1, on }]; }
  // the card itself, for triggers
  const that = z => (z === '~' ? o.self : o.it), S = '(~|%)', FATE = '(?: that(?:\'s|\'re| is| are) tapped and attacking(?: that player)?)?';
  if (o.self && !(/%/.test(t) && !o.it)) {
    if (is('put ' + Q + ' ([a-z]+|[+-]1/[+-]1) counters? on ' + S)) return [{ k: 'count', name: m[2], n: n(m[1]), tgt: that(m[3]) }]; if (o.eot && is(S + ' gets? ([+-]\\d+)/([+-]\\d+)' + EOT)) return [{ k: 'pump', tgt: that(m[1]), p: +m[2], q: +m[3] }]; if (is('(tap|untap) ' + S)) return [{ k: 'turn', val: m[1] === 'tap', tgt: that(m[2]) }]; if (is('(exile|destroy) %')) return [{ k: m[1] === 'exile' ? 'exile' : 'kill', tgt: o.it, pile: true }];
    if (is('myriad')) return [{ k: 'myriad' }]; if (is('vanish')) return [{ k: 'vanish' }]; if (is('sacrifice ~')) return [{ k: 'give', tgt: o.self }]; if (is('exile ~, then return it to the battlefield( transformed)?(?: under (?:your|its owner\'s) control)?')) return [Object.assign({ k: 'turnover' }, m[1] ? {} : { front: true })]; if (is("put ~ on the bottom of (?:its owner's|your) library")) return [{ k: 'sink' }]; if (is('return ~ to the battlefield with a ([+-]1/[+-]1) counter on it')) return [{ k: 'raise', tgt: o.self, plus: m[1] }]; if (o.eot && is('each other attacking creature gets \\+(\\d+)/\\+(\\d+)' + EOT)) return [{ k: 'rally', p: +m[1], q: +m[2], atk: true }];
    if (is('create (?:a|1) (.+?) token, then attach ~ to it')) { const def = o.token && o.token(m[1]); return def ? [{ k: 'token', n: 1, def, wear: true }] : null; }
    if (is("return ~ to (?:its owner's|your) hand")) return [{ k: 'raise', hand: true, tgt: o.self }]; if (is("return ~ to the battlefield( tapped)?(?: under (?:its owner's|your) control)?")) return [{ k: 'raise', tgt: o.self, tapped: !!m[1] }];
  }
  // copies
  if ((o.self || !/[~%]/.test(t)) && is('creates? ' + Q + ' (tapped )?(?:and attacking )?tokens? that(?:\'s|\'re| is| are) (?:a )?cop(?:y|ies) of (~|%|@\\d+)(?:, except (?:it isn\'t|they aren\'t|the token isn\'t|the tokens aren\'t|it\'s not|the token is not) legendary)?(?:, except (?:it\'s|they\'re) (\\d+)/(\\d+))?' + FATE) && !(m[3][0] === '%' && !o.it)) return [Object.assign({ k: 'clone', n: n(m[1]), tapped: !!m[2] || /attacking/.test(t), atk: /attacking/.test(t) }, m[4] ? { size: [+m[4], +m[5]] } : {}, m[3][0] === '@' ? { at: +m[3].slice(1) } : { tgt: that(m[3]) })];
  const lent = z => { const l = z.split(/, and |, | and /); return l.every(w => LEND.test(w) || keyed(w).length) && l; }; let kw; if (o.eot && is(A + ' gains? (.+?)' + EOT) && (kw = lent(m[2]))) return [{ k: 'lend', at: +m[1], words: kw }]; if (o.self && o.eot && is('~ gains? (.+?)' + EOT) && (kw = lent(m[1]))) return [{ k: 'lend', tgt: o.self, words: kw }]; const mine = z => (z === '' ? {} : reading(z + 'creatures you control') ? { on: reading(z + 'creatures you control') } : null); let own;
  if (o.eot && is('((?:[a-z-]+ )*?)creatures you control gain (.+?)' + EOT) && (own = mine(m[1])) && (kw = lent(m[2]))) return [Object.assign({ k: 'lend', all: true, words: kw }, own)]; const shy = t.match(/^(.+?) (can't (?:be blocked|block)\b.*)$/), turns = shy && shy[2].replace(/ (?:this turn|until end of turn)(?=$| except | by )/, ''), no = turns && turns !== shy[2] && !/\b(?:that|chosen)\b/.test(turns) ? limits(turns) : []; // "can't be blocked this turn except by creatures with haste"
  if (no.length) {
    const to = shy[1].split(/,? and /).map(z => (z[0] === '@' && /^@\d+$/.test(z) ? { at: +z.slice(1) } : o.self && (z === '~' || (z === 'it' && !o.slots.length) || (z === '%' && o.it)) ? { tgt: that(z === 'it' ? '~' : z) } : null)); if (to.every(Boolean)) return to.map(w => Object.assign({ k: 'lend', words: no }, w));
    if (shy[1] === 'creatures') return [{ k: 'lend', all: true, every: true, words: no }]; if ((m = shy[1].match(/^((?:[a-z-]+ )*?)creatures you control$/)) && (own = mine(m[1]))) return [Object.assign({ k: 'lend', all: true, words: no }, own)];
  } if (is('investigates?')) { const def = o.token && o.token('clue'); return def ? [{ k: 'token', n: 1, def, who: {} }] : null; }
  if (is(A + ' phases? out( until ~ leaves the battlefield)?') && (!m[2] || o.self)) return [Object.assign({ k: 'fade', at: +m[1] }, m[2] ? { hold: true } : {})]; if (is(A + ' now attacks @(\\d+)')) { if (o.slots && o.slots[+m[2]]) o.slots[+m[2]].turn = true; return [{ k: 'swerve', at: +m[1], pl: +m[2] }]; } if (o.self && is('~ phases out')) return [{ k: 'fade', tgt: o.self }]; if (is('(?:all |each )?((?:other )?[a-z ,-]*?(?:permanent|creature|artifact|land|enchantment)s?(?: you control)?) phases? out( until ~ leaves the battlefield)?') && (!m[2] || o.self) && reading(m[1])) return [Object.assign({ k: 'fadeAll', on: reading(m[1]) }, m[2] ? { hold: true } : {})];
  if (is('goad ' + A)) return [{ k: 'goad', at: +m[1] }]; if (is('goad (?:all|each) (.+)')) { const on = reading(m[1]); return on && !on.mine ? [{ k: 'goad', on: on }] : null; }
  if (o.eot && is(A + ' gets? ([+-]\\d+)/([+-]\\d+)' + EOT)) return [{ k: 'pump', at: +m[1], p: +m[2], q: +m[3] }];
  if (is('put ' + Q + ' ([a-z]+|[+-]1/[+-]1) counters? on ' + A)) return [{ k: 'count', name: m[2], n: n(m[1]), at: +m[3] }]; if (is('gain control of ' + A) && !o.eot && o.slots[+m[1]].kinds[0] === 'perm') return [{ k: 'steal', at: +m[1] }]; if (!o.ability && is('exile ~')) return [{ k: 'self' }];
  // the whole board
  const board = w => { const on = reading(w); return on && !on.mine ? on : null; }; let on;
  if (is('(destroy|exile) (?:all|each) (.+)') && (on = board(m[2]))) return [{ k: 'wipe', by: m[1] === 'exile' ? 'exile' : 'kill', on: on }]; if (is("return (?:all|each) (.+?) to (?:its|their) owners?'?s? hands?") && (on = board(m[1]))) return [{ k: 'wipe', by: 'bounce', on: on }];
  if (is(DMG + 'to each (.+?) and each (player|opponent)') && (on = board(m[2]))) return [{ k: 'wipe', by: 'dmg', n: +m[1], on: on }, { k: 'drain', n: +m[1], dmg: true, who: m[3] === 'player' ? { all: true } : { foes: true } }];
  if (is(DMG + 'to (each opponent|each player|you)')) return [{ k: 'drain', n: +m[1], dmg: true, who: m[2] === 'you' ? {} : m[2] === 'each player' ? { all: true } : { foes: true } }]; if (is(DMG + 'to each (.+)') && (on = board(m[2]))) return [{ k: 'wipe', by: 'dmg', n: +m[1], on: on }];
  if (o.eot && is('(?:all |each )?(.+?) gets? -(\\d+)/-(\\d+)' + EOT) && m[2] === m[3] && !/@/.test(m[1]) && (on = board(m[1]))) return [{ k: 'wipe', by: 'shrink', n: +m[3], on: on }]; if (o.eot && is('((?:[a-z-]+ )*?)creatures you control get \\+(\\d+)/\\+(\\d+)' + EOT) && (own = mine(m[1]))) return [Object.assign({ k: 'rally', p: +m[2], q: +m[3] }, own)]; if (is('(tap|untap) (?:all|each) (.+)') && (on = reading(m[2]))) return [{ k: 'turnAll', val: m[1] === 'tap', on }]; if (is('put ' + Q + ' \\+1/\\+1 counters? on each (other )?creature you control')) return [Object.assign({ k: 'grow', who: 'all', n: n(m[1]) }, m[2] ? { other: true } : {})]; if (is('put ' + Q + ' \\+1/\\+1 counters? on each ([a-z-]+?)( creature)? you control') && (on = reading(m[2] + ' creature') || reading('creature of type ' + m[2]))) return [{ k: 'grow', who: 'all', n: n(m[1]), on }];
  if (is('return all ([a-z]+) cards( of type [a-z\'-]+)? from your graveyard to the battlefield( tapped)?') && (on = reading(m[1] + (m[2] || '')))) return [{ k: 'raiseAll', on: on, tapped: !!m[3] }]; if (is('shuffle your graveyard into your library')) return [{ k: 'reshuffle' }];
  if (is('add ((?:\\{[wubrgc]\\}[, and]*)+)')) return [{ k: 'mana', list: m[1].replace(/[^wubrgc]|and/g, '').toUpperCase() }]; if (is('search your library for .+')) { const f = hunt(t); return f && [f]; } if (is("exile (?:all opponents'|each opponent's) graveyards?")) return [{ k: 'purge' }];
  // what players do
  if (is("(players|your opponents) can't gain life this turn")) return [{ k: 'dry', all: m[1] === 'players' }];
  const [w, v] = who(t, o.that), me = !Object.keys(w).length; t = v;
  if (t === 'the ring tempts you') return [{ k: 'tempt' }]; if (!w.all && !w.foes && (is('becomes? the monarch') || is('takes? the initiative'))) return [{ k: 'title', what: /monarch/.test(t) ? 'crown' : 'lead', who: w }];
  if (is('gets? ((?:\\{e\\})+)')) return [{ k: 'mark', name: 'Energy', n: m[1].length / 3, who: w }]; if (is('gets? ' + Q + ' (poison|rad|experience|energy) counters?')) return [{ k: 'mark', name: m[2][0].toUpperCase() + m[2].slice(1), n: n(m[1]), who: w }];
  if (is('discards? (?:your|their) hands?')) return [{ k: 'dump', who: w }];
  if (is('draws? ' + Q + ' (?:additional )?cards?')) return [{ k: 'draw', n: n(m[1]), who: w }]; if (is('gains? (\\d+) life')) return [{ k: 'gain', n: +m[1], who: w }]; if (is('loses? (\\d+) life')) return [{ k: 'drain', n: +m[1], who: w }]; if (is('mills? ' + Q + ' cards?')) return [{ k: 'mill', n: n(m[1]), who: w }];
  if ((me || w.all) && is('discards? ' + Q + ' cards?')) return [{ k: 'ask', what: 'toss', n: n(m[1]), who: w }]; if (!me && !w.all && is('discards? ' + Q + ' cards?')) return [{ k: 'discard', n: n(m[1]), who: w }]; if (is('sacrifices? ' + Q + ' ([a-z ,-]+?)(?: of (?:their|your) choice)?') && !/\bother\b|\b(unless|and|then|with|instead)\b/.test(m[2])) { const what = m[2].replace(/ (?:they|you) control$/, '').replace(/s\b(?! )|s(?= or )/g, '').replace(/\bnon-/g, 'non'); if (reading(what)) return [Object.assign({ k: 'edict', n: n(m[1]), who: w }, what === 'creature' ? {} : { what })]; }
  if (!w.all && !w.foes && !/\bcop(y|ies)\b/.test(t) && is('creates? ' + Q + ' (tapped )?((?:and )?attacking )?([^@]+?) tokens?( with [^@]*?)?' + FATE) && !/ tokens? /.test(m[4] + ' ')) { const def = o.token && o.token(m[4] + (m[5] || '')), atk = /attacking/.test(t); return def ? [Object.assign({ k: 'token', n: n(m[1]), tapped: !!m[2] || atk, def: def, who: w }, atk ? { atk: true } : {})] : null; }
  if (is('create ([a-z\' ,-]+), a legendary (.+?) token( with [^@]*)?')) { const def = o.token && o.token('legendary ' + m[2] + (m[3] || ''), m[1]); return def ? [{ k: 'token', n: 1, def, who: {} }] : null; }
  return null;
}
/** "Target creature attacks that player each combat if able", for as long as it says. that: who "that player" is, when it's known. */
function marches(c, that) {
  if (/^until your next turn, @\d+ attacks? each combat if able and attacks? a player other than you if able$/.test(c)) return { k: 'goad', at: +c.match(/@(\d+)/)[1] };
  const m = c.match(/^(?:until (the end of )?your next turn, )?@(\d+) attacks? (?:(that player|@(\d+)) )?(each combat|this turn|this combat) if able$/), each = m && m[5] === 'each combat'; if (!m || each !== /^until/.test(c) || (/^that/.test(m[3] || '') && that == null)) return null;
  return Object.assign({ k: 'must', at: +m[2], until: each ? (m[1] ? 'end' : 'next') : 'turn' }, m[4] != null ? { pl: +m[4] } : m[3] ? { to: that } : {});
}
const VERB = /^(draws?|gains? |loses? \d|mills?|discards?|sacrifices?|creates?|gets? [+-])/;
/**
 * Reads what a spell or ability does. x: the value of X, when one was chosen. o: { ability, self: the card's id, it: the card "%" stands for, that: the seat "that player" means, token(words): a token's id or '' }
 * Gives { slots: what to target, fx: effects that are certain, left: [what the player does by hand] }.
 */
export function parse(text, x, o) {
  let t = lapse(text.replace(/"[^"]*"/g, '"\u2026"')).replace(/\breselect which player or permanent (target attacking creature) is attacking/g, '$1 now attacks target player'); if (x != null) t = t.replace(/\bx\b/g, x);
  const slots = [], fx = [], left = [], say = q => q.replace(/@(\d+)/g, (z, k) => slots[k].label), cut = /\binstead\b/.test(t.split('\n').filter(l => !/^choose |^if you control a commander/.test(l)).join('\n')); let last = -1;
  t.split('\n').map(l => l.trim().replace(/^[a-z' ]{4,30} \u2014 (?=[a-z~])/, '')).filter(l => l && !SILENT.test(l) && !/^\u2022/.test(l) || /^choose .*target/.test(l)).forEach(line => { const g = cut ? null : digOf(line, w => { const m = mark(w, slots); last = slots.length - 1; return +m.slice(1); }, o); if (g) line = g.rest; line.split(/\.\s+|\.$|;\s/).forEach(raw => {
    let c = digits(raw.trim().replace(/^(then|and),? /, '')); if (!c || (SILENT.test(c) && !/^choose .*target/.test(c)) || /^(then )?shuffle$/.test(c)) return; const whole = raw.trim().replace(/^then,? /, ''), before = slots.length; c = mark(c, slots); const it = slots.length > before ? before : last;
    const named = z => (it < 0 ? z : z.replace(/^(tap|untap|exile|destroy|return|goad) (it|them|that (?:creature|permanent|card|artifact)|those (?:creatures|permanents|cards))\b/, '$1 @' + it).replace(/^(put .+ counters? on) (?:it|them|that creature|those creatures)$/, '$1 @' + it).replace(/^(it|he|she|they|that (?:creature|player)|those creatures) (?=gets? |draws? |loses? |gains? \d|discards? |mills? |connives?\b|explores?\b|phases? out|can't (?:be blocked|block)\b)/, '@' + it + ' ').replace(/\b(its|their|that (?:creature|spell|permanent|player|artifact|land)'s) controllers?\b/, '@' + it + "'s controller")); c = named(c).replace(/^(.+? explores), then (?:it|they|that creature|@\d+) explores again$/, '$1 2 times').replace(/^(put (?:a|an|\d+) \S+ counters? on .+?) and ((?:a|an|\d+) \S+ counters? on )/, '$1 and put $2');
    if (slots.length > before) last = slots.length - 1; if (cut) return left.push(whole);
    const end = c.match(/^(sacrifice|exile) (?:it|them|that token|those tokens|the tokens?|the copies) at (the beginning of the next end step|end of combat)$/), made = end && fx.length && !left.length ? fx.filter(f => /^(token|clone)$/.test(f.k)).pop() : null; if (made) { made.fate = { do: end[1] === 'exile' ? 'exile' : 'sac', at: /combat/.test(end[2]) ? 'combat' : 'end' }; return; }
    if (/^(it|they|that token|those tokens|the tokens?) gains? haste(?: until end of turn)?$/.test(c) && fx.length && /^(token|clone)$/.test(fx[fx.length - 1].k)) { fx[fx.length - 1].haste = true; return; }
    c = c.replace(/^until end of turn, (?!you may)(.+?)(, where .+)?$/, '$1 until end of turn$2').replace(/ and can't be blocked this turn$/, ' and gains unblockable until end of turn'); const team = !/^@/.test(c) && fx.length && fx[fx.length - 1]; if (team && team.k === 'grow' && team.who === 'all') c = c.replace(/^(those creatures|they) (?=gain)/, (team.other ? 'other ' : '') + 'creatures you control ');
    const both = c.match(/^you and (@\d+|each opponent) each (.+)$/); if (both) c = 'you ' + both[2] + ' and ' + both[1] + ' ' + both[2].replace(/^(\w+)/, '$1s');
    const go = marches(c, o && o.that); if (go) return fx.push(go);
    if (/^(if|otherwise|when|whenever|unless|at|until|for each|you may|as long as|the next time)\b/.test(c)) return left.push(whole);
    // life for what an earlier part of the same card did
    const way = c.match(/^(?:you )?gains? (?:x )?life(?:, where x is| equal to) the (?:total )?(?:amount of )?(damage dealt|life lost) this way$/); if (way) { if (!fx.some(f => /^(drain|dmg|wipe)$/.test(f.k))) return left.push(whole); return fx.push({ k: 'gain', n: 0, way: way[1] === 'life lost' ? 'lost' : 'dmg', who: {} }); }
    // numbers worked out from the board
    let count = null; c = c.replace(/\b(draws?) (?:a|1) cards? for each (.+)$/, '$1 x cards, where x is the number of $2').replace(/\b(gains?|loses?) 1 life for each (.+)$/, '$1 x life, where x is the number of $2').replace(/^(creates?) (?:a|1) ([^,]*?\btoken\b[^,]*?) for each ([^,]+)$/, '$1 x $2, where x is the number of $3').replace(/\b(draws?) cards equal to (.+)$/, '$1 x cards, where x is $2').replace(/\b(gains?|loses?) life equal to (.+)$/, '$1 x life, where x is $2').replace(/\bdeals damage equal to (.+?) to (@\d+|each .+)$/, 'deals x damage to $2, where x is $1');
    const w = x == null || / where x is /.test(c) ? c.match(/^(.*?),? where (?:x|\d+) is (.+)$/) : null; if (w) { count = tally(w[2], it); if (!count) return left.push(whole); c = w[1].replace(/\bx\b/g, LATER); }
    const ctx = { slots: slots, eot: / until end of turn/.test(c), ability: o && o.ability, self: o && o.self, that: o && o.that, it: o && o.it, token: o && o.token }, add = l => l.forEach(f => { ['n', 'p', 'q'].forEach(k => { if (Math.abs(f[k]) === LATER) { f.count = Object.assign({ f: (f.count ? f.count.f : '') + k, neg: f[k] < 0 }, count); f[k] = 0; } }); fx.push(f); });
    const seen = fx.some(f => f.k === 'seek') || left.some(l => /scry|surveil|library|look at|reveal|explore|choose a card name/.test(l)), sure = z => { const g = does(z, ctx); return g && ((seen && g.some(f => /^(draw|mill|ask)$/.test(f.k))) || (left.some(l => /scry|surveil|your library|explore/.test(l)) && g.some(f => /^(connive|explore)$/.test(f.k))) || (left.length && g.some(f => f.k === 'ask'))) ? null : g; }; // cards drawn before you've scried would be the wrong ones
    const got = sure(c); if (got) return add(got);
    const bits = c.split(/, then | and then |, and | and |, (?=(?:draw|mill) (?:a|\d+) cards?\b)/); if (bits.length < 2 || /\bfor each\b|\bif\b|\bunless\b|\btwice\b|\bthat many\b|\bthat much\b/.test(c) || bits.some(b => /^@\d+$/.test(b))) return left.push(whole);
    const subj = (c.match(/^(@\d+(?:'s controller)?|~(?= gets? [+-]\d+\/[+-]\d+ until end of turn and gains )|(?:[a-z-]+ )*?creatures you control(?= (?:gets?|gain) )|each opponent|each player|that player) /) || [])[1], rest = []; let some = 0; bits.forEach((b0, k) => { const b = named(b0), full = k && subj && VERB.test(b) ? subj + ' ' + b : k && /^create /.test(bits[0]) && /^(a|an|\d+) .*\btokens?\b/.test(b) ? 'create ' + b : b, late = rest.some(l => /scry|surveil|library|look at|reveal|explore|choose a card name/.test(l)), g = sure(full); if (g && !(late && g.some(f => /^(draw|mill|ask|connive|explore)$/.test(f.k))) && !(rest.length && g.some(f => f.k === 'ask'))) { add(g); some++; } else rest.push(say(b)); });
    if (some) left.push(...rest); else left.push(whole);
  }); if (g) fx.push(...g.fx); });
  return { slots: slots, fx: fx, left: left };
}
/** Puts the chosen targets into the effects. picks: for each slot, a list of card ids and 'p0'-style players. shares: how divided damage was split. */
export function aimed(s, p, r, picks, shares) {
  const out = [], seatOf = w => (/^p\d/.test(w) ? +w.slice(1) : s.cards[w] ? s.cards[w].c : null);
  r.fx.forEach(f0 => {
    const f = Object.assign({}, f0), at = f.at, w = f.who; delete f.at; delete f.who; const cp = f.count && f.count.power != null ? (picks[f.count.power] || [])[0] : null; if (f.count && f.count.power != null) { if (!cp) return; f.count = Object.assign({}, f.count, { of: cp }); }
    if (f.bulk != null) { f.ids = (picks[f.bulk] || []).slice(); delete f.bulk; } // every card chosen, in one step
    if (f.pl != null) { const q = (picks[f.pl] || [])[0]; delete f.pl; if (!q || !/^p\d/.test(q)) return; f.to = +q.slice(1); }
    if (at != null) return (picks[at] || []).forEach((q, j) => { const g = Object.assign({}, f), pl = /^p\d/.test(q); if (g.split) { g.n = shares ? shares[j] : 0; delete g.split; } if (pl) { if (g.k !== 'dmg') return; g.k = 'drain'; g.dmg = true; g.to = +q.slice(1); } else g.tgt = q; out.push(g); });
    if (!w || w.foes) return out.push(f); if (w.seat != null) return out.push(Object.assign(f, { to: w.seat })); if (w.all) return s.seats.forEach((x, k) => { if (!x.lost) out.push(Object.assign({}, f, { to: k })); });
    if (w.slot != null || w.ctl != null) return (picks[w.slot != null ? w.slot : w.ctl] || []).forEach(q => { const k = seatOf(q); if (k != null) out.push(Object.assign({}, f, { to: k })); }); out.push(Object.assign(f, { to: p }));
  });
  return out;
}

/* ---------- permanents ---------- */
/** What an Aura can be put on, and the power and toughness it gives, or null. */
export function auraOf(h) {
  const m = /\bAura\b/.test(h.type) && h.text.match(/^enchant ([^\n]+)$/m), on = m && reading(m[1].replace(/\.$/, '')); if (m && /^(player|opponent)\b/.test(m[1])) return { player: true, slot: { kinds: ['player'], on: { any: [], not: [], all: true }, foe: m[1].startsWith('opponent'), label: 'target ' + m[1].replace(/\.$/, ''), min: 1, max: 1 }, p: 0, q: 0 }; if (!on) return null; const b = h.text.match(/enchanted creature gets ([+\-\u2212]\d+)\/([+\-\u2212]\d+)(?! for each)/), v = z => +z.replace('\u2212', '-');
  return { slot: Object.assign(perm(on), { label: 'target ' + m[1].replace(/\.$/, ''), min: 1, max: 1 }), p: b ? v(b[1]) : 0, q: b ? v(b[2]) : 0 };
}
/** Counters it enters with: { '+1/+1': 3 }, or null. */
export function startsWith(h, x, def, o) {
  const out = {}, k = o && o.kick && o.kick.n || 0; let t = h.text; if (x != null) t = t.replace(/\bx\b/g, x); t = t.replace(/^if (?:~|it) was kicked, it enters/gm, k ? '~ enters' : 'not kicked'); const m = digits(t).match(new RegExp('^~ enters (?:the battlefield )?with ' + Q + ' ([a-z]+|[+-]1/[+-]1) counters? on it(?: for each ([^.]+))?(?:\\.|$)', 'm'));
  let v = m ? n(m[1]) : 0; if (m && m[3]) { const w = m[3] === 'time it was kicked' ? null : tally('the number of ' + m[3], -1); v *= m[3] === 'time it was kicked' ? k : w && o && o.count ? o.count(w) : 0; } if (v) out[m[2]] = v; if (x && /^x$/i.test(def.loyalty || '')) out.loyalty = x; return Object.keys(out).length ? out : null;
}
/** Abilities the game does by itself although they don't target: connive, explore, and drawing then discarding. */
export const ALONE = /\b(?:connives|explores)\b|\bdraws? [^.]*\bcards?, then discards? /;
/** Abilities of a permanent that target something, or that are in ALONE: { label, text, cost, d: loyalty change, enters, hits: when it deals combat damage to a player }. */
export function abilities(h) {
  return h.text.split('\n').map(l => l.trim().replace(/^[^\u2014:.{]{3,30} \u2014 (?=\S)/, '')).map(l => {
    let m, a = null; if ((m = l.match(/^\[?([+\-\u2212]?(?:\d+|x))\]?: (.+)$/))) a = { cost: m[1], d: m[1].replace('\u2212', '-'), text: m[2] }; else if ((m = l.match(/^([^:"\u2022]{1,160}): (.+)$/))) a = { cost: m[1], text: m[2] }; else if ((m = l.match(/^(when|whenever|at) ([^,]*(?:, [^,]*(?:enters|dies|attacks)[^,]*)?), (.+)$/))) a = { text: m[3], enters: /^~ enters\b/.test(m[2]), hits: /^~ deals combat damage to (a player|an opponent)\b/.test(m[2]) };
    const does_ = !!a && !!a.cost && ALONE.test(a.text); if (!a || (!/\btarget/.test(a.text) && !does_) || /^add /.test(a.text)) return null; a.text = a.text.replace(/^you may (?!pay|sacrifice|discard)/, ''); a.label = l; const r = parse(a.text, 1, { ability: true }); if (does_ && !r.slots.length) a.free = true; return r.slots.length || does_ ? a : null;
  }).filter(Boolean);
}
