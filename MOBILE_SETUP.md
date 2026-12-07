# MOBILE SETUP & PACKAGING GUIDE — ResQMap Native App

**Directory:** `mobile/`  
**Framework:** Expo SDK 52 · React Native 0.76 · TypeScript · Expo Router 4  
**Package ID (Android & iOS):** `id.resqmap.app`

---

## 1. Architecture Summary

The mobile app connects directly to the shared ResQMap backend (`https://lombamenang.vercel.app` by default, configurable via `EXPO_PUBLIC_API_BASE_URL`) without a separate backend or duplicate database:
- **Bottom Tabs (`mobile/app/(tabs)/`)**: `Beranda`, `Peta` (live MapLibre WebView + native 38-province/incident offline fallback), `Laporan` (Aid Needs & Community Reports with offline draft & queue), `Aktivitas` (pending offline sync queue & server review status), `Profil`.
- **Auth & Security**: Native OTP registration, login, password reset, and signed Bearer token persistence in `expo-secure-store`.
- **Offline Support**: `NetInfo` connectivity detection, `AsyncStorage` snapshot caching (timestamps displayed explicitly in WIB — never presented as live data), local drafts, and `X-Idempotency-Key` deduplicated synchronization.

---

## 2. Local Development & Testing

```bash
cd mobile
npm install
npm run typecheck
npm test
npx expo config --type public
```

To start Metro / Expo Dev Server against production or a local LAN Next.js backend:

```bash
# Default (connects to https://lombamenang.vercel.app)
npx expo start

# Or point to your local machine LAN IP while running `npm run dev` at repo root:
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.10:3000 npx expo start
```

Scan the QR code with **Expo Go** on Android/iOS (same Wi-Fi network).

---

## 3. Android APK / AAB Packaging (Competition Build)

Build profiles are configured in `mobile/eas.json`:
- `preview`: Produces an installable **APK** (`buildType: "apk"`) for judges and physical Android device testing.
- `production`: Produces a Google Play **App Bundle (AAB)** (`buildType: "app-bundle"`).

### Option A — Expo Application Services (Recommended, Zero Local Android SDK Needed)
```bash
npm install -g eas-cli
eas login
cd mobile
eas build --platform android --profile preview
```

### Option B — Local Android Gradle Build (Requires JDK 17 + Android SDK)
```bash
cd mobile
npx expo prebuild --platform android
cd android
./gradlew assembleRelease
```

---

## 4. Environment Check Note (7 December 2026)

On the current development workstation, `java`, `adb`, `ANDROID_HOME`, and global `eas`/`expo` CLIs are **not installed locally**. Therefore, mobile validation on this machine covers TypeScript compilation (`tsc --noEmit`), Vitest unit/offline-sync/API-client tests, and Expo manifest validation (`expo config --type public`). Binary `.apk`/`.aab` compilation should be executed via `eas build -p android --profile preview` in CI or an Expo account prior to final binary upload.
