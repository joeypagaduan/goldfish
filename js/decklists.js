// The deck lists of everyone in the game, for players and for people watching.
import { $, esc, modal } from './ui.js';
import { TYPES, kindOf } from './study.js';

const MANY = { Creature: 'Creatures', Planeswalker: 'Planeswalkers', Battle: 'Battles', Instant: 'Instants', Sorcery: 'Sorceries', Artifact: 'Artifacts', Enchantment: 'Enchantments', Land: 'Lands', Other: 'Other' };
/** seats: [{ p, name, out }]. get(p): resolves to { name, rows }. */
export function showLists(seats, p, get) {
  const m = modal('<h2>Deck lists</h2><div class="views" role="group" aria-label="Whose deck">' + seats.map(x => '<button data-do="who" data-p="' + x.p + '">' + esc(x.name) + (x.out ? ' <small>eliminated</small>' : '') + '</button>').join('') + '</div><div class="lists_" aria-live="polite"></div><div class="row"><button class="go" data-do="close">Close</button></div>', { who: b => show(+b.dataset.p) }); m.classList.add('lists');
  const box = $('.lists_', m), pic = document.createElement('div'); pic.className = 'peekat'; pic.hidden = true; m.append(pic); let now = -1;
  async function show(q) {
    now = q; m.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.p === q)); box.innerHTML = '<p class="soft">Loading\u2026</p>'; let d; try { d = await get(q); } catch (e) { d = null; } if (now !== q || !m.isConnected) return;
    if (!d) { box.innerHTML = '<p class="bad">Couldn\u2019t get that list. Try again in a moment.</p>'; return; } const num = v => Math.max(0, Math.min(999, Math.floor(+v || 0))), rows = d.rows.map(r => ({ n: num(r.n), name: String(r.name), type: String(r.type), cmc: num(r.cmc), img: /^https:\/\//.test(r.img) ? r.img : '', cmd: !!r.cmd })), total = l => l.reduce((a, r) => a + r.n, 0);
    const part = (t, l) => (l.length ? '<section><h3>' + t + ' <span class="soft">' + total(l) + '</span></h3><ul>' + l.map(r => '<li data-img="' + esc(r.img) + '"><span>' + (r.n > 1 ? r.n + ' ' : '') + esc(r.name.split(' // ')[0]) + '</span>' + (kindOf(r) === 'Land' ? '' : '<small title="Mana value">' + r.cmc + '</small>') + '</li>').join('') + '</ul></section>' : ''), rest = rows.filter(r => !r.cmd);
    box.innerHTML = '<p><b>' + esc(d.name) + '</b> <span class="soft">' + total(rows) + ' cards</span></p><div class="parts">' + part('Commander', rows.filter(r => r.cmd)) + TYPES.concat('Other').map(t => part(MANY[t], rest.filter(r => kindOf(r) === t).sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name)))).join('') + '</div>'; box.scrollTop = 0;
  }
  const off = () => { pic.hidden = true; }; box.onpointerleave = off; box.onscroll = off;
  box.onpointerover = e => { const l = e.target.closest('[data-img]'); if (!l || !l.dataset.img) return off(); pic.innerHTML = '<img src="' + esc(l.dataset.img) + '" alt="">'; pic.hidden = false; const r = l.getBoundingClientRect(); pic.style.left = (r.right + 232 > innerWidth ? Math.max(8, r.left - 230) : r.right + 10) + 'px'; pic.style.top = Math.max(8, Math.min(innerHeight - 316, r.top + r.height / 2 - 154)) + 'px'; };
  show(p);
}
