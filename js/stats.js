// Your games with friends in numbers. games: [{ me, winner, mins, turns, at, fmt, players: [{ name, deck, cmd, life }] }]
import { esc } from './ui.js';
const short = n => n.split(' // ')[0], cmds = p => p.cmd.map(short).join(' + ');
/** A result as the host sent it, with only what belongs in it, or null. The host's browser is someone else's, so nothing is taken on trust. */
export function clean(r) {
  const n = (v, top) => (Number.isFinite(v) ? Math.max(0, Math.min(top, Math.round(v))) : 0), s = (v, k) => String(v == null ? '' : v).slice(0, k); if (!r || !Array.isArray(r.players) || r.players.length < 2 || r.players.length > 8 || !/^[\w-]{1,40}$/.test(r.id)) return null;
  const at = i => Number.isInteger(i) && i >= 0 && i < r.players.length; if (!at(r.me) || !at(r.winner)) return null;
  return { id: r.id, at: Number.isFinite(r.at) && Math.abs(r.at - Date.now()) < 1e10 ? r.at : Date.now(), mins: n(r.mins, 100000), turns: n(r.turns, 10000), fmt: s(r.fmt, 20), me: r.me, winner: r.winner, players: r.players.map(p => ({ name: s(p && p.name, 30), deck: s(p && p.deck, 80), cmd: (p && Array.isArray(p.cmd) ? p.cmd : []).slice(0, 4).map(c => s(c, 120)), life: p && Number.isFinite(p.life) ? p.life : 0 })) };
}
/** Wins, losses and lengths, by deck, and the commanders you've lost to. */
export function tally(games) {
  const decks = new Map(), foes = new Map(), rivals = new Map(), add = (m, k, more) => { const x = m.get(k) || Object.assign({ n: 0, won: 0 }, more); m.set(k, x); return x; }; let won = 0, mins = 0, turns = 0;
  games.forEach(g => {
    const mine = g.players[g.me], win = g.winner === g.me; won += win; mins += g.mins; turns += g.turns; const d = add(decks, mine.deck, { name: mine.deck, cmd: cmds(mine), mins: 0 }); d.n++; d.won += win; d.mins += g.mins;
    g.players.forEach((p, k) => { if (k === g.me) return; const beat = k === g.winner; if (p.cmd.length) { const f = add(foes, cmds(p), { name: cmds(p) }); f.n++; f.won += beat; } const r = add(rivals, p.name, { name: p.name }); r.n++; r.won += beat; });
  });
  const most = m => [...m.values()].sort((a, b) => b.won - a.won || a.n - b.n || a.name.localeCompare(b.name)), n = games.length;
  return { n: n, won: won, mins: n ? Math.round(mins / n) : 0, turns: n ? Math.round(turns / n) : 0, decks: [...decks.values()].sort((a, b) => b.n - a.n || b.won - a.won), foes: most(foes).filter(x => x.won), rivals: most(rivals) };
}
const pct = (a, n) => (n ? Math.round(100 * a / n) + '%' : '\u2013'), length = m => (m < 1 ? 'Under 1 min' : m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '')).trim(), day = t => new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' });
const table = (title, heads, rows) => (rows.length ? '<section class="box"><h2>' + title + '</h2><table><thead><tr>' + heads.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' + rows.map(r => '<tr>' + r.map((c, k) => (k ? '<td>' : '<th scope="row">') + c + (k ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</tbody></table></section>' : ''), two = (a, b) => esc(a) + (b ? '<small>' + esc(b) + '</small>' : '');
/** The page. games is null while they're loading. */
export function statsPage(games) {
  if (!games) return '<h2>Your games</h2><p class="soft">Loading\u2026</p>'; if (!games.length) return '<div class="box first"><h2>No finished games yet</h2><p class="soft">When a game with friends ends, it\u2019s saved here: who won, with which deck, and how long it took.</p><button class="go" data-do="tab" data-tab="friends">Play with friends</button></div>';
  const t = tally(games), tile = (v, l) => '<div><b>' + v + '</b><span>' + l + '</span></div>';
  return '<div class="tools"><h2>Your games</h2></div><div class="tiles">' + tile(t.n, t.n === 1 ? 'game played' : 'games played') + tile(t.won + '\u2013' + (t.n - t.won), 'wins and losses') + tile(pct(t.won, t.n), 'win rate') + tile(length(t.mins), 'usual length, ' + t.turns + (t.turns === 1 ? ' turn' : ' turns')) + '</div><div class="grid2">' +
    table('Your decks', ['Deck', 'Won', 'Lost', 'Win rate', 'Usual length'], t.decks.map(d => [two(d.name, d.cmd), d.won, d.n - d.won, pct(d.won, d.n), length(Math.round(d.mins / d.n))])) + '<div>' + table('Commanders that beat you', ['Commander', 'Beat you', 'Faced'], t.foes.slice(0, 10).map(f => [esc(f.name), f.won, f.n])) + table('Who you play with', ['Player', 'Games', 'They won'], t.rivals.slice(0, 10).map(r => [esc(r.name), r.n, r.won])) + '</div></div>' +
    '<section class="box"><h2>Every game</h2><ul class="past">' + games.slice(0, 100).map(g => '<li><b class="' + (g.winner === g.me ? 'win' : 'loss') + '">' + (g.winner === g.me ? 'Won' : 'Lost') + '</b><div>' + two(g.players[g.me].deck, 'against ' + g.players.filter((p, k) => k !== g.me).map(p => p.name + (p.cmd.length ? ' (' + cmds(p) + ')' : '')).join(', ') + (g.winner === g.me ? '' : '. ' + g.players[g.winner].name + ' won')) + '</div><span class="soft">' + esc(day(g.at)) + '<br>' + length(g.mins) + ', turn ' + g.turns + '</span><button class="plain" data-do="ungame" data-id="' + esc(g.id) + '" aria-label="Remove this game from your stats">Remove</button></li>').join('') + '</ul></section>';
}
