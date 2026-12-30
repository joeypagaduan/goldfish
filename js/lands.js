// Whether something enters tapped: what the card itself says, and what the rest of the table says about it.
import { face, facts, isHuman } from './engine.js';
const N = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, BASIC = /^(plains|island|swamp|mountain|forest)$/, COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
const memo = new Map();
/** A card's rules text line by line, in lower case, with its own name as "~". */
function linesOf(d, c) {
  const x = face(d || {}, c), key = x.text || ''; let l = memo.get(key + '\n' + x.name); if (l) return l; let t = key.toLowerCase().replace(/\u2019/g, "'").replace(/\([^)]*\)/g, ''); const full = String(x.name || '').toLowerCase().replace(/\u2019/g, "'");
  [full, full.split(',')[0]].forEach(n => { if (n.length > 3) t = t.split(n).join('~'); }); t = t.replace(/\bthis (land|creature|artifact|enchantment|permanent|equipment|vehicle|token|planeswalker)\b/g, '~').replace(/\bthe battlefield /g, '');
  l = t.split('\n').map(z => z.trim().replace(/^[a-z' ]{3,30} \u2014 /, '')).filter(z => /tapped/.test(z)); memo.set(key + '\n' + x.name, l); return l;
}
/** Does a card on the table or in hand fit words like "legendary green creature" or "basic land"? null when a word isn't one it knows how to check. */
function fitsWords(words, f) {
  const type = ' ' + f.type.toLowerCase().replace(/[^a-z' -]/g, ' ') + ' ';
  return words.trim().split(' ').every(w => { const no = w.match(/^non-?(.+)$/); if (no) return !fitsWords(no[1], f); if (/^permanents?$/.test(w)) return true; if (COLOR[w]) return f.cost.includes(COLOR[w]); const one = BASIC.test(w) ? w : w.replace(/s$/, ''); return type.includes(' ' + one + ' ') || (f.every && !/^(land|creature|artifact|enchantment|planeswalker|legendary|basic|snow|equipment|vehicle|island|swamp|mountain|forest|plains)$/.test(one)); });
}
const some = (words, f) => words.split(/,? (?:or|and) (?:an? )?|, (?:an? )?/).some(w => fitsWords(w, f));
/** "you control two or more other lands" and the like, for a land that's entering: true, false, or null when it isn't understood. */
export function holdsFor(q, s, c, defs) {
  let m; const alive = s.seats.map((x, p) => p).filter(p => !s.seats[p].lost), foes = alive.filter(p => p !== c.c);
  if ((m = q.match(/^a player has (\d+) or less life$/))) return alive.some(p => s.seats[p].life <= +m[1]); if (/^you have two or more opponents$/.test(q)) return foes.length >= 2;
  if (/^it's your first, second, or third turn of the game$/.test(q)) return s.turn.n <= 3;
  if ((m = q.match(/^(you|your opponents) control (an?|two|three|four|five|six|seven|eight|nine|ten)( or more| or fewer)? (other )?(.+)$/))) { const n = (m[1] === 'you' ? [c.c] : foes).flatMap(p => s.seats[p].battlefield).map(i => s.cards[i]).filter(x => x.i !== c.i && some(m[5], facts(s, x, defs[x.d]))).length; return m[3] === ' or fewer' ? n <= N[m[2]] : n >= N[m[2]]; }
  return null;
}
/** What the rest of the table does to it: 'up', 'down' or ''. A player whose lands enter untapped picks that over the land's own text. */
function table(s, c, defs) {
  const f = facts(s, c, defs[c.d]), said = new Set();
  s.seats.forEach(x => x.battlefield.forEach(i => {
    const o = s.cards[i]; if (!o || o.down || o.i === c.i) return;
    linesOf(defs[o.d], o).forEach(l => l.split(/\.\s*/).forEach(z => {
      const as = z.match(/^as long as ~ is (un)?tapped, (.*)$/); if (as) { if (!!as[1] === !!o.tapped) return; z = as[2]; } const m = z.match(/^(other )?(.+?)( you control| your opponents control| played by your opponents)? enter (un)?tapped$/); if (!m || /~|\btokens?\b|\bthey\b|^if |^when/.test(m[2]) || (m[3] && (m[3] === ' you control') !== (o.c === c.c))) return;
      if (some(m[2], f)) said.add(m[4] ? 'up' : 'down');
    }));
  }));
  return said.has('up') ? 'up' : said.has('down') ? 'down' : '';
}
/** What its own text says: { tapped }, { pay: life }, { show: words }, { unsure: the condition } or null. */
export function ownWay(s, c, defs) {
  for (const l of linesOf(defs[c.d], c)) {
    let m; if ((m = l.match(/^as ~ enters, (?:choose a basic land type\. then )?you may pay (\d+) life\. if you don't, (?:it|~) enters tapped/))) return { pay: +m[1] };
    if ((m = l.match(/^as ~ enters, you may (?:reveal|behold) an? (.+?)(?: card from your hand)?\. (?:if you don't, (?:it|~) enters tapped|~ enters tapped unless you revealed an? .+? card this way or you control an? (.+?)\.)/))) { const own = m[2] || (/behold/.test(l) && m[1]); return own && holdsFor('you control a ' + own, s, c, defs) ? null : { show: m[1] }; }
    if (/^~ enters tapped(\.|,| with | and )/.test(l)) return { tapped: true };
    if ((m = l.match(/^~ enters tapped unless (.+?)\./)) || (m = l.match(/^if (.+?), ~ enters tapped\./))) { const y = holdsFor(m[1], s, c, defs); return y == null ? { unsure: m[1] } : { tapped: /^if /.test(l) ? y : !y }; }
  }
  return null;
}
/** The first card in hand that can be shown for a land that asks for one. */
export const shown = (s, c, words, defs) => s.seats[c.c].hand.find(i => s.cards[i] && some(words, facts(s, s.cards[i], defs[s.cards[i].d])));
/** Everything that has just entered comes in the way it should. Paying life or showing a card is the player's choice, so the land waits tapped with c.door until they've said. */
export function arrive(was, s, a, defs, say) {
  if (!s.started) return;
  s.seats.flatMap(x => x.battlefield).map(i => s.cards[i]).forEach(c => {
    const o = was.cards[c.i]; if (!c || c.down || (o && /^(battlefield|phased)$/.test(o.z) && o.nth === c.nth) || (s.combat && s.combat.atk.some(x => x.id === c.i))) return; const name = face(defs[c.d], c).name; if (a.t === 'move' && a.tapped) return;
    const t = table(s, c, defs); if (t === 'up') { c.tapped = false; return; } if (c.tapped) return; if (t === 'down') { c.tapped = true; return; }
    const w = ownWay(s, c, defs), x = s.seats[c.c]; if (!w) return; if (w.tapped != null) { c.tapped = w.tapped; return; } if (w.unsure) return say(c.c, name + ' enters tapped unless ' + w.unsure);
    c.tapped = true; const id = w.show && shown(s, c, w.show, defs); if ((w.show && !id) || (w.pay && x.life < w.pay)) return; if (isHuman(x)) { c.door = w; return; }
    if (w.pay ? x.life > 10 + w.pay : true) open(s, c, w, defs, say);
  });
}
/** The price is paid, so the land is untapped. */
export function open(s, c, w, defs, say) {
  const name = face(defs[c.d], c).name; c.tapped = false; if (w.pay) { s.seats[c.c].life -= w.pay; return say(c.c, 'Paid ' + w.pay + ' life for ' + name + ' (life ' + s.seats[c.c].life + ')'); }
  const i = shown(s, c, w.show, defs); if (i) say(c.c, 'Showed ' + face(defs[s.cards[i].d], s.cards[i]).name + ' for ' + name);
}
