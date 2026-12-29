// What a deck is made of, in numbers: its curve, types, colors, and how often it opens on lands. Nothing here touches the screen.
export const COLORS = [['W', 'White', 'Plains'], ['U', 'Blue', 'Island'], ['B', 'Black', 'Swamp'], ['R', 'Red', 'Mountain'], ['G', 'Green', 'Forest'], ['C', 'Colorless', 'Wastes']];
export const TYPES = ['Creature', 'Planeswalker', 'Battle', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Land'];
const front = t => String(t || '').split(' // ')[0], back = t => String(t || '').split(' // ')[1] || '';
/** Whether a card is a land when you play its front. */
export const isLand = c => /\bLand\b/.test(front(c.type));
/** A spell whose other side is a land you can play from your hand. */
export const alsoLand = c => !isLand(c) && !!c.faces && /\bLand\b/.test(back(c.type)) && !/transform/i.test(c.text || '');
/** One type for each card: an artifact creature counts as a creature, and a land creature as a land. */
export const kindOf = c => (isLand(c) ? 'Land' : TYPES.find(t => front(c.type).includes(t)) || 'Other');
/** The colors a card can make mana of. any: every color the deck uses. */
export function makes(c, any) {
  const land = isLand(c), text = String(c.text || '').replace(/\([^)]*\)/g, ''), out = new Set();
  if (land) COLORS.forEach(([k, , basic]) => { if (new RegExp('\\b' + basic + '\\b').test(front(c.type))) out.add(k); });
  for (const m of text.matchAll(/\badds?\b([^.\n]*)/gi)) {
    if (/any (?:one )?(?:color|type|combination of colors)|(?:chosen|that) color|colors? of your choice/i.test(m[1])) any.forEach(k => out.add(k));
    for (const s of m[1].matchAll(/\{([WUBRGC])\}/g)) out.add(s[1]);
  }
  const hunt = land && text.match(/search your library for ([^.]*?),? (?:reveal|put)/i); if (hunt) { const named = COLORS.filter(x => new RegExp('\\b' + x[2] + '\\b').test(hunt[1])); (named.length ? named.map(x => x[0]) : /basic land/i.test(hunt[1]) ? any.filter(k => k !== 'C') : []).forEach(k => out.add(k)); }
  return out;
}
/** What a card is for, as far as its words tell. A card can be several. */
export function jobs(c) {
  if (isLand(c)) return []; const t = String(c.text || '').replace(/\([^)]*\)/g, ''), out = [];
  if (/\badds? (?:\{|one mana|two mana|three mana|an amount|that much|x mana|an additional|mana)/i.test(t) || /search your library for [^.]*\b(?:land|Forest|Plains|Island|Swamp|Mountain)\b[^.]*battlefield/i.test(t) || /create[^.]*Treasure/.test(t) || /play (?:an|two) additional lands?/i.test(t)) out.push('ramp');
  if (/(?:^|you |then |may |and |target player |each player |, |: |\u2014 |\u2022 )draws? (?:a|an|two|three|four|five|six|seven|x|that many|cards)\b/im.test(t.replace(/(?:whenever|if|unless) (?:you|an opponent|a player) (?:would )?draws?/gi, ''))) out.push('draw');
  const wide = /\b(?:destroy|exile) (?:all|each)\b(?![^.]*\b(?:graveyards?|cards? from|hands?|librar))|damage to each (?:other )?creature|all (?:other )?creatures get -|each creature gets -|return all (?:nonland )?(?:creatures|permanents)/i.test(t);
  if (wide) out.push('wipe');
  else if (/\b(?:destroy|exile) (?:up to \w+ )?(?:another )?target (?!card|player)[^.]*|counter target|damage to (?:any target|target (?:attacking |blocking )?(?:creature|planeswalker))|target creature gets -|return (?:up to \w+ )?target [^.]*to (?:its|their) owner/i.test(t) && !/exile target [^.]*card(?:s)? from/i.test(t)) out.push('removal');
  return out;
}
export const JOBS = [['ramp', 'Ramp', 'Makes mana, or finds lands'], ['draw', 'Card draw', 'Draws you cards'], ['removal', 'Removal', 'Deals with one thing, or counters a spell'], ['wipe', 'Board wipes', 'Clears many things at once']];
const choose = (n, k) => { if (k < 0 || k > n) return 0; let x = 1; for (let i = 1; i <= k; i++) x = x * (n - k + i) / i; return x; };
/** The exact chance of each number of lands, 0 to size, in an opening hand. */
export const odds = (cards, lands, size = 7) => Array.from({ length: size + 1 }, (x, k) => (cards < size ? 0 : choose(lands, k) * choose(cards - lands, size - k) / choose(cards, size)));
/** Everything the overview shows. ids are card ids, one for each copy, so any number can be opened up into its cards. */
export function study(d) {
  const ids = d.commanders.concat(d.main).filter(i => d.cards[i]), of = i => d.cards[i], spells = ids.filter(i => !isLand(of(i))), lands = ids.filter(i => isLand(of(i))), group = (l, keys, f) => keys.map(k => ({ key: k, ids: l.filter(i => f(of(i), k)) }));
  const curve = group(spells, [0, 1, 2, 3, 4, 5, 6, 7], (c, k) => Math.min(7, Math.floor(c.cmc || 0)) === k), types = group(ids, TYPES.concat('Other'), (c, k) => kindOf(c) === k).filter(x => x.ids.length);
  const need = {}, uses = {}; spells.forEach(i => { for (const m of String(of(i).cost || '').matchAll(/\{([^}]+)\}/g)) COLORS.forEach(([k]) => { if (m[1].split('/').includes(k)) { need[k] = (need[k] || 0) + 1; (uses[k] = uses[k] || new Set()).add(i); } }); });
  const lead = [...new Set(d.commanders.flatMap(i => (of(i) ? [...(of(i).colors || '')] : [])))], any = COLORS.map(x => x[0]).filter(k => k !== 'C' && (lead.length ? lead.includes(k) : need[k])), from = new Map([...new Set(lands)].map(i => [i, makes(of(i), any)]));
  const colors = COLORS.map(([k, name]) => ({ key: k, name: name, need: need[k] || 0, uses: spells.filter(i => uses[k] && uses[k].has(i)), lands: lands.filter(i => from.get(i).has(k)) })).filter(x => x.need || (x.key !== 'C' && any.includes(x.key) && x.lands.length));
  const inside = d.main.filter(i => d.cards[i]), held = inside.filter(i => isLand(of(i))).length;
  return { n: ids.length, spells: spells.length, lands: lands, flex: ids.filter(i => alsoLand(of(i))), average: spells.length ? spells.reduce((a, i) => a + (of(i).cmc || 0), 0) / spells.length : 0, curve: curve, types: types, colors: colors, jobs: JOBS.map(([k, name, note]) => ({ key: k, name: name, note: note, ids: ids.filter(i => jobs(of(i)).includes(k)) })), odds: odds(inside.length, held), opening: inside.length < 7 ? 0 : 7 * held / inside.length };
}

