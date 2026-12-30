// Rooms: enchantments with two doors. Each side is cast on its own, and only an unlocked side does anything.
// c.open says which are unlocked: 1 for the first side, 2 for the second, 3 for both.
export const isRoom = d => !!d && !d.faces && /\bRoom\b/.test(String(d.type || '')) && / \/\/ /.test(d.name || '');
export const openSides = c => (c && c.open) || 0;
/** Both doors, as { name, cost }. */
export const doors = d => { const n = String(d.name).split(' // '), c = String(d.cost || '').split(' // '); return n.map((x, k) => ({ name: x, cost: c[k] || '' })); };
/** A Room as one card with only its unlocked sides. half(k): one side as a card. */
export function bothSides(d, on, half) {
  const l = [0, 1].filter(k => on & (1 << k)).map(half); return Object.assign({}, d, { name: l.length ? l.map(x => x.name).join(' // ') : d.name, type: String(d.type).split(' // ')[0], cost: l.map(x => x.cost).join(''), text: l.map(x => x.text.replace(/\n?\(You may cast either half\.[^)]*\)/g, '')).join('\n') });
}
/** Cards printed sideways: Rooms, split cards such as Fire // Ice, and battles. They lie on their side, so they can be read. */
export function sideways(d, c) {
  if (!d || (c && c.down)) return false; if (d.faces) return /\bBattle\b/.test((d.faces[(c && c.face) || 0] || {}).type || ''); const t = String(d.type || ''); if (!/ \/\/ /.test(d.name || '') || !/ \/\/ /.test(t)) return false;
  return isRoom(d) || (t.split(' // ').every(x => /\b(Instant|Sorcery)\b/.test(x) && !/Adventure|Omen/.test(x)) && !/^Aftermath\b/m.test(d.text || ''));
}
const LINES = [['M4 6L22 3 41 7 60 4 79 6 96 5 93 27 97 50 94 71 96 95 77 93 58 97 39 94 21 96 4 94 7 72 3 49 6 28Z', 'M3 4L25 7 44 3 63 7 82 4 97 6 95 30 92 52 97 73 94 94 74 97 55 93 36 97 18 93 5 96 3 70 7 46 4 25Z', 'M5 5L19 4 38 6 57 3 76 7 95 3 97 24 94 47 96 68 93 96 80 94 61 96 42 93 24 97 6 93 4 74 6 51 3 30Z']][0];
/** The light around what's unlocked: one bolt around a side, or around the whole card. */
export function glow(on) {
  const l = on === 3 ? ['whole'] : [on & 1 && 'first', on & 2 && 'second'].filter(Boolean), dark = on === 3 ? [] : [!(on & 1) && 'first', !(on & 2) && 'second'].filter(Boolean);
  return '<div class="doors_" aria-hidden="true">' + dark.map(w => '<i class="shut_ ' + w + '"><svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3"/></svg></i>').join('') + l.map(w => '<i class="lit_ ' + w + '"><svg viewBox="0 0 100 100" preserveAspectRatio="none">' + LINES.map(p => '<path vector-effect="non-scaling-stroke" d="' + p + '"/>').join('') + '</svg></i>').join('') + '</div>';
}
