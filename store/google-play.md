# Google Play

AlphaTastic for Android ships through Google Play, from the Infinite Token organization developer account (the one Lumber opened, 2026-11-11). The Android app is this repo's Expo app, package `com.infinitetoken.alphatastic`, built by EAS as an app bundle (`.aab`); Google signs it for the store with the Play App Signing key, and EAS keeps the upload key. It's a new app on Play: neither `com.infinitetoken.alphatastic` nor the old `com.infinitetoken.Hangman` has ever been there (both 404, 2026-12-15).

Drafted 2026-12-15 from the app-store-prep skill's Play reference (checked against Play Console Help 2026-11-11) and DuelTastic's `store/google-play.md`. Nothing here has been uploaded yet.

## What Google asks of AlphaTastic

- **Target API level:** 36 (Android 16), Expo SDK 58's default, so nothing is set.
- **Selling:** nothing is sold, in the app or anywhere else, and there are no ads.
- **Account deletion:** no accounts. Player profiles are names and colors kept on the device.
- **Permissions:** `app.json`'s `android.blockedPermissions` takes out what Expo's template asks for and AlphaTastic never uses (`READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, since 2026-11-29). What's left is the network (the update check), vibration (haptics) and `MODIFY_AUDIO_SETTINGS` (expo-audio's sound effects). None needs a declaration form. No `AD_ID`. Export writes to the app's cache and shares it, import is the system file picker, and a pack opened from another app arrives as a `content:` URI with its own access, so the storage permissions aren't needed: check a pack's export, import and opening from Files on the first Android build.
- **Shared profiles are iOS and web only:** `@tastic/profile` has no Android store (its App Group bridge is Apple's), so on Android each Tastic game keeps its own profiles. The listing doesn't mention sharing them.
- **The portrait screen, optional:** `plugins/withOptionalFeatures.js` declares `android.hardware.screen.portrait` not required (in `app.json`'s `plugins` since 2026-11-29), so Chromebooks, Google Play Games on PC and Android XR can install the app. The activity still asks for portrait.
- **Big screens:** a portrait-only game. `plugins/withGameCategory.js` puts `android:appCategory="game"` on `<application>` (in `app.json` since 2026-12-09), so Android 16 and 17 keep it in portrait on tablets and unfolded foldables instead of turning the phone layout sideways. **Check on the first build** that a tablet (or the emulator at tablet size) stays portrait.
- **The icon:** Android draws `app.json`'s adaptive icon (`android-icon-foreground.png` and `android-icon-monochrome.png` over `#050505`), checked under every mask in a scratch prebuild but never on a device: look at it, themed too, on the first build.
- **Build memory:** no Skia or other big native code, so EAS's default Android machine is enough (no `gradle/eas.init.gradle`).

## Jay's steps, in order

1. **Create the app** (Play Console, Create app): name AlphaTastic, default language English (United States), Game, Free, and the declarations.
2. **Fill in App content** (the answers below), the **store listing** with its **phone screenshots** (Play won't send an app for review without at least two; not made yet, `store/README.md`, Screenshots) and **store settings**.
3. **Build:** `npm run build -- --profile production --platform android` (or `--platform all` with iOS). The first Android build makes the upload keystore on EAS.
4. **Upload the first bundle by hand** in Play Console (Production, Create new release): Google's API can't create an app's first release, so `npm run submit -- --platform android --profile production` only works from the second one on. Then give EAS the shared `eas-submit` service account key (`eas credentials -p android`, production, Google Service Account, Use an existing service account key), and add AlphaTastic on the eas-submit user's App permissions tab (Users and permissions) with View app information and the three release permissions, then Save changes: account-level permissions don't reach an app made after them.
5. **Send for review** (Publishing overview).
6. **After it's live:** add `googlePlay: 'https://play.google.com/store/apps/details?id=com.infinitetoken.alphatastic'` to AlphaTastic's entry in Games-Web's `src/constants/site.ts`, and the same link to InfiniteToken-WWW's and JayDeaton-Web's cards (the site-alignment skill checks them).

Every later version: build, `npm run submit -- --platform android --profile production`, the release notes, then send for review.

## Store listing (main store listing)

**App name** (30 at most): `AlphaTastic`

**Short description** (80 at most, 76 used):

> Four word games in one: Hangman, Word Search, Jumble and Cryptogram. No ads.

**Full description** (4000 at most; the App Store's text, which has no iPhone-only lines):

```
Four word games in one app: Hangman, Word Search, Jumble and Cryptogram, with 19k+ puzzles across 50+ packs. No ads, no accounts.

• Hangman: the classic. Guess the word before the drawing is finished
• Word Search: find every word hidden in a grid themed by your packs
• Jumble: put the letters back in order to spell the answers
• Cryptogram: crack the letter code to reveal the answer
• Packs from Countries and Football Teams to Movies, TV Shows, and Songs
• Easy, Medium, and Hard puzzles, with optional hints
• Pass & Play for up to eight players: take turns in any game, or write words for each other in Hangman
• Make your own packs and share them as a file
• Art styles for Hangman, from Classic to Balloons and Hourglass
• Stats and over 30 achievements
• Plays offline

Part of the Tastic family of games.

Open source on GitHub: https://github.com/jayrdeaton/AlphaTastic
```

Keep it in step with `store.config.json`'s description.

**Release notes** for the first release (500 at most): `AlphaTastic's first release on Android.` Every later version: the App Store's What's New (`store/README.md`), with "a tablet" for "an iPad" where it says one.

**Graphics** (in `store/screenshots/google-play/`, gitignored; not made yet):

- **App icon:** `icon-512.png`, 512 x 512, 32-bit PNG with alpha, from `assets/images/icon-dark.png` (the A on black). Google rounds its corners itself.
- **Feature graphic:** `feature-graphic.png`, 1024 x 500, no alpha, no words: the App Store header (`store/README.md`, Header and search results art) cropped to Play's shape.
- **Phone screenshots:** `store/screenshots/android/`, 1440x2560, the same eight shots and captions as the iPhone, with alt text from `store/screenshots.json`.

## Store settings

- **App category:** Game, Word.
- **Tags:** up to five from Play's list, picked in the console (Word, Puzzle, Trivia, Offline and Casual fit, if offered).
- **Contact details:** email support@infinitetoken.com (public), website https://games.infinitetoken.com/alphatastic, no phone.
- **Countries and regions:** every one but Vietnam, as on the App Store (Vietnam needs a game license from a local company). China mainland isn't on Play's list at all.

## App content

- **Privacy policy:** https://games.infinitetoken.com/privacy
- **App access:** All functionality is available without special access.
- **Ads:** No, the app doesn't contain ads.
- **Content rating** (IARC questionnaire): category Game. Answer from the same facts as the App Store's 13+ (`store/README.md`, Age rating): the puzzle answers are real movie, TV, song and game titles, words only with no images, some with mild references to alcohol, drugs, crime and horror, mildly suggestive themes and mild profanity (The Hangover, Narcos, Snatch, Knocked Up). No depicted violence, no sexual content or nudity, no strong language, no gambling. Users don't interact with each other online (Pass & Play shares one device, and a pack file goes out through Android's share sheet like any document), no location is shared, nothing is bought in the app, and there's no unrestricted internet access. Expect a Teen-level rating; check it agrees with 13+.
- **Target audience:** 13 to 15, 16 to 17, and 18 and over (the fleet's games, Jay, 2026-11-11), so the Families policy doesn't apply. Play then asks whether the app could unintentionally appeal to children: the listing has no characters, mascots or child-directed words, so the answer is no unless Jay sees it differently.
- **News app, government app, financial features, health:** no, no, none, none.
- **Advertising ID:** the app doesn't use one.
- **Data safety:** below.

## Data safety

Nothing the player makes (profiles, settings, stats, unlocked puzzles, custom packs) leaves the device. The only thing that does is the over-the-air update check (expo-updates, to Expo's EAS Update). Expo's store privacy guide (https://docs.expo.dev/eas-update/store-privacy-declarations/) gives Play's answers for it:

| Data type | Collected or shared | Required | Purposes | Why |
| --- | --- | --- | --- | --- |
| Device or other IDs | Collected (Expo is a service provider, so not shared); not ephemeral | Required | App functionality, Analytics | expo-updates sends a random client ID made at install with every update check |
| App info and performance, Crash logs | Collected; not ephemeral | Required | Analytics | IDs of updates that failed to launch, and the launch error, sent back with the next check |

- **Does the app collect or share user data?** Yes (the two above).
- **Encrypted in transit?** Yes (HTTPS).
- **Can users request deletion?** No: there are no accounts, and nothing ties the client ID to a person. Deleting the app deletes its data.
- **Delete account URL:** none (no accounts).

**The App Store declares the same** (`store/README.md`, App Privacy): the client ID and the failed-update reports, neither linked to the player nor used for tracking.
