// The token a card's words describe: one the decks already know, or a plain one made from the words when they don't.
const COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }, TYPE = /^(artifact|enchantment|creature|land|legendary|snow|colorless|and|tapped|attacking|token|a|an|the|\d+)$/;
const KNOWN = { // tokens cards call for by name alone
  treasure: '{T}, Sacrifice this token: Add one mana of any color.', gold: 'Sacrifice this token: Add one mana of any color.', clue: '{2}, Sacrifice this token: Draw a card.', food: '{2}, {T}, Sacrifice this token: You gain 3 life.', blood: '{1}, {T}, Discard a card, Sacrifice this token: Draw a card.',
  map: '{1}, {T}, Sacrifice this token: Target creature you control explores. Activate only as a sorcery.', powerstone: '{T}: Add {C}. This mana can\u2019t be spent to cast a nonartifact spell.', junk: '{T}, Sacrifice this token: Exile the top card of your library. You may play that card this turn. Activate only as a sorcery.'
};
const title = t => t.replace(/(^|[ -])[a-z]/g, z => z.toUpperCase());
/** words: "1/1 red warrior creature with haste". near: ids the card itself is known to make. Gives an id in defs, or '' when the words aren't clear. */
export function tokenOf(words, defs, near) {
  const all = words.toLowerCase().replace(/,/g, '').trim(), [head, ...more] = all.split(/ with | named /), withs = more.join(' '), t = ' ' + head + ' '; if (/\bx\/x\b|\*\/|\btokens?\b|\bcop(y|ies)\b|\bthat\b|\bchosen\b/.test(t)) return '';
  const pt = (t.match(/ (\d+)\/(\d+) /) || []).slice(1).join('/'), cols = Object.keys(COLOR).filter(c => t.includes(' ' + c + ' ')).map(c => COLOR[c]); let best = null, top = 0;
  Object.values(defs).forEach(d => {
    if (!d || !/\bToken\b/.test(d.type || '') || (pt ? d.p + '/' + d.q !== pt : d.p != null && d.p !== '') || !t.includes(' ' + d.name.toLowerCase() + ' ') || (d.colors && cols.some(c => !d.colors.includes(c)))) return;
    const txt = (d.text || '').toLowerCase(), v = d.name.length * 4 + ((near || []).includes(d.id) ? 6 : 0) + (withs ? withs.split(/ and | /).filter(w => w.length > 3 && txt.includes(w)).length : d.p != null && txt ? -2 : 0) - (d.forged ? 1 : 0); if (v > top) { top = v; best = d; }
  });
  if (best) return best.id; const name = t.replace(/ \d+\/\d+ /, ' ').split(' ').filter(w => w && !TYPE.test(w) && !COLOR[w]).join(' '); if (!name || (!pt && !KNOWN[name]) || !/^[a-z' -]{3,40}$/.test(name) || name.split(' ').length > 3) return '';
  const id = 'forged:' + all; if (!defs[id]) defs[id] = { id, name: title(name), cost: '', type: 'Token ' + (/ legendary /.test(t) ? 'Legendary ' : '') + (KNOWN[name] || / artifact /.test(t) ? 'Artifact' : / enchantment /.test(t) ? 'Enchantment' : '') + (pt ? (/ (artifact|enchantment) /.test(t) ? ' ' : '') + 'Creature' : '') + ' \u2014 ' + title(name), text: KNOWN[name] || (withs && !/["\u2026]/.test(withs) ? title(withs.split(/ and |, /)[0]) + withs.split(/ and |, /).slice(1).map(w => ', ' + w).join('') : ''), p: pt ? pt.split('/')[0] : null, q: pt ? pt.split('/')[1] : null, img: '', cmc: 0, colors: cols.join(''), forged: true };
  return id;
}
