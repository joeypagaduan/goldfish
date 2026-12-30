// Cards that do something with the top of another player's library: look at it, exile from it, and let you cast what was found.
// digOf() reads the words, as part of spells.js. settled() is what the computer picks when it has to choose.
import { reading } from './read.js';
const NUMS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], num = w => (w == null || /^an?$/.test(w) ? 1 : /^\d+$/.test(w) ? +w : NUMS.indexOf(w));
const WHO = "(that player|target opponent|target player|each opponent|each player|an opponent)", N = '(\\d+|' + NUMS.join('|') + '|x)', THEM = '(?:them|those cards|the revealed cards|the exiled cards|those exiled cards|(?:the )?cards exiled this way|(?:the )?cards exiled with ~|among those cards)';
/** Where the cards someone looks at can go. "veil" is exile, face down. */
export const SPOTS = ['top', 'bottom', 'hand', 'graveyard', 'exile', 'veil', 'battlefield'];

/** "Until end of turn, you may cast that card without paying its mana cost" and its many cousins: { play, free, any, life, until, one, max }, with the words that were understood taken out. */
export function mayOf(t) {
  let out = null; const eat = (re, f) => { const m = t.match(re); if (!m) return false; t = t.slice(0, m.index) + t.slice(m.index + m[0].length); f(m); return true; };
  const re = new RegExp("(?:\\bif (?:it's|that card is) a (nonland) card, )?(?:(?:then|and),? )?(?:(until end of turn|this turn|until (?:the end of )?your next turn|until your next end step|until the end of your next turn),? )?you may (?:look at and |look at )?(play|cast) (that card|it|" + THEM + '|one of (?:' + THEM + ")|(?:any number of |up to \\w+ |an? )?(?:nonland )?(?:cards?|spells?)(?: with mana value (\\d+|x) or less)? from among " + THEM + ")( this turn)?( without paying (?:its|their) mana costs?)?( by paying life equal to (?:the spell's|its) mana value(?: rather than paying its mana cost)?)?( for as long as (?:it|they) remains? exiled)?(?=[.,]| and |$)");
  eat(re, m => {
    const when = m[2] || '', one = /^(one of|an? )/.test(m[4]); out = { play: m[3] === 'play', until: m[9] ? null : /next/.test(when) ? 'next' : 'turn' }; if (m[7]) out.free = true; if (m[8]) out.life = true; if (one) out.one = true; if (m[5]) out.max = m[5] === 'x' ? 'x' : +m[5];
    eat(/[,.]? ?(?:and )?(?:you may spend )?mana (?:as though it were mana )?of any (?:type|color)(?: can be spent)? to cast (?:that spell|it|them|those spells)/, () => { out.any = true; });
    eat(/\.? ?if you cast a spell this way, (?:you )?pay life equal to its mana value rather than pay(?:ing)? its mana cost/, () => { out.life = true; });
  });
  return { may: out, rest: t.replace(/\s+([.,])/g, '$1').replace(/([.,])[.,\s]*\.(?=\s|$)/g, '.').replace(/^[\s.,]+/, '').trim() };
}
/**
 * Reads one line. slot(words): makes a target and gives its number. o.that: the seat "that player" is, or null.
 * Gives { fx, rest: what it says besides }, or null when the line isn't about another library, or says something this can't do.
 */
