// Phones and tablets: telling them apart from computers, full screen, staying awake, putting Goldfish on the home screen, and words for fingers.
// It goes by what the screen can do, never by the name of the device. html.touch: fingers are the main way to point. html.compact: too small for the whole table. html.upright: taller than wide.
const web = typeof document !== 'undefined' && typeof matchMedia === 'function', root = web ? document.documentElement : null, is = q => web && matchMedia(q).matches;
const TYPING = 'input:not([type=checkbox], [type=radio], [type=range]), textarea';
/** What kind of layout a screen needs. */
export const layoutFor = (finger, w, h) => ({ touch: finger, compact: finger && (w < 1000 || h < 600), upright: finger && h > w });
let now = layoutFor(false, 1440, 900); const heard = [];
export const touch = () => now.touch, compact = () => now.compact;
/** f() runs when the layout changes, such as when a phone is turned. */
export const onLayout = f => { heard.push(f); };
function look() {
  const next = layoutFor(is('(pointer: coarse)'), innerWidth, innerHeight), e = document.activeElement;
  if (now.touch && e && e.matches(TYPING) && next.touch && innerWidth === was) return; // only the keyboard, covering part of the screen
  was = innerWidth; const same = Object.keys(next).every(k => next[k] === now[k]); now = next; Object.entries(next).forEach(([k, v]) => root.classList.toggle(k, v)); if (!same) heard.forEach(f => f());
}
let was = 0;

/* ---------- full screen: by itself on phones and tablets, never on a computer ---------- */
const fillable = () => web && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled), filled = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
export const installed = () => is('(display-mode: standalone), (display-mode: fullscreen)') && !filled() || (web && navigator.standalone === true);
const wanted = () => localStorage.getItem('gf_full') !== 'off';
let left = false, hid = 0; // left: you closed full screen yourself, so it isn't forced on you again
export async function fill(on) {
  try { if (on) { await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen()); sideways(); } else if (filled()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) { /* the browser said no: it works without */ }
}
/** For a menu: [words, what it does], or false where a browser can't do it. */
export const fillItem = () => touch() && fillable() && [filled() ? 'Leave full screen' : 'Full screen', '', () => { left = filled(); fill(!filled()); }];
/** Holds the screen sideways during a game, where the browser can. */
export function sideways() { const o = web && screen.orientation; if (!o || !touch()) return; try { if (document.querySelector('.table')) { if (filled() || installed()) { const p = o.lock && o.lock('landscape'); if (p) p.catch(() => {}); } } else if (o.unlock) o.unlock(); } catch (e) { /* not every browser can */ } }

/* ---------- the screen stays on during a game, since a phone that sleeps drops out of it ---------- */
let lock = null;
async function awake() {
  const want = touch() && !document.hidden && !!document.querySelector('.table, .lobby'); if (!navigator.wakeLock) return;
  if (want && !lock) { lock = 'asking'; try { const l = lock = await navigator.wakeLock.request('screen'); l.addEventListener('release', () => { if (lock === l) lock = null; }); } catch (e) { lock = null; } } else if (!want && lock && lock.release) { const l = lock; lock = null; l.release().catch(() => {}); }
}

