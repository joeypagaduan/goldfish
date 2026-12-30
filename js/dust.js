// Exile: the card comes apart from one corner to the other, and drifts off as embers and smoke.
const calm = matchMedia('(prefers-reduced-motion: reduce)'), LAST = 1500;
let cv = null, g = null, going = [], raf = 0, puff = null;
const soft = () => { if (puff) return puff; puff = document.createElement('canvas'); puff.width = puff.height = 64; const c = puff.getContext('2d'), r = c.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#c9ccd6aa'); r.addColorStop(.45, '#8f94a566'); r.addColorStop(1, '#6b708000'); c.fillStyle = r; c.fillRect(0, 0, 64, 64); return puff; };
/** The card's face as one picture to cut up. Nothing is read back from it. */
function pic(el, w, h) {
  const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.width = w * k; c.height = h * k; const x = c.getContext('2d'), i = el.querySelector('img');
  const paint = () => { x.clearRect(0, 0, c.width, c.height); x.save(); x.beginPath(); x.roundRect(0, 0, c.width, c.height, c.width * .052); x.clip(); if (i && i.complete && i.naturalWidth) x.drawImage(i, 0, 0, c.width, c.height); else { x.fillStyle = '#4b5563'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#d7dce4'; x.fillRect(c.width * .1, c.height * .08, c.width * .8, c.height * .05); x.fillRect(c.width * .1, c.height * .2, c.width * .8, c.height * .36); } x.restore(); };
  paint(); if (i && !i.complete) i.addEventListener('load', paint, { once: true }); return c;
}
/** at: { x, y, w, rot }, where the card was. Returns how long it takes. */
export function crumble(el, at, delay) {
  if (calm.matches || going.length > 11) return 0; const w = Math.max(58, Math.min(170, at.w)), h = w * 1.394, nx = going.length > 4 ? 8 : 13, ny = Math.round(nx * 1.394), bits = [], smoke = [];
  for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) { const sweep = ((a + .5) / nx + (1 - (b + .5) / ny)) / 2; bits.push({ a, b, t: 90 + sweep * 620 + Math.random() * 130, vx: 24 + Math.random() * 62, vy: 26 + Math.random() * 78, r: (Math.random() - .5) * 3.4, s: Math.random() * 6.3 }); }
  for (let k = 0; k < 16; k++) { const u = k / 15; smoke.push({ x: (u - .5) * w + (Math.random() - .5) * w * .5, y: (.5 - u) * h + (Math.random() - .5) * h * .5, t: 60 + u * 640, vx: 10 + Math.random() * 40, vy: 46 + Math.random() * 60, z: w * (.35 + Math.random() * .4) }); }
  going.push({ at, w, h, nx, ny, bits, smoke, pic: pic(el, w, h), start: performance.now() + (delay || 0) }); if (!raf) raf = requestAnimationFrame(frame); return LAST + (delay || 0);
}
function frame(now) {
  raf = 0; going = going.filter(x => now - x.start < LAST); if (!going.length || !document.querySelector('.table')) { going = []; if (cv) cv.remove(); cv = null; return; }
  const k = Math.min(1.5, devicePixelRatio || 1); if (!cv) { cv = document.createElement('canvas'); cv.id = 'dust'; document.body.append(cv); g = cv.getContext('2d'); } if (cv.width !== Math.round(innerWidth * k) || cv.height !== Math.round(innerHeight * k)) { cv.width = Math.round(innerWidth * k); cv.height = Math.round(innerHeight * k); }
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
  going.forEach(x => {
    const t = now - x.start, cw = x.w / x.nx, ch = x.h / x.ny, pw = x.pic.width / x.nx, ph = x.pic.height / x.ny, tilt = (x.at.rot || 0) * Math.PI / 180, cos = Math.cos(tilt), sin = Math.sin(tilt); if (t < 0) return;
    x.smoke.forEach(q => { const p = (t - q.t) / 720; if (p <= 0 || p >= 1) return; const z = q.z * (.6 + p * 1.5); g.setTransform(k, 0, 0, k, (x.at.x + q.x * cos - q.y * sin + q.vx * p) * k, (x.at.y + q.x * sin + q.y * cos - q.vy * p) * k); g.globalAlpha = Math.sin(Math.PI * Math.min(1, p * 1.25)) * .5; g.drawImage(soft(), -z / 2, -z / 2, z, z); });
    x.bits.forEach(q => {
      const p = Math.max(0, (t - q.t) / 640); if (p >= 1) return; const lx = (q.a + .5) * cw - x.w / 2, ly = (q.b + .5) * ch - x.h / 2, dx = p ? q.vx * p + Math.sin(q.s + p * 5) * 9 * p : 0, dy = p ? -q.vy * p * (.5 + p) : 0, z = 1 - p * .72, r = tilt + q.r * p;
      g.setTransform(Math.cos(r) * z * k, Math.sin(r) * z * k, -Math.sin(r) * z * k, Math.cos(r) * z * k, (x.at.x + lx * cos - ly * sin + dx) * k, (x.at.y + lx * sin + ly * cos + dy) * k);
      g.globalAlpha = 1 - p * p; g.drawImage(x.pic, q.a * pw, q.b * ph, pw, ph, -cw / 2 - .3, -ch / 2 - .3, cw + .6, ch + .6);
      if (p > 0 && p < .7) { g.globalAlpha = (1 - p / .7) * .8; g.globalCompositeOperation = 'lighter'; g.fillStyle = p < .25 ? '#ffc078' : '#e2622c'; g.fillRect(-cw / 2, -ch / 2, cw, ch); g.globalCompositeOperation = 'source-over'; }
    });
  }); g.globalAlpha = 1; raf = requestAnimationFrame(frame);
}
