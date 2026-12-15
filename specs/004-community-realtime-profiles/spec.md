# Feature Specification: Community Real-Time Q&A, Notifications & Developer Profiles

**Feature Branch**: `004-community-realtime-profiles`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `backend/src/DevMeet.API/Features/Comments/`, `Features/Notifications/`, and `Features/Profiles/`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Live Event Q&A Chat via SignalR with Opaque Tickets (Priority: P1)

Attendees and speakers discuss meetups in real time on `/comments` SignalR Hub or via REST fallback without ever placing JWTs in WebSocket query strings.

**Why this priority**: Real-time Q&A drives developer engagement before, during, and after meetups while upholding strict zero-JWT security.

**Independent Test**: Issue a 30-second opaque ticket via `POST /api/comments/ticket`, connect to `/comments` SignalR hub, post a comment, and confirm broadcast to connected group clients and persistence via `GET /api/comments/{activityId}`.

**Acceptance Scenarios**:

1. **Given** an authenticated user, **When** they request `POST /api/comments/ticket`, **Then** the API returns a 30-second single-use opaque ticket (Redis `StringGetDeleteAsync` or DataProtection `dp_*` fallback when Redis is absent).
2. **Given** a connected SignalR client or REST caller (`POST /api/comments/{activityId}`), **When** a valid comment (<= 2000 chars) is posted, **Then** it persists in `Comments`, broadcasts to activity listeners, and notifies the host/participants.

---

### User Story 2 - Real-Time SSE Alerts & Native Mobile Expo Push Notifications (Priority: P1)

Users receive instant in-app alerts via Server-Sent Events (`GET /api/notifications/stream`) on web and native push notifications via Expo Push (`UserPushTokens`) on iOS/Android, with unread tracking and scheduled cleanup.

**Why this priority**: Ensures timely delivery of waitlist promotions, ticket confirmations, event cancellations, comments, and new followers across web and mobile.

**Independent Test**: Obtain an SSE ticket (`POST /api/notifications/ticket`), subscribe to `GET /api/notifications/stream?ticket=...`, trigger a notification, verify live SSE frame delivery + 25s heartbeats, and test `POST/DELETE /api/notifications/push-tokens`.

**Acceptance Scenarios**:

1. **Given** an authenticated user, **When** they open `GET /api/notifications/stream` with a valid 30s single-use SSE ticket, **Then** the server streams live `NotificationDto` payloads (via Redis Pub/Sub or local bounded `Channel<NotificationDto>`) plus 25-second keepalive heartbeats.
2. **Given** a mobile device with an Expo push token (`ExponentPushToken[...]` or `ExpoPushToken[...]`), **When** it calls `POST /api/notifications/push-tokens`, **Then** `UserPushToken` is registered/reassigned (validated for `ios`/`android`) and `ExpoPushSender` delivers native pushes when notifications are created.
3. **Given** read notifications older than 60 days, **When** `CleanupOldNotificationsJob` runs (`0 4 * * *`, `maintenance` queue), **Then** old read rows are purged cleanly.

---

### User Story 3 - Developer Profiles, Follower Graph & Dual-Storage Avatar Gallery (Priority: P2)

Developers customize their display name and bio, upload/crop profile avatars (stored in Cloudinary or DB `StoredPhotos` fallback after magic-byte verification), switch their main avatar, follow/unfollow peers, and view hosted/attending event history.

**Why this priority**: Builds Egypt's local developer community network while operating at `$0/month` even when external object storage (Cloudinary) is unconfigured.

**Independent Test**: Upload a valid JPG/PNG/WebP image (`<= 5 MB`) via `POST /api/profiles/add-photo`, set it as main, toggle follow on another developer (`POST /api/profiles/{username}/follow`), and retrieve `GET /api/profiles/{username}`.

**Acceptance Scenarios**:

