// Settings: game options, what the app does, sharing it, and about it.
import { sleevePage, sleeveDo } from './sleeves.js';
import { $, esc, toast, modal, closeModal } from './ui.js';
import { play, setVolume } from './sound.js';
import { TUNES, setMusic, sample } from './music.js';
import { deviceBox } from './devices.js';
import { APP_VERSION, APP_URL, MAKER } from './config.js';
import { touch, compact, fingers, installPage, fillSwitch } from './touch.js';

/** Game options. The table reads these as it plays. */
const START = { follow: true, wall: false, stopAtUpkeep: false, stackAll: false, manualDraw: false, sharedAuto: false, autotap: true, heap: false, mine: false, auto: true, show: 2, zoom: 1, pace: 1, tune: 'mix', trig: 2, prio: 0, reply: 1, every: false, peek: false, hush: false, mixer: true, mainOn: true, fxOn: true, bgOn: true, bgLive: false };
export const opt = Object.assign({}, START, JSON.parse(localStorage.getItem('gf_opts') || '{}'));
/** Volumes from 0 to 100. Before 0.10 there were four steps, 0 to 3. */
opt.vol = Object.assign({ main: 100, fx: 70, bg: 70, talk: 100 }, opt.vol || Object.fromEntries([['fx', opt.snd], ['bg', opt.mus]].filter(x => x[1] != null).map(([k, v]) => [k, [0, 45, 70, 100][v]]))); delete opt.snd; delete opt.mus;
/** Effects and music can each be off. Music has a setting of its own for games with friends, where it starts off so you can talk. */
let friends = false; const switchOf = k => ({ main: 'mainOn', fx: 'fxOn', bg: friends ? 'bgLive' : 'bgOn' })[k], isOn = k => !switchOf(k) || opt[switchOf(k)];
/** Sitting down at a table with friends, or leaving it. */
export function withFriends(v) { friends = v; loud(); showVolumes(); }
/** Our ears hear a slider's middle as half as loud when the sound is really about a quarter. */
/** Main's switch is for the game's own sounds. Friends' voices only follow the volumes. */
const gain = k => (opt.hush || !isOn(k) || (k !== 'talk' && !opt.mainOn) ? 0 : Math.pow(opt.vol.main / 100, 2) * Math.pow(opt.vol[k] / 100, 2)), loud = () => { setVolume(gain('fx')); setMusic(gain('bg'), opt.tune); talk.changed(); };
/** Friends' voices: whether you're in voice chat, how loud they are, and what to do when that changes (voice.js). */
export const talk = { on: false, gain: () => gain('talk'), changed: () => {} };
export const keepOpts = () => { localStorage.setItem('gf_opts', JSON.stringify(opt)); loud(); };
/** Nothing can be heard: muted, or turned all the way down. */
export const silent = () => opt.hush || !opt.vol.main || !((opt.mainOn && ((isOn('fx') && opt.vol.fx) || (isOn('bg') && opt.vol.bg))) || (talk.on && opt.vol.talk));
/** Your settings have arrived from another computer, or someone else has signed in. */
export function reloadOpts() { const o = JSON.parse(localStorage.getItem('gf_opts') || '{}'); Object.assign(opt, START, o, { vol: Object.assign({ main: 100, fx: 70, bg: 70, talk: 100 }, o.vol) }); loud(); }
loud();

