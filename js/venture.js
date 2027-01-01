// Connive and explore: the steps they're made of, and what the computer picks when it has to choose.
// engine.js does the steps. A player's own choice waits in s.todo, as "toss" (what to discard) or "trek" (whether an explored card stays on top).
import { playable } from './read.js';
const land = d => /\bLand\b/.test(String((d.faces ? d.faces[0].type : d.type) || '').split(' // ')[0]);
/** Whether a card counts as a land in a hand or library: only its front matters. */
export const landCard = (c, defs) => land(defs[c.d] || {});
const text = (c, defs) => { const d = defs[c.d] || {}; return String((d.faces && d.faces[c.face || 0] || d).text || ''); };
/** How many cards on this player's side change what conniving or exploring does. */
const own = (s, p, defs, re) => s.seats[p].battlefield.filter(i => s.cards[i] && !s.cards[i].down && !s.cards[i].hush && re.test(text(s.cards[i], defs))).length;
/** The steps of "connives 2" or "explores", for the player whose creature it is. f: { k, n, tgt }. */
export function venture(s, p, f, defs) {
  const c = s.cards[f.tgt], on = !!c && c.z === 'battlefield', q = on ? c.c : p, of = { i: f.tgt, nth: on ? c.nth : -1 }; if (s.seats[q].kind !== 'deck' || s.seats[q].lost || !(f.n > 0)) return [];
  if (f.k === 'connive') { const more = own(s, q, defs, /If a creature you control would connive, instead you draw a card/i); return (more ? [{ k: 'draw', n: more, to: q }] : []).concat({ k: 'draw', n: f.n, to: q }, { k: 'ask', what: 'toss', n: f.n, to: q, of }, { k: 'deed', w: 'connive', of, to: q }); }
  const twice = own(s, q, defs, /would explore, instead it explores, then it explores again/i), look = own(s, q, defs, /would explore, instead you scry 1/i), out = [];
  for (let k = 0; k < Math.min(40, f.n * 2 ** Math.min(twice, 4)); k++) { for (let j = 0; j < look; j++) out.push({ k: 'ask', what: 'sift', n: 1, to: 'bottom', who_: q }); out.push({ k: 'ask', what: 'trek', to: q, of }); } return out;
}
const lands = (s, p, defs) => s.seats[p].battlefield.filter(i => landCard(s.cards[i], defs)).length;
/** The cards a player would miss least. grow: a nonland card also makes a creature bigger. */
export function shed(s, p, n, defs, grow) {
  const have = lands(s, p, defs), v = i => { const d = defs[s.cards[i].d] || {}; return (land(d) ? (have < 5 ? 9 : 1) : playable(d) ? 3 + Math.min(d.cmc || 0, have + 1) : 0) - (grow && !land(d) ? 2.5 : 0); }; return s.seats[p].hand.slice().sort((a, b) => v(a) - v(b)).slice(0, n);
}
/** Does this player want to draw this card next? */
export function wanted(s, p, i, defs) { const d = defs[s.cards[i].d] || {}, have = lands(s, p, defs); return land(d) ? have < 6 : playable(d) && (d.cmc || 0) <= have + 2; }