1. **Given** an authenticated user uploading an image via `POST /api/profiles/add-photo`, **When** Cloudinary is unconfigured, **Then** `PhotoAccessor` validates binary magic bytes (JPG/PNG/WebP, max 5 MB), persists bytes in `StoredPhotos`, and serves them via `GET /api/profiles/photos/{photoId}/image`.
2. **Given** a user attempting to delete their current main photo (`DELETE /api/profiles/photos`), **Then** the API rejects with `400 Bad Request` (`Cannot delete main photo.`).
3. **Given** a user attempting to follow themselves (`POST /api/profiles/{self}/follow`), **Then** `UserFollowing.Create` rejects self-following.

---

### Edge Cases

- What happens when an attacker uploads a disguised script or >5 MB file as a profile photo or cover? Rejected by magic-byte inspection and size cap before storage.
- What happens when an SSE or SignalR ticket is replayed or expired (>30s)? Rejected with `401 Unauthorized` (single-use atomic redeem in Redis or time-limited DataProtection expiration).
- What happens when an invalid push token format or platform (not `ios`/`android`) is submitted? Rejected by `UserPushToken.IsValidExpoPushToken` and platform validation (`400 Bad Request`).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST authenticate SignalR (`/comments`) and SSE (`/api/notifications/stream`) via 30-second single-use opaque tickets (`POST /api/comments/ticket`, `POST /api/notifications/ticket`) supporting both Redis and DataProtection `dp_*` fallback.
- **FR-002**: System MUST support live Q&A via SignalR `CommentHub` plus REST `GET /api/comments/{activityId}` and `POST /api/comments/{activityId}`.
- **FR-003**: System MUST support all 12 `NotificationType` values, `GET /api/notifications`, `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all`, and `CleanupOldNotificationsJob` (60-day retention).
- **FR-004**: System MUST support Expo Push token registration/unregistration (`POST/DELETE /api/notifications/push-tokens`) and `ExpoPushSender` delivery.
- **FR-005**: System MUST support developer profiles (`GET /api/profiles/{username}`, `PUT /api/profiles`, `GET /api/profiles/{username}/activities`), follow graph (`POST /api/profiles/{username}/follow`, `GET /api/profiles/{username}/follow-list`), and photo gallery (`POST /api/profiles/add-photo`, `PUT /api/profiles/photos/set-main`, `DELETE /api/profiles/photos`, `GET /api/profiles/photos/{photoId}/image`).
- **FR-006**: `IPhotoAccessor` MUST verify image magic bytes (JPG/PNG/WebP, max 5 MB) and transparently fall back from Cloudinary to SQL `StoredPhotos`.

### Key Entities

- **Comment**: Event discussion message (`Id`, `ActivityId`, `UserId`, `Body` max 2000 chars, `CreatedAt`).
- **Notification**: Per-user alert (`Id`, `RecipientId`, `ActorId`, `Type`, `Message` max 500 chars, `TargetUrl`, `IsRead`, `CreatedAt`).
- **UserPushToken**: Mobile push registration (`Id`, `UserId`, `Token` unique, `Platform` `ios|android`, `DeviceName`).
- **Photo** & **StoredPhoto**: User avatar metadata (`IsMain`) and optional SQL binary blob fallback (`ContentType`, `Data`).
- **UserFollowing**: Directed follower edge `(ObserverId, TargetId)` forbidding self-follow.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Zero JWTs appear in WebSocket/SSE URLs or server logs; single-use ticket replay fails 100% of the time (`SecurityAndReliabilityTests`, `SseNotificationBrokerTests`).
- **SC-002**: SSE streams sustain idle connections via 25-second heartbeats and work identically with Redis Pub/Sub or local bounded channels.
- **SC-003**: Photo uploads work seamlessly on `$0/mo` Azure deployments with zero Cloudinary credentials configured.

## Assumptions

- Expo Push notifications target real physical iOS/Android devices (web preview relies on SSE and polling).
- Profile photo cropping happens client-side (React Cropper on Web; Expo Image Manipulator on Mobile) prior to upload.
