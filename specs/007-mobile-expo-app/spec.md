# Feature Specification: Mobile Application (Expo React Native + Web Preview)

**Feature Branch**: `007-mobile-expo-app`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `mobile/` (Expo ~58, React Native 0.88, Expo Router, NativeWind v4, Redux Toolkit + RTK Query + MMKV offline persistence, Clerk Expo, Stripe React Native, Android APK CI/CD).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Clerk Authentication, 1-Tap Demo Role Fill & RBAC Experience (Priority: P1)

Mobile users sign in or register through Clerk (`@clerk/expo`) using secure device token caching (`expo-secure-store`), with **1-Tap Demo Role Fill** buttons on the Sign-In screen for instant testing of Admin, Organizer, Moderator, and Attendee roles.

**Why this priority**: Enables rapid cross-role verification on both Android APKs and the live Azure Expo Web Preview while securing real sessions in hardware-backed secure storage.

**Independent Test**: Run `mobile/__tests__/RoleFlowsMatrix.test.tsx`, sign in with each role, and verify navigation tabs, Organizer Studio visibility, Admin Command Center gating, and Moderator isolation.

**Acceptance Scenarios**:

1. **Given** a user on `app/(auth)/sign-in.tsx`, **When** they tap a Demo Role Fill button or enter credentials, **Then** Clerk authenticates, `ClerkAuthBridge` supplies fresh Bearer tokens to RTK Query (`baseApi`), and the user enters the role-appropriate tab shell.
2. **Given** an authenticated `Moderator` or `User`, **When** they inspect navigation, **Then** Organizer Studio (`/organizer/*`) and Admin Command Center (`/admin`) remain strictly gated.

---

### User Story 2 - Offline-First QR Ticket Wallet & Paid Mobile Checkout (Priority: P1)

Attendees discover meetups via FlashList and Dark Egypt Map (`LeafletMapView`), purchase paid tickets using `SmartCheckoutModal` (native Stripe PaymentSheet via `POST /api/payments/payment-intent/{id}` or Sandbox Checkout fallback), and access their `DEVMEET-*` QR tickets completely offline with screen brightness boost.

**Why this priority**: Conference/meetup venues frequently suffer weak indoor cellular reception; offline QR tickets guarantee zero door friction.

**Independent Test**: Purchase a ticket, toggle device offline (`NetInfo`), open `app/(tabs)/tickets.tsx`, and verify cached QR codes render from MMKV (`ticketsCacheSlice`) while `OfflineBanner` displays cleanly.

**Acceptance Scenarios**:

1. **Given** purchased tickets fetched online, **When** the device goes offline, **Then** `ticketsCacheSlice` persisted in MMKV (`storage.ts` / `storage.web.ts`) renders all QR passes (`react-native-qrcode-svg`) and supports brightness boost (`expo-brightness`) and native calendar export (`expo-calendar`).
2. **Given** a paid event on Android/iOS vs. Web Preview, **When** the user opens `SmartCheckoutModal`, **Then** platform bridges (`StripeProviderBridge` / `useStripeBridge` `.ts` vs `.web.ts`) execute native Stripe PaymentSheet or Sandbox checkout seamlessly.

---

### User Story 3 - Organizer Studio, Pro QR Door Scanner & Offline Check-In Queue (Priority: P1)

Organizers create/edit meetups (`app/organizer/create.tsx`, `edit/[id].tsx`) with Egyptian venue presets and scan attendee QR tickets at the door (`app/organizer/scanner.tsx`) with camera + haptic feedback and an MMKV-persisted **Offline Check-In Queue** that syncs automatically upon reconnect.

**Why this priority**: Allows organizers to keep venue queues moving even if venue Wi-Fi drops temporarily.

**Independent Test**: Run `mobile/__tests__/offlineCheckInSlice.test.ts` verifying scans queued while offline deduplicate cleanly and replay against `POST /api/payments/check-in` once online.

**Acceptance Scenarios**:

