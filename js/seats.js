// One opponent's board at a time, for phones and tablets: whose board is showing, and what the others just did.

/** Whose board to show. With follow, it goes to whoever's turn starts and whoever does something, unless you chose a board yourself this turn or you're busy. */
export function nextSeen({ seen, alive, turn, newTurn, actor, pinned, follow, busy }) {
  if (!alive.length) return null; if (!alive.includes(seen)) return alive.includes(turn) ? turn : alive[0];
  if (!follow || busy) return seen; if (newTurn && alive.includes(turn)) return turn; return !pinned && alive.includes(actor) ? actor : seen;
}
/** The lines added to the log since it was last drawn. The last old line may have grown instead, and the oldest may have gone. */
export function newLines(was, now) {
  const l = was[was.length - 1]; if (!l) return now.slice(); let j = now.length - 1; while (j >= 0 && !(now[j].n === l.n && now[j].p === l.p && now[j].text === l.text && now[j].seq === l.seq)) j--;
  return j < 0 ? now.slice(-1) : now.slice(j + 1);
}
/** What another player just did, for the words under their name: the newest lines of one player. Null when it was only you. */
export function deed(lines, me) {
  const l = lines.filter(x => x.p != null && x.p !== me && !/^Turn \d/.test(x.text)), p = l.length ? l[l.length - 1].p : null; return p == null ? null : { p, text: l.filter(x => x.p === p).slice(-2).map(x => x.text) };
}
