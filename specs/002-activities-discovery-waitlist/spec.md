# Feature Specification: Activities, Discovery & FIFO Waitlist

**Feature Branch**: `002-activities-discovery-waitlist`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `backend/src/DevMeet.API/Features/Activities/`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Public Event Discovery, Filtering & Home Landing Data (Priority: P1)

Guests and authenticated attendees browse upcoming developer meetups across Egypt using track/category, city, date, price (free/paid), search query, and map coordinate data with fast cached responses.

**Why this priority**: Discovery is the primary entry point for both anonymous visitors and returning developers.

**Independent Test**: Call `GET /api/home`, `GET /api/activities`, and `GET /api/activities/{id}` anonymously and verify paginated/filtered DTOs, attendee summaries, and zero 401 errors.

**Acceptance Scenarios**:

1. **Given** active upcoming activities in the database, **When** a guest requests `GET /api/home`, **Then** the API returns landing metrics and featured upcoming meetups.
2. **Given** multiple meetups across Cairo, Giza, and Alexandria, **When** a user filters `GET /api/activities` by category, date, or host/going predicate, **Then** only matching activities are returned as typed DTOs.
3. **Given** an activity ID or slug, **When** a user requests `GET /api/activities/{id}`, **Then** full event details, venue coordinates, capacity, attendee list, and waitlist status are returned.

---

### User Story 2 - Organizer Event Creation, Editing, Cover Upload & Safe Deletion (Priority: P1)

Users with `Organizer` or `Admin` roles create meetups (free or paid, with optional capacity caps, tags, difficulty level, and Egypt venue coordinates), upload cover images, edit details safely under capacity locks, and delete events they host.

**Why this priority**: Community organizers need self-service event publishing with guardrails that protect existing attendees and in-flight ticket checkouts.

**Independent Test**: Authenticate as `Organizer`, call `POST /api/activities`, `POST /api/activities/upload-cover`, `PUT /api/activities/{id}`, and `DELETE /api/activities/{id}` verifying `IsHostRequirement` enforcement and capacity validation.

**Acceptance Scenarios**:

1. **Given** an `Organizer` or `Admin`, **When** they submit `POST /api/activities`, **Then** the activity is created with a unique URL slug, normalized tags, UTC date, and the creator registered as `IsHost = true`.
2. **Given** a host editing an event via `PUT /api/activities/{id}`, **When** they attempt to set `MaxCapacity` below `Attendees.Count + activePendingOrders`, **Then** the request acquires the `activity:{id}` lock and fails cleanly with a validation error.
3. **Given** an event host calling `POST /api/activities/{id}/attend`, **When** the event is active, **Then** the event transitions to `IsCancelled = true` (or reactivates if already cancelled) and notifies attendees.

---

### User Story 3 - Concurrency-Safe Free RSVP & Automatic FIFO Waitlist Promotion (Priority: P1)

Attendees join or leave free meetups in one click; when a meetup reaches `MaxCapacity`, additional attendees join a FIFO waitlist and are automatically promoted (with live notification + email) the moment a confirmed seat opens.

**Why this priority**: Eliminates race-condition overbooking and manual waitlist management for popular Egyptian tech meetups.

**Independent Test**: Fill a free activity to `MaxCapacity = 2`, have a 3rd user call `POST /api/activities/{id}/attend` (enters waitlist), have a confirmed attendee leave, and verify the 3rd user is automatically promoted and notified.

**Acceptance Scenarios**:

1. **Given** a free upcoming activity with remaining seats, **When** concurrent users call `POST /api/activities/{id}/attend`, **Then** writes serialize on `activity:{id}` so confirmed attendees never exceed `MaxCapacity`.
2. **Given** a full free activity, **When** another user calls `POST /api/activities/{id}/attend`, **Then** they are appended to `ActivityWaitlistEntries` ordered by `JoinedAtUtc`.
3. **Given** a waitlisted queue, **When** a confirmed attendee leaves, **Then** `Activity.PopNextWaitlistedUser()` promotes the earliest `JoinedAtUtc` entry into `ActivityAttendees` and `WaitlistPromotionNotifier` dispatches an in-app notification and email.
4. **Given** a paid activity (`Price > 0`), **When** an attendee tries to join or cancel via `POST /api/activities/{id}/attend`, **Then** the domain rejects the toggle and directs them to paid checkout or refund flows.

