// Small pieces every screen uses.
export const $ = (q, el) => (el || document).querySelector(q);
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Someone's photo, or the first letter of their name. */
export const avatar = (name, photo, cls) => '<span class="face ' + (cls || '') + '" aria-hidden="true">' + (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo || '') ? '<img src="' + photo + '" alt="">' : esc((String(name || '').match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase())) + '</span>';
let tt;
export function toast(text, label, fn) {
  const t = $('#toast'); t.textContent = text; clearTimeout(tt);
  if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { t.textContent = ''; fn(); }; t.append(b); }
  tt = setTimeout(() => { t.textContent = ''; }, label ? 7000 : 3200);
}
/** Opens a dialog. on: { name: fn(element, event) } runs for a click on [data-do=name]. Returns the dialog element. */
let closing = null;
export function modal(html, on, opts) {
  closeModal();
  const m = $('#modal'); m.innerHTML = '<div class="scrim"><div class="dlg" role="dialog" aria-modal="true">' + html + '</div></div>';
  const d = $('.dlg', m), o = opts || {}; closing = o;
  m.onclick = e => {
    if (e.target.classList.contains('scrim') && !o.stay) return closeModal();
    const b = e.target.closest('[data-do]'); if (!b) return;
    if (b.dataset.do === 'close') closeModal(); else if (on && on[b.dataset.do]) on[b.dataset.do](b, e);
  };
  const f = $('[autofocus]', d) || $('button.go', d) || $('button', d); if (f) f.focus();
  return d;
}
export const modalOpen = () => !!closing;
export const modalStays = () => !!(closing && closing.stay);
export function closeModal() { const c = closing; closing = null; $('#modal').innerHTML = ''; if (c && c.onclose) c.onclose(); }
/** items: [label, key, fn] or null for a line. */
export function menu(x, y, items) {
  const m = $('#menu'); m.innerHTML = ''; m.hidden = false;
  items.forEach(it => {
    if (it === false || it === undefined) return;
    if (!it) { if (m.lastChild && m.lastChild.tagName !== 'HR') m.append(document.createElement('hr')); return; }
    const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.innerHTML = '<span>' + esc(it[0]) + '</span>' + (it[1] ? '<kbd>' + esc(it[1]) + '</kbd>' : '');
    b.onclick = () => { closeMenu(); it[2](); }; m.append(b);
  });
  m.style.left = Math.max(4, Math.min(x, innerWidth - m.offsetWidth - 6)) + 'px'; m.style.top = Math.max(4, Math.min(y, innerHeight - m.offsetHeight - 6)) + 'px';
}
export function closeMenu() { $('#menu').hidden = true; }
document.addEventListener('pointerdown', e => { if (!e.target.closest('#menu')) closeMenu(); }, true);
