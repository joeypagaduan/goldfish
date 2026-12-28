// The opening screen's cartoon: a goldfish wizard in a bowl, holding five cards. Drawn here, so it needs no download.
const L = '#14262b', card = (deg, paper, pic) => '<g transform="translate(320 590) rotate(' + deg + ') translate(0 -132)"><rect x="-33" y="-47" width="66" height="94" rx="9" fill="#fff6e0" stroke="' + L + '" stroke-width="6"/><rect x="-24" y="-38" width="48" height="58" rx="5" fill="' + paper + '"/><g transform="translate(0 -9)" stroke="' + L + '" stroke-width="3.500" stroke-linejoin="round" stroke-linecap="round">' + pic + '</g><path d="M-22 30h44" stroke="#14262b55" stroke-width="5" stroke-linecap="round"/></g>';
const PICS = {
  sun: '<path d="M0-21V21M-21 0H21M-15-15 15 15M15-15-15 15"/><circle r="11" fill="#ffe27a"/>',
  drop: '<path d="M0-20C8-8 14-1 14 7a14 13 0 0 1-28 0C-14-1-8-8 0-20Z" fill="#d9f3ff"/>',
  moon: '<path d="M7-19A19 19 0 1 0 17 9 15 15 0 0 1 7-19Z" fill="#e6dcf5"/>',
  flame: '<path d="M2-22C4-10 16-6 15 7A15 14 0 0 1-15 7C-15-2-8-4-8-12-3-9-1-6 0-3 4-9 4-15 2-22Z" fill="#ffd15c"/>',
  leaf: '<path d="M-15 17C-20-8-2-20 18-19 19 2 8 19-15 17Z" fill="#d8f59a"/><path d="M-17 20 6-7" fill="none"/>',
};
const star = (x, y, r, c) => '<path transform="translate(' + x + ' ' + y + ') scale(' + r + ')" d="M0-10 2.900-3.500 10-3 4.500 1.500 6.200 8.500 0 4.700-6.200 8.500-4.500 1.500-10-3-2.900-3.500Z" fill="' + c + '" stroke="' + L + '" stroke-width="' + 4 / r + '" stroke-linejoin="round"/>';
const eye = x => '<g class="eye" style="transform-origin:' + x + 'px 338px"><ellipse cx="' + x + '" cy="338" rx="37" ry="41" fill="#fff" stroke="' + L + '" stroke-width="7"/><g class="pupil"><ellipse cx="' + x + '" cy="342" rx="19" ry="23" fill="' + L + '"/><circle cx="' + (x + 7) + '" cy="332" r="8" fill="#fff"/><circle cx="' + (x - 7) + '" cy="353" r="4" fill="#fff"/></g></g>';
const bubble = (x, r, d) => '<circle class="bub" style="animation-delay:-' + d + 's" cx="' + x + '" cy="500" r="' + r + '" fill="#ffffff40" stroke="#fff" stroke-width="4"/>';

