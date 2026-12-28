// Home: your decks, adding decks, and setting up a game.
import { $, esc, toast, modal, closeModal } from './ui.js';
import * as D from './decks.js';
import { FORMATS, newGame } from './engine.js';
import { STYLES, botCards, botSeat } from './bot.js';
import { openTable } from './table.js';
import { APP_VERSION } from './config.js';

const app = $('#app');
let decks = [], index = { players: [] }, busy = '', saved = null, find = '';

async function home() {
  document.title = 'Goldfish';
  [decks, saved, index] = await Promise.all([D.allDecks(), D.getKv('game'), D.archidektIndex()]);
  draw();
}
const art = d => { const c = d.cards[d.commanders[0]] || d.cards[d.main.find(i => !/Land/.test(d.cards[i].type))] || {}; return (c.img || '').replace('/normal/', '/art_crop/'); };
function draw() {
  const who = index.players.find(p => p.name === localStorage.getItem('gf_who')) || index.players[0], newer = d => index.players.some(p => p.decks.some(x => 'a' + x.id === d.id && x.updatedAt !== d.updatedAt));
  app.onclick = click; app.onsubmit = submit; app.oninput = e => { if (e.target.id === 'dq') { find = e.target.value; sift(); } }; app.onchange = e => { if (e.target.id === 'who') { localStorage.setItem('gf_who', e.target.value); draw(); } };
  app.innerHTML = '<div class="home"><header><h1>gold<i>fish</i></h1><span class="soft">Playtest your Archidekt decks</span></header>' +
    (saved ? '<div class="box resume"><div><b>Game in progress</b><div class="soft">' + esc(saved.state.seats.map(s => s.name).join(', ')) + ', turn ' + saved.state.turn.n + '</div></div><button class="go" data-do="resume">Resume</button></div>' : '') +
    '<div class="cols"><main>' + (decks.length ? '<div class="decks">' + decks.map(d => '<article class="deck"><div class="art" style="background-image:url(\'' + esc(art(d)) + '\')"></div><div class="in"><b title="' + esc(d.name) + '">' + esc(d.name) + '</b><small>' +
      esc(d.commanders.map(i => d.cards[i].name).join(' + ') || 'No commander') + '</small><small>' + (d.main.length + d.commanders.length) + ' cards' + (d.missing.length ? ', <span class="bad">' + d.missing.length + ' not found</span>' : '') + '</small></div>' +
      '<div class="row"><button class="go" data-do="play" data-id="' + esc(d.id) + '">Play</button>' + (newer(d) ? '<button class="plain" data-do="refresh" data-id="' + esc(d.id) + '">Update</button>' : '') + '<button class="plain" data-do="remove" data-id="' + esc(d.id) + '">Remove</button></div></article>').join('') + '</div>'
      : '<div class="box"><h2>Add your first deck</h2><p class="soft">On Archidekt, open a deck, choose Export, copy the text, and paste it here. Categories are read too, so your commander is set for you.</p></div>') + '</main><aside>' +
    '<section class="box"><h2>From Archidekt</h2>' + (who
      ? '<label>Whose decks<select id="who">' + index.players.map(p => '<option' + (p === who ? ' selected' : '') + '>' + esc(p.name) + '</option>').join('') + '</select></label>' + (who.decks.length > 8 ? '<label style="margin-top:10px">Find a deck<input id="dq" type="search" autocomplete="off" value="' + esc(find) + '"></label>' : '') + '<div class="found">' +
        (who.decks.map(x => { const have = decks.find(d => d.id === 'a' + x.id); return '<button data-do="add" data-id="' + esc(x.id) + '"><span>' + esc(x.name) + '</span><span class="soft">' + (!have ? 'Add' : have.updatedAt !== x.updatedAt ? 'Update' : 'Added') + '</span></button>'; }).join('') || '<p class="soft">No public decks here.</p>') +
        '</div><p class="soft" style="margin-top:10px">Changes on Archidekt show up here within about six hours. Last checked ' + esc(new Date(index.fetchedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })) + '.</p>'
      : '<p class="soft">No players are set up yet. Add Archidekt usernames to archidekt.json on GitHub, and their public decks appear here.</p>') + '</section>' +
    '<section class="box"><h2>Paste a decklist</h2><form data-f="text"><label>Deck name<input name="name" autocomplete="off" required></label><label>Cards<textarea name="text" rows="7" required placeholder="1x Sol Ring (cmm) 396 [Ramp]&#10;1x Krenko, Mob Boss [Commander]"></textarea></label><button>Add deck</button></form></section>' +
    '<p class="soft" role="status">' + esc(busy) + '</p></aside></div>' +
    '<footer>Goldfish ' + APP_VERSION + '. Card data and images come from Scryfall, decks from Archidekt. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. \u00a9Wizards of the Coast LLC.</footer></div>'; sift();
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
    resume: () => openTable(saved, home), play: () => setup(d), add: () => adding(p => D.loadArchidekt(id, p)), refresh: () => adding(p => D.loadArchidekt(d.srcId, p)),
    remove: () => modal('<h2>Remove ' + esc(d.name) + '?</h2><p class="soft">It\u2019s only removed from Goldfish in this browser.</p><div class="row"><button class="go" data-do="yes">Remove</button><button data-do="close">Cancel</button></div>', { yes: async () => { closeModal(); await D.deleteDeck(id); home(); } }),
  })[b.dataset.do]();
}
function setup(d) {
  const cmd = d.commanders.length > 0, last = JSON.parse(localStorage.getItem('gf_setup') || 'null') || { os: ['sim:any', 'sim:any', 'sim:any'], ag: [1, 1, 1], it: [1, 1, 1], first: 'any' };
  const opts = '<option value="">No one</option><option value="life">Life total only</option><optgroup label="Simulated"><option value="sim:any">Surprise me</option>' + Object.entries(STYLES).map(([k, x]) => '<option value="sim:' + k + '">' + x.name + ': ' + x.about + '</option>').join('') + '</optgroup><optgroup label="You play both sides">' + decks.map(x => '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>').join('') + '</optgroup>';
  const pick = (cls, label, names, v) => '<label>' + label + '<select class="' + cls + '">' + names.map((n, k) => '<option value="' + k + '"' + (k === +v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select></label>';
  const m = modal('<h2>Play ' + esc(d.name) + '</h2><div class="setup"><label>Format<select id="fmt">' + Object.entries(FORMATS).map(([k, f]) => '<option value="' + k + '"' + (k === (cmd ? 'commander' : d.main.length < 55 ? 'limited' : 'sixty') ? ' selected' : '') + '>' + f.name + '</option>').join('') + '</select></label><label>Starting life<input id="life" type="number" min="1" value="' + (cmd ? 40 : 20) + '"></label><label>Who goes first<select id="first"><option value="any">Random</option><option value="me">You</option><option value="them">An opponent</option></select></label></div><div class="oppset">' +
    [0, 1, 2].map(n => '<div class="opprow"><label>Opponent ' + (n + 1) + '<select class="os">' + opts + '</select></label>' + pick('ag', 'Aggression', ['Cautious', 'Balanced', 'Reckless'], last.ag[n]) + pick('it', 'Interaction', ['None', 'Some', 'Lots'], last.it[n]) + '</div>').join('') + '</div>' +
    (saved ? '<p class="soft">This replaces your game in progress.</p>' : '') + '<div class="row"><button class="go" data-do="ok">Shuffle up</button><button data-do="close">Cancel</button></div>', { ok: async b => {
    if (b.disabled) return; b.disabled = true; b.textContent = 'Shuffling\u2026';
    const rows = [...m.querySelectorAll('.opprow')].map(r => ({ v: $('.os', r).value, ag: +$('.ag', r).value, it: +$('.it', r).value })), fmt = $('#fmt', m).value, life = +$('#life', m).value || 20, first = $('#first', m).value;
    localStorage.setItem('gf_setup', JSON.stringify({ os: rows.map((r, k) => (r.v === '' && fmt !== 'commander' ? last.os[k] : r.v)), ag: rows.map(r => r.ag), it: rows.map(r => r.it), first }));
    const seats = [{ name: d.name, kind: 'deck', deck: { commanders: d.commanders, main: d.main } }], defs = Object.assign({}, d.cards), toks = [d.tokens], roll = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
    if (rows.some(r => r.v.startsWith('sim:'))) Object.assign(defs, await D.dressed(botCards()));
    const used = rows.map(r => r.v.slice(4)); let n = 0;
    rows.forEach(r => {
      if (!r.v) return; n++; const x = decks.find(y => y.id === r.v);
      if (r.v.startsWith('sim:')) { let k = r.v.slice(4); if (k === 'any') { const left = Object.keys(STYLES).filter(y => !used.includes(y)); k = left[roll(left.length)]; used.push(k); } const seat = botSeat(k, r.ag, r.it, fmt === 'commander'), twins = seats.filter(y => y.name.startsWith(seat.name)).length; if (twins) seat.name += ' ' + (twins + 1); seats.push(seat); toks.push([]); }
      else if (x) { Object.assign(defs, x.cards); seats.push({ name: x.name, kind: 'deck', deck: { commanders: x.commanders, main: x.main } }); toks.push(x.tokens); } else { seats.push({ name: 'Opponent ' + n, kind: 'life' }); toks.push([]); }
    });
    const able = seats.map((x, k) => k).filter(k => seats[k].kind === 'deck'), others = able.filter(k => k), goes = first === 'me' || !others.length ? 0 : first === 'them' ? others[roll(others.length)] : able[roll(able.length)];
    // in a duel, whoever goes first skips their first draw
    const o = { format: fmt, life: life, first: goes, skipFirstDraw: seats.length === 2 && (goes !== 0 || others.length > 0 || first === 'me') };
    if (!$('.dlg')) return; closeModal(); openTable({ state: newGame(seats, Object.assign({ seed: roll(4294967295) }, o)), defs, toks, start: { seats, opts: o } }, home);
  } });
  $('#first', m).value = last.first;
  const show = () => m.querySelectorAll('.opprow').forEach(r => r.classList.toggle('sim', $('.os', r).value.startsWith('sim:')));
  // Commander is a four-player pod, everything else a duel
  const fill = k => { m.querySelectorAll('.os').forEach((x, n) => { x.value = n && k !== 'commander' ? '' : last.os[n]; if (x.selectedIndex < 0) x.value = 'sim:any'; }); show(); };
  fill($('#fmt', m).value); $('#fmt', m).onchange = e => { $('#life', m).value = FORMATS[e.target.value].life; fill(e.target.value); };
  m.querySelectorAll('.os').forEach(x => { x.onchange = () => { const k = STYLES[x.value.slice(4)], r = x.closest('.opprow'); if (k) { $('.ag', r).value = k.aggro; $('.it', r).value = k.inter; } show(); }; });
}
home().catch(e => { app.innerHTML = '<div class="home"><h1>Goldfish can\u2019t open its storage</h1><p class="soft">' + esc(e.message || e) + '. Private browsing windows can block it.</p></div>'; });