/* ---------- the volume sliders: in settings and beside the game, always showing the same ---------- */
const VOL = [['main', 'Main'], ['fx', 'FX'], ['bg', 'Background'], ['talk', 'Voices']], fill = v => '--v:' + v + '%';
export const mixer = (voices = true) => '<div class="mixer' + (opt.hush ? ' hushed' : '') + (opt.mainOn ? '' : ' mainoff') + '">' + VOL.filter(x => voices || x[0] !== 'talk').map(([k, n]) => '<div class="vol' + (isOn(k) ? '' : ' off_') + '"><span>' + n + '</span>' + (switchOf(k) ? '<input type="checkbox" class="switch" data-switch="' + k + '" aria-label="' + n + ' on"' + (isOn(k) ? ' checked' : '') + '>' : '<i></i>') + '<input type="range" aria-label="' + n + ' volume" min="0" max="100" step="5" data-vol="' + k + '" value="' + opt.vol[k] + '" style="' + fill(opt.vol[k]) + '"><output>' + opt.vol[k] + '</output></div>').join('') + '</div>';
/** Brings every slider and speaker button on the page up to date. */
export function showVolumes() {
  document.querySelectorAll('[data-vol]').forEach(x => { const v = opt.vol[x.dataset.vol]; x.value = v; x.style.cssText = fill(v); x.nextElementSibling.textContent = v; }); document.querySelectorAll('[data-switch]').forEach(x => { x.checked = isOn(x.dataset.switch); x.parentNode.classList.toggle('off_', !x.checked); }); document.querySelectorAll('[data-opt=bgLive]').forEach(x => { x.checked = opt.bgLive; }); document.querySelectorAll('.mixer').forEach(x => { x.classList.toggle('hushed', opt.hush); x.classList.toggle('mainoff', !opt.mainOn); });
  document.querySelectorAll('[data-do=mute]').forEach(b => { b.outerHTML = speaker(b.className); });
}
export const speaker = cls => { const t = silent() ? 'Turn sound on' : 'Mute all sound'; return '<button type="button" class="' + cls + '" data-do="mute" title="' + t + '" aria-label="' + t + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.500l5 4v-13l-5 4z' + (silent() ? 'M16.500 9.500l5 5M21.500 9.500l-5 5' : 'M16 9.200a4 4 0 010 5.600M18.700 6.500a8 8 0 010 11') + '"/></svg></button>'; };
export function mute() { if (silent()) { opt.hush = false; opt.mainOn = true; if (!opt.vol.main) opt.vol.main = 100; if (!opt.vol.fx && !opt.vol.bg) opt.vol.fx = opt.vol.bg = 70; if (silent()) { opt.fxOn = true; opt.vol.fx = opt.vol.fx || 70; } } else opt.hush = true; keepOpts(); play('turn'); showVolumes(); }
if (typeof document !== 'undefined') {
  document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.vol; if (!k) return; opt.vol[k] = +e.target.value; opt.hush = false; if (switchOf(k)) opt[switchOf(k)] = true; loud(); showVolumes(); }); // moving a slider also turns it on
  document.addEventListener('pointerup', () => { const x = document.activeElement; if (x && x.matches('.side [data-vol], .side [data-switch]')) x.blur(); }); // so the game's keys work again
}

