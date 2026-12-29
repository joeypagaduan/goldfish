// Text chat and quick reactions at a live table, in the lobby and beside the game. The host passes messages on (room.js).
import { esc } from './ui.js';
import { play as sound } from './sound.js';

const REACTS = [['\u{1F44D}', 'Thumbs up'], ['\u{1F602}', 'Laughing'], ['\u{1F62E}', 'Surprised'], ['\u{1F62D}', 'Crying'], ['\u{1F525}', 'Fire'], ['\u{1F44F}', 'Clapping'], ['\u{1F914}', 'Thinking'], ['\u23F3', 'Hurry up'], ['\u{1F64F}', 'Sorry'], ['GG', 'Good game']];
let send = null, lines = [], draft = '', unread = 0, me = -1, tab = 'log';
/** A table to talk at. say(message) goes to the host, and says whether it could. */
export function chatAt(say) { send = say; lines = []; draft = ''; unread = 0; tab = 'log'; me = -1; }
export function chatOff() { send = null; lines = []; document.querySelectorAll('.bubble').forEach(x => x.remove()); }
/** How much was said that you haven't seen. */
export const chatNew = () => unread;
export const chatSeat = p => { me = p; };
const row = x => (x.who ? '<p><b>' + esc(x.who) + '</b> ' + esc(x.text) + '</p>' : '<p class="sys">' + esc(x.text) + '</p>');
const box = () => '<div class="lines" role="log">' + (lines.map(row).join('') || '<p class="sys">Nothing said yet.</p>') + '</div><div class="reacts">' + REACTS.map(([e, n], k) => '<button data-react="' + k + '" title="' + n + '" aria-label="' + n + '">' + e + '</button>').join('') + '</div><form data-chat><input id="ci" maxlength="300" autocomplete="off" placeholder="Say something" aria-label="Message" value="' + esc(draft) + '"><button>Send</button></form>';
/** For the lobby. */
export const chatBox = () => '<div class="chatbox">' + box() + '</div>';
/** Beside the game: the log and the chat take turns in the same place. */
export const logAndChat = () => '<div class="logtabs" role="group" aria-label="Show">' + [['log', 'Log'], ['chat', 'Chat']].map(([k, n]) => '<button data-log="' + k + '" aria-pressed="' + (k === tab) + '"' + (k === 'chat' ? ' title="Enter"' : '') + '>' + n + (k === 'chat' ? ' <i></i>' : '') + '</button>').join('') + '</div><div class="log" id="lg" aria-label="Game log"' + (tab === 'log' ? '' : ' hidden') + '></div><div class="chatbox"' + (tab === 'chat' ? '' : ' hidden') + '>' + box() + '</div>';
const shows = () => [...document.querySelectorAll('.chatbox')].some(x => !x.hidden);
/** After the page was drawn, or something was said. */
export function chatDown() { document.querySelectorAll('.chatbox .lines').forEach(x => { x.scrollTop = 1e6; }); if (shows()) unread = 0; document.querySelectorAll('[data-log=chat] i').forEach(x => { x.textContent = unread || ''; }); }
function show(k) { tab = k; document.querySelectorAll('[data-log]').forEach(b => b.setAttribute('aria-pressed', b.dataset.log === k)); const l = document.querySelector('#lg'), c = document.querySelector('.side .chatbox'); if (!l || !c) return; l.hidden = k !== 'log'; c.hidden = k !== 'chat'; if (k === 'log') l.scrollTop = 1e6; chatDown(); }
/** Opens the chat and puts the cursor in it. */
export function chatNow() { if (!send) return; show('chat'); const i = document.querySelector('#ci'); if (i) i.focus(); }
/** News from the host. */
export function chatHeard(m) {
  if (m.k === 'react') { const r = REACTS[m.e]; if (r) bubble(m, '<span class="big_">' + r[0] + '</span>', 2600); return; }
  const fresh = m.all ? [] : m.list; lines = (m.all ? m.list : lines.concat(m.list)).slice(-100); document.querySelectorAll('.chatbox .lines').forEach(x => { x.innerHTML = lines.map(row).join(''); });
  fresh.forEach(x => { if (!x.who || x.p === me && me >= 0) return; if (!shows()) { unread++; bubble(x, esc(x.text), 5200); } sound('life', 0, .5); }); chatDown();
}
/** Something said shows for a moment by whoever said it. */
function bubble(m, html, ms) {
  const at = document.querySelector('.table') && (m.p >= 0 && (document.querySelector('[data-opp="' + m.p + '"]') || document.querySelector('.life[data-seat="' + m.p + '"]')) || document.querySelector('#md')), seat = document.querySelectorAll('.seats .seat')[m.p]; const el = at || seat || document.querySelector('.chatbox'); if (!el) return;
  const r = el.getBoundingClientRect(), d = document.createElement('div'); d.className = 'bubble'; d.innerHTML = '<b>' + esc(m.who) + '</b>' + html; document.body.append(d); d.style.left = Math.max(8, Math.min(innerWidth - d.offsetWidth - 8, r.left + r.width / 2 - d.offsetWidth / 2)) + 'px'; d.style.top = Math.max(8, Math.min(innerHeight - d.offsetHeight - 8, r.top + Math.min(r.height * .4, 90) + 26 * [...document.querySelectorAll('.bubble')].filter(x => x !== d && x.dataset.p === String(m.p)).length)) + 'px'; d.dataset.p = m.p; setTimeout(() => d.remove(), ms);
}
document.addEventListener('submit', e => { if (!e.target.matches('form[data-chat]')) return; e.preventDefault(); const t = draft.trim(); if (!t) { document.activeElement.blur(); return; } if (send && send({ k: 'chat', text: t }) !== false) { draft = ''; e.target.elements[0].value = ''; } });
document.addEventListener('input', e => { if (e.target.id === 'ci') draft = e.target.value; });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && e.target.id === 'ci') { e.target.blur(); if (document.querySelector('.table')) show('log'); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-react], [data-log]'); if (!b || !send) return; b.blur(); if (b.dataset.log) return b.dataset.log === 'chat' ? chatNow() : show('log'); send({ k: 'react', e: +b.dataset.react }); });
