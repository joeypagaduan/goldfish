// The tutorial: a short practice game on a real table, with someone pointing. It's never saved, so a game in progress stays as it was.
import { $, modal, closeModal } from './ui.js';
import { touch, compact, fingered } from './touch.js';
import { newGame } from './engine.js';
import { botSeat } from './bot.js';
import { openTable, closeTable, peekTable } from './table.js';

const S = 'https://cards.scryfall.io/normal/front/', mk = (id, name, cost, cmc, type, text, p, q) => ({ id: id, name: name, cost: cost, cmc: cmc, type: type, text: text, p: p || null, q: q || null, loyalty: null, img: S + id[0] + '/' + id[1] + '/' + id + '.jpg', colors: '' });
const CARDS = { forest: mk('2e781bfd-f8cb-4d20-b977-4359f3a21311', 'Forest', '', 0, 'Basic Land \u2014 Forest', '({T}: Add {G}.)'), mountain: mk('85177bd7-6c50-48da-b692-ae5fe7bd357c', 'Mountain', '', 0, 'Basic Land \u2014 Mountain', '({T}: Add {R}.)'), swamp: mk('b233b117-9369-45c1-80c5-cc857386b6be', 'Swamp', '', 0, 'Basic Land \u2014 Swamp', '({T}: Add {B}.)'),
  bears: mk('409f9b88-f03e-40b6-9883-68c14c37c0de', 'Grizzly Bears', '{1}{G}', 2, 'Creature \u2014 Bear', '', '2', '2'), bolt: mk('7673784e-db4b-43a1-8d55-1bb9fc1e284f', 'Lightning Bolt', '{R}', 1, 'Instant', 'Lightning Bolt deals 3 damage to any target.'), maw: mk('bee08d2f-e875-473c-adc6-8dc286792ab5', 'Colossal Dreadmaw', '{4}{G}{G}', 6, 'Creature \u2014 Dinosaur', 'Trample', '6', '6'), corpse: mk('053b59b4-a22c-4228-aadc-ae9da6bb465e', 'Walking Corpse', '{1}{B}', 2, 'Creature \u2014 Zombie', '', '2', '2') };
