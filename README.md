# Goldfish

Playtest Magic decks from Archidekt in a browser. Made for computers, tablets and phones. Plain HTML, CSS and JavaScript, with nothing to build.

**Run it:** `python3 -m http.server 8080 --bind 127.0.0.1`, then open http://localhost:8080. **Test it:** `npm test`.

## Where it's at
1. **Solo playtester (done):** decks, mulligans, every zone, tokens, counters, attachments, commander tax and damage, a stack, undo. Opponents can be life totals, or other decks you play yourself.
2. **Simulated opponents (done):** up to four, each piloting a real deck (picked, or at random from the ones you allow) with its commander, and with its own aggression and amount of interaction. The game stops for you on their spells and attacks, so you can respond.
3. **Live games with friends (done):** two to five players, each on their own computer. The host can fill empty seats with computer opponents, which play from the host's browser. Triggers that affect someone else wait for the other players, who can respond or counter them. Open tables are listed for everyone signed in, or send a link. Others can watch, talk and chat; hands stay hidden from them unless a player shows theirs. Hands stay hidden, spells wait for everyone's answer, and a dropped player gets their seat back. Voice chat is built in.
4. AI opponents.

The app doesn't enforce Magic's rules. In combat it reads power, toughness and printed keywords (flying, trample and so on) and works out the damage, which you can change. When you cast a spell or use an ability, it asks for modes, X and targets, and does the effects whose wording it fully understands. Anything else it lists for you to do by hand.

Your own cards go further: kicker, adventures and omens, squad, offspring, echo, encore, unearth, eternalize, chosen creature types, and library searches. The app keeps track of what was chosen, but paying for anything other than spells is up to you. Lasting bonuses (Equipment, Auras, "creatures you control get +1/+1", "for each artifact you control") are followed too, except for wordings the app can't read, which have to be added by hand.

Opponents read common card wordings: mana, removal, counterspells, board wipes, card draw, ramp, tokens, +1/+1 counters, auras, equipment, planeswalkers, and triggers on entering, attacking, casting and each turn. Text they don't recognize is ignored, and spells they can't read at all stay in their hand. They judge your cards by size, cost and amount of text.

