// What everyone at the table may know about cards that move in and out of a library or hand: how many, and where they went.
// A card is only named (d: ids into the card details) when it ended up somewhere everyone can see, or had to be shown.
const OPEN = /^(graveyard|exile|battlefield|command|stack)$/, KIND = { scry: 'scry', surveil: 'surveil' }, most = 9;
export const PLACES = ['top', 'bottom', 'library', 'hand', 'graveyard', 'exile', 'battlefield', 'command'];
export const WHATS = ['look', 'scry', 'surveil', 'search', 'shuffle', 'mulligan', 'keep', 'mill', 'exile', 'draw', 'discard', 'take', 'put'];

/** Groups cards by where they went. */
function parts(l, seen) {
  const m = new Map(); l.forEach(([c, to]) => { if (!m.has(to)) m.set(to, { to: to, n: 0, d: [] }); const x = m.get(to); x.n++; if (x.d.length < most && (seen || OPEN.test(to)) && !c.down) x.d.push(c.d); });
  return PLACES.filter(z => m.has(z)).map(z => { const x = m.get(z); if (!x.d.length) delete x.d; return x; });
}
/** What one action from state a to state b did with hidden cards: a list of { p, what, n, parts, by, shuffled }. p: whose cards they are. */
export function tales(a, b, act) {
  if (a === b || /^(sortHand|handOrder|undo|out)$/.test(act.t)) return []; const out = [];
  b.seats.forEach((x, p) => {
    const w = a.seats[p]; if (x.kind !== 'deck' || x.lost || !w) return; const mine = (act.seat == null ? b.turn.seat : act.seat) === p, all = !!b.shared, // all: one library for everyone, so its news is told once, about whoever acted
       add = (what, l, o) => { const q = parts(l, o && o.seen); out.push(Object.assign({ p: p, what: what, n: l.length, parts: q }, o && o.by ? { by: o.by } : {}, o && o.of != null ? { of: o.of } : {}, o && o.shuffled ? { shuffled: true } : {})); };
    if (act.t === 'arrange' && mine) { const done = new Set(), l = ['top', 'bottom', 'hand', 'graveyard', 'exile', 'battlefield'].flatMap(z => (act[z] || []).filter(i => !done.has(i) && a.cards[i] && (all || a.cards[i].o === p) && a.cards[i].z === 'library' && done.add(i)).map(i => [b.cards[i] || a.cards[i], z])); if (l.length) add(KIND[act.as] || 'look', l); return; }
    if (act.t === 'decide' && a.todo && a.todo.what === 'dig') { // someone looked at the top of another library: told once, about them
      if (!mine) return; const l = [['top', 'top'], ['bottom', 'bottom'], ['hand', 'hand'], ['graveyard', 'graveyard'], ['exile', 'exile'], ['veil', 'exile'], ['battlefield', 'battlefield']].flatMap(([z, to]) => (Array.isArray(act[z]) ? act[z] : []).filter(i => b.cards[i]).map(i => [b.cards[i], to])); if (l.length) add('look', l, { of: a.todo.foe }); return;
    }
    if (act.t === 'decide' && mine && a.todo && /^(order|tell)$/.test(a.todo.what)) return add('look', (act.ids || []).filter(i => b.cards[i]).map((i, k) => [b.cards[i], a.todo.what === 'order' ? 'top' : ['hand', 'top', 'bottom'][k]]));
    if (act.t === 'decide' && mine && a.todo && a.todo.what === 'sift') { const low = a.todo.to === 'bottom', l = (act.ids || []).map(i => [b.cards[i], 'top']).concat((act.off || []).map(i => [b.cards[i], low ? 'bottom' : 'graveyard'])).filter(q => q[0]); return l.length ? add(low ? 'scry' : 'surveil', l) : undefined; }
    if (act.t === 'mulligan' && mine) return add('mulligan', x.hand.map(i => [b.cards[i], 'hand']), { shuffled: true });
    if (act.t === 'shuffle' && mine) return add('shuffle', [], { shuffled: true });
    const had = new Set(w.library), has = new Set(x.library), gone = w.library.filter(i => !has.has(i)).map(i => b.cards[i]).filter(c => c && c.z !== 'stack' && (!all || (c.z === 'hand' ? c.o === p : mine))), came = all && !mine ? [] : x.library.filter(i => !had.has(i)), spot = i => { const k = x.library.indexOf(i); return k < came.length ? 'top' : k >= x.library.length - came.length ? 'bottom' : 'library'; };
    if (act.t === 'found' && mine) {
      const q = (w.find || []).find(y => y.k === act.k); if (!q) return; const l = q.to === 'top' ? [...new Set(act.ids || [])].filter(i => had.has(i)).slice(0, q.n).map(i => [b.cards[i], 'top']) : gone.map(c => [c, c.z]);
      return add('search', l, { by: q.by, seen: !!q.show || !/^(hand|top)$/.test(q.to), shuffled: true });
    }
    const lost = w.hand.filter(i => b.cards[i] && b.cards[i].z === 'graveyard').map(i => [b.cards[i], 'graveyard']); if (lost.length) add('discard', lost);
    // the order of the cards that stayed: when it changed without anyone placing them, it was shuffled
    const by = act.t === 'move' ? (act.ids || []).filter(i => had.has(i) && has.has(i)) : [], stay = w.library.filter(i => has.has(i) && !by.includes(i)), left = x.library.filter(i => had.has(i) && !by.includes(i)), mixed = (!all || mine) && stay.some((i, k) => i !== left[k]);
    if (by.length && (!all || mine)) add('put', by.map(i => { const k = x.library.indexOf(i); return [b.cards[i], k < by.length ? 'top' : k >= x.library.length - by.length ? 'bottom' : 'library']; }));
    if (came.length) add(act.t === 'keep' ? 'keep' : 'put', came.map(i => [b.cards[i], mixed ? 'library' : spot(i)]), { shuffled: mixed }); else if (mixed) add('shuffle', [], { shuffled: true });
    const to = z => gone.filter(c => c.z === z).map(c => [c, z]); if (act.t === 'move') { if (gone.length) add('take', gone.map(c => [c, c.z])); return; }
    if (to('graveyard').length) add('mill', to('graveyard')); if (to('exile').length) add('exile', to('exile')); if (to('battlefield').length) add('take', to('battlefield'));
    if (to('hand').length > 1 && b.started && a.started) add('draw', to('hand'));
  }); return out;
}
const cards = n => (n === 1 ? 'a card' : n + ' cards');
/** What a player did, in words: [after their name, then what became of the cards]. */
export function tell(t, whose) {
  const n = t.n, where = { top: 'on top', bottom: 'on the bottom', library: 'into the library', hand: 'to hand', graveyard: 'to the graveyard', exile: 'to exile', battlefield: 'onto the battlefield', command: 'to the command zone' };
  const head = { look: 'looked at the top ' + (n === 1 ? 'card' : n) + (t.of != null && whose ? ' of ' + whose(t.of) + ' library' : ''), scry: 'scried ' + n, surveil: 'surveilled ' + n, search: 'searched their library', shuffle: 'shuffled their library', mulligan: 'took a mulligan', keep: 'kept a hand', mill: 'milled ' + cards(n), exile: 'exiled ' + cards(n) + ' from the top', draw: 'drew ' + cards(n), discard: 'discarded ' + cards(n), take: 'took ' + cards(n) + ' from their library', put: 'put ' + cards(n) + ' into their library' }[t.what];
  const l = /^(shuffle|mulligan|mill|exile|draw|discard)$/.test(t.what) ? [] : t.parts.map(x => x.n + ' ' + where[x.to]); if (t.what === 'search' && !n) l.push('found nothing'); if (t.shuffled && t.what !== 'shuffle') l.push(t.what === 'mulligan' ? 'shuffled up and drew ' + n : 'then shuffled');
  return [head, l.join(', ')];
}
/** What a player is in the middle of. */
export const during = (d, whose) => ({ search: 'is searching their library', look: 'is looking at the top ' + (d.n === 1 ? 'card' : d.n + ' cards') + (d.of != null && whose ? ' of ' + whose(d.of) + ' library' : ''), scry: 'is scrying ' + d.n, surveil: 'is surveilling ' + d.n }[d.what]);