/* ---------- a deck list to show ---------- */
/** One row for each different card, in alphabetical order, so nothing shows how a library is stacked. */
export function rowsOf(deck) {
  const n = new Map(), add = (i, cmd) => { const c = deck.cards[i]; if (!c) return; const k = (cmd ? '!' : '') + c.name, x = n.get(k); if (x) x.n++; else n.set(k, { n: 1, name: c.name, type: c.type || '', cmc: +c.cmc || 0, img: c.img || '', cmd: !!cmd }); };
  deck.commanders.forEach(i => add(i, true)); deck.main.forEach(i => add(i)); return [...n.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- opening hands: what you've seen, and what you kept ---------- */
const KEY = 'gf_hands', all = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }, eight = l => Array.from({ length: 8 }, (x, k) => +(l || [])[k] || 0);
/** { seen, kept }: how many hands with 0 to 7 lands. */
export function hands(id) { const x = all()[id] || {}; return { seen: eight(x.s), kept: eight(x.k) }; }
export function judged(id, lands, kept) { const l = all(), x = hands(id); x.seen[lands]++; if (kept) x.kept[lands]++; delete l[id]; l[id] = { s: x.seen, k: x.kept }; Object.keys(l).slice(0, -120).forEach(k => { delete l[k]; }); localStorage.setItem(KEY, JSON.stringify(l)); return x; }
export function forget(id) { const l = all(); delete l[id]; localStorage.setItem(KEY, JSON.stringify(l)); }
/** The deck in a random order. roll(n) gives a whole number below n. */
export function shuffled(l, roll) { const a = l.slice(); for (let k = a.length - 1; k > 0; k--) { const j = roll(k + 1); [a[k], a[j]] = [a[j], a[k]]; } return a; }