## Files
- `js/engine.js` the game: `reduce(state, action, cardDefs)` gives the next state. No screen code and no outside randomness, so opponents and live games can use it as is
- `js/tale.js` what everyone may know about cards moving in and out of a library or hand, and `js/stage.js` the animation that shows it to the other players
- `js/read.js` turns a card's text into things an opponent can do; `js/bot.js` decides: `think(state, cardDefs)` gives an opponent's next action
- `js/answers.js` whether a player could respond right now, so the game only stops when they can
- `js/spells.js` reads the player's own spells and abilities: targets, modes, X, and which effects are certain; `js/aim.js` choosing targets, and the arrows
- `js/triggers.js` triggers on every player's cards, sagas included: which ones a move sets off, and what each does
- `js/rules.js` what cards do to other cards all the time: keywords they give, abilities they take away, doubled triggers, tokens and counters, and who can't gain life. After every move the engine writes the keywords a card is given into `c.got`, which `has()` reads, and the power and toughness it's given into `c.plus`, which `ptOf()` adds. `c.mod` is only for changes made by hand or until end of turn
- `js/levels.js` Classes and Talents: the level counter, and which lines of the card count at that level
- `js/dig.js` cards that look at or exile from the top of another library, and who may cast what they find; `js/rooms.js` Rooms, their doors, and which cards lie sideways
- `js/fuse.js` the lightning fuse under the steps: how long you have to respond
- `js/heap.js` which creature tokens are exactly alike, so they can share one place on the board. `table.js` keeps the stacks it drew in `stacks`, and picks attackers in `atk` (`m`: who attacks whom, `g`: tapped but not pointed at anyone yet)
- Phasing: `fade()` and `unfade()` in `js/engine.js` move a card between `battlefield` and its controller's `phased` list (zone `phased`, details in `c.out`), so everything else treats it as gone without anything leaving or entering. `drift()` does the start of a turn
- `a.run` on an action merges quick clicks into one log line and one Undo step; `a.line` merges only the log line (tapping, drawing)
- `js/study.js` a deck in numbers (curve, colors, types, opening hands), and `js/deckview.js` the window that shows them
- `js/decklists.js` everyone's deck lists during a game, and `js/devices.js` which microphone and speakers to use
- `js/lesson.js` the tutorial: a practice game with a fixed order of cards, never saved
- `js/keywords.js` keywords that are really triggers, such as myriad, mobilize, squad and echo
- `js/rules.js` cards that double or stop triggers, give abilities, or multiply tokens and counters
- `js/lands.js` whether something enters tapped: its own text, the board, and other cards that change it
- `js/dust.js` how an exiled card falls apart, drawn on one canvas over the table
- `js/drawer.js` the sleeves someone has saved: the list is in their settings (`gf_sleeves`), each picture in its own document `own/sleeve-…` and in the browser
- `js/sleeves.js` card sleeves: finding art, cropping, and painting them; `js/backs.js` what a sleeve may be (a small JPEG or a color), checked by the host and by every guest. `css/back.svg` is the back of a card without sleeves
- `js/steps.js` the steps of a turn and the places players want to pause (stops). A turn never skips a step: `table.js` walks through them on your own, and `room.js` does at a live table, holding one open (`R.gate`) for whoever paused there
- `js/tap.js` which lands to tap for a spell: it tries the ways to pay and keeps the one that leaves the most castable. Costs it can't be sure of (convoke, "costs less" with conditions) are left to the player
- `js/marks.js` counters and titles players have (poison, rad, the Ring, monarch and so on): icons and words. What they do is in `js/engine.js`
- `js/tokens.js` finds the token a card describes, or makes one
- `js/dice.js` counters drawn as dice, and thrown dice and coins
- `js/sound.js` sound effects, made in code (no audio files): which sounds a move makes, and how each is made
- `js/music.js` background music: original tunes written as notes, the instruments that play them, and which one plays when
- `js/room.js` a live game as the host runs it: whose move is allowed, who still has to answer, and what each player may see; `js/net.js` connections; `js/voice.js` voice chat; `js/chat.js` text chat and reactions; `js/live.js` the Tables tab and lobby
- `js/people.js` usernames, photos, the list of tables going on, and saved results; `js/stats.js` the Stats tab
- `js/touch.js` phones and tablets: which layout, full screen, keeping the screen on, installing
- `js/seats.js` whose board shows when there's room for one, and what its player just did
- `js/venture.js` connive and explore: the steps, and what the computer picks
- `js/motion.js` card movement: each redraw is played from where cards were to where they are
- `js/table.js` the table; `js/app.js` home and game setup; `js/ui.js` dialogs and menus
- `js/library.js` every deck by Archidekt folder, which are hidden, favorites, and folders people make themselves; `js/icons.js` the badges for how opponents play
- `js/settings.js` game options, features, sharing and about; `js/art.js` the opening screen's cartoon; `js/config.js` the version, link and credit
- `js/guard.js` what a message from another player has to look like before it's used
- `js/friends.js` who's online, friend requests, and messages
- `js/account.js` signing in, and what's kept online; `firestore.rules` who can read it
- `js/decks.js` Archidekt and pasted lists, saved in the browser (IndexedDB); `js/cards.js` Scryfall
- `scripts/sync-decks.mjs` copies people's Archidekt decks into their accounts, and `scripts/fetch-precons.mjs` official Commander precons from MTGJSON, both run by GitHub

## Live games
There is no server. The host's browser runs the game and the others connect to it directly (WebRTC). [PeerJS](https://peerjs.com) (MIT License, kept in `js/vendor/`) and its free public service introduce the browsers to each other, and can pass messages along when two of them can't connect directly.

