// Small pictures used on more than one screen.
const TEMPER = [
  ['Cautious', '<path d="M12 2 4 5v6.500c0 5 3.400 8.700 8 10.500 4.600-1.800 8-5.500 8-10.500V5z"/>'],
  ['Balanced', '<path d="M12 3v18M7.500 21h9M4.500 7h15M4.500 7 1.800 14.200a3 3 0 0 0 5.400 0zM19.500 7l-2.700 7.200a3 3 0 0 0 5.400 0z" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>'],
  ['Reckless', '<path d="M12.500 1.500c.8 4.300 6.500 6.800 6.500 13A7 7 0 0 1 5 14.500c0-3 1.500-4.800 2.900-6.200.2 1.700.8 2.800 1.900 3.300C9.500 8 10.300 4.500 12.500 1.500z"/>'],
];
const INTER = ['Rarely interacts', 'Some interaction', 'Lots of interaction'];
export const TEMPERS = TEMPER.map(x => x[0]);
const pic = k => '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + TEMPER[k][1] + '</svg>';
/** How an opponent plays, as a badge: a shield, scales or a flame. Pointing at it says the rest. */
export const temper = bot => { const k = TEMPER[bot.aggro] ? bot.aggro : 1, t = TEMPER[k][0] + '. ' + INTER[bot.inter == null ? 1 : bot.inter]; return '<span class="temper t' + k + '" role="img" aria-label="' + t + '" title="' + t + '">' + pic(k) + '</span>'; };
/** Picking how an opponent plays. */
export const temperPick = (name, v) => '<fieldset class="ag"><legend>Style</legend><div>' + TEMPER.map((x, k) => '<label class="t' + k + '"><input type="radio" name="' + name + '" value="' + k + '"' + (k === +v ? ' checked' : '') + '>' + pic(k) + '<span>' + x[0] + '</span></label>').join('') + '</div></fieldset>';
/** On a goaded creature: a burst with an exclamation mark. */
export const goaded = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 .5l3 4.300 5-1.300-.7 5.200 4.200 3.300-4.200 3.300.7 5.200-5-1.300-3 4.300-3-4.300-5 1.300.7-5.200L.5 12l4.200-3.300L4 3.500l5 1.300z"/><path d="M12 7v5.500M12 16.300v.2" stroke="#0b0d10" stroke-width="2.600" stroke-linecap="round"/></svg>';
/** On a creature that has to attack someone. */
export const driven = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 5l7 7-7 7"/></svg>';
