// The Google Cloud project DitDahDeck uses for Drive sync (docs/SYNC-SETUP.md says how it was made).
// These are not secrets: Google treats installed apps' client IDs (and the desktop client's "secret") as public,
// because anyone can read them out of an app. Each user signs in with their own Google account, and DitDahDeck can
// only reach its own hidden app folder in that account's Drive.
export const GOOGLE = {
  /** OAuth client of type "Desktop app" (Mac, Windows, Linux). */
  desktopClientId: '',
  desktopClientSecret: '',
  /** The Android app uses the "Android" OAuth client registered for com.ditdahdeck.app and its signing key; no ID needed here. */
  androidReady: false,
};
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const syncConfigured = (platform: string) => (platform === 'electron' ? !!GOOGLE.desktopClientId : platform === 'android' ? GOOGLE.androidReady : false);