- The host's tab has to stay open. If it closes, the game is saved in that browser and carries on when the host opens the table again.
- Opening a table doesn't start a game. Anyone with a seat can click Start game (`start`), and the host's browser then asks the host, whose yes (`begin`) starts it. A table with only the host can start too.
- Guests' browsers never receive other players' hands, other players' libraries, or what a face-down card is. The host's browser holds the whole game, and each player's own library arrives in order, so someone who goes looking with developer tools could peek at those. It's made for friends.
- Once a live game has started, its players and spectators can ask the host for any player's deck list. It comes sorted by name, so it says nothing about the order of a library. Before the game starts, only the deck's name and commander are shown.
- The chosen microphone and speakers are kept in the browser, not in the account, because each computer has its own.
- `js/evade.js` decides who can block whom: `barred(s, defs, blocker, attacker)` gives the reason, or null. It reads the creature's own text, `c.lent` (until end of turn), `c.got` (Equipment, Auras and other permanents, through `lending` in `js/rules.js`), and the defending player's lands. A wording it can't read never stops a block. Computer players, the automatic pass and the table all use it; the reducer still accepts any block, because of the table's Block anyway.
- Players answer one at a time, in turn order from whoever cast, attacked or is moving on (`inTurn` and `up` in `js/room.js`). Only blocks are everyone's at once. A player whose turn to answer hasn't come gets `live.later` and nothing about who has passed. They can pass early, and the host tells nobody until it's their turn.
- The time to respond is in `SECS` in `js/steps.js`. When a turn moves on it's the same for everyone, and there's no way to wait longer except Hold on.
- Voice chat connects each pair of players directly, with the table introducing them, so only people with a seat can join. Nothing is recorded, and the microphone is on only between joining and leaving. The sound is encrypted between the two browsers, also when it's passed along.
- To use your own PeerJS server, set `gf_broker` in localStorage to its options, such as `{"host":"example.com","port":443,"path":"/","secure":true}`.

## Shared decks
The Shared deck format is for Dandân and decks like it. `state.shared` is set, and every seat's `library` and `graveyard` are the same two lists (`join` in `js/engine.js` makes them one again after a copy through JSON).