/** Both decks, stacked so the lesson always goes the same way: you have two lands out, and the opponent a creature. */
export function lessonGame() {
  const C = Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [k, c.id])), defs = Object.fromEntries(Object.values(CARDS).map(c => [c.id, c]));
  const mine = [C.forest, C.mountain, C.forest, C.bears, C.bolt, C.maw, C.mountain, C.forest, C.maw, C.mountain, C.forest, C.maw].concat(Array(24).fill(C.forest)), theirs = [C.swamp, C.swamp, C.corpse].concat(Array(33).fill(C.swamp));
  const s = newGame([{ name: 'You', kind: 'deck', deck: { commanders: [], main: mine } }, botSeat({ name: 'Practice opponent', commanders: [], main: theirs, cards: defs }, 0, 0, false)], { format: 'sixty', life: 20, seed: 7, first: 0, skipFirstDraw: true });
  // out of the shuffle and into place
  const lay = (p, out, hand, deck) => { const q = s.seats[p], left = q.hand.concat(q.library), take = d => { const k = left.findIndex(i => s.cards[i].d === d); return left.splice(k, 1)[0]; }, set = (l, z) => l.map(take).map(i => { s.cards[i].z = z; return i; }); q.battlefield = set(out, 'battlefield'); q.hand = set(hand, 'hand'); q.library = set(deck, 'library').concat(left); left.forEach(i => { s.cards[i].z = 'library'; }); q.battlefield.forEach(i => { s.cards[i].since = -1; }); };
  lay(0, [C.forest, C.mountain], [C.forest, C.mountain, C.forest, C.bears, C.bolt, C.maw, C.forest], [C.mountain, C.forest, C.maw]); lay(1, [C.swamp, C.swamp, C.corpse], Array(7).fill(C.swamp), []);
  return { state: s, defs: defs, toks: [[], []], lesson: true };
}
const named = (z, n) => [...document.querySelectorAll(z + ' .card')].find(e => { const i = $('img', e); return (i && i.alt === n) || e.textContent.includes(n); }), count = (s, p, n) => s.seats[p].battlefield.filter(i => (CARDS_[s.cards[i].d] || {}).name === n).length, CARDS_ = Object.fromEntries(Object.values(CARDS).map(c => [c.id, c])), at = (s, n) => Object.values(s.cards).find(c => c.o === 0 && c.d === CARDS[n].id);
/** The steps. on: what to point at. until: what moves the lesson along by itself; without it there's a Next button. */
export const STEPS = [
  { on: () => $('.dlg [data-do=keep]'), say: 'This is a practice game, already a few turns in. You start with seven cards. Click <b>Keep</b>.', below: true, until: t => t.state.started },
  { on: () => (touch() ? named('#hd', 'Grizzly Bears') : $('#pv')), say: 'Point at any card to read it here. Hold <kbd>Z</kbd> to make it even bigger.', tap: 'Press and hold any card to read it, and to see what it can do. Close it again with the \u00d7.' },
  { on: () => named('#hd', 'Forest'), say: 'Your hand is down here. Click a <b>Forest</b> to play it.', until: t => t.state.seats[0].battlefield.length > 2 },
  { on: () => named('#hd', 'Grizzly Bears'), say: 'Now click <b>Grizzly Bears</b> to cast it. You keep track of mana yourself: click a land to tap it, if you like.', until: t => count(t.state, 0, 'Grizzly Bears') > 0, wait: t => t.state.stack.length > 0 && (touch() ? 'It\u2019s waiting on the stack. Tap <b>Resolve</b>.' : 'It\u2019s waiting on the stack. Press <kbd>Space</kbd> to let it resolve.') },
  { on: () => $('#nx'), say: 'New creatures can\u2019t attack until your next turn. Click <b>Next turn</b> at the bottom right, or press <kbd>N</kbd>. The big button above it goes one phase at a time.', tap: 'New creatures can\u2019t attack until your next turn. Tap <b>Next turn</b> at the bottom right. The big button above it goes one phase at a time.', until: t => t.state.turn.n > 1 || t.state.turn.seat !== 0 },
  { on: () => (compact() && $('.tab_')) || $('.opp') || $('#ot'), say: 'Your opponent plays now. If the game stops to ask you something, <kbd>Space</kbd> lets it happen.', tap: 'Your opponent plays now, and a note says what they do. If the game stops to ask you something, the orange button lets it happen.', until: t => t.state.turn.seat === 0 && t.state.turn.n > 1 },
  { on: t => (t.aiming ? named('.opp', 'Walking Corpse') : named('#hd', 'Lightning Bolt')), say: 'Your turn again. Cards untap and you draw by yourself. Click <b>Lightning Bolt</b>.', until: t => { const c = at(t.state, 'bolt'); return c.z !== 'hand' && !t.aiming; }, wait: t => t.aiming && 'Now click what it should hit: their <b>Walking Corpse</b>.' },
  { on: () => $('.stack [data-do=resolve]') || $('.stack'), say: 'Your spell is on the stack, where players can respond to it. Press <kbd>Space</kbd> to resolve it.', tap: 'Your spell is on the stack, where players can respond to it. Tap <b>Resolve</b>.', until: t => !t.state.stack.length && at(t.state, 'bolt').z !== 'stack' },
  { on: () => $('.phases [data-v=combat]'), say: 'Time to attack. Click <b>Combat</b>, the crossed swords at the bottom right.', until: t => t.state.turn.phase === 'combat' || !!t.state.turn.fought },
  { on: t => (t.picked ? $('[data-do=attack]') : named('.mine', 'Grizzly Bears')), say: 'Press on <b>Grizzly Bears</b> and drag the lightning to your opponent\u2019s board.', until: t => !!t.state.combat || !!t.state.turn.fought, wait: t => t.picked > 0 && (touch() ? 'Now tap <b>Attack</b>.' : 'Now click <b>Attack</b>, or press <kbd>Space</kbd>.') },
  { on: () => $('[data-do=damage]') || $('#ft'), say: 'They get to block first. Then press <kbd>Space</kbd> to deal the damage.', tap: 'They get to block first. Then tap the orange button to deal the damage.', until: t => !t.state.combat },
  { on: () => $('.undo'), say: 'Changed your mind? Click <b>Undo</b>. You can go back as far as you like.', until: t => t.undone > 0 },
  { on: () => named('.mine', 'Forest') || $('.mine'), say: 'For anything the game doesn\u2019t do by itself, <b>right-click a card</b>: counters, tokens, moving it and more. Try it.', tap: 'For anything the game doesn\u2019t do by itself, <b>press and hold a card</b>: counters, moving it and more. Try it.', until: () => !$('#menu').hidden },
  { on: () => null, say: 'That\u2019s it! Press <kbd>?</kbd> in a game to see every shortcut. You can take this tutorial again from Settings.', tap: 'That\u2019s it! The menu at the top (<b>Menu</b>, or <b>More</b> on a big tablet) has everything else. You can take this tutorial again from Settings.', last: true },
];