export const SCENE = '<svg class="scene" viewBox="40 0 560 640" role="img" aria-label="A cartoon goldfish in a wizard hat, sitting in a fishbowl and holding a hand of cards">' +
  '<defs><clipPath id="inbowl"><path d="M180 187A215 215 0 1 0 460 187Z"/></clipPath></defs>' +
  '<ellipse cx="320" cy="585" rx="235" ry="26" fill="#0003"/><path d="M205 560H435L452 590H188Z" fill="#e5533d" stroke="' + L + '" stroke-width="8" stroke-linejoin="round"/>' +
  // the bowl, back to front: glass, back of the rim, water, fish, hat, front of the rim
  '<path d="M180 187A215 215 0 1 0 460 187Z" fill="#d6fbf4" fill-opacity=".38"/><path d="M180 187a140 22 0 0 1 280 0" fill="none" stroke="' + L + '" stroke-width="8"/>' +
  '<g clip-path="url(#inbowl)"><path d="M60 262q32-18 65 0t65 0 65 0 65 0 65 0 65 0 65 0 65 0V600H60Z" fill="#37bdc4"/><path d="M60 300q32-18 65 0t65 0 65 0 65 0 65 0 65 0 65 0 65 0V600H60Z" fill="#23a3ae"/>' +
  '<path d="M100 525Q200 492 320 520T545 510V600H100Z" fill="#f6d28b" stroke="' + L + '" stroke-width="6"/><path d="M150 530C120 480 165 460 145 405M172 530C190 490 165 470 185 435" fill="none" stroke="' + L + '" stroke-width="20" stroke-linecap="round"/><path d="M150 530C120 480 165 460 145 405M172 530C190 490 165 470 185 435" fill="none" stroke="#57c46a" stroke-width="9" stroke-linecap="round"/>' + bubble(500, 9, 1) + bubble(478, 6, 3.4) + bubble(160, 7, 4.6) + '</g>' +
  '<g class="fish"><g class="tail"><path d="M420 400C455 330 500 318 512 345 520 365 505 380 500 392 520 400 528 425 508 438 480 450 445 440 418 430Z" fill="#ff7a1f" stroke="' + L + '" stroke-width="8" stroke-linejoin="round"/><path d="M455 392 488 362M458 410 496 418" stroke="' + L + '" stroke-width="5" stroke-linecap="round"/></g>' +
  '<ellipse cx="320" cy="385" rx="132" ry="122" fill="#ff9440" stroke="' + L + '" stroke-width="8"/><path d="M206 425A122 112 0 0 0 434 425 150 90 0 0 1 206 425Z" fill="#ff7a1f"/><path d="M230 318a108 100 0 0 1 40-32" fill="none" stroke="#ffd0a3" stroke-width="11" stroke-linecap="round"/>' +
  '<ellipse cx="226" cy="392" rx="20" ry="12" fill="#ff6a5a"/><ellipse cx="414" cy="392" rx="20" ry="12" fill="#ff6a5a"/>' + eye(274) + eye(366) +
  '<path d="M232 296 292 306M408 286 350 304" stroke="' + L + '" stroke-width="10" stroke-linecap="round"/><path d="M272 392Q325 426 372 388 366 438 324 438 284 438 272 392Z" fill="#7d2130" stroke="' + L + '" stroke-width="7" stroke-linejoin="round"/><path d="M304 425q15-7 32 0" stroke="#ff8a80" stroke-width="9" stroke-linecap="round" fill="none"/>' +
  '<g class="hat"><path d="M232 284C262 210 268 130 330 62 352 40 398 48 408 76 382 74 372 92 374 116 380 180 396 236 410 276Z" fill="#6a4fd0" stroke="' + L + '" stroke-width="8" stroke-linejoin="round"/><path d="M247 245Q325 280 398 236L410 276Q320 312 232 284Z" fill="#ffd15c" stroke="' + L + '" stroke-width="7" stroke-linejoin="round"/><path d="M190 292C200 262 236 272 320 282 400 270 440 252 452 278 458 304 390 316 320 316 250 316 184 316 190 292Z" fill="#7d63e6" stroke="' + L + '" stroke-width="8" stroke-linejoin="round"/>' + star(322, 178, 1.9, '#ffe27a') + star(346, 112, 1, '#ffe27a') + star(290, 226, .9, '#ffe27a') + '</g>' +
  '<g transform="translate(320 600) scale(.85) translate(-320 -590)">' + card(-38, '#f7cf4d', PICS.sun) + card(-19, '#4fa9ea', PICS.drop) + card(0, '#7a6796', PICS.moon) + card(19, '#ee5f45', PICS.flame) + card(38, '#4fae5c', PICS.leaf) + '</g>' +
  '<g fill="#ff9440" stroke="' + L + '" stroke-width="8" stroke-linejoin="round"><path transform="translate(226 502) scale(.7) translate(-214 -478)" d="M196 440C160 450 152 490 176 506 200 520 240 512 252 496 262 480 236 470 230 462 222 450 214 436 196 440Z"/><path transform="translate(414 502) scale(.7) translate(-426 -478)" d="M444 440C480 450 488 490 464 506 440 520 400 512 388 496 378 480 404 470 410 462 418 450 426 436 444 440Z"/></g></g>' +
  '<path d="M180 187A215 215 0 1 0 460 187" fill="none" stroke="' + L + '" stroke-width="10"/><path d="M180 187a140 22 0 0 0 280 0" fill="none" stroke="' + L + '" stroke-width="16"/><path d="M180 187a140 22 0 0 0 280 0" fill="none" stroke="#e9fffb" stroke-width="6"/>' +
  '<path d="M136 300A190 190 0 0 0 134 400M145 432a190 190 0 0 0 9 20" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".85"/>' +
  // a twenty-sided die on the table
  '<g transform="translate(108 568)" stroke="' + L + '" stroke-width="6" stroke-linejoin="round"><path d="M0-44 38-22V22L0 44-38 22V-22Z" fill="#e5533d"/><path d="M0-26 25 16H-25Z" fill="#ff7d66"/><path d="M0-44V-26M38-22 0-26-38-22M38 22 25 16 38-22M-38 22-25 16-38-22M0 44 25 16M0 44-25 16" fill="none"/><text y="11" text-anchor="middle" font-size="21" font-weight="900" fill="#fff" stroke-width="0" style="font-family:Figtree,sans-serif">20</text></g></svg>';

/** The fish watches the pointer. */
document.addEventListener('pointermove', e => {
  const s = document.querySelector('.scene'); if (!s) return;
  const r = s.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height * .53, k = Math.min(1, Math.hypot(x, y) / 260), a = Math.atan2(y, x);
  s.style.setProperty('--px', (Math.cos(a) * 12 * k).toFixed(1) + 'px'); s.style.setProperty('--py', (Math.sin(a) * 12 * k).toFixed(1) + 'px');
});