- A card belongs to whoever takes it out of a shared pile, until it goes back.
- A hand with fewer than two lands or fewer than two spells is a free mulligan, until that player has paid for one.
- At a table, everyone plays the host's deck. No player's browser gets the shared library, not even the host's own screen, until that player looks or searches. Then only they get those cards, and they can move only what they saw. The host's browser itself still holds the whole game, as always.
- The Dandân list never changes, so `js/pool.js` has its cards by name: the steps each takes, the lands' abilities, and how the computer plays them. A step that needs a choice waits in `state.todo` (the player, what is asked, and the steps still to do) until a `decide` action answers it. Nothing else resolves meanwhile, and at a table only that player gets the cards shown.
- The Sneaky Snacker deck is in `js/snack.js` in the same way, with the engine keeping count of each turn: `drawn`, `third` (what was in the graveyard at a player's third draw), `tossed` (discards) and `thieves` (Plagiarize). A spell cast from the shared graveyard is marked `dug` and is exiled wherever else it would go. Cards given up to pay for a spell come along with the `cast` action in `costs`.
- A card gets a new `nth` each time it is cast, enters the battlefield or goes to the shared graveyard, and targets remember it. So a second Memory Lapse aimed at a spell that is already back on the library, or was drawn and cast again, finds nothing.
- Magical Hack and Crystal Spray are kept on the card (`hack`) and change how its type and text read everywhere. `extra` holds extra turns, and `turn.over` means Day's Undoing ended the turn.
- Players draw for the turn themselves (`sharedAuto` turns that off), and the computer waits before its draw when a player holds something that could change it. The computer orders cards by who draws next, and only uses what it has seen (`knows`).

## Friends and messages
- Someone without a username gets the name on their Google account (`js/names.js`, with a number when it's taken), claimed the same way as one they type, and is asked once to choose their own (`greet` in `js/people.js`; `gf_named` remembers it was asked). Email addresses are never used.
- Anyone signed in is listed while Goldfish is open: `online/{uid}` is written again every minute, and other browsers read the list every half minute while it's on screen.
- Friendships go by account, not username. A new username is written to all of that person's pairs at once, so friends keep each other and see the new name.
- `friends/{uid}_{uid}` is a pair of people, from the first request on. Only the one who was asked can answer, and a no can't be asked again. Their messages are below it, and only the two of them can read those. They aren't encrypted from end to end.
- Requests and messages arrive as they happen, through Firestore's full library. It's loaded after the page, and everything else uses the small one.
- A table is a tab until its game starts, so its host and guests can use the rest of the app. A practice game is saved when the table's game takes over the screen.

## Safety
Someone else's browser is never trusted. Three things stand between it and the page:
- `js/guard.js` refuses whatever a host sends that doesn't have the right shape, and the host refuses moves and cards that would break the game. A new field that's shown on the page belongs there too.
- Everything shown goes through `esc()`.
- The Content-Security-Policy in `index.html` only lets the page run its own code and reach the services it uses. A new service has to be added there, or the browser blocks it.

GitHub's actions are pinned to exact versions in `.github/workflows`. A host still runs the game, so a host who changes their copy could see hidden cards.

## Accounts
People sign in with Google (Firebase Authentication), and their decks and settings are kept in Firestore under their own account. `firestore.rules` lets each person read and write only their own; whoever owns the Firebase project can see everything in its console. Games in progress stay in the browser. The values in `js/config.js` identify the project and aren't secret.
- Invites to a table are in `invites/{to}_{from}`: the last one from one person to another, which only those two can read. The one who's asked answers it. Sending another takes half a minute, and a no stands for that table.

Firestore: `users/{uid}` (Archidekt username, settings, which decks were added), `own/` (decks they added) and `archidekt/` (copies of their Archidekt decks, plus `index`).

- Publish the rules after changing them: `firebase deploy --only firestore:rules --project goldfish-b49fc`
- `privacy.html` is the privacy notice, linked from the sign-in screen, Settings (Account and About) and Google's consent screen. Keep it true: when the app starts to keep, share or send something new, or uses a new service, change the notice and its date. `everything()` in `js/account.js` is what Download my data gives, and `erase()` what deleting an account removes, so new places to store things go in both.
- Test locally: `firebase emulators:start --project demo-goldfish`, and set `gf_emulator` to `1` in the browser's localStorage. For a local run of the page, `localhost` has to be an authorized domain in Firebase.

## Decks from Archidekt
Archidekt doesn't let other websites read decks directly, so GitHub does it: `.github/workflows/decks.yml` runs `scripts/sync-decks.mjs` every 15 minutes. New usernames are handled right away, everyone else every six hours, and only decks that changed are fetched. Only public decks can be copied, and nothing is published with the site.

It needs a repository secret, `FIREBASE_KEY`: the whole contents of a private key file from the Firebase console (Project settings > Service accounts). Never commit that file.

GitHub drops many scheduled runs, so the copies don't depend on the schedule: when a copy ends, the workflow waits 15 minutes and starts the next one (`scripts/next-copy.sh`). The wait is the wait timer of the repository's `decks-wait` environment (Settings > Environments), and no computer runs during it. Without that timer the chain stops by itself rather than running nonstop. To stop it on purpose, disable the Decks workflow on the Actions page. The schedule and every publish start it again if it isn't going.

GitHub pauses schedules after 60 days without a commit; the Actions page has a button to turn them back on.

## Precons
The official Commander precon lists come from [MTGJSON](https://mtgjson.com) (MIT License, Copyright (c) 2018 - Present, Zach Halpern). New ones are added on their own, and each list is checked again about once a month.

Card data and images come from Scryfall. Unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