1. **Given** an Organizer scanning a `DEVMEET-*` QR code via `expo-camera` while offline, **When** the scan completes, **Then** the code is enqueued in `offlineCheckInSlice` (MMKV persisted) with haptic confirmation (`expo-haptics`) and synced automatically when `networkSlice` detects connectivity.
2. **Given** an Organizer online, **When** a code is scanned, **Then** `POST /api/payments/check-in` validates in real time and surfaces already-checked-in conflicts clearly.

---

### User Story 4 - Biometric-Guarded Admin Command Center, Live Q&A & Expo Push Alerts (Priority: P2)

Administrators review KPIs, moderate events, manage RBAC roles, and execute **biometric-guarded refunds** (`biometricGuard.ts` via `expo-local-authentication`) on `app/admin/index.tsx`, while all users participate in SignalR `LiveQaChat` and receive native push notifications (`expo-notifications`).

**Why this priority**: Brings full operational parity to mobile while protecting irreversible financial actions with device biometrics.

**Independent Test**: Run `mobile/__tests__/AdminCommandCenter.test.tsx` and `mobile/__tests__/biometricGuard.test.ts` to verify biometric prompt gating and safe web fallback.

**Acceptance Scenarios**:

1. **Given** an Admin initiating a refund in `app/admin/index.tsx`, **When** `biometricGuard` executes on a native device, **Then** Face ID / fingerprint confirmation is required before `POST /api/admin/orders/{orderId}/refund` fires.
2. **Given** Azure SQL cold-start latency, **When** initial API calls exceed threshold, **Then** `ColdStartBanner` informs the user non-destructively (`ColdStartBanner.test.tsx`).

---

### Edge Cases

- What happens on Expo Web Preview where native modules (`react-native-mmkv`, `@stripe/stripe-react-native`, native `react-native-webview`) behave differently? Platform-specific `.web.ts`/`.web.tsx` modules (`storage.web.ts`, `LeafletMapView.web.tsx`, `StripeProviderBridge.web.tsx`, `useStripeBridge.web.ts`) keep web parity clean.
- What happens if someone manually edits `android/` or `ios/`? Forbidden by Continuous Native Generation (`mobile/AGENTS.md`); all native configuration lives in `app.config.ts` / `app.json` and is built via `npx expo prebuild --platform android --clean` in `.github/workflows/android-apk.yml`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: Mobile app MUST use Expo Router (`mobile/app/`) with tabs (`index`, `map`, `tickets`, `alerts`, `profile`), auth routes (`(auth)/sign-in`, `sign-up`), `onboarding`, `activities/[id]`, `organizer/*`, and `admin/index`.
- **FR-002**: State management MUST use Redux Toolkit + RTK Query (`baseApi` + 7 endpoint slices) with `redux-persist` persisting `preferences`, `ticketsCache`, and `offlineCheckIn` to MMKV (native) / Web storage (web).
- **FR-003**: Mobile MUST integrate `@clerk/expo` with `expo-secure-store` token cache and include 1-Tap Demo Role Fill on Sign-In.
- **FR-004**: Mobile MUST support offline QR ticket rendering, offline check-in queuing + replay, `OfflineBanner`, and `ColdStartBanner`.
- **FR-005**: Sensitive Admin refund actions MUST pass through `biometricGuard` (`expo-local-authentication`).
- **FR-006**: Mobile MUST build both an Azure Web Preview (`devmeet-egypt-mobile`) and a signed Android Release APK (`arm64-v8a` + `armeabi-v7a`) via `.github/workflows/android-apk.yml`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: `npx tsc --noEmit` and all 7 Jest test suites (`npm test -- --watchAll=false`) pass in CI (`ci.yml` and `android-apk.yml`).
- **SC-002**: Android Release APK compiles cleanly via `npx expo prebuild` + `./gradlew assembleRelease` and publishes automatically to GitHub Releases.
- **SC-003**: Offline QR tickets and offline door check-in queues survive full app restarts via MMKV persistence.

## Assumptions

- Package installations strictly use `npx expo install <package>` to stay compatible with Expo SDK ~58 and React Native 0.88.
- Physical device push tokens are registered only on native iOS/Android builds with user notification permission granted.
