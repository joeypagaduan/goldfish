// Small pieces every screen uses.
import { touch, compact, fingers, fingered } from './touch.js';
export const $ = (q, el) => (el || document).querySelector(q);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Someone's photo, or the first letter of their name. */
export const avatar = (name, photo, cls) => '<span class="face ' + (cls || '') + '" aria-hidden="true">' + (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo || '') ? '<img src="' + photo + '" alt="">' : esc((String(name || '').match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase())) + '</span>';
let tt;
export function toast(text, label, fn) {
  const t = $('#toast'); t.textContent = touch() ? fingered(String(text)) : text; clearTimeout(tt);
  if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { t.textContent = ''; fn(); }; t.append(b); }
  tt = setTimeout(() => { t.textContent = ''; }, label ? 7000 : 3200);
}
/** Opens a dialog. on: { name: fn(element, event) } runs for a click on [data-do=name]. Returns the dialog element. */
let closing = null;
export function modal(html, on, opts) {
  closeModal();
  const m = $('#modal'); m.innerHTML = '<div class="scrim"><div class="dlg" role="dialog" aria-modal="true">' + html + '</div></div>';
  const d = $('.dlg', m), o = opts || {}; closing = o; fingers(m);
  m.onclick = e => {
    if (e.target.classList.contains('scrim') && !o.stay) return closeModal();
    const b = e.target.closest('[data-do]'); if (!b) return;
    if (b.dataset.do === 'close') closeModal(); else if (on && on[b.dataset.do]) on[b.dataset.do](b, e);
  };
  const f = $('[autofocus]', d) || $('button.go', d) || $('button', d); if (f && !(touch() && f.matches('input:not([type=number]), textarea'))) f.focus(); // on a phone the keyboard would cover what you have to read first
  return d;
}
export const modalOpen = () => !!closing;
export const modalStays = () => !!(closing && closing.stay);
export function closeModal() { const c = closing; closing = null; $('#modal').innerHTML = ''; if (c && c.onclose) c.onclose(); }
/** Opens a menu beside a large picture, for a card someone pressed and held. If open() has nothing to offer, it's only the picture. */
let pic = '';
export function withPicture(html, open) { pic = html; open(); if (pic) menu(0, 0, []); pic = ''; }
/** items: [label, key, fn] or null for a line. */
export function menu(x, y, items) {
  const m = $('#menu'), sheet = !!pic || (compact() && items.filter(Boolean).length > 6), l = sheet ? document.createElement('div') : m; m.innerHTML = ''; m.hidden = false; m.classList.toggle('sheet', sheet); m.classList.toggle('pictured', !!pic);
  if (sheet) { if (pic) m.insertAdjacentHTML('beforeend', '<div class="pic_">' + pic + '</div>'); l.className = 'acts_'; m.append(l); m.insertAdjacentHTML('beforeend', '<button type="button" class="shut_" aria-label="Close">\u00d7</button>'); pic = ''; }
  m.onclick = sheet ? e => { if (!e.target.closest('.acts_')) closeMenu(); } : null;
  items.forEach(it => {
    if (it === false || it === undefined) return;
    if (!it) { if (l.lastChild && l.lastChild.tagName !== 'HR') l.append(document.createElement('hr')); return; }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.innerHTML = '<span>' + esc(touch() ? fingered(it[0]) : it[0]) + '</span>' + (it[1] && !touch() ? '<kbd>' + esc(it[1]) + '</kbd>' : '');
    b.onclick = () => { closeMenu(); it[2](); }; l.append(b);
  });
  if (sheet) { m.style.left = m.style.top = ''; return; } m.style.left = Math.max(4, Math.min(x, innerWidth - m.offsetWidth - 6)) + 'px'; m.style.top = Math.max(4, Math.min(y, innerHeight - m.offsetHeight - 6)) + 'px';
}
export function closeMenu() { $('#menu').hidden = true; }
document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu')) closeMenu(); }, true);
