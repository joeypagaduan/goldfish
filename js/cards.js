// Card details and images from Scryfall, trimmed to what the table needs.
const API = 'https://api.scryfall.com/';
const wait = ms => new Promise(r => setTimeout(r, ms));
const img = x => (x.image_uris && x.image_uris.normal) || '';

export function trim(c) {
  const f = x => ({ name: x.name, cost: x.mana_cost || '', type: x.type_line || c.type_line || '', text: x.oracle_text || '', p: x.power == null ? null : x.power, q: x.toughness == null ? null : x.toughness, loyalty: x.loyalty || x.defense || null, img: img(x) || img(c) });
  const d = Object.assign(f(c), { id: c.id, cmc: c.cmc || 0, colors: (c.color_identity || []).join('') });
  // only cards with two printed sides get two faces; split and adventure cards are one picture
  if (c.card_faces && c.card_faces[0].image_uris) d.faces = c.card_faces.map(f);
  if (c.card_faces) {
    if (!d.text) d.text = c.card_faces.map(x => x.name + ' ' + (x.mana_cost || '') + '\n' + (x.oracle_text || '')).join('\n\n');
    if (d.p == null && c.card_faces[0].power != null) { d.p = c.card_faces[0].power; d.q = c.card_faces[0].toughness; }
    if (!d.cost) d.cost = c.card_faces[0].mana_cost || '';
    if (!d.img && d.faces) d.img = d.faces[0].img;
  }
  const t = (c.all_parts || []).filter(x => x.id !== c.id && (x.component === 'token' || /Emblem|Token|Dungeon/.test(x.type_line))).map(x => x.id);
  if (t.length) d.tokens = t;
  return d;
}
/** Looks up any number of cards: identifiers are Scryfall's ({id}, {name}, or {set, collector_number}). */
export async function lookup(idents, onProgress) {
  const found = [], missing = [];
  for (let i = 0; i < idents.length; i += 75) {
    if (i) await wait(120); // Scryfall asks for a pause between calls
    const r = await fetch(API + 'cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ identifiers: idents.slice(i, i + 75) }) });
    if (!r.ok) throw new Error('Scryfall answered ' + r.status + '. Try again in a minute.');
    const j = await r.json();
    found.push(...j.data); missing.push(...(j.not_found || []));
    if (onProgress) onProgress(Math.min(i + 75, idents.length), idents.length);
  }
  return { found, missing };
}
export async function searchCards(q, tokensOnly) {
  const r = await fetch(API + 'cards/search?unique=' + (tokensOnly ? 'art' : 'cards') + '&include_extras=true&q=' + encodeURIComponent(q + (tokensOnly ? ' (t:token or t:emblem)' : '')), { headers: { Accept: 'application/json' } });
  if (r.status === 404) return [];
  if (!r.ok) throw new Error('Scryfall answered ' + r.status);
  return (await r.json()).data.slice(0, 40).map(trim);
}
