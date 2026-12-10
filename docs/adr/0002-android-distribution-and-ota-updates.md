# Android distribution via preview APK and EAS Update

This app is installed on a single personal Android phone and must stay within free tiers (EAS Free and GitHub Actions free). Rather than rebuilding and sideloading an APK for every change, we keep one standalone `preview` APK installed (`com.ankitkh.workouttracker`) and deliver day-to-day JS, UI, and SQLite migration changes over the air using **EAS Update** (`expo-updates`) on a single `preview` channel.

- **Runtime compatibility (`fingerprint`):** `runtimeVersion` uses `{ "policy": "fingerprint" }` so Expo hashes native dependencies and native `app.json` config automatically. JS-only changes keep the same fingerprint and ship over OTA; native changes produce a new fingerprint so an older APK can never load an incompatible bundle.
- **Tag-anchored CI (`release` tag):** Normal pushes to `main` do not change the app on your phone. Moving and pushing the single `release` tag (`npm run ship` / `git tag -f release && git push -f origin release`) runs `typecheck`, `lint`, and `test` in GitHub Actions, publishes an EAS Update to the `preview` channel, and triggers `npx eas-cli@latest build --platform android --profile preview` **only** when no existing `preview` build matches the commit's native fingerprint (with a manual `workflow_dispatch` trigger as fallback).
- **Non-blocking phone UX:** The app checks and downloads OTA updates in the background on launch so opening it at the gym with poor signal stays instant, applying them on the next cold restart. A **Check for updates / Restart to apply** row in the **More** tab lets you pull a freshly pushed change on demand.
- **Safety and rollback:** We rely on `expo-updates`' built-in boot-crash rollback plus moving the `release` tag back to a known-good commit (which auto-publishes that bundle via CI, with `npx eas-cli@latest update:republish` as a CLI shortcut) instead of maintaining a separate staging channel.

## Considered Options

- **Rebuild and sideload an APK on every change.** Too much friction for routine edits and burns through the EAS Free monthly build quota.
- **Expo Go.** Poor fit for a standalone daily-driver app with local notifications and persistent on-device state, and breaks whenever custom native modules or config are added.
- **Manual `appVersion` runtime policy.** Easy to forget to bump when native dependencies change, risking either broken OTA updates or blocked deliveries.
- **Play Store internal track / iOS TestFlight / separate staging channel.** Unnecessary release ceremony (and a \$99/yr Apple Developer fee for iOS) for a single personal Android phone. The `production` build profile remains untouched if store distribution is ever wanted later.
- **Blocking update check on launch.** Delays app startup on spotty gym Wi-Fi or cellular connections.

## Consequences

- **Never uninstall the app to update it.** Always install new `preview` APKs directly over the existing app using the same `android.package` (`com.ankitkh.workouttracker`) and EAS-managed signing keystore so local SQLite workout and nutrition data is preserved.
- **Native changes still require one tap to install a new APK.** Adding a native library, upgrading the Expo SDK, or changing native `app.json` config changes the fingerprint; CI builds a new `preview` APK and subsequent JS changes resume OTA automatically once that APK is installed.
- **Only move `release` when native/config edits are ready.** Because pushing the `release` tag auto-builds when a fingerprint has no matching build, wait to move `release` until `app.json` or native package changes are settled so free-tier monthly builds aren't wasted.
- **CI requires an `EXPO_TOKEN` secret** in GitHub Actions, and the app requires `expo-updates` installed and configured in `app.json` and `eas.json`.
