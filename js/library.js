// Every deck there is to play, by Archidekt folder, and which ones are hidden.
import { borrow } from './decks.js';

const KEY = 'gf_hide';
export const hiding = () => Object.assign({ folders: [], decks: [] }, JSON.parse(localStorage.getItem(KEY) || '{}'));
export const keepHiding = h => localStorage.setItem(KEY, JSON.stringify(h));
/** A card's picture without its frame, from its Scryfall id. */
export const artOf = id => (/^[0-9a-f-]{36}$/.test(id || '') ? 'https://cards.scryfall.io/art_crop/front/' + id[0] + '/' + id[1] + '/' + id + '.jpg' : '');
const ownArt = d => { const c = d.cards[d.commanders[0]] || d.cards[d.main.find(i => !/Land/.test(d.cards[i].type))] || {}; return (c.img || '').replace('/normal/', '/art_crop/'); };
const byName = (a, b) => a.name.localeCompare(b.name);
/**
 * Folders of decks: [{ key, name, who, decks: [{ id, name, cmd, n, art, shelf, src, deck }] }]. own: decks kept in this browser.
 * src is the deck on Archidekt, deck the copy in this browser; one of them is always there.
 */
export function shelves(own, players) {
  const out = [], mine = new Map(own.map(d => [d.id, d]));
  players.forEach(p => {
    const names = new Map((p.folders || []).map(f => [f.id, f.name])), by = new Map([...names.keys()].map(k => [k, []]));
    p.decks.forEach(x => { const k = names.has(x.folder) ? x.folder : '', id = 'a' + x.id, deck = mine.get(id); mine.delete(id); if (!by.has(k)) by.set(k, []); by.get(k).push({ id: id, name: x.name, cmd: x.cmd || [], n: x.n || 0, art: artOf(x.art) || (deck ? ownArt(deck) : ''), src: x, deck: deck }); });
    by.forEach((l, k) => { if (l.length) out.push({ key: k ? 'f' + k : 'w' + p.name, name: k ? names.get(k) : names.size ? 'Other decks' : p.name, who: players.length > 1 ? p.name : '', decks: l.sort(byName) }); });
  });
  if (mine.size) out.push({ key: 'own', name: 'Added by you', who: '', decks: [...mine.values()].map(d => ({ id: d.id, name: d.name, cmd: d.commanders.map(i => d.cards[i].name), n: d.main.length + d.commanders.length, art: ownArt(d), deck: d })).sort(byName) });
  out.forEach(s => s.decks.forEach(d => { d.shelf = s; })); return out;
}
export const isShown = (d, h) => !h.folders.includes(d.shelf.key) && !h.decks.includes(d.id);
/** The same folders without anything hidden, and without empty ones. */
export function shown(all, h) { return all.map(s => Object.assign({}, s, { decks: s.decks.filter(d => isShown(d, h)) })).filter(s => s.decks.length); }
/** A deck with all its cards, newest version first. An older copy is better than none. */
export async function open(e, onProgress) {
  if (e.deck && (!e.src || e.src.updatedAt === e.deck.updatedAt)) return e.deck;
  try { return await borrow(e.src, onProgress); } catch (x) { if (e.deck) return e.deck; throw x; }
}