export function digOf(line, slot, o) {
  let t = line.trim().replace(/\u2019/g, "'").replace(/\bdefending player\b/g, 'that player').replace(/^(it|they) (?=exiles?|reveals?)/, 'that player '); if (!/\blibrary\b/.test(t) || /villainous choice/.test(t)) return null; t = t.replace(/\bchoose one of them\. ((?:until [a-z' ]+, )?you may play) that card\b/, '$1 one of those cards');
  t = t.replace(new RegExp('\\b' + WHO + ' (exile|reveal|look)s? (the top [^.]*? of|cards from the top of) (?:their|his or her) library'), (z, w, v, r) => v + ' ' + r + ' ' + w + "'s library");
  let m; const own = "(?:" + WHO + "'s|their) library", pre = i => t.slice(0, i).replace(/^[^.:\u2014]{1,40}\u2014\s*$/, '').replace(/[,\s]*(?:and|then)?\s*$/, '');
  const seat = w => { w = w || 'that player'; if (w === 'that player') return o && o.that != null ? { seat: o.that } : null; if (/^target/.test(w)) return { slot: slot(w) }; if (w === 'an opponent') return { slot: slot('target opponent') }; return w === 'each player' ? { all: true } : { foes: true }; };
  const done = (at, who, make, tail) => { const f = make(who); return f && { fx: [Object.assign(f, { who })], rest: [pre(at), tail].filter(z => z && !/^[.,\s]*$/.test(z)).join('. ') }; };
  // looking: one player chooses what happens to each card
  if ((m = t.match(new RegExp('\\blook at the top (?:' + N + ' cards|card) of ' + own)))) {
    const n = num(m[1]); if (!(n > 0) || /^each/.test(m[2] || '')) return null; let tail = t.slice(m.index + m[0].length).replace(/^[\s.,]+/, ''), pick = null, rest = 'top'; const words = tail, { may, rest: left } = mayOf(tail); tail = left;
    const eat = re => { const z = tail.match(re); if (z) tail = (tail.slice(0, z.index) + tail.slice(z.index + z[0].length)).replace(/^[\s.,]+/, ''); return z; }, REST = "(?:,? ?(?:then |and )*put(?:s)? the (?:rest|others?) (?:(into (?:their|that player's|its owner's) graveyard)|(on the bottom[^.]*)|(back[^.]*|on top[^.]*)))?"; let z;
    const spot = q => (!q ? null : /graveyard/.test(q) ? 'graveyard' : /bottom/.test(q) ? 'bottom' : /battlefield/.test(q) ? 'battlefield' : /hand/.test(q) ? 'hand' : 'top');
    if ((z = eat(new RegExp('^(?:then |and )*(you may )?exile (up to )?(' + NUMS.join('|') + '|\\d+|that card|it|them)(?: of (?:them|those cards))?( face down)?' + REST)))) { pick = { n: /^(that|it)/.test(z[3]) ? 1 : z[3] === 'them' ? n : num(z[3]), to: z[4] ? 'veil' : 'exile' }; if (z[1] || z[2]) pick.may = true; rest = z[5] ? 'graveyard' : z[6] ? 'bottom' : 'top'; }
    else if ((z = eat(new RegExp('^(?:then |and )*(you may )?put (up to )?(' + NUMS.join('|') + "|\\d+|that card|it|them)(?: of (?:them|those cards))? ((?:on|into|onto|back)[^.,]*?)(?=[.,]|$| and put| then put)" + REST)))) { pick = { n: /^(that|it)/.test(z[3]) ? 1 : z[3] === 'them' ? n : num(z[3]), to: spot(z[4]) }; if (z[1] || z[2]) pick.may = true; rest = z[5] ? 'graveyard' : z[6] ? 'bottom' : 'top'; if (pick.to === 'top') pick = null; }
    const who = seat(m[2]); if (!who) return null; const f = { k: 'ask', what: 'dig', n, rest }; if (pick) f.pick = pick; else f.say = words; if (may) f.may = may; return done(m.index, who, () => f, pick ? tail : '');
  }
  // exiling until something turns up
  if ((m = t.match(new RegExp('\\b(exile|reveal) cards from the top of ' + own + " until (?:they|that player|you) (?:exiles?|reveals?) an? ([a-z -]+?) card(?=[.,]| and |$)")))) {
    let tail = t.slice(m.index + m[0].length).replace(/^[\s.,]+/, ''); const { may, rest: left } = mayOf(tail), out = m[1] === 'exile'; tail = left; let z = null, rest = out ? 'exile' : 'bottom', to = 'exile';
    const eat = re => { z = tail.match(re); if (z) tail = (tail.slice(0, z.index) + tail.slice(z.index + z[0].length)).replace(/^[\s.,]+/, ''); return z; };
    if (eat(/^(?:then |and )*puts? (?:those cards|them|all cards revealed this way|the revealed cards) into (?:their|that player's) graveyard/)) { to = rest = 'graveyard'; }
    else if (eat(/^(?:then |and )*(?:you )?put (?:that card|it) onto the battlefield under your control/)) to = 'battlefield'; else if (eat(/^(?:then |and )*(?:you )?put (?:that card|it) into your hand/)) return null; else if (!out) return null;
    if (eat(/(?:then )?(?:that player |they |you )?puts? (?:the (?:exiled cards|rest|other cards|cards)[^.]*|the rest of the revealed cards) on the bottom of (?:their|that|that player's) library(?: in (?:a random|any) order)?/)) rest = 'bottom'; else eat(/(?:then )?(?:that player |they |you )?puts? the rest (?:on the bottom )?(?:in (?:a random|any) order)/) && (rest = 'bottom');
    const who = seat(m[2]); if (!who || !reading(m[3])) return null; const f = { k: 'until', want: m[3], goes: to, rest }; if (may) f.may = may; return done(m.index, who, () => f, tail);
  }
  // exiling a number of cards
  if ((m = t.match(new RegExp('\\bexile the top (?:' + N + ' cards|card) of ' + own + '( face down)?')))) {
    const n = num(m[1]); if (!(n >= 0)) return null; const y = !/^each/.test(m[2] || '') && t.slice(m.index + m[0].length).match(/^[\s.,]*(?:then |and )*(you may )?put (an? )?([a-z -]+?) card from among (?:them|those cards) onto the battlefield under your control/); // one of them is yours to keep
    if (y) { const who = seat(m[2]); return who && done(m.index, who, () => ({ k: 'ask', what: 'dig', n, rest: 'exile', pick: { n: 1, to: 'battlefield', may: true, want: y[3] } }), t.slice(m.index + m[0].length + y[0].length)); }
    const { may, rest } = mayOf(t.slice(m.index + m[0].length).replace(/^[\s.,]+/, '')), who = seat(m[2]); if (!who) return null; if (/\b(them|those|exiled this way|that card)\b/.test(rest)) return null;
    const f = { k: 'dredge', n }; if (m[3]) f.down = true; if (may) f.may = may; return done(m.index, who, () => f, rest);
  }
  return null;
}
/** Where each card goes when nobody is there to choose: the best ones to what the card offers, and the rest where it says. */
export function settled(t, s, defs) {
  const v = i => { const d = defs[s.cards[i].d] || {}; return /Land/.test(d.type || '') ? 0 : 1 + (d.cmc || 0); }, l = t.ids.slice(), got = t.pick ? l.slice().sort((a, b) => v(b) - v(a)).slice(0, t.pick.n) : [], out = {};
  l.forEach(i => { const to = got.includes(i) ? t.pick.to : t.pick ? t.back : 'top'; (out[to] = out[to] || []).push(i); }); return out;
}
