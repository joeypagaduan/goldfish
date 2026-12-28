// Home: your decks, adding decks, and setting up a game.
import { $, esc, toast, modal, closeModal } from './ui.js';
import * as D from './decks.js';
import { FORMATS, newGame } from './engine.js';
import { botSeat } from './bot.js';
import { openTable } from './table.js';
import { openSettings } from './settings.js';
import { SCENE } from './art.js';
import { APP_VERSION, MAKER } from './config.js';

const app = $('#app');
let decks = [], index = { players: [] }, precons = [], busy = '', saved = null, find = '';

/** The opening screen. Decks load behind it. */
async function opening() {
  const ready = load(); ready.catch(() => {}); const g = await D.getKv('game');
  app.innerHTML = '<div class="splash"><div class="say"><h1>gold<i>fish</i></h1><p>Playtest your Magic decks against opponents that play back.</p><div class="row"><button class="go" data-do="' + (g ? 'resume' : 'in') + '">' + (g ? 'Resume game' : 'Play') + '</button>' + (g ? '<button data-do="in">Your decks</button>' : '') + '<button data-do="settings">Settings</button></div><p class="by">Created by <b>' + esc(MAKER) + '</b></p></div>' + SCENE + '</div>';
  $('.go', app).focus({ focusVisible: false });
  app.onclick = async e => {
    const b = e.target.closest('[data-do]'); if (!b) return; if (b.dataset.do === 'settings') return openSettings();
    if (b.dataset.do === 'resume') return openTable(g, home);
    app.querySelectorAll('.splash button').forEach(x => { x.disabled = true; }); try { await ready; draw(); scrollTo(0, 0); } catch (x) { broken(x); }
  };
}
async function load() { [decks, saved, index, precons] = await Promise.all([D.allDecks(), D.getKv('game'), D.archidektIndex(), D.preconIndex()]); }
/** Back from a game: to the decks, or to the opening screen. */
async function home(to) {
  if (to === 'main') { document.title = 'Goldfish'; scrollTo(0, 0); return opening().catch(broken); }
  document.title = 'Goldfish';
  await load(); draw();
}
const PRECONS = 'Commander precons';
const art = d => { const c = d.cards[d.commanders[0]] || d.cards[d.main.find(i => !/Land/.test(d.cards[i].type))] || {}; return (c.img || '').replace('/normal/', '/art_crop/'); };
function draw() {
  const from = index.players.concat(precons.length ? { name: PRECONS, decks: precons } : []), who = from.find(p => p.name === localStorage.getItem('gf_who')) || from[0], newer = d => from.some(p => p.decks.some(x => 'a' + x.id === d.id && x.updatedAt !== d.updatedAt));
  app.onclick = click; app.onsubmit = submit; app.oninput = e => { if (e.target.id === 'dq') { find = e.target.value; sift(); } }; app.onchange = e => { if (e.target.id === 'who') { localStorage.setItem('gf_who', e.target.value); find = ''; draw(); } };
  app.innerHTML = '<div class="home"><header><h1>gold<i>fish</i></h1><span class="soft">Playtest your Archidekt decks</span><button data-do="settings">Settings</button></header>' +
    (saved ? '<div class="box resume"><div><b>Game in progress</b><div class="soft">' + esc(saved.state.seats.map(s => s.name).join(', ')) + ', turn ' + saved.state.turn.n + '</div></div><button class="go" data-do="resume">Resume</button></div>' : '') +
    '<div class="cols"><main>' + (decks.length ? '<div class="decks">' + decks.map(d => '<article class="deck"><div class="art" style="background-image:url(\'' + esc(art(d)) + '\')"></div><div class="in"><b title="' + esc(d.name) + '">' + esc(d.name) + '</b><small>' +
      esc(d.commanders.map(i => d.cards[i].name).join(' + ') || 'No commander') + '</small><small>' + (d.main.length + d.commanders.length) + ' cards' + (d.missing.length ? ', <span class="bad">' + d.missing.length + ' not found</span>' : '') + '</small></div>' +
      '<div class="row"><button class="go" data-do="play" data-id="' + esc(d.id) + '">Play</button>' + (newer(d) ? '<button class="plain" data-do="refresh" data-id="' + esc(d.id) + '">Update</button>' : '') + '<button class="plain" data-do="remove" data-id="' + esc(d.id) + '">Remove</button></div></article>').join('') + '</div>'
      : '<div class="box"><h2>Add your first deck</h2><p class="soft">On Archidekt, open a deck, choose Export, copy the text, and paste it here. Categories are read too, so your commander is set for you.</p></div>') + '</main><aside>' +
    '<section class="box"><h2>Add a deck</h2>' + (who
      ? '<label>Whose decks<select id="who">' + from.map(p => '<option' + (p === who ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' + (who.decks.length > 8 ? '<label style="margin-top:10px">Find a deck<input id="dq" type="search" autocomplete="off" value="' + esc(find) + '"></label>' : '') + '<div class="found">' +
        (who.decks.map(x => { const have = decks.find(d => d.id === 'a' + x.id); return '<button data-do="add" data-id="' + esc(x.id) + '"><span>' + esc(x.name) + (x.set ? '<small>' + esc(x.cmd.join(' + ')) + '<br>' + esc(x.set + ', ' + x.released.slice(0, 4)) + '</small>' : '') + '</span><span class="soft">' + (!have ? 'Add' : have.updatedAt !== x.updatedAt ? 'Update' : 'Added') + '</span></button>'; }).join('') || '<p class="soft">No public decks here.</p>') +
        '</div><p class="soft" style="margin-top:10px">' + (who.name === PRECONS ? 'Official decklists, from MTGJSON. New precons appear here on their own.' : 'Changes on Archidekt show up here within about six hours. Last checked ' + esc(new Date(index.fetchedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })) + '.') + '</p>'
      : '<p class="soft">No players are set up yet. Add Archidekt usernames to archidekt.json on GitHub, and their public decks appear here.</p>') + '</section>' +
    '<section class="box"><h2>Paste a decklist</h2><form data-f="text"><label>Deck name<input name="name" autocomplete="off" required></label><label>Cards<textarea name="text" rows="7" required placeholder="1x Sol Ring (cmm) 396 [Ramp]&#10;1x Krenko, Mob Boss [Commander]"></textarea></label><button>Add deck</button></form></section>' +
    '<p class="soft" role="status">' + esc(busy) + '</p></aside></div>' +
    '<footer>Goldfish ' + APP_VERSION + ', created by ' + esc(MAKER) + '. Card data and images come from Scryfall, decks from Archidekt, precon decklists from MTGJSON. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. \u00a9Wizards of the Coast LLC.</footer></div>'; sift();
}
const sift = () => app.querySelectorAll('.found button').forEach(b => { b.hidden = !b.textContent.toLowerCase().includes(find.toLowerCase().trim()); });
/** Shows progress without redrawing, so nothing being typed is lost. */
function say(t) { busy = t; const el = $('[role=status]', app); if (el) el.textContent = t; }
async function adding(fn) {
  if (busy) return;
  say('Loading\u2026');
  try {
    const d = await fn((a, b) => say('Loading cards: ' + a + ' of ' + b)); await D.saveDeck(d); busy = ''; await home();
    if (d.missing.length) modal('<h2>Some cards weren\u2019t found</h2><p>' + d.missing.map(esc).join('<br>') + '</p><p class="soft">The rest of ' + esc(d.name) + ' was added.</p><div class="row"><button class="go" data-do="close">OK</button></div>'); else toast(d.name + ' is ready');
  } catch (e) { say(''); toast(e.message === 'Failed to fetch' ? 'Couldn\u2019t connect. Check your connection and try again.' : e.message); }
}
function submit(e) {
  e.preventDefault(); const f = e.target, v = Object.fromEntries(new FormData(f));
  if (f.dataset.f === 'text') return adding(p => D.build(D.fromText(v.text, v.name.trim()), p));
}
function click(e) {
  const b = e.target.closest('[data-do]'); if (!b) return;
  const id = b.dataset.id, d = decks.find(x => x.id === id);
  ({
    settings: () => openSettings(), resume: () => openTable(saved, home), play: () => setup(d), add: () => adding(p => D.loadArchidekt(id, p)), refresh: () => adding(p => D.loadArchidekt(d.srcId, p)),
    remove: () => modal('<h2>Remove ' + esc(d.name) + '?</h2><p class="soft">It\u2019s only removed from Goldfish in this browser.</p><div class="row"><button class="go" data-do="yes">Remove</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await D.deleteDeck(id); home(); } }),
  })[b.dataset.do]();
}
/** Every deck there is for an opponent: yours in this browser, and everyone's from Archidekt. */
function library() {
  const own = decks.map(d => ({ id: d.id, name: d.name, cmd: d.commanders.map(i => d.cards[i].name), n: d.main.length + d.commanders.length, who: 'In this browser' })), have = new Set(own.map(d => d.id));
  const by = (a, b) => a.name.localeCompare(b.name);
  return own.concat(index.players.flatMap(p => p.decks.filter(x => !have.has('a' + x.id)).map(x => ({ id: 'a' + x.id, name: x.name, cmd: x.cmd || [], n: x.n || 0, who: p.name, src: x })).sort(by)));
}
function setup(d) {
  const cmd = d.commanders.length > 0, kept = JSON.parse(localStorage.getItem('gf_setup') || 'null'), last = kept && kept.v === 2 ? kept : { os: ['bot:any', 'bot:any', 'bot:any'], ag: [1, 1, 1], it: [1, 1, 1], first: 'any' };
  const pre = precons.map(x => ({ id: 'a' + x.id, name: x.name, cmd: x.cmd, n: x.n, src: x })), sets = [...new Set(precons.map(x => x.set))];
  const all = library(), off = new Set(JSON.parse(localStorage.getItem('gf_off') || '[]')), groups = [...new Set(all.map(x => x.who))];
  const usable = fmt => all.filter(x => !off.has(x.id) && (fmt !== 'commander' ? x.n > 39 : x.cmd.length && x.n > 85));
  const line = x => esc(x.name) + (x.cmd.length ? ' (' + esc(x.cmd.map(n => n.split(' // ')[0]).join(' + ')) + ')' : '') + (x.n < 86 ? ', ' + x.n + ' cards' : '');
  const opts = fmt => '<option value="">No one</option><option value="life">Life total only</option><optgroup label="Played by the computer"><option value="bot:any">Random deck</option>' + (pre.length ? '<option value="bot:pre">Random precon</option><option value="bot:pick">Choose a precon\u2026</option>' : '') + all.filter(x => !off.has(x.id) && (fmt !== 'commander' || x.cmd.length)).map(x => '<option value="bot:' + esc(x.id) + '">' + line(x) + '</option>').join('') + '</optgroup><optgroup label="You play both sides">' + decks.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</optgroup>';
  const pick = (cls, label, names, v) => '<label>' + label + '<select class="' + cls + '">' + names.map((n, k) => '<option value="' + k + '"' + (k === +v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
  const m = modal('<h2>Play ' + esc(d.name) + '</h2><div class="setup"><label>Format<select id="fmt">' + Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '"' + (k === (cmd ? 'commander' : d.main.length < 55 ? 'limited' : 'sixty') ? ' selected' : '') + '>' + f.name + '</option>').join('') + '</select></label><label>Starting life<input id="life" type="number" min="1" value="' + (cmd ? 40 : 20) + '"></label><label>Who goes first<select id="first"><option value="any">Random</option><option value="me">You</option><option value="them">An opponent</option></select></label></div><div class="oppset">' +
    [0, 1, 2].map(n => '<div class="opprow"><label>Opponent ' + (n + 1) + '<select class="os"></select></label>' + pick('ag', 'Aggression', ['Cautious', 'Balanced', 'Reckless'], last.ag[n]) + pick('it', 'Interaction', ['None', 'Some', 'Lots'], last.it[n]) + '<label class="pre">Precon<select class="pc">' + sets.map(t => '<optgroup label="' + esc(t) + '">' + pre.filter(x => x.src.set === t).map(x => '<option value="' + esc(x.id) + '"' + ((last.pc || [])[n] === x.id ? ' selected' : '') + '>' + line(x) + '</option>').join('') + '</optgroup>').join('') + '</select></label>' + '</div>').join('') + '</div>' +
    '<details class="pool"><summary>Decks opponents can use <span class="soft" id="pn"></span></summary><div class="row"><button class="plain" data-do="allon">Allow all</button><button class="plain" data-do="alloff">Allow none</button></div><div class="list">' + groups.map(g => '<b>' + esc(g) + '</b>' + all.filter(x => x.who === g).map(x => '<label><input type="checkbox" data-deck="' + esc(x.id) + '"' + (off.has(x.id) ? '' : ' checked') + '><span>' + line(x) + '</span></label>').join('')).join('') + '</div></details>' +
    (saved ? '<p class="soft">This replaces your game in progress.</p>' : '') + '<p class="bad" id="sx" role="alert"></p><div class="row"><button class="go" data-do="ok">Shuffle up</button><button data-do="close">Cancel</button></div>', { allon: () => tick(true), alloff: () => tick(false), ok: async b => {
    if (b.disabled) return; const fail = t => { $('#sx', m).textContent = t; b.disabled = false; b.textContent = 'Shuffle up'; }; b.disabled = true; $('#sx', m).textContent = ''; b.textContent = 'Shuffling\u2026';
    const rows = [...m.querySelectorAll('.opprow')].map(r => ({ v: $('.os', r).value, pc: $('.pc', r).value, ag: +$('.ag', r).value, it: +$('.it', r).value })), fmt = $('#fmt', m).value, life = +$('#life', m).value || 20, first = $('#first', m).value;
    localStorage.setItem('gf_setup', JSON.stringify({ v: 2, os: rows.map((r, k) => (r.v === '' && fmt !== 'commander' ? last.os[k] : r.v)), ag: rows.map(r => r.ag), it: rows.map(r => r.it), pc: rows.map(r => r.pc), first }));
    rows.forEach(r => { if (r.v === 'bot:pick') r.v = 'bot:' + r.pc; });
    const seats = [{ name: d.name, kind: 'deck', deck: { commanders: d.commanders, main: d.main } }], defs = Object.assign({}, d.cards), toks = [d.tokens], roll = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
    const used = new Set(rows.map(r => r.v.slice(4)).concat(d.id)); let n = 0;
    try {
      for (const r of rows) {
        if (!r.v) continue; n++; const x = decks.find(y => y.id === r.v);
        if (r.v.startsWith('bot:')) {
          let id = r.v.slice(4); if (id === 'any' || id === 'pre') { const can = id === 'pre' ? pre : usable(fmt); let left = can.filter(y => !used.has(y.id)); if (!left.length) left = can; if (!left.length) return fail('Opponents have no deck to use. Allow at least one full deck' + (fmt === 'commander' ? ' with a commander' : '') + ' below.'); id = left[roll(left.length)].id; used.add(id); }
          const e = all.concat(pre).find(y => y.id === id), deck = decks.find(y => y.id === id) || await D.borrow(e.src, (a, z) => { b.textContent = 'Loading ' + e.name.slice(0, 24) + ': ' + a + ' of ' + z; });
          const seat = botSeat(deck, r.ag, r.it, fmt === 'commander'), twins = seats.filter(y => y.name.startsWith(seat.name)).length; if (twins) seat.name += ' ' + (twins + 1); Object.assign(defs, deck.cards); seats.push(seat); toks.push(deck.tokens);
        } else if (x) { Object.assign(defs, x.cards); seats.push({ name: x.name, kind: 'deck', deck: { commanders: x.commanders, main: x.main } }); toks.push(x.tokens); } else { seats.push({ name: 'Opponent ' + n, kind: 'life' }); toks.push([]); }
      }
    } catch (e) { return fail(e.message === 'Failed to fetch' ? 'Couldn\u2019t load an opponent\u2019s deck. Check your connection and try again.' : e.message); }
    const able = seats.map((x, k) => k).filter(k => seats[k].kind === 'deck'), others = able.filter(k => k), goes = first === 'me' || !others.length ? 0 : first === 'them' ? others[roll(others.length)] : able[roll(able.length)];
    // in a duel, whoever goes first skips their first draw
    const o = { format: fmt, life: life, first: goes, skipFirstDraw: seats.length === 2 && (goes !== 0 || others.length > 0 || first === 'me') };
    if (!m.isConnected && !$('.dlg')) return; closeModal(); openTable({ state: newGame(seats, Object.assign({ seed: roll(4294967295) }, o)), defs, toks, start: { seats, opts: o } }, home);
  } });
  $('#first', m).value = last.first;
  const boxes = () => [...m.querySelectorAll('[data-deck]')], show = () => m.querySelectorAll('.opprow').forEach(r => { const v = $('.os', r).value; r.classList.toggle('sim', v.startsWith('bot:')); r.classList.toggle('picking', v === 'bot:pick'); });
  // redraws the lists of decks, keeping what was picked when it's still allowed
  const lists = want => { const fmt = $('#fmt', m).value; m.querySelectorAll('.os').forEach((x, k) => { const v = want ? want[k] : x.value; x.innerHTML = opts(fmt); x.value = v; if (x.selectedIndex < 0) x.value = 'bot:any'; }); $('#pn', m).textContent = (all.length - off.size) + ' of ' + all.length; show(); };
  const keepOff = () => { off.clear(); boxes().forEach(x => { if (!x.checked) off.add(x.dataset.deck); }); localStorage.setItem('gf_off', JSON.stringify([...off])); $('#sx', m).textContent = ''; lists(); };
  function tick(v) { boxes().forEach(x => { x.checked = v; }); keepOff(); }
  $('.pool', m).onchange = keepOff;
  // Commander is a four-player pod, everything else a duel
  const fill = () => lists(last.os.map((v, n) => (n && $('#fmt', m).value !== 'commander' ? '' : v)));
  fill(); $('#fmt', m).onchange = e => { $('#life', m).value = FORMATS[e.target.value].life; fill(); }; m.querySelectorAll('.os').forEach(x => { x.onchange = show; });
}
const broken = e => { app.innerHTML = '<div class="home"><h1>Goldfish can\u2019t open its storage</h1><p class="soft">' + esc(e.message || e) + '. Private browsing windows can block it.</p></div>'; };
opening().catch(broken);
