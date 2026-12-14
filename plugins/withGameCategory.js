/**
 * Marks the app as a game: android:appCategory="game" on <application>.
 *
 * From target API 36 (Android 16, Expo SDK 58's default), Android ignores an app's orientation lock and resizability limits on
 * large screens (tablets, unfolded foldables: 600dp and wider), so app.json's "orientation": "portrait" stops holding there and the
 * game would turn to landscape with its phone layout stretched across it. Games are exempt, by this flag, on Android 16 and 17.
 * It also files the app under games for the system (Game Mode, the Game Dashboard).
 */
const { withAndroidManifest } = require('expo/config-plugins')

module.exports = function withGameCategory(config) {
  return withAndroidManifest(config, (mod) => {
    const application = mod.modResults.manifest.application?.[0]
    if (application) application.$['android:appCategory'] = 'game'
    return mod
  })
}
