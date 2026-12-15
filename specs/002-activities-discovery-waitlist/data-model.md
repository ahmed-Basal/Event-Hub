# Data Model & Contracts: Activities, Discovery & FIFO Waitlist

## Entities

### `Activity` (`Activities` Table)

| Column | Type / Constraint | Notes |
| :--- | :--- | :--- |
| `ID` (`Id`) | `string` (PK) | GUID string |
| `Title` | `string(150)`, Required | Generates normalized `Slug` |
| `Slug` | `string(200)`, Required, Unique Index | URL-friendly identifier via `SlugHelper` |
| `Date` | `DateTimeOffset`, Indexed | Stored in UTC |
| `Description` | `string`, Required | Event description |
| `Category` | `string(100)`, Required, Indexed | Track/category (e.g., `.NET`, `Frontend`, `AI`, `DevOps`) |
| `IsCancelled` | `bool` | Toggled by host or Admin |
| `City` | `string(100)`, Required | Egyptian city name |
| `Venue` | `string(200)`, Required | Venue / hub name |
| `Latitude` / `Longitude` | `double` | Coordinates for Leaflet map view |
| `Image` | `string`, Required | Cover URL (Cloudinary, category asset, or `StoredPhoto`) |
| `Level` | `string(50)`, Required | Default `"All Levels"` |
| `Price` | `decimal(18,2)` | `0` = free; `> 0` = paid ticket required |
| `Currency` | `string(10)`, Required | Lowercase ISO code (default `"usd"`) |
| `MaxCapacity` | `int?`, Nullable | When set, must be `> 0` |
| `ReminderSentAtUtc` | `DateTimeOffset?`, Nullable | Atomically claimed by `SendUpcomingActivityRemindersJob` |
| `Tags` | `List<string>`, Required | Backed by private `_tags` field |
| `xmin` / `RowVersion` | Concurrency token | PostgreSQL `uint xmin` / SQL Server `byte[] RowVersion` |

### `ActivityAttendee` (`ActivityAttendees` Table)
- **PK**: `(ActivityId, UserId)` | **Index**: `UserId`
- **Columns**: `IsHost` (`bool`), `DateJoined` (`DateTimeOffset`)

### `ActivityWaitlistEntry` (`ActivityWaitlistEntries` Table)
- **PK**: `(ActivityId, UserId)` | **Index**: `(ActivityId, JoinedAtUtc)` (FIFO ordering)

## API Contracts

| Method & Route | Auth Policy | Notes |
| :--- | :--- | :--- |
| `GET /api/home` | Anonymous | Landing stats + featured meetups (OutputCached) |
| `GET /api/activities` | Anonymous | Filterable/paginated discovery feed |
| `GET /api/activities/{id}` | Anonymous | Single activity by ID or slug |
| `POST /api/activities` | `Roles(Admin, Organizer)` | Creates activity + registers host attendee |
| `PUT /api/activities/{id}` | `Policies(IsHostRequirement)` | Locks `activity:{id}`, validates capacity >= attendees + pending orders |
| `DELETE /api/activities/{id}` | `Policies(IsHostRequirement)` | Host deletion (guards paid orders) |
| `POST /api/activities/{id}/attend` | Authenticated | Locks `activity:{id}`, runs `Activity.ToggleAttendance`, notifies waitlist promotions |
| `POST /api/activities/upload-cover` | `Roles(Admin, Organizer)` | Validates image magic bytes (<= 5 MB), stores via `IPhotoAccessor` |
