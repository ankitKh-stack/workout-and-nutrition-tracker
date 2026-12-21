# Updating the App on Your Phone

This runbook describes the Android distribution and over-the-air (OTA) update workflow decided in [ADR-0002](adr/0002-android-distribution-and-ota-updates.md).

## How updates work

Your phone runs a single standalone **`preview` APK** (`com.ankitkh.workouttracker`) subscribed to the **`preview`** EAS Update channel. Normal pushes to `main` do not change the app on your phone — updates only ship when you move and push the **`release`** tag:

```bash
npm run ship
# equivalent to: git tag -f release && git push -f origin release
```

| Change type | Examples | What happens when `release` is updated | What you do on your phone |
| --- | --- | --- | --- |
| **JS / TS / UI / SQLite migrations** | Screens, styling, domain logic, `src/data/schema.ts` migrations | GitHub Actions runs `typecheck`, `lint`, `test` and publishes an EAS Update to `preview`. No APK build runs. | Nothing — downloads in the background and applies on next cold restart, or tap **More → App updates → Check for updates → Restart to apply**. |
| **Native change** (fingerprint changes) | New native package, Expo SDK upgrade, `app.json` plugins/permissions/icons | GitHub Actions runs checks, detects no `preview` APK exists for the new fingerprint, and triggers `eas build --platform android --profile preview`. | Open the EAS build link from the GitHub Actions run summary (or EAS dashboard) and tap **Install** over the existing app. |

## Preserving your on-device data

All workouts, sets, and nutrition logs live in local SQLite on the phone.

- **Always install a new `preview` APK directly over the existing app** — Android treats it as an in-place update because `android.package` (`com.ankitkh.workouttracker`) and the EAS-managed signing keystore stay the same.
- **Never uninstall the app first**, or Android will wipe the local SQLite database. (You can also export a backup from the app before major changes.)

## One-time setup (human steps)

The repo configuration (`expo-updates`, `app.json`, `eas.json`, `.github/workflows/preview-update.yml`, and the **More → App updates** screen) is already wired up. To activate automated updates:

1. **Add `EXPO_TOKEN` to GitHub Actions secrets:**
   - Create an Expo access token in the Expo dashboard (`Account Settings → Access Tokens`).
   - Save it as `EXPO_TOKEN` under GitHub repository **Settings → Secrets and variables → Actions**.
2. **Install the initial `preview` APK once:**
   - Run `npm run ship` (or `npx eas-cli@latest build --platform android --profile preview`) to produce the first `preview` APK that includes `expo-updates` and the `preview` channel.
   - Install that APK over the existing app on your phone. From then on, moving the `release` tag (`npm run ship`) ships JS-only changes over the air automatically.

## Manual CLI commands & rollback

- **Ship the current commit to your phone:**
  ```bash
  npm run ship
  ```
- **Publish an OTA update manually (without moving `release`):**
  ```bash
  npx eas-cli@latest update --channel preview --message "Short description"
  ```
- **Build a new `preview` APK manually:**
  ```bash
  npx eas-cli@latest build --platform android --profile preview
  ```
- **Roll back a bad OTA update:**
  - Preferred: move `release` back to a previous good commit (`git tag -f release <commit> && git push -f origin release`) so CI automatically publishes that bundle.
  - Fast CLI shortcut: `npx eas-cli@latest update:republish --channel preview` (pick the previous good update).
  - If an update crashes during startup, `expo-updates` automatically falls back to the last working bundle.
