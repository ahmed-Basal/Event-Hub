# Data Model & Contracts: Community Real-Time Q&A, Notifications & Developer Profiles

## Entities

| Table | Key & Indexes | Key Fields |
| :--- | :--- | :--- |
| `Comments` | PK `Id`; Index `(ActivityId, CreatedAt)` | `Body` (max 2000), `UserId`, `ActivityId`, `CreatedAt` |
| `Notifications` | PK `Id`; Index `(RecipientId, IsRead, CreatedAt)` | `RecipientId`, `ActorId?`, `Type` (12 enum values), `Message` (max 500), `TargetUrl?`, `IsRead`, `CreatedAt` |
| `UserPushTokens` | PK `Id`; Unique `Token`; Index `UserId` | `UserId`, `Token` (max 255, Expo format), `Platform` (`ios` \| `android`), `DeviceName?` |
| `Photos` | PK `Id`; Index `UserId` | `Url`, `IsMain`, `UserId` |
| `StoredPhotos` | PK `Id` | `ContentType` (max 100), `Data` (`byte[]`), `CreatedAtUtc` |
| `UserFollowings` | PK `(ObserverId, TargetId)`; Index `TargetId` | Directed follow edge (self-follow rejected) |

## API & Hub Contracts

### Comments (`Features/Comments`)
- `SignalR Hub /comments` — Authenticated via 30s opaque ticket from `POST /api/comments/ticket`
- `POST /api/comments/ticket` (Authenticated) — Issues single-use SignalR ticket
- `GET /api/comments/{activityId}` (Anonymous) — Lists event Q&A history
- `POST /api/comments/{activityId}` (Authenticated) — REST comment creation

### Notifications (`Features/Notifications`)
- `GET /api/notifications` (Authenticated) — Lists user notifications
- `POST /api/notifications/ticket` (Authenticated) — Issues 30s single-use SSE ticket
- `GET /api/notifications/stream` (Opaque ticket query param) — Server-Sent Events stream with 25s heartbeats
- `POST /api/notifications/{id}/read` & `POST /api/notifications/read-all` (Authenticated)
- `POST /api/notifications/push-tokens` & `DELETE /api/notifications/push-tokens` (Authenticated)

### Profiles (`Features/Profiles`)
- `GET /api/profiles/{username}` (Anonymous) — Returns `UserProfileDto`
- `PUT /api/profiles` (Authenticated) — Updates `DisplayName` and `Bio`
- `GET /api/profiles/{username}/activities` (Anonymous) — Past/future/hosting activities
- `POST /api/profiles/{username}/follow` (Authenticated) & `GET /api/profiles/{username}/follow-list` (Anonymous)
- `POST /api/profiles/add-photo` (Authenticated) — Magic-byte validated image upload
- `PUT /api/profiles/photos/set-main` (also `/api/profiles/{photoId}/setMain`) (Authenticated)
- `DELETE /api/profiles/photos` (also `/api/profiles/{photoId}/photos`) (Authenticated; forbids deleting main photo)
- `GET /api/profiles/photos/{photoId}/image` (Anonymous) — Serves `StoredPhoto` bytes
