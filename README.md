# Goldfish

Playtest Magic decks from Archidekt in a browser. Made for a computer screen. Plain HTML, CSS and JavaScript, with nothing to build.

**Run it:** `python3 -m http.server 8080 --bind 127.0.0.1`, then open http://localhost:8080. **Test it:** `npm test`.

## Where it's at
1. **Solo playtester (done):** decks, mulligans, every zone, tokens, counters, attachments, commander tax and damage, a stack, undo. Opponents can be life totals, or other decks you play yourself.
2. **Simulated opponents (done):** up to three, in five styles, each with its own aggression and amount of interaction. They play a built-in deck of simple real cards with a real hand and mana, attack, block, and answer your spells. You can respond before anything of theirs that affects you happens.
3. Live games with friends. 4. AI opponents.

The app doesn't enforce Magic's rules. In combat it reads power, toughness and printed keywords (flying, trample and so on) and works out the damage, which you can change. Everything else on your cards you apply yourself, and opponents judge your cards by size and cost, not by what they say.

## Files
- `js/engine.js` the game: `reduce(state, action, cardDefs)` gives the next state. No screen code and no outside randomness, so opponents and live games can use it as is
- `js/bot.js` the simulated opponents: their cards, and `think(state, cardDefs)`, which gives their next action
- `js/motion.js` card movement: each redraw is played from where cards were to where they are
- `js/table.js` the table; `js/app.js` home and game setup; `js/ui.js` dialogs and menus
- `js/decks.js` Archidekt and pasted lists, saved in the browser (IndexedDB); `js/cards.js` Scryfall
- `scripts/fetch-decks.mjs` copies decks from Archidekt, run by GitHub

## Decks from Archidekt
Archidekt doesn't let other websites read decks directly, so GitHub does it: `.github/workflows/publish.yml` copies the public decks of everyone in `archidekt.json` and publishes them with the app. It runs every six hours, on every push, and on demand (Actions > Publish > Run workflow).

- `players`: Archidekt usernames. Example: `["someone", "someone-else"]`
- `decks`: links to single decks, for unlisted ones. This repo and the site are public, so anything listed here is too.

GitHub pauses scheduled runs after 60 days without a commit; the Actions page has a button to turn them back on.

Card data and images come from Scryfall. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