/** Starts the lesson. done(finished) runs when it ends, is skipped, or the player quits the table. */
export function startLesson(done) {
  let k = 0, timer = 0, over = false, since = 0; const box = document.createElement('div'), ring = document.createElement('div'); box.id = 'coach'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Tutorial'); ring.id = 'coachring';
  const stop = finished => { if (over) return; over = true; clearInterval(timer); box.remove(); ring.remove(); $('#menu').hidden = true; closeModal(); closeTable(); done(finished); }, go = n => { k = n; since = Date.now(); shown = ''; look(); };
  let shown = '';
  function look() {
    if (over) return; const t = peekTable(); if (!t || !t.lesson) { over = true; clearInterval(timer); box.remove(); ring.remove(); return; } const s = STEPS[k]; if (s.until && Date.now() - since > 500 && s.until(t)) return go(k + 1);
    const w = s.wait && s.wait(t), text = (w && touch() ? fingered(w) : w) || (touch() && (s.tap || fingered(s.say))) || s.say; if (text !== shown) { shown = text; box.innerHTML = '<p aria-live="polite">' + text + '</p><div class="row"><small>' + (k + 1) + ' of ' + STEPS.length + '</small>' + (s.last ? '<button class="go" data-c="end">Finish</button>' : (s.until ? '<button class="plain" data-c="next">Skip this step</button>' : '<button class="go" data-c="next">Next</button>') + '<button class="plain" data-c="quit">End tutorial</button>') + '</div>'; }
    const e = s.on(t), r = e && e.isConnected ? e.getBoundingClientRect() : null, W = box.offsetWidth, H = box.offsetHeight, gap = 16; ring.hidden = !r || !r.width; if (!r || !r.width) { box.style.left = (innerWidth - W) / 2 + 'px'; box.style.top = Math.max(20, innerHeight * .3) + 'px'; return; }
    ring.style.cssText = 'left:' + (r.left - 5) + 'px;top:' + (r.top - 5) + 'px;width:' + (r.width + 10) + 'px;height:' + (r.height + 10) + 'px';
    // above, below, or beside it: wherever it fits
    const x = Math.max(12, Math.min(innerWidth - W - 12, r.left + r.width / 2 - W / 2)), up = r.top - H - gap, down = r.bottom + gap, mid = Math.max(12, Math.min(innerHeight - H - 12, r.top + r.height / 2 - H / 2)); const [a, b] = up > 12 && !(s.below && down + H < innerHeight - 12) ? [x, up] : down + H < innerHeight - 12 ? [x, down] : r.right + gap + W < innerWidth - 12 ? [r.right + gap, mid] : r.left - gap - W > 12 ? [r.left - gap - W, mid] : [innerWidth - W - 12, 70]; box.style.left = a + 'px'; box.style.top = b + 'px';
  }
  box.onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; if (b.dataset.c === 'next') { // the opening hand has to be kept before anything else can happen
    if (k === 0) { const y = $('.dlg [data-do=keep]'); if (y) y.click(); } else go(k + 1); return; } stop(b.dataset.c === 'end'); };
  openTable(lessonGame(), () => stop(false)); document.body.append(ring, box); go(0); timer = setInterval(look, 150);
}
/** Asks someone new whether they'd like it. */
export const offerLesson = (yes, no) => { let took = false; modal('<h2>New to Goldfish?</h2><p>Play a few turns of a practice game, and we\u2019ll point out how everything works. It only takes a few minutes.</p><p class="soft">You can take it any time from Settings.</p><div class="row"><button class="go" data-do="yes">Show me how</button><button data-do="close">Skip</button></div>', { yes: () => { took = true; closeModal(); yes(); } }, { onclose: () => { if (!took) no(); } }); };
