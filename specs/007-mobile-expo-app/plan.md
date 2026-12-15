# Implementation Plan: Mobile Application (Expo React Native + Web Preview)

**Branch**: `007-mobile-expo-app` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/007-mobile-expo-app/spec.md`

## Summary

Maintain the cross-platform Expo React Native mobile application (`mobile/`) targeting native Android APKs (via CNG + Gradle CI) and Azure Expo Web Preview, built with Expo Router, NativeWind v4, Redux Toolkit + RTK Query + MMKV offline persistence, Clerk Expo auth, Stripe React Native / Sandbox checkout, biometric admin protection, and SignalR live Q&A.

## Technical Context

**Language/Version**: TypeScript ~6.0 / React 19.3 / React Native 0.88.1 / Expo SDK ~58.1

**Primary Dependencies**: `expo-router`, `nativewind` 4, `@reduxjs/toolkit` + `redux-persist` + `react-native-mmkv`, `@clerk/expo` + `expo-secure-store`, `@stripe/stripe-react-native`, `@microsoft/signalr` 11, `@shopify/flash-list`, `expo-camera`, `expo-local-authentication`, `expo-notifications`, `expo-brightness`, `expo-calendar`, `expo-haptics`, `react-native-qrcode-svg`, `react-hook-form` + `zod`

**Storage**: `expo-secure-store` (Clerk tokens); `react-native-mmkv` (native) / Web storage fallback (`storage.web.ts`) persisting `preferences`, `ticketsCache`, `offlineCheckIn`

**Testing**: Jest 30 + `@testing-library/react-native` (`mobile/__tests__/*.test.ts(x)`) + `npx tsc --noEmit`

**Target Platform**: Android (`arm64-v8a`, `armeabi-v7a` APK), iOS (CNG/EAS), Web Preview (Azure App Service `F1 Free` Spain Central)

**Project Type**: Cross-platform mobile + web preview app

**Performance Goals**: 60 fps list scrolling via `@shopify/flash-list`, instant cold-launch hydration from MMKV, graceful cold-start UX via `ColdStartBanner`

**Constraints**: Continuous Native Generation (never hand-edit `android/` or `ios/`); always use `npx expo install`; platform `.web.ts(x)` shims required for native-only SDKs

**Scale/Scope**: 14 Expo Router screens, 7 RTK Query API slices, 4 Redux state slices, 7 Jest test suites

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **III. Cloud Resilience**: `ColdStartBanner` and `OfflineBanner` gracefully handle Azure SQL `AutoPause` and offline venue conditions.
- **V. Contract & Mobile Governance**: Follows `mobile/AGENTS.md` CNG rules; MMKV offline ticket wallet & check-in queue; `biometricGuard` protects admin refunds.
- **VI. Verification**: Mobile CI (`ci.yml`) and APK workflow (`android-apk.yml`) gate merges and releases on `tsc --noEmit` + Jest test suites.

## Project Structure

### Documentation (this feature)

```text
specs/007-mobile-expo-app/
├── spec.md
└── plan.md
```

### Source Code (repository root)

```text
mobile/
├── app.config.ts, app.json, eas.json, AGENTS.md
├── app/
│   ├── _layout.tsx, onboarding.tsx
│   ├── (auth)/ (sign-in.tsx, sign-up.tsx, _layout.tsx)
│   ├── (tabs)/ (index.tsx, map.tsx, tickets.tsx, alerts.tsx, profile.tsx, _layout.tsx)
│   ├── activities/[id].tsx
│   ├── organizer/ (create.tsx, scanner.tsx, edit/[id].tsx)
│   └── admin/index.tsx
├── src/
│   ├── components/ (activities/LiveQaChat, common/*, map/LeafletMapView*, organizer/EventForm, payments/*)
│   ├── services/ (auth/ClerkAuthBridge, auth/tokenCache, security/biometricGuard)
│   ├── store/
│   │   ├── store.ts, hooks.ts, storage.ts, storage.web.ts
│   │   ├── api/ (baseApi.ts, types.ts, endpoints/{activities,admin,comments,identity,notifications,payments,profiles}Api.ts)
│   │   └── slices/ (networkSlice, offlineCheckInSlice, preferencesSlice, ticketsCacheSlice)
│   ├── theme/tokens.ts
│   └── utils/ (geo.ts, mediaUrl.ts, nativeActions.ts)
└── __tests__/ (7 Jest suites)
```

**Structure Decision**: Clean separation between Expo Router route files (`mobile/app/`) and reusable domain/store/component modules (`mobile/src/`).

## Complexity Tracking

No constitution violations.