/* ---------- on the home screen ---------- */
let offer = null; const apple = () => web && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const HOW = () => (apple() ? 'In Safari, tap the Share button, then <b>Add to Home Screen</b>. It may be under More.' : 'Open your browser\u2019s menu and choose <b>Install app</b> or <b>Add to Home screen</b>. If it isn\u2019t there, try Chrome or Edge.');
const how = () => (offer ? '<button class="go" data-app="install">Install Goldfish</button>' : '<p>' + HOW() + '</p>');
/** The page in Settings. */
export const installPage = () => '<div data-install>' + (installed() ? '<p>Goldfish is installed, and you\u2019re using it that way now.</p>' : '<p>Put Goldfish on your home screen or desktop. It opens like any other app, without the browser around it, and takes up no real space.</p>' + how() + '<p class="soft">It\u2019s the same Goldfish, with the same account, and it still needs the internet. You may have to sign in once more. To remove it, delete it like any other app.</p>') + '</div>';
/** An invitation to install, on the home page of a phone or tablet, until you say no. */
export const installCard = () => (!touch() || installed() || localStorage.getItem('gf_noinstall') ? '' : '<section class="resume install_" data-install><div><b>Get the app</b><div class="soft">' + (offer ? 'Put Goldfish on your home screen and play full screen.' : HOW()) + '</div></div><div class="row">' + (offer ? '<button class="go" data-app="install">Install</button>' : '') + '<button class="plain" data-app="later">Not now</button></div></section>');
/** The switch for full screen, kept on this device only. */
export const fillSwitch = () => (touch() && fillable() && !installed() ? '<label class="tick opt"><input type="checkbox" data-app="full"' + (wanted() ? ' checked' : '') + '><span>Full screen<small>Goldfish fills the screen after your first tap. Only on this device.</small></span></label>' : '');
const redrawn = () => document.querySelectorAll('.page [data-install]').forEach(e => { e.outerHTML = installPage(); });

/* ---------- words ---------- */
const WORDS = [[/\bRight-click(ing)?\b/g, 'Press and hold'], [/\bright-click(ing)?\b/g, 'press and hold'], [/\bClicking\b/g, 'Tapping'], [/\bclicking\b/g, 'tapping'], [/\bClicks\b/g, 'Taps'], [/\bclicks\b/g, 'taps'], [/\bclicked\b/g, 'tapped'], [/\bClick\b/g, 'Tap'], [/\bclick\b/g, 'tap']];
export const fingered = t => WORDS.reduce((s, [a, b]) => s.replace(a, b), t);
/** The same words on a phone: nobody can right-click there. Names and messages people typed are left alone. */
export function fingers(el) {
  if (!touch() || !el) return; const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) l.push(w.currentNode);
  l.forEach(n => { if (/click/i.test(n.data) && !(n.parentElement && n.parentElement.closest('.lines, .who, .log, .noimg, .deck, textarea'))) n.data = fingered(n.data); });
}

if (web) {
  look(); addEventListener('resize', look); matchMedia('(pointer: coarse)').addEventListener('change', look); document.addEventListener('focusout', () => setTimeout(look, 250));
  // browsers only allow full screen right after a tap, and signing in opens a window of its own, so not before that
  document.addEventListener('click', e => { if (!touch() || left || !wanted() || filled() || installed() || !fillable() || !document.querySelector('.home nav, .table') || e.target.closest('a, input, select, label, textarea, [data-do=signout], [data-do=pick]')) return; fill(true); });
  ['fullscreenchange', 'webkitfullscreenchange'].forEach(k => document.addEventListener(k, () => { if (!filled() && !document.hidden && Date.now() - hid > 2000) left = true; look(); }));
  document.addEventListener('visibilitychange', () => { hid = Date.now(); awake(); }); setInterval(() => { awake(); if (!document.querySelector('.table')) sideways(); }, 4000);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; redrawn(); }); addEventListener('appinstalled', () => { offer = null; document.querySelectorAll('.install_').forEach(x => x.remove()); redrawn(); });
  document.addEventListener('click', async e => {
    const b = e.target.closest('button[data-app]'); if (!b) return; if (b.dataset.app === 'later') { localStorage.setItem('gf_noinstall', '1'); const c = b.closest('.install_'); if (c) c.remove(); }
    if (b.dataset.app === 'install' && offer) { const o = offer; offer = null; await o.prompt(); await o.userChoice.catch(() => {}); redrawn(); }
  });
  document.addEventListener('change', e => { if (e.target.dataset.app !== 'full') return; localStorage.setItem('gf_full', e.target.checked ? 'on' : 'off'); left = false; fill(e.target.checked); });
}
