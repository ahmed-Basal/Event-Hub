# Implementation Plan: Community Real-Time Q&A, Notifications & Developer Profiles

**Branch**: `004-community-realtime-profiles` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/004-community-realtime-profiles/spec.md`

## Summary

Deliver three cohesive community vertical slices—`Features/Comments` (SignalR + REST Q&A), `Features/Notifications` (SSE + Redis Pub/Sub + Expo Push + retention cleanup), and `Features/Profiles` (profiles, follower graph, Cloudinary + SQL `StoredPhoto` magic-byte media pipeline)—all engineered for zero-JWT real-time auth and optional Redis/Cloudinary cloud operation.

## Technical Context

**Language/Version**: C# / .NET 11 (`net11.0`)

**Primary Dependencies**: FastEndpoints 9, ASP.NET Core SignalR (+ optional `StackExchangeRedis` backplane), ASP.NET DataProtection (`EntityFrameworkCore`), CloudinaryDotNet 1.29 (optional), Hangfire 1.8

**Storage**: `Comments`, `Notifications`, `UserPushTokens`, `Photos`, `StoredPhotos`, `UserFollowings`, `DataProtectionKeys`

**Testing**: xUnit (`Core.Tests`: `SseNotificationBrokerTests`, `SecurityAndReliabilityTests`, `MobileExtensionsTests`, `RichDomainModelsTests`; `Integration.Tests`)

**Target Platform**: Linux containers (Docker & Azure App Service `F1 Free`)

**Project Type**: 3 backend vertical slices (`Comments`, `Notifications`, `Profiles`)

**Performance Goals**: Indexed queries on `(ActivityId, CreatedAt)`, `(RecipientId, IsRead, CreatedAt)`, `UserId`, `TargetId`, and unique `Token`; bounded local SSE channels prevent unbounded memory growth

**Constraints**: No JWTs in query strings; max 5 MB image uploads with magic-byte validation; Redis and Cloudinary strictly optional

**Scale/Scope**: 19 FastEndpoints + 1 SignalR Hub + 1 Hangfire cleanup job

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **I. VSA**: Registered via `NotificationsFeature` and `ProfilesFeature` (`IFeatureInstaller`); endpoints strictly under `Commands/` and `Queries/`.
- **III. Dual-DB & Cloud Resilience**: Redis optional for SignalR/SSE (`dp_*` DataProtection tickets + bounded `Channel<NotificationDto>`); Cloudinary optional (`StoredPhoto` SQL fallback).
- **IV. Zero-JWT Real-Time**: 30s single-use opaque tickets for both `/comments` and `/api/notifications/stream`.
- **VI. Verification**: Covered by `SseNotificationBrokerTests`, `SecurityAndReliabilityTests`, and `MobileExtensionsTests`.

## Project Structure

### Documentation (this feature)

```text
specs/004-community-realtime-profiles/
├── spec.md
├── plan.md
└── data-model.md
```

### Source Code (repository root)

```text
backend/src/DevMeet.API/Features/
├── Comments/
│   ├── Comment.cs
│   ├── CommentHub.cs                         # SignalR Hub (/comments)
│   ├── Commands/
│   │   ├── CreateCommentTicket.cs            # POST /api/comments/ticket
│   │   └── PostActivityComment.cs            # POST /api/comments/{activityId}
│   └── Queries/
│       └── GetActivityComments.cs            # GET /api/comments/{activityId}
├── Notifications/
│   ├── NotificationsFeature.cs
│   ├── Notification.cs
│   ├── UserPushToken.cs
│   ├── NotificationService.cs                # Redis Pub/Sub + local Channel<T> SSE broker
│   ├── ExpoPushSender.cs                     # Expo Push API sender
│   ├── CleanupOldNotificationsJob.cs         # Daily 04:00 UTC (>60d read cleanup)
│   ├── Commands/ (CreateSseTicket, MarkNotificationRead, MarkAllNotificationsRead, RegisterPushToken, UnregisterPushToken)
│   └── Queries/ (GetNotifications, StreamNotifications)
└── Profiles/
    ├── ProfilesFeature.cs
    ├── ProfileEntities.cs                    # Photo, StoredPhoto, UserFollowing + DTOs
    ├── PhotoAccessor.cs                      # Cloudinary + SQL StoredPhoto fallback
    ├── Commands/ (AddPhoto, DeletePhoto, SetMainPhoto, EditProfile, FollowToggle)
    └── Queries/ (GetProfile, GetFollowings, GetUserActivities, GetPhotoImage)
```

**Structure Decision**: Grouped into one community & real-time specification covering the three tightly interacting social/realtime slices.

## Complexity Tracking

No constitution violations.