/** What each group of options is about, and what's in it. */
const PARTS = [['Your turn', ['autotap', 'stopAtUpkeep', 'manualDraw', 'sharedAuto', 'stackAll']], ['When the game waits for you', ['auto', 'mine', 'every']], ['Spectators', ['peek']]];
const TICKS = [['follow', 'Show the board of whoever is playing', 'When another player\u2019s turn starts or they do something, their board comes up. Off, you choose whose board you see. A board you choose yourself stays until the next turn.'], ['wall', 'Show every opponent\u2019s board at once', 'For big tablets. The cards get smaller. Phones always show one at a time.'], ['peek', 'Let people watching see my hand', 'For live games. Off, your hand is hidden from spectators. There\u2019s also a button beside your hand.'], ['every', 'Ask me about every trigger', 'With friends: off, a trigger only waits for you when it affects someone else. Small ones, such as losing 1 life, happen right away.'], ['auto', 'Skip when I can\u2019t respond', 'With no answer in your hand or on your board, their spells and attacks are shown and then carry on. If in doubt, you get the longer time.'], ['mine', 'Only stop me for things that affect me', 'Off, you can also respond when they target each other.'], ['autotap', 'Tap lands for me', 'When you cast a spell, lands are tapped to keep the best options for the rest of your hand. Lands you tap yourself first are used before others.'], ['heap', 'Stack tokens that are the same', 'Creature tokens that are exactly alike share one place on every board, with a number on them. Only on your screen. There\u2019s also a button beside your hand.'], ['stackAll', 'Use the stack for every spell', 'Off, your permanents resolve right away.'], ['stopAtUpkeep', 'Stop at my upkeep each turn', 'To cast something before you draw. For other players\u2019 steps, use the pause button under the steps.'], ['manualDraw', 'Draw by hand every turn', 'Off, cards are drawn for you after turn one.'], ['sharedAuto', 'Draw for me with a shared deck', 'Off, you draw for the turn yourself, so everyone can respond to what\u2019s on top first.']];
const FEATURES = [
  ['Your decks', [
    ['Your Archidekt decks', 'Type your Archidekt username once. Your public decks appear in their folders and stay up to date. Hide the folders you don\u2019t want to see.'],
    ['Decks from anywhere', 'Paste or open a list from Moxfield, TappedOut, Deckstats, MTGGoldfish, ManaBox, Arena, Magic Online and others.'],
    ['Commander precons', 'Play against any official precon, or let an opponent pick one at random. You can play them yourself too.'],
    ['Deck overview', 'See any deck\u2019s mana curve, colors, types, and how much ramp, card draw and removal it has. Click a bar to see the cards behind it.'],
    ['Practice opening hands', 'Draw hand after hand, and keep or mulligan. Goldfish counts your lands and how often you keep, next to the real odds.'],
    ['Favorites and folders', 'Heart the decks you love, and sort decks into folders of your own, one at a time or many at once.'],
    ['Sleeves', 'Put your own sleeves on your cards: the art of any Magic card, a picture of your own, or a plain color. Move and zoom it until it fits. The ones you make are kept in a collection in your account, so you can switch between them. Everyone at the table sees them. Until you choose one, your cards show your commander\u2019s art. They\u2019re on the Decks and Sleeves tab.'],
  ]],
  ['During a game', [
    ['The full table', 'Mulligans, the stack, tokens, counters, attachments, dice, and commander tax and damage.'],
    ['Every step, every turn', 'Turns go through upkeep, draw, main, combat, second main and end by themselves, one after the other. They only stop for triggers, draws, pauses, and players who could respond, who aren\u2019t asked at the draw step. The big button at the bottom right takes yours to its next phase, and Next turn walks through all that\u2019s left of it.'],
    ['Pause at any step', 'Click a step at the bottom right during another player\u2019s turn, and the game waits for you there: at their upkeep before they draw, in their second main phase, at their end step. Click again for every turn. The Pause button beside the steps has the usual ones ready, like the next player\u2019s upkeep, and everyone\u2019s turns below them.'],
    ['Time to respond', 'Before another player\u2019s turn moves on, you get a chance to act if you could. Everyone gets the same 10 seconds for that. For a spell it\u2019s longer, and you can set it in Options. A fuse burns down under the steps while the game waits, and stops while you\u2019re choosing something.'],
    ['One at a time', 'With friends, players answer in turn order. Until it\u2019s your turn to answer you only see that others are deciding, not who has passed. You can also pass ahead of time.'],
    ['Fast-forward', 'Click the double arrow under the steps, or press Shift and Space, to pass every step until your next turn. The game still stops for spells, attacks and the steps you paused at.'],
    ['Aim your spells', 'Choose what a spell or ability targets, see the arrow, and set X. Common effects then happen for you, and the game tells you what\u2019s left to do.'],
    ['Lands tap themselves', 'Cast a spell and the app taps for it, keeping the lands that leave the rest of your hand the most options. Floating mana and lands you tapped yourself go first, nothing is sacrificed, and it asks before using a land that hurts you. Undo takes it all back, and you can turn it off in Settings, under Game options.'],
    ['Lands that enter tapped', 'Lands come in tapped or untapped by what\u2019s on the table, and other cards that change it count too. Paying life or showing a card for one is your choice.'],
    ['Life, ten at a time', 'Hold down a life button to change it by 10, and keep holding for more. Quick clicks count as one change in the log, and one Undo takes them all back.'],
    ['Your cards, where you want them', 'Cards line up by themselves, lands at the bottom. Click Snap beside your hand to switch to Free, and drag them left and right to wherever you like. Click again to line them up.'],
    ['Counters and titles', 'Poison, energy, experience and rad counters, the Ring, the monarch and the initiative are icons beside each player\u2019s life: click to add, or use the minus. The monarch draws at the end of their turn and loses the crown to combat damage by itself, rad counters mill, and the Ring does what it does. Make tokens can hand tokens and counters to any player, or to every opponent at once.'],
    ['Dice and counters', 'Counters are little dice you can click. Roll a die or flip a coin, and it\u2019s thrown across the table.'],
    ['One roll to go first', 'A die with everyone\u2019s name on it is thrown at the start of each game.'],
    ['Big card moments', 'Every card played takes the middle of the screen before it lands on its player\u2019s board.'],
    ['Undo', 'Take back any move, as far back as you like. Your game is saved in this browser, so you can close the page and resume later.'],
    ['When the game ends', 'As soon as only one player is left, everyone sees who won, and can start a new game with the same decks or look over the battlefield as it ended. Play again at the bottom right brings that back.'],
  ]],
  ['What cards do by themselves', [
    ['Triggers', 'The game spots when your cards trigger, such as entering, attacking, blocking, dying, or the start of a step. Simple ones happen by themselves, and it asks you about the rest.'],
    ['Connive, explore and looting', 'When a creature connives, you draw, pick what to discard, and each nonland card you discard puts a +1/+1 counter on it. Exploring shows the top card: a land goes to your hand, and anything else gives a counter and can stay or go to the graveyard. Both work whenever the card says so, such as at the start of combat or when another creature enters, and cards that watch for them trigger. Draw-then-discard cards ask you right away. For abilities you pay for, right-click the card and choose Abilities and targets.'],
    ['Targets during combat', 'When something needs a target in the middle of a fight, the boards you can choose from come back at a readable size, and the fight returns once you\u2019ve chosen. On a phone or tablet, tap a player\u2019s name to see their board.'],
    ['Classes and Talents', 'They come in at level 1 with a counter that shows it. On your turn, right-click one to level it up: Goldfish taps the lands for it, and the next abilities start working. The + on the card changes the level for free.'],
    ['Bonuses from cards', 'Equipment and Auras make a creature bigger as soon as they\u2019re on it, also when you attach them yourself. So do cards like Glorious Anthem, Elvish Archdruid and Cranial Plating, and the numbers follow along as the board changes. Point at a creature\u2019s power and toughness to see where they come from. Card wordings the app can\u2019t follow are still yours to add, with Change power/toughness.'],
    ['Lifelink and other keywords from cards', 'A creature with lifelink from an Aura, an Equipment, a counter or a card like Whip of Erebos gains you life, in combat and outside it. Flying, trample, haste and the rest count too, and a tag on the card shows what it was given. Cards that stop players from gaining life, or change how much they gain, are followed.'],
    ['Rooms and split cards', 'Choose which side of a Room to cast. It lies on its side so you can read it, with electricity around the doors that are open. Right-click it to unlock the other door, or to lock and unlock doors by hand.'],
    ['Cards from other libraries', 'Cards such as Thief of Sanity and Kotis look at or exile the top of an opponent\u2019s library for you, and let you cast what you found. A card exiled face down is only shown to the player who exiled it.'],
    ['Sagas, tokens and copies', 'Sagas gain lore counters, play their chapters and leave when they finish. Tokens are made for you, including myriad and mobilize, and cards that double or stop triggers are followed.'],
    ['More ways to cast', 'Kicker, squad and offspring ask what you pay on top. Adventures and omens are cast from the same card, and a card on an adventure waits in exile until you cast the rest. Encore, unearth and eternalize are on the right-click menu of a card in your graveyard.'],
    ['Creature types and searching', 'Cards such as Roaming Throne ask for a creature type and use it. When a spell or trigger searches your library, you pick from the cards that fit, and it shuffles for you.'],
    ['Sacrifices of every kind', 'Cards that make players sacrifice a land, an enchantment, a nonland permanent and so on work by themselves: each player chooses, and the computer picks for itself. For anything else, use Make a player sacrifice under More.'],
    ['Attacking', 'In combat, drag from a creature to a player\u2019s board and lightning shows who it attacks. For several, tap them first, then click or drag to the board. Do it again for another player, or to send more to the same one, and click Attack when you\u2019re done. Click a creature again to keep it home.'],
    ['Stacks of tokens', 'Creature tokens that are the same can share one place, with a number on them. One that gets tapped, hurt or a counter leaves the stack by itself. When a stack attacks, choose how many go. Right-click it to select them all.'],
    ['Goad and forced attacks', 'Goad a creature, or choose who it has to attack. Opponents follow it, even when it\u2019s a bad attack for them.'],
    ['Phased out', 'Cards that phase out turn into ghosts where they stood, keep their counters and what\u2019s attached to them, and come back as their player\u2019s next turn starts. Many cards do it by themselves. For the rest, right-click a card, or use More to phase out everything you control.'],
    ['Who can block', 'Each attacker shows what limits blocking it, such as flying, fear, a landwalk that works on your lands, or Whispersilk Cloak. Effects until end of turn count too. A creature that can\u2019t block it is refused, with the reason. If a card Goldfish can\u2019t read changes that, click Block anyway.'],
    ['Change who gets attacked', 'Before blocks are settled, drag an attacker from the middle of the table to another player\u2019s board, or right-click it. A card such as Misleading Signpost asks you by itself.'],
    ['Your commander comes back', 'When your commander goes to the graveyard or exile, the game asks whether to put it in the command zone, and waits for your answer.'],
    ['One deck for everyone', 'Play Dand\u00e2n and other shared decks: everyone draws from the same library and uses the same graveyard, against friends or the computer. Every card of the Dand\u00e2n and Sneaky Snacker decks works by itself, for you and for the computer.'],
  ]],
  ['Computer opponents', [
    ['Opponents that play back', 'Up to four, each piloting a real deck with its commander. They attack, block, counter your spells and remove your cards. A shield, scales or a flame by their name shows how boldly they play.'],
    ['You choose their decks', 'Pick a deck for each opponent, or let them draw one at random from the decks you allow.'],
    ['Time to respond', 'A fuse burns under each of their spells while you can respond, and stops while you\u2019re choosing something. Click Wait to take your time. Attacks wait for you. Play a card, counter it, block it, or pass. A card can be dropped right on the stack. Triggers that affect you wait too, so you can answer them with a card or counter them. With nothing to respond with, it carries on for you.'],
  ]],
  ['Playing with friends', [
    ['Live games with friends', 'Two to five at a table. Start one and others can see it and take a seat, or send them a link. Hands stay hidden, spells wait for everyone, and if someone drops out their seat is kept.'],
    ['Fill seats with the computer', 'Two of you and nobody else around? The host can add computer opponents to a table with friends, each with its own deck and style.'],
    ['Do other things while you wait', 'An open table stays open while you change settings, add decks or play a practice game. You hear when someone sits down, and the game opens when it starts.'],
    ['See what everyone is doing', 'When another player searches, scries, surveils, mills, draws extra cards or shuffles, their deck takes the middle of the table and you see where the cards go. Then the deck returns to its place on their side. Hidden cards stay face down. Each opponent\u2019s hand is fanned out on their side.'],
    ['Look at the top of their library', 'Right-click another player\u2019s library and ask to see the top cards. Once they say yes, only you see them, and you choose where each one goes.'],
    ['Graveyards and exile', 'Click the graveyard or exile beside any player\u2019s board to look through it. Face-down cards stay hidden.'],
    ['Everyone\u2019s deck lists', 'During a game, players and spectators can look at any player\u2019s deck list. Click Deck list by their name.'],
    ['Voice chat', 'Talk to everyone at a live table with your microphone. A light by each name shows who\u2019s speaking, and I mutes you.'],
    ['Chat and reactions', 'Type to everyone at the table, or send a quick reaction. Press Enter to start typing.'],
    ['Friends and messages', 'See who\u2019s online, send a friend request, and write to each other once it\u2019s accepted.'],
    ['Usernames and photos', 'Pick the name other players see, and add a photo if you like.'],
    ['Invite who\u2019s online', 'Open a table, then click Invite next to anyone who\u2019s online. They get a card to join or decline, wherever they are in Goldfish.'],
    ['Watch a game', 'See the games other people are playing, and look on from any side of the table. You can talk and chat with them. Players choose whether spectators may come in, and whether they see a hand.'],
    ['Eliminated, not gone', 'When someone is out, they stay at the table to watch, chat and talk. Their side shrinks, and everyone still playing gets the space.'],
    ['Your stats', 'Every finished game with friends is kept: wins and losses by deck, how long games take, and which commanders beat you.'],
  ]],
  ['Phones and tablets', [
    ['Made for your hands', 'Open Goldfish on a phone or tablet and the table changes by itself: bigger buttons, and a layout for the screen you have. It\u2019s made for holding your device sideways. On a computer nothing changes.'],
    ['Everything by touch', 'Tap a card to play it or tap it. Press and hold any card to see it large, with everything it can do beside it. Drag cards to move them, attack or block.'],
    ['One board at a time', 'Your opponents\u2019 names, life and cards in hand are always along the top. Tap a name to see that board. Tap it again for what else you can do with that player.'],
    ['See what the others do', 'When another player does something, their name lights up, a note says what happened, and their board comes up by itself. You can turn that last part off in Game options.'],
    ['Several cards at once', 'Press and hold a card and choose Select, or drag a box around cards. Then tap more, and use the bar at the bottom.'],
    ['Full screen', 'On a phone or tablet Goldfish fills the screen after your first tap, and stays awake during a game where the browser allows it. iPhones only do full screen once Goldfish is installed.'],
    ['Install it', 'Put Goldfish on your home screen and open it like any other app. It\u2019s in Settings, under Install the app.'],
  ]],
  ['The app', [
    ['A tutorial', 'A short practice game that points out how everything works. Take it again any time, in Settings.'],
    ['Your own account', 'Sign in with Google, and your decks and settings are there on any computer, tablet or phone. Other players can\u2019t see your decks unless you play them.'],
    ['Music and sound', 'Original tunes in the style of 80s, 90s and 2000s role-playing games, with a battle theme when your life runs low. Cards, spells, combat and dice have their own sounds. Set the volumes or turn either one off, in Settings or beside the game, or mute it all with the speaker button.'],
    ['Shortcuts', 'Nearly everything has a key. Press ? during a game to see them.'],
  ]],
];
const FAQ = [
  ['Getting started', [
    ['How do I learn to use Goldfish?', 'Take the tutorial. It\u2019s in Settings, under Help, and only takes a few minutes. It doesn\u2019t touch your decks or a saved game.'],
    ['Can I play on my phone or tablet?', 'Yes, on iPhone, iPad and Android, in a browser or installed. Hold it sideways for the most room. It\u2019s the same Goldfish, so you can play with friends who are on a computer.'],
    ['How do I install Goldfish?', 'Open Settings, then Install the app. On an iPhone or iPad you do it in Safari: tap Share, then Add to Home Screen. On Android and computers the browser offers it.'],
    ['Why isn\u2019t it full screen on my iPhone?', 'Apple doesn\u2019t let websites fill an iPhone\u2019s screen. Install Goldfish and open it from your home screen, and it does.'],
    ['Do I need Archidekt?', 'No. Paste a decklist from Moxfield or any other deck site on the Decks and Sleeves tab, open a file, or add an official precon. If you do use Archidekt, type your username once and your public decks are copied for you.'],
    ['My Archidekt decks aren\u2019t here yet', 'The first copy usually takes less than half an hour. Only public decks can be copied, so check that they aren\u2019t private or unlisted. The Decks and Sleeves tab says when it last looked.'],
    ['Where are my decks and games kept?', 'Your decks, folders, stats and settings are kept with your Google account, so they\u2019re on every device you sign in to. A game in progress stays in the browser you played it in.'],
  ]],
  ['Decks', [
    ['How do I look at a deck without playing it?', 'Point at the deck and click the chart button in its corner. You\u2019ll see its curve, colors and types, and you can practice opening hands.'],
    ['How do I put many decks in a folder?', 'On the Play tab, click Select decks, click each deck you want, then Put in a folder. Search or choose a folder first to use Select all.'],
    ['How do I play Dand\u00e2n, or another shared deck?', 'Add the deck like any other. Click Play and choose Shared deck as the format, or open a table and choose it there: the host\u2019s deck is the one everyone uses. There is one library and one graveyard, a card belongs to whoever plays it, and a hand with fewer than two lands or two spells can go back once for free. With friends, nobody\u2019s browser receives the library\u2019s cards until they look at them.'],
    ['How does the Sneaky Snacker deck work?', 'The graveyard is shared, so every Sneaky Snacker in it comes back tapped for whoever draws their third card of the turn, and the app counts for you. Spells with flashback or jump-start can be cast from the graveyard by anyone: open the graveyard and right-click the card. They\u2019re exiled afterwards, even when a Memory Lapse counters them. A draw taken by Plagiarize counts as a draw for the player who took it.'],
    ['How does Memory Lapse work on Memory Lapse?', 'The stack resolves from the top. Lapse their Memory Lapse, and theirs goes on top of the library while your first spell still happens. Two Memory Lapses on the same spell: the first to resolve puts it on top, and the other finds nothing and goes to the graveyard. If that spell is drawn and cast again, it counts as a new one. Draws for the turn wait for you, so there\u2019s time to change what\u2019s on top.'],
  ]],
  ['Playing', [
    ['Does Goldfish know the rules?', 'Partly. It handles turns, the stack, combat math, common triggers and many effects. It won\u2019t stop you from making an illegal move, and it tells you what it left for you to do by hand.'],
    ['How do I pass the turn?', 'Click Next turn, or press N. Space goes one phase further. It also lets a spell happen, resolves the stack, declares the attackers you picked and confirms combat, so it takes care of those first.'],
    ['How do I do something the game didn\u2019t do?', 'Right-click the card. You can move it, tap it, add counters, copy it, make tokens and more. You can also drag cards between zones.'],
    ['I made a mistake', 'Click Undo at the top, or press Ctrl+Z. On your own you can go back as far as you like. With friends you can take back your own latest move.'],
    ['Why did a spell happen without asking me?', 'With nothing you could respond with, the game carries on for you. Turn off \u201cSkip when I can\u2019t respond\u201d in Settings to be asked every time.'],
    ['Can I turn off the sound or the music?', 'Yes, separately, in Settings or beside the game. It only changes what you hear. Music starts off when you play with friends.'],
  ]],
  ['Playing with friends', [
    ['How do I play with friends?', 'Open the Tables tab and open a table. Anyone signed in can see it and take a seat, and you can also send a link. Everyone chooses a deck. Then anyone with a seat can click Start game, and it starts once whoever opened the table confirms. You can start with empty seats, or even alone. Everyone plays on their own computer, tablet or phone, and needs the same version, so refresh the page first.'],
    ['Can I play with friends and the computer?', 'Yes. The host opens a table on the Tables tab and clicks Add a computer opponent for each empty seat. Games with at least one other person count in your stats.'],
    ['Can I change my deck after joining a table?', 'Yes, until the game starts. Click Change deck by your name. The host can also change what a computer opponent plays.'],
    ['How does a game get into my stats?', 'When one player is left, or when the host ends the game and says who won. Games against the computer aren\u2019t counted.'],
    ['A friend can\u2019t connect', 'The host\u2019s tab has to stay open. Some work, school and mobile networks block direct connections, so try another network.'],
    ['Can I host from a phone?', 'Yes. Keep Goldfish open and on screen, because the game runs on your phone. If you switch to another app or lock the screen, everyone waits until you\u2019re back. For a long game, a computer or a plugged-in tablet is the safer host.'],
    ['Someone dropped out. Is the game lost?', 'No. Their seat is kept. They open Goldfish again and go to the Tables tab. If the host drops out, the game waits until the host is back.'],
    ['My friends can\u2019t hear me, or I can\u2019t hear them', 'Click Devices in the voice chat box, or open Settings and find Microphone and speakers. Pick the right ones and test them there.'],
    ['My friend changed their username', 'They stay on your friends list, with your messages. Only the name changes.'],
    ['How do I stop someone from writing to me?', 'Only friends can write to you. Remove them on the Friends tab. If they ask again, decline, and they can\u2019t ask any more.'],
  ]],
  ['Who can see what', [
    ['Can the other players see my hand?', 'No. Their browsers never receive it, unless you choose to show it. The host\u2019s browser runs the game, so play with people you trust.'],
    ['Can people watching see my hand?', 'Not unless you let them. Click the eye beside your hand to show it to spectators, and again to hide it. The other players still can\u2019t see it, but someone watching could tell them.'],
    ['Can other players see the cards I look at?', 'No. They see that you\u2019re searching or looking, and then how many cards went where, such as one on top and three on the bottom. A card is only shown if it ends up somewhere everyone can see, or the card says to reveal it.'],
    ['Who can see my deck list?', 'Everyone in the game with you, and anyone watching it, once it has started. They see which cards are in the deck, never your hand or the order of your library. Your other decks stay private.'],
    ['Who can see or watch my game?', 'Anyone signed in sees that it\u2019s going on, and can watch. Any player can change that: click the eye at the top of the game, or use the switches at the table before it starts. When the game ends, it comes off the list and closes to spectators. You can hide the table, close it to spectators, or remove one person.'],
    ['Who can see that I\u2019m online?', 'Everyone who\u2019s signed in sees your username, photo, and whether you\u2019re at a table or in a game. You\u2019re on the list while Goldfish is open, and for a few minutes after. You\u2019re asked for a username the first time you sign in. If you keep the one filled in, it\u2019s the name on your Google account, never your email address. Change it any time on the Friends tab.'],
    ['Who can read my messages?', 'You and the friend you wrote to. They aren\u2019t encrypted from end to end, so whoever runs Goldfish could look them up. Removing a friend deletes the messages for both of you.'],
  ]],
];
const choice = (k, label, names) => '<label>' + label + '<select id="' + k + '">' + names.map((n, i) => '<option value="' + i + '"' + (i === opt[k] ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
const tick = k => { const [, n, why] = TICKS.find(x => x[0] === k); return '<label class="tick opt"><input type="checkbox" data-opt="' + k + '"' + (opt[k] ? ' checked' : '') + '><span>' + n + '<small>' + why + '</small></span></label>'; };
/** A long page to look things up in: a search box, then groups. */
const guide = (what, body) => '<input type="search" class="hunt" autocomplete="off" placeholder="Search ' + what + '" aria-label="Search ' + what + '">' + body + '<p class="soft nohit" hidden>Nothing matches that.</p>';
if (typeof document !== 'undefined') document.addEventListener('input', e => {
  if (!e.target.matches('.hunt')) return; const p = e.target.parentNode, words = e.target.value.toLowerCase().replace(/\u2019/g, "'").split(/\s+/).filter(Boolean); let any = false;
  p.querySelectorAll('.bunch').forEach(g => { let some = false; g.querySelectorAll('[data-hit]').forEach(x => { const s = x.textContent.toLowerCase().replace(/\u2019/g, "'"); x.hidden = !words.every(w => s.includes(w)); if (!x.hidden) some = any = true; }); g.hidden = !some; if (g.matches('details')) g.open = words.length > 0; }); $('.nohit', p).hidden = any;
});
const PAGES = {
  Options: () => (touch() ? '<h3>Phone and tablet</h3>' + fillSwitch() + tick('follow') + (compact() ? '' : tick('wall')) : '') + '<h3>Pace and display</h3><div class="picks_">' + choice('pace', 'Opponent speed', ['Slow', 'Normal', 'Fast']) + choice('show', 'Show played cards big', ['Off', 'Spells only', 'Spells and lands']) + (touch() ? '' : choice('zoom', 'Enlarge the card I point at', ['Off', 'While I hold Z', 'Always'])) + '</div>' + PARTS.map(([n, l], k) => '<h3>' + n + '</h3>' + (k === 1 ? '<div class="picks_">' + choice('prio', 'On other players\u2019 turns, ask me', ['Before every step but the draw', 'At combat and the end step', 'Only where I pause']) + choice('reply', 'Time to respond to a spell', ['Short', 'Normal', 'Long', 'No limit']) + '</div><p class="soft">You\u2019re only asked at a step when you could do something. The fuse shows how long you have, and burns right under the question. Attacks wait until you\u2019re ready.</p>' : '') + (k ? '' : choice('trig', 'Triggers on your cards', ['Off', 'Ask me about each one', 'Do the simple ones for me'])) + l.map(tick).join('')).join(''),
  Sleeves: () => sleevePage(),
  Sound: () => mixer() + '<p class="soft">Main turns everything up or down. FX is cards, combat and dice. Background is the music. Voices is your friends, in voice chat. Use the switches to turn FX or music off. Main\u2019s switch turns off both, and leaves voices on.</p><h3>Music</h3><label class="tick opt"><input type="checkbox" data-opt="bgLive"' + (opt.bgLive ? ' checked' : '') + '><span>Music when playing with friends<small>Off to start with, so you can hear each other.</small></span></label><label>Music at the table<select id="tune"><option value="mix">A mix of all three</option>' + Object.entries(TUNES).filter(x => x[1].scene === 'table').map(([k, t]) => '<option value="' + k + '"' + (k === opt.tune ? ' selected' : '') + '>' + t.name + ' (' + t.era + ')</option>').join('') + '</select></label><h3>Microphone and speakers</h3>' + deviceBox(),
  Features: () => guide('the features', FEATURES.map(([g, l]) => '<details class="bunch"><summary>' + g + ' <span class="soft">' + l.length + '</span></summary><dl>' + l.map(([n, t]) => '<div data-hit><dt>' + n + '</dt><dd>' + t + '</dd></div>').join('') + '</dl></details>').join('')),
  FAQ: () => guide('the questions', FAQ.map(([g, l]) => '<section class="bunch"><h3>' + g + '</h3><div class="faq">' + l.map(([q, a]) => '<details data-hit><summary>' + q + '</summary><p>' + a + '</p></details>').join('') + '</div></section>').join('')),
  Install: () => installPage(),
  Share: () => '<p>Send this link to anyone who plays. It opens in a web browser on a computer, tablet or phone, with nothing to install. They sign in with Google and add their own decks.</p><div class="link"><input id="url" readonly aria-label="Link to Goldfish" value="' + esc(APP_URL) + '"><button class="go" data-do="copy">Copy link</button></div>' + (navigator.share ? '<div><button data-do="send">Share another way\u2026</button></div>' : '') + '<p class="soft">To play against someone, open a table on the Tables tab and send them that link instead.</p><p class="soft">Friends only see the deck you bring to a game with them.</p>',
  About: () => '<p class="name">gold<i>fish</i></p><p>Goldfishing is playing a deck against nobody to see how it runs. This goldfish plays back.</p><p>Created by <b>' + esc(MAKER) + '</b><br><span class="soft">Version ' + APP_VERSION + '</span></p><p><a href="privacy.html" target="_blank" rel="noopener">Privacy notice</a></p><p class="soft">Card data and images come from Scryfall, decks from Archidekt, precon decklists from MTGJSON. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. \u00a9Wizards of the Coast LLC.</p>',
};
/** What a page is called where that differs from its key. */
export const titleOf = n => ({ Options: 'Game options', Install: 'Install the app' })[n] || n;
/** One page of settings, for the home screen. */
export const settingsPage = n => PAGES[n]();
/** What the buttons and choices on those pages do. root holds the page. */
export const pageDo = root => Object.assign(sleeveDo(() => { if (root.classList.contains('settings')) openSettings(again_, 'Sleeves'); else { const s = $('.page', root); if (s) s.innerHTML = '<h2>Sleeves</h2>' + PAGES.Sleeves(); } }), {
  copy: async () => { try { await navigator.clipboard.writeText(APP_URL); } catch (e) { $('#url', root).select(); if (!document.execCommand('copy')) return toast('Couldn\u2019t copy. Select the link and copy it.'); } toast('Link copied'); },
  send: () => navigator.share({ title: 'Goldfish', text: 'Playtest your Magic decks against opponents that play back.', url: APP_URL }).catch(e => { if (e.name !== 'AbortError') toast('Couldn\u2019t share. Copy the link instead.'); }),
});
/** Keeps a changed option. False when t isn't one. */
export function optionChanged(t) { if (t.dataset.vol) { keepOpts(); if (!/^(bg|talk)$/.test(t.dataset.vol)) play('life'); return true; } if (t.dataset.switch) { opt[switchOf(t.dataset.switch)] = t.checked; if (t.checked) opt.hush = false; keepOpts(); showVolumes(); if (t.checked && t.dataset.switch !== 'bg') play('life'); return true; } if (t.id === 'tune') opt.tune = t.value; else if (/^(pace|zoom|show|trig|prio|reply)$/.test(t.id)) opt[t.id] = +t.value; else if (t.dataset.opt) opt[t.dataset.opt] = t.checked; else return false; keepOpts(); if (t.dataset.opt === 'bgLive') showVolumes(); if (t.id === 'tune' && !opt.hush) sample(opt.tune); return true; }
/** Opens settings over a game. changed() runs after an option changes. */
let again_ = null;
export function openSettings(changed, page) {
  again_ = changed;
  const go = n => { m.querySelectorAll('[data-page]').forEach(b => { if (b.dataset.page === n) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }); const s = $('.page', m); s.innerHTML = '<h2>' + titleOf(n) + '</h2>' + PAGES[n](); fingers(s); s.scrollTop = 0; };
  const on = { page: b => go(b.dataset.page) }, m = modal('<nav aria-label="Settings">' + Object.keys(PAGES).map(n => '<button class="plain" data-do="page" data-page="' + n + '">' + titleOf(n) + '</button>').join('') + '<button data-do="close">Done</button></nav><section class="page"></section>', on); Object.assign(on, pageDo(m));
  m.classList.add('settings'); m.setAttribute('aria-label', 'Settings'); go(page || 'Options'); $('[aria-current]', m).focus();
  m.onfocusin = e => { if (e.target.id === 'url') e.target.select(); };
  m.onchange = e => { if (optionChanged(e.target) && changed) changed(); };
}
