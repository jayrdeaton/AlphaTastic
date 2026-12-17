# AlphaTastic

Four word games in one: Hangman, Word Search, Jumble and Cryptogram, drawing on over 19,000 puzzles across 58 packs, with hand-drawn art and Pass & Play with friends.

AlphaTastic (Hangman until November 2026) is an ad-free pack of word games for iOS, Android, and web (at [games.infinitetoken.com/alphatastic](https://games.infinitetoken.com/alphatastic/)). Built with Expo, React Native, React Native SVG, and Reanimated on `@tastic/shell`, it's part of a family of games built on my open-source `@tastic` game-engine and `@rific` Expo utility packages. Hangman is the full game. Word Search, Jumble and Cryptogram save your puzzles and keep their own stats, but don't earn achievements or unlock puzzles yet. App Store and Google Play release in progress.

<!-- TODO: add gameplay GIF/screenshot here -->

## Features

- **Home, then play:** Home shows the four games, each with a button for its rules, plus Stats and Settings. A game opens on its setup page: the game's own options, then who's playing, then the button that starts it: NEW PUZZLE, or CONTINUE beside NEW once a puzzle is under way (READY? with two or more players). The first time a game starts, a few How to Play cards open over its board (Settings on the setup page or the board shows them again).
- **Hangman:** guess letters on the on-screen keyboard (or a computer's keyboard on the web); six misses end the round. Hint, the lightbulb at the top, costs one miss: on a word with a clue it shows the clue first, then fills in a letter. It's off with one miss left. A win ends in fireworks.
- **The top of every board:** the puzzle's pack, lettered as the board's title like the setup page's, over its difficulty (after a colored dot), then Hint's lightbulb by the Settings cog. A puzzle's clue shows after the difficulty once Hint shows it, and from the start in a Pass & Play race.
- **Every board opens the same way:** it builds up from the bottom, the keys or tiles first, then the word, code or grid, and the header wipes in last.
- **Word Search, Jumble and Cryptogram:** drag across a grid of letters to find a pack's answers (Small, Medium or Large grids, straight, diagonal or backward); unscramble a round of answers; or crack an answer written in a substitution code, with a few letters solved at the start. Each draws from one of your selected packs and has two settings of its own on its setup page. Their Hint, the lightbulb at the top as in Hangman, counts as a hint. In Jumble and Cryptogram it shows any clue first; after that it reveals a letter: it circles a letter in the middle of a word not yet found in Word Search, places a right letter anywhere in the answer in Jumble, and solves the selected code letter in Cryptogram.
- **Picks up where you left off:** every game saves the puzzle on the board as it's played. Close the app mid-puzzle and it opens straight back into it; leave for the setup page and CONTINUE picks it back up. NEW, beside it, starts a new puzzle over the one you've started, after asking, and counts that one as a loss.
- **One to eight players:** every setup page seats one to eight players, each a guest (Player 1, Player 2, ...) or a saved profile, passing the device around. The Players button sets how many play. Tap a player to show their options; tap them again to change who sits there, pick their color or remove them. Players can also be dragged into a new order or swiped away. Every guest seat keeps its own art, difficulty, packs, colors and unfinished puzzle for as long as it's at the table, and starts on a color unlike anyone else's.
- **Pass & Play in Hangman:** with two or more players, choose where the words come from. From the packs, players take turns, each from their own packs and difficulty in their own art and colors; the turn goes to whoever has played the fewest, never the same player twice in a row. Write-In has whoever just guessed write the next word (with an optional hint) for the player who has guessed the fewest. The result card says who solved or missed it, the standings and who's next; Back returns to the setup page with the session kept, every player's standing shows on their seat, and New session starts the standings over. Keep Each Word saves written words to a pack.
- **Pass & Play in the puzzle games:** a race for points. Each turn is a fresh puzzle on a clock (each player's own Timer setting), a point for every word found, answer unscrambled or code word cracked, with the device handed over between turns.
- **58 built-in packs, over 19,000 puzzles:** grouped under Geography, Sports, Media, Language, Nature, Science, Games, Business, History, Mythology, Transportation, and Other, from Countries & Territories and football teams to Movies (8,199), TV Shows (2,866), Songs (1,747), and Video Games (1,316).
- **Difficulty:** Any, Easy, Medium, or Hard (6,575, 7,970, and 4,498 puzzles). New puzzles favor ones you haven't solved yet.
- **Choose Packs and browse:** the setup page's packs card says which packs you're playing ("All 58 packs", or "12 of 58 packs" and their names). Choose Packs picks them (one checkbox selects or clears them all) and shows every pack's progress, with a trophy once it's complete, in a grid on a wide screen. Open a pack to see solved answers and blanks for the rest, filter by solved status and difficulty, and tap a puzzle to play it. Play This Pack keeps drawing from just that pack, and Only This Pack narrows the selection to it.
- **Custom packs:** create packs of your own words with optional hints, then share them as a `.alphatastic` file through the share sheet (a download on web). Opening a `.alphatastic` file from Messages, Mail, Files, or AirDrop offers to import it.
- **Eight art styles:** Classic, Robot, Candle, Balloons, Stars, Snowflakes, Hourglass, and Letters Only (no artwork, bigger letters), picked from a row of tiles on Hangman's setup page, where a tap acts out a round. Switching also applies to a puzzle left waiting.
- **Profiles:** the same player profiles as every Tastic game on the device (and in the browser on games.infinitetoken.com), each with a name, tag and color. Everything belongs to a player: stats and achievements, unlocked puzzles, the waiting puzzle, colors, art, difficulty and packs.
- **Stats and achievements:** the Tastic games' shared Stats screen, for everyone or one profile, and for all games or one. Hangman counts puzzles unlocked and packs completed, solo and Pass & Play records, days played, and 34 achievements on the shared bronze, silver and gold ladders. The puzzle games count puzzles solved and abandoned, times, hints and Pass & Play points.
- **Progress backup:** Settings' Export writes your unlocked puzzles to a `.alphatastic` file and Import merges one back in. Reset All Stats, on the Stats screen, clears the stats, achievements and unlocked puzzles together.
- **Settings:** the cog, on every screen: Sound, Haptics, Keep Awake (on phones and tablets, and in browsers that can keep the screen on), System, Light or Dark appearance (and Blur on iOS and web), the color harmony, a QWERTY or ABC keyboard layout, the backup, How to Play, your profile, and Check for Updates. Each player's color is picked from their seat's menu.
- **A whiteboard to play on:** every screen sits on one board, a chalkboard in dark appearance and a whiteboard in light, with the faint smudges of old writing.

## Under the hood

- **The pack:** `src/games/pack.ts` hands `@tastic/shell` the four games (`src/games/hangman.tsx`, `src/games/puzzleGames.tsx`), and the shell draws Home, the setup pages (its eight-seat table), Stats, Profiles and Settings around them. Each game's definition supplies its play screen, its options on the setup page (`src/components/HangmanLoadout.tsx`, `PuzzleLoadout.tsx`), its How to Play cards and rules, and its stats. The seats are AlphaTastic's own (`src/hooks/useAlphaTable.tsx`, over the round slice's Pass & Play session), so each player keeps their own art, packs, difficulty and colors, and standings, turns and written words go by seat.
- **Routes:** Expo Router, in `src/app/`, each a thin file over the shell's routes or a screen: Home (`/`), a game's setup page (`/loadout/[game]`), its board (`/play/[game]`), shared puzzle links (`/play`), Stats (`/stats`), Profiles (`/profiles`) and Edit Profile (`/profile/[id]`). Every screen is transparent over one board drawn behind the stack. Choose Packs, and a pack's page and the pack editor over it, are full screens that slide over the setup page.
- **Resume:** the puzzles in progress (each player's waiting Hangman round and puzzle-game boards, and the Pass & Play session with its table, standings, turns and points) live in a Redux slice saved under its own key as they're played. The shell remembers which game was open, and a cold launch goes straight back onto its board.
- **Players:** a player is a profile from the shared roster (an iOS App Group, `localStorage` on the web) or a guest: Single Player's, or one per Pass & Play seat under the seat's id. Settings, colors and saved puzzles are kept per player, unlocked puzzles under a key per player, and stats as a device total plus a bucket per profile (a guest's rounds are the device's).
- **Hand-drawn rendering:** letters are drawn stroke by stroke from baked-in Hershey Roman Simplex font data, and the same letters, made into a font (AlphaSketch, `npm run font`), set the titles, the pickers' labels and the keyboards' keys. Every art style is a `GameMode` (`src/modes/`) whose artwork is a react-native-svg component in a fixed 100x100 viewBox, animated on with Reanimated. The screen fades in once as a whole after the puzzle stage and keyboard are laid out, rather than piece by piece.
- **Mode registry:** `ALL_MODES` holds 17 modes, and `VISIBLE_MODES` drops the nine marked `hidden`. Hidden modes still resolve from links and old progress, and Mode Master only requires wins in the visible ones. Every mode allows six wrong guesses, and the limit is frozen at round start.
- **Puzzle selection:** `resolvePuzzle` picks a random pack from the current selection that has the chosen difficulty, then an unsolved puzzle from it, falling back to solved ones once a pack is complete. Answers are normalized at runtime, folding accents (Café becomes CAFE) so every letter is on the A-Z keyboard. Custom words get a difficulty tier from a heuristic based on letters absent from the answer and its length.
- **Persistence:** the shell's Redux store (`createPackStore`) with redux-persist keeps the settings, profiles, each player's settings and colors, the stats and achievements (`@tastic/achievements`' slice), the puzzle games' stats and which How to Play cards you've seen, with the puzzles in progress under a key of their own so a guess doesn't rewrite the rest. Unlocked puzzles (one key per player) and custom packs are versioned JSON in AsyncStorage. Every key of its own starts `hangman:`, so the games sharing one origin on the web never read each other's saves; the profiles' key is the one shared on purpose. `@rific/splash-gate` keeps the splash screen up until the theme, fonts, keyboard layout and profiles have loaded.
- **Files and links:** `app.json` registers the `.alphatastic` file type (an iOS document type and UTI, an Android intent filter). One format carries either a pack or a progress backup, told apart by content, and an incoming file is previewed and only imported after confirmation. A `alphatastic://play?phrase=...&hint=...&mode=...` link (or `/play?...` on the web) lands on the `/play` route, which opens straight into that puzzle, with the phrase and hint checked against the same length limits as the input fields.
- **Platform details:** `app.json` locks the app to portrait (on iPad too, which costs Split View), and two config plugins in `plugins/` make the portrait screen optional on Google Play and file the app as a game on Android, so Android 16's large-screen rule leaves the portrait lock alone. On the web the game column is capped at 480px wide and file sharing falls back to a browser download. Over-the-air updates ship through `expo-updates` and `@rific/updater`.
- **Tests:** over 100 Jest suites covering the routes and setup pages, every game's board, the resume, the per-player data and saved puzzles, Pass & Play sessions, turns and races, the keyboard, Choose Packs, How to Play, the win celebration, achievements and stats, unlock tracking, custom packs, `.alphatastic` file handling, and the puzzle picker. CI runs `npm run verify` on pushes and pull requests to `main`.

## Built on

| Package | Used for |
| --- | --- |
| [`@tastic/shell`](https://www.npmjs.com/package/@tastic/shell) | The pack's frame: Home, the eight-seat setup page, Stats, Profiles, Settings, How to Play, resume and the root layout |
| [`@tastic/hud`](https://www.npmjs.com/package/@tastic/hud) | The fleet's shared dialogs, corner buttons, update card and stats screen pieces (the light `./chrome` subpath only) |
| [`@tastic/profile`](https://www.npmjs.com/package/@tastic/profile) | The shared player profiles, their pickers, and the Profiles and Edit Profile screens |
| [`@tastic/achievements`](https://www.npmjs.com/package/@tastic/achievements) | Stats, the achievements catalog engine and its Redux slice |
| [`@tastic/sprites`](https://www.npmjs.com/package/@tastic/sprites) | SVG fireworks burst on a win (the `./fireworks` subpath) |
| [`@tastic/core`](https://github.com/jayrdeaton/React-Native-Game-Core) | The fleet's game foundation, which `@tastic/shell` and `@tastic/hud` build on |
| [`@rific/core`](https://www.npmjs.com/package/@rific/core) | `safeBack` (back, or Home when there's nothing to go back to), Keep Awake on the board, and the shared foundation most of the `@rific` packages here depend on |
| [`@rific/auto-paper`](https://www.npmjs.com/package/@rific/auto-paper) | React Native Paper theming from a seed color and harmony, light/dark appearance, the color picker, dialogs and menus |
| [`@rific/feedback-press`](https://www.npmjs.com/package/@rific/feedback-press) | Buttons, switches, and keyboard keys with haptic and sound feedback, game sounds, haptic and sound settings |
| [`@rific/gestures`](https://www.npmjs.com/package/@rific/gestures) | Swiping a player away on the setup page (through `@tastic/shell`) |
| [`@rific/splash-gate`](https://www.npmjs.com/package/@rific/splash-gate) | Holds the splash screen until the theme, fonts, and saved preferences are ready |
| [`@rific/toaster`](https://www.npmjs.com/package/@rific/toaster) | Toast notifications (achievement unlocks, input warnings) |
| [`@rific/updater`](https://www.npmjs.com/package/@rific/updater) | Over-the-air update checks |
| [`@rific/focus-chain`](https://www.npmjs.com/package/@rific/focus-chain) | Field-to-field focus in the pack editor and the Pass & Play word prompt |

## Getting started

```bash
npm install
npm run ios        # or: npm run android / npm start, then press w for web
```

`npm run ios` and `npm run android` build a native development client (`expo-dev-client`). The app uses native code and config that Expo Go doesn't include (`@tastic/profile`'s shared-roster module and App Group, `react-native-keyboard-controller`, its config plugins, and the `.alphatastic` file type registration), so it won't run in Expo Go. Once a dev client is installed, `npm run client` starts Metro for it.

### Checks

```bash
npm run verify     # lint (expo lint) + Jest + typecheck (tsc)
```

## Puzzle content

The built-in packs live in `src/data/`: one JSON file per pack, `puzzleCatalog.generated.ts` (the manifest plus a loader for each pack), and `puzzleManifest.json` (a JSON copy of the manifest that the app doesn't import). They're generated by a private companion repo and copied in as one complete drop-in unit, the `src/data/` directory. Nothing in this repo regenerates them, and ESLint skips `*.generated.ts`.

### Adding a pack without the private repo

You don't need the private repo to add a pack. `Puzzle` (`src/types/puzzle.ts`) is a plain shape:

```ts
type Puzzle = {
  id: string                    // unique within its pack and stable per answer: unlocked
                                // puzzles are keyed by pack key and this id
  source: PuzzleSource          // 'phrases' | 'trivia' | 'movie' | 'tv' | 'music-band' | ...
  type: 'phrase' | 'trivia' | 'title' | 'band' | 'song'
  answer: string                // display text, and what the played phrase is built from
  normalizedAnswer: string      // uppercase A-Z and spaces only, see below
  category: string
  difficulty: number
  difficultyTier: 'easy' | 'medium' | 'hard'
  wordCount: number
  letterCount: number
  uniqueLetterCount: number
  tags?: string[]
  metadata?: Record<string, unknown>
}
```

The keyboards only have A-Z. The phrase you actually play is built from `answer` at runtime by `normalizePhrase` (`src/utils/normalizePhrase.ts`), which folds accents, reads × as X, turns the characters that join two words into a space (hyphens, dashes, slashes, semicolons, colons, plus signs, middle dots, an ellipsis, and a dot between a letter and a word, so D.Gray-man plays as D GRAY MAN while E.T. stays ET), drops anything else that isn't a letter or space, and uppercases the rest. A puzzle whose answer normalizes to nothing is skipped. The game doesn't read `normalizedAnswer`, but keep it equal to `normalizePhrase(answer)` so the data stays consistent.

The in-game clue (shown by the first Hint) comes from a `metadata.hint` string if there is one. Otherwise it's built from `metadata.artist` and `metadata.year`, plus the puzzle's `category` when the pack lists more than one category.

To add a pack by hand:

1. Write `src/data/yourPackName.json` as a plain array of `Puzzle` objects.
2. Add an entry for it to the `puzzleManifest` array in `src/data/puzzleCatalog.generated.ts`: `key`, `file`, `label`, `count`, `difficultyTiers`, `sources`, `categories`, and an optional `group` (the heading it's sorted under, such as Geography). All of them come straight from the array you just wrote. `count` should equal the array's length, since progress is measured against it, and `difficultyTiers` should list every tier in the pack, since the difficulty filter skips packs whose list lacks the chosen tier. Then add a matching loader to that file's `loaders` object, in the same shape as the others (a same-directory require, since the data files and the catalog live together in `src/data/`):

   ```ts
   'yourPackName': () => {
     const mod = require('./yourPackName.json')
     return (mod?.default ?? mod) as Puzzle[]
   }
   ```

3. Run `npm run verify` to confirm nothing's broken.

This is a small enough shape that a short script to automate steps 1 and 2 is easy to write yourself if you're adding several packs. There just isn't a maintained one in this repo, since the canonical version of that logic lives in the private companion repo (which also runs it automatically after every scrape).

## Project layout

```
src/
  app/          Expo Router routes, mostly thin files over @tastic/shell's (Home, setup pages, boards, stats, profiles, shared links)
  games/        the pack and each game's definition for @tastic/shell
  components/   play screens, game boards, keyboards, the setup pages' options, Choose Packs, dialogs, providers
  constants/    the achievements catalog, How to Play cards and rules, typography, storage keys, release (OTA) version
  data/         generated puzzle packs and catalog (see Puzzle content)
  effects/      win celebration
  hooks/        the table, players and profiles, saved puzzles, sound effects, saved preferences
  modes/        react-native-svg art styles and the shared sketch primitives they're drawn with
  redux/        the pack's store: per-player settings and colors, stats, the puzzles in progress
  testUtils/    the app's providers for a screen rendered on its own, and setup page helpers
  types/        shared TypeScript types (Puzzle, GameMode, game session)
  utils/        puzzle picker and catalog, normalization, the puzzle games, unlocks, stats engine, custom packs, .alphatastic files, links
  __tests__/    Jest suites
  __mocks__/    manual mocks for native and Expo modules
```

## License

The code is released under the MIT License, see [LICENSE](LICENSE).

The game's name, logo, and icons, and the original artwork and audio in this repository, are not covered by that license and remain all rights reserved. If you fork it, please give your version its own name and look.
