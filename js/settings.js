// Settings: game options, what the app does, sharing it, and about it.
import { $, esc, toast, modal, closeModal } from './ui.js';
import { play, setVolume } from './sound.js';
import { TUNES, setMusic, sample } from './music.js';
import { APP_VERSION, APP_URL, MAKER } from './config.js';

/** Game options. The table reads these as it plays. */
export const opt = Object.assign({ stopAtUpkeep: false, stackAll: false, manualDraw: false, mine: false, auto: true, show: 2, zoom: 1, pace: 1, snd: 2, mus: 2, tune: 'mix', hush: false }, JSON.parse(localStorage.getItem('gf_opts') || '{}'));
export const keepOpts = () => { localStorage.setItem('gf_opts', JSON.stringify(opt)); loud(); };
/** The volumes, unless everything is muted with the speaker button. */
const loud = () => { setVolume(opt.hush ? 0 : opt.snd); setMusic(opt.hush ? 0 : opt.mus, opt.tune); };
loud();

const TICKS = [['auto', 'Skip when I can\u2019t respond', 'With no answer in your hand or on your board, their spells and attacks are shown and then carry on. If in doubt, the game stops.'], ['mine', 'Only stop me for things that affect me', 'Off, you can also respond when they target each other.'], ['stackAll', 'Use the stack for every spell', 'Off, your permanents resolve right away.'], ['stopAtUpkeep', 'Stop at upkeep each turn', 'For upkeep triggers.'], ['manualDraw', 'Draw by hand every turn', 'Off, cards are drawn for you after turn one.']];
const FEATURES = [
  ['Your Archidekt decks', 'Public decks appear on their own, in your folders, and update every six hours. Hide the folders you don\u2019t want to see. You can also paste a decklist.'],
  ['Opponents that play back', 'Up to three, each piloting a real deck with its commander. They attack, block, counter your spells and remove your cards. A shield, scales or a flame by their name shows how boldly they play.'],
  ['Time to respond', 'The game waits for you on their spells and attacks. Counter it, block it, or let it happen. With nothing to respond with, it carries on for you.'],
  ['Aim your spells', 'Choose what a spell or ability targets, see the arrow, and set X. Common effects then happen for you, and the game tells you what\u2019s left to do.'],
  ['Goad and forced attacks', 'Goad a creature, or choose who it has to attack. Opponents follow it, even when it\u2019s a bad attack for them.'],
  ['Big card moments', 'Every card played takes the middle of the screen before it lands on its player\u2019s board.'],
  ['Music and sound', 'Original tunes in the style of 80s, 90s and 2000s role-playing games, with a battle theme when your life runs low. Cards, spells, combat and dice have their own sounds. Set each volume in Settings, or mute it all with the speaker button on the table.'],
  ['You choose their decks', 'Pick a deck for each opponent, or let them draw one at random from the decks you allow.'],
  ['Commander precons', 'Play against any official precon, or let an opponent pick one at random. You can play them yourself too.'],
  ['The full table', 'Mulligans, the stack, tokens, counters, attachments, dice, and commander tax and damage.'],
  ['Dice and counters', 'Counters are little dice you can click. Roll a die or flip a coin, and it\u2019s thrown across the table.'],
  ['Undo', 'Take back any move, as far back as you like. Your game is saved, so you can close the page and resume later.'],
  ['Shortcuts', 'Nearly everything has a key. Press ? during a game to see them.'],
];
const volume = (id, name) => '<label>' + name + '<select id="' + id + '">' + ['Off', 'Quiet', 'Normal', 'Loud'].map((n, k) => '<option value="' + k + '"' + (k === (opt.hush ? 0 : opt[id]) ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
const PAGES = {
  Options: () => volume('mus', 'Music') + '<label>Music at the table<select id="tune"><option value="mix">A mix of all three</option>' + Object.entries(TUNES).filter(x => x[1].scene === 'table').map(([k, t]) => '<option value="' + k + '"' + (k === opt.tune ? ' selected' : '') + '>' + t.name + ' (' + t.era + ')</option>').join('') + '</select></label>' + volume('snd', 'Sound effects') + '<label>Opponent speed<select id="pace">' + ['Slow', 'Normal', 'Fast'].map((n, k) => '<option value="' + k + '"' + (k === opt.pace ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><label>Show played cards big<select id="show">' + ['Off', 'Spells only', 'Spells and lands'].map((n, k) => '<option value="' + k + '"' + (k === opt.show ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label><label>Enlarge the card I point at<select id="zoom">' + ['Off', 'While I hold Z', 'Always'].map((n, k) => '<option value="' + k + '"' + (k === opt.zoom ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>' + TICKS.map(([k, n, why]) => '<label class="tick opt"><input type="checkbox" data-opt="' + k + '"' + (opt[k] ? ' checked' : '') + '><span>' + n + '<small>' + why + '</small></span></label>').join(''),
  Features: () => '<dl>' + FEATURES.map(([n, t]) => '<dt>' + n + '</dt><dd>' + t + '</dd>').join('') + '</dl>',
  Share: () => '<p>Send this link to anyone who plays. It opens in a web browser on a computer, with nothing to install and no account.</p><div class="link"><input id="url" readonly aria-label="Link to Goldfish" value="' + esc(APP_URL) + '"><button class="go" data-do="copy">Copy link</button></div>' + (navigator.share ? '<div><button data-do="send">Share another way\u2026</button></div>' : '') + '<p class="soft">Friends see the same Archidekt decks you do. Games, options and pasted decks stay in each person\u2019s own browser.</p>',
  About: () => '<p class="name">gold<i>fish</i></p><p>Goldfishing is playing a deck against nobody to see how it runs. This goldfish plays back.</p><p>Created by <b>' + esc(MAKER) + '</b><br><span class="soft">Version ' + APP_VERSION + '</span></p><p class="soft">Card data and images come from Scryfall, decks from Archidekt, precon decklists from MTGJSON. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. \u00a9Wizards of the Coast LLC.</p>',
};
/** One page of settings, for the home screen. */
export const settingsPage = n => PAGES[n]();
/** What the buttons and choices on those pages do. root holds the page. */
export const pageDo = root => ({
  copy: async () => { try { await navigator.clipboard.writeText(APP_URL); } catch (e) { $('#url', root).select(); if (!document.execCommand('copy')) return toast('Couldn\u2019t copy. Select the link and copy it.'); } toast('Link copied'); },
  send: () => navigator.share({ title: 'Goldfish', text: 'Playtest your Magic decks against opponents that play back.', url: APP_URL }).catch(e => { if (e.name !== 'AbortError') toast('Couldn\u2019t share. Copy the link instead.'); }),
});
/** Keeps a changed option. False when t isn't one. */
export function optionChanged(t) { if (/^(snd|mus)$/.test(t.id) && opt.hush) { opt.hush = false; opt[t.id === 'snd' ? 'mus' : 'snd'] = 0; } if (t.id === 'tune') opt.tune = t.value; else if (/^(pace|zoom|show|snd|mus)$/.test(t.id)) opt[t.id] = +t.value; else if (t.dataset.opt) opt[t.dataset.opt] = t.checked; else return false; keepOpts(); if (t.id === 'snd') play('turn'); if (t.id === 'tune' && !opt.hush) sample(opt.tune); return true; }
/** Opens settings over a game. changed() runs after an option changes. */
export function openSettings(changed, page) {
  const go = n => { m.querySelectorAll('[data-page]').forEach(b => { if (b.dataset.page === n) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); const s = $('.page', m); s.innerHTML = '<h2>' + n + '</h2>' + PAGES[n](); s.scrollTop = 0; };
  const m = modal('<nav aria-label="Settings">' + Object.keys(PAGES).map(n => '<button class="plain" data-do="page" data-page="' + n + '">' + n + '</button>').join('') + '<button data-do="close">Done</button></nav><section class="page"></section>', {
    page: b => go(b.dataset.page),
    copy: () => pageDo(m).copy(), send: () => pageDo(m).send(),
  });
  m.classList.add('settings'); m.setAttribute('aria-label', 'Settings'); go(page || 'Options'); $('[aria-current]', m).focus();
  m.onfocusin = e => { if (e.target.id === 'url') e.target.select(); };
  m.onchange = e => { if (optionChanged(e.target) && changed) changed(); };
}