---

### User Story 4 - Automated 24-Hour Activity Reminders (Priority: P2)

A scheduled Hangfire job finds upcoming non-cancelled activities within the 24-hour window, atomically claims `ReminderSentAtUtc`, and notifies confirmed attendees exactly once.

**Why this priority**: Reduces event no-shows while guaranteeing reminders are never duplicated across retries or concurrent workers.

**Independent Test**: Run `SendUpcomingActivityRemindersJob` against an activity starting in <24h and verify `ReminderSentAtUtc` is stamped once via conditional `ExecuteUpdateAsync` and a second run sends zero duplicates.

**Acceptance Scenarios**:

1. **Given** an upcoming activity within 24 hours with `ReminderSentAtUtc == null`, **When** `SendUpcomingActivityRemindersJob` runs (`0 * * * *`), **Then** it atomically claims the activity (`Where(a => a.Id == id && a.ReminderSentAtUtc == null)`) and sends reminder notifications/emails.

---

### Edge Cases

- What happens when a user attempts to RSVP to a cancelled or past activity? `ValidateFreeJoin()` rejects with an explicit reason (`400 Bad Request`).
- What happens when `MaxCapacity <= 0` is provided? Rejected by domain guard (`ArgumentOutOfRangeException` / validator `400`).
- What happens when two requests edit or toggle attendance concurrently on the same event? Serialized via `DatabaseExtensions.AcquireActivityLockAsync` (`activity:{id}`) plus optimistic concurrency (`xmin` / `RowVersion`).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST support public discovery via `GET /api/home`, `GET /api/activities`, and `GET /api/activities/{id}` with OutputCache invalidation on writes.
- **FR-002**: System MUST restrict `POST /api/activities` and `POST /api/activities/upload-cover` to `Admin` and `Organizer`, and restrict `PUT /api/activities/{id}` and `DELETE /api/activities/{id}` via `IsHostRequirement`.
- **FR-003**: System MUST serialize `UpdateAttendance` and `EditActivity` under the canonical `activity:{activityId}` transaction-scoped lock.
- **FR-004**: System MUST enforce FIFO waitlist ordering by `JoinedAtUtc` and auto-promote + notify (`WaitlistPromotionNotifier`) whenever a confirmed seat is freed.
- **FR-005**: System MUST prevent hosts from reducing `MaxCapacity` below `Attendees.Count + activePendingOrders`.
- **FR-006**: System MUST schedule `SendUpcomingActivityRemindersJob` hourly (`0 * * * *`, `default` queue) with `[DisableConcurrentExecution]` and atomic `ReminderSentAtUtc` claiming.

### Key Entities

- **Activity**: Aggregate root representing a meetup (`Id`, `Title`, `Slug`, `Date`, `Description`, `Category`, `IsCancelled`, `City`, `Venue`, `Latitude`, `Longitude`, `Image`, `Level`, `Price`, `Currency`, `MaxCapacity`, `ReminderSentAtUtc`, `Tags`, `Attendees`, `Waitlist`).
- **ActivityAttendee**: Composite-keyed (`ActivityId`, `UserId`) attendance record with `IsHost` and `DateJoined`.
- **ActivityWaitlistEntry**: Composite-keyed (`ActivityId`, `UserId`) FIFO waitlist record with `JoinedAtUtc`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Under concurrent burst RSVP tests (`ConcurrencyAndLockingTests`, `PostgresReliabilityIntegrationTests`), confirmed attendees NEVER exceed `MaxCapacity`.
- **SC-002**: Waitlist promotions strictly preserve FIFO order and trigger both real-time notification and email dispatch.
- **SC-003**: Hourly reminder job guarantees at-most-once reminder claiming per activity.

## Assumptions

- Egyptian tech hub venue presets (The Greek Campus, Smart Village, Creativa, Bibliotheca Alexandrina, etc.) are presented by Web and Mobile UIs and stored as standard `City`, `Venue`, `Latitude`, `Longitude` fields on `Activity`.
- Paid event attendance is granted solely via `Features/Payments` fulfillment, never via free RSVP toggle.
