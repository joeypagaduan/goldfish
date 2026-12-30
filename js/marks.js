// What players carry besides life: poison, energy, experience and rad counters, the Ring, and being the monarch. Icons, words and rules.
const S = d => '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>', F = d => '<path d="' + d + '"/>';
export const MARKS = {
  Poison: { hue: '#8fdc6a', pic: F('M12 1.500c3.500 5 7 8.600 7 13a7 7 0 0 1-14 0c0-4.400 3.500-8 7-13z') + '<path d="M9 14.500v3M12 13.500v5M15 14.500v3" stroke="#0b0d10" stroke-width="1.800" stroke-linecap="round"/>', tip: 'Poison. Ten and you lose.' },
  Energy: { hue: '#ffc857', pic: F('M13.500 1 4 13.500h6L8.500 23 20 9.500h-6.500z'), tip: 'Energy' },
  Experience: { hue: '#8ec5ff', pic: F('M12 1.500l3.200 6.700 7.300 1-5.300 5.100 1.300 7.300L12 18.100l-6.500 3.500 1.300-7.300L1.500 9.200l7.300-1z'), tip: 'Experience' },
  Rad: { hue: '#d7f04a', pic: '<circle cx="12" cy="12" r="2.300"/>' + F('M12 1.500a10.500 10.500 0 0 1 5.300 1.400l-3.400 6a3.800 3.800 0 0 0-3.800 0l-3.400-6A10.500 10.500 0 0 1 12 1.500zM22.500 12.200a10.500 10.500 0 0 1-5.200 8.900l-3.400-6a3.800 3.800 0 0 0 1.900-3zM1.500 12.200h6.700a3.800 3.800 0 0 0 1.900 3l-3.400 5.900a10.500 10.500 0 0 1-5.200-8.900z'), tip: 'Rad. As your first main phase starts you mill that many cards, and lose 1 life and one rad counter for each nonland card.' },
  ring: { name: 'The Ring', hue: '#ffb36b', pic: '<ellipse cx="12" cy="12" rx="9" ry="8" fill="none" stroke="currentColor" stroke-width="3.600"/>' + S('M8 9.500c2-1.700 5.500-1.900 8 0') },
  crown: { name: 'Monarch', hue: '#ffd75e', pic: F('M2 6.500l5.200 4.300L12 3l4.800 7.800L22 6.500l-2 11.500H4z') + F('M4 19.500h16v2.500H4z'), tip: 'The monarch draws a card at their end step. Whoever deals them combat damage with a creature takes it.' },
  lead: { name: 'Initiative', hue: '#c9a6ff', pic: S('M5 22V9a7 7 0 0 1 14 0v13M2.500 22h19') + '<circle cx="14.500" cy="14.500" r="1.500"/>', tip: 'The initiative. Whoever deals this player combat damage with a creature takes it.' },
};
export const RING = ['Your Ring-bearer is legendary and can\u2019t be blocked by creatures with greater power.', 'When it attacks, draw a card, then discard a card.', 'When a creature blocks it, that creature\u2019s controller sacrifices it at end of combat.', 'When it deals combat damage to a player, each opponent loses 3 life.'];
export const icon = k => '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (MARKS[k] ? MARKS[k].pic : '<circle cx="12" cy="12" r="8"/>') + '</svg>';
export const markName = k => (MARKS[k] && MARKS[k].name) || k;
/** How much of it a seat has. */
export const held = (s, p, k) => (k === 'ring' ? s.seats[p].ring || 0 : k === 'crown' || k === 'lead' ? +(s[k] === p) : s.seats[p].counters[k] || 0);
/** The move that gives or takes one. */
export const giving = (k, p, d) => (k === 'ring' ? { t: 'tempt', seat: p, d } : k === 'crown' || k === 'lead' ? { t: 'title', what: k, seat: p, off: d < 0 } : { t: 'seatCounter', name: k, seat: p, d });
/** Is this creature its controller's Ring-bearer? It stops being one when someone else takes it. */
export const bearer = c => c.bear != null && c.bear === c.c;
