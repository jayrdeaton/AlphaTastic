# TODO

Found during the 2026-10-14 README pass. The Title Case and em dash items were done 2026-10-16.

## Dead code and data

1. **Unloaded data files.** `src/data/geography.json`, `sports.json`, `themePacks.json`, and `geographyLandmarks.json` are tracked, but nothing in the manifest or loaders references them. Either delete them or add them to `puzzleCatalog.generated.ts` (and to the private companion repo that generates `src/data/`, so they don't come back or disappear on the next drop-in).
2. **Unused `src/modes/shared/letterforms.ts`** (264 lines). Only the Hershey version (`letterformsHershey.ts`) is imported. Delete it unless it's being kept on purpose.
3. **Share links can be opened but not created.** `buildPuzzleLink` in `src/utils/puzzleLink.ts` has no UI caller (only its test uses it). The app handles incoming `alphatastic://play` links, but there's no Share button. Either add one (Pass & Play's Hand Off screen is a natural spot) or drop the builder.

## Tests and docs

4. **Possible flaky test.** One full Jest run had 2 failures out of 392, and a re-run passed all 30 suites. Run the suite a few times under load to find which test is timing-sensitive.

## Expo SDK 58 follow-ups (2026-10-16)

Deferred to ship SDK 58 the same day:

- **Check it on a device.** Verify, typecheck and an iOS prebuild pass, but nothing ran on hardware: launch (SDK 58's scene life cycle), the drawers opening and closing by drag and by backdrop tap (`@rific/drawer` 0.7.2), scrolling the pack and puzzle lists (`@rific/scroll-view` 0.9.2) and swiping a toast away (`@rific/toaster` 0.8.1). Those three only had their gesture-handler 3 peer ranges raised, and their tests mock gesture-handler.
- **React Native 0.88 strict types.** `@infinitetoken/tsconfig` 0.6 resolves React Native 0.88's legacy types, and React Native drops them after 0.88. Checked 2026-10-16 with `customConditions: ["react-native"]` only: this app's own code fails in 5 places (`src/components/PackEditorDrawer.tsx:211`, `:226`, `:286`, `src/components/PnpWordPrompt.tsx:168`, `:188`, all TS2322), plus package source it type-checks (`@rific/scroll-view` 27, `@rific/auto-paper` 3, `@tastic/core` 1, `@rific/updater` 1; see those repos' TODO.md).
- **`alphaTasticFile.test.ts` stubs `document`.** It used to run under `@jest-environment jsdom`; React Native's jest setup now redefines `window`, which jsdom rejects, and jsdom can't load under the expo preset, so the file stubs the single `document.createElement('a')` call the download fallback makes. If more web-only tests need a DOM, find a way to run them in a real web environment (jest-expo's web preset, say) instead of growing the stub.


## Router pass follow-ups (2026-10-17)

Checked in the web preview only (Home, both loadouts, a solo round, Pass & Play through Ready, resume after a reload for both modes, leaving and Continue, the abandon confirm, a share link over a guessed round, Stats). Still to check on a device, ideally in the same new native build as the SDK 58 check above (expo-router and react-native-screens are native):

- **A cold launch resumes without flashing Home** on iOS and Android, and the game appears without a push (the `resume` param).
- **Android back** on every screen: the game (back to the loadout, even after a resume with nothing beneath), the loadout (closes an open drawer first, then Home), Stats, Home (leaves the app), and over the result card, the prompt, the hand-off card and Settings.
- **The status bar ink follows the in-app theme** (pick Light with the system in Dark, and the reverse). Only shows in a release build, not a dev client.
- **A `.alphatastic` file opened from Messages or Files** shows the import card over whatever screen is up and doesn't land on not-found (`+native-intent`).
- **A `alphatastic://play?...` link** opened cold, and opened while a game is up (it should pop back to that game screen, not stack a second one).
- **A launch link replayed after the update card's Restart (Android).** `IncomingFileImport` now clears expo-linking's cached launch URL (iOS replayed it through `getLinkingURL`), but on Android expo-router reads React Native's `Linking.getInitialURL()` (the activity's intent), which that doesn't reset. If a shared link or `.alphatastic` file that cold-launched the app comes back after a Restart, have `+native-intent`'s `redirectSystemPath` return `/` when `initial` is true and `Linking.getLinkingURL()` is already null.

## AlphaTastic rename, what's left (2026-11-25, updated 2026-12-15)

The rename is done in code, config, the repo, the folder, the Vercel project and the sites (CLAUDE.md, "The rename finished"). The store checklists are `store/README.md` (App Store) and `store/google-play.md` (Google Play), Jay's steps first. Left:

- **App Store Connect:** move the HangmanTastic record (bundle ID `com.infinitetoken.Hangman`) to `com.infinitetoken.AlphaTastic` and rename it AlphaTastic (the bundle ID only changes while no build has been uploaded to the record; otherwise let `eas submit` make a new record), then set `store.config.json`'s `apple.version` to the release's version and `eas metadata:push`. The age rating, App Privacy and review notes are set by hand, from `store/README.md`.
- **A new native build of both platforms** (Jay runs it): the name, scheme, bundle ID, Android package and file type are all native. `npx expo prebuild --clean` first for a local build. It also carries the new icon, Android's adaptive icon and the optional portrait screen (2026-11-29), and the games category (2026-12-09: check an Android tablet stays portrait), which move the fingerprint too: check the icon on a device, themed as well, and a pack's export, import and opening from Files on Android, with the storage permissions now blocked.
- **AlphaTastic listing:** `store.config.json`'s text, redrafted for the four games on 2026-12-01, needs Jay's read ("Hangman" kept in the subtitle for search; since 2026-12-15 its counts are floors and it says Pass & Play is for up to eight). Left: the screenshots and store art (the plan and captions are in `store/README.md` and `store/screenshots.json`; the seed generator isn't written yet).
- **Google Play:** the app isn't created yet (`store/google-play.md`).

## Guest stats, upstream in every game (planned 2026-12-13)

Jay, 2026-12-13: "abstract that upstream and do it in every game", of the Stats screen's Guest entry, which only CardTastic has. The plan is in `../React-Native-Game-Shell/.claude/CLAUDE.md`, "Guest stats in every game": the shell keeps a guest's stats for every game and `guestStats` goes. Here: `statsEngine`, `puzzleStatsSlice` and Hangman's stats write a guest's bucket the way they write a profile's (its Pass & Play guests are already keyed per seat, `guest-p2`), so Stats gets a Guest entry here too. Not in the 2026-12 release round. Jay's call when it's built: one Guest entry for every guest at a table, or one per seat.
