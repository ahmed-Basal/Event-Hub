# Data Model & Contracts: Payments, Ticketing, Webhooks & Venue QR Check-In

## Entities

### `TicketOrder` (`TicketOrders` Table)

| Column | Type / Constraint | Notes |
| :--- | :--- | :--- |
| `Id` | `string` (PK) | GUID string |
| `ActivityId` | `string`, Required | Composite index `(UserId, ActivityId)` |
| `UserId` | `string`, Required | Composite index `(UserId, ActivityId)` |
| `Amount` | `decimal(18,2)` | Must be `> 0` |
| `Currency` | `string(10)`, Required | Default `"usd"` |
| `Status` | `string(30)` (Enum) | `Pending`, `Paid`, `Failed`, `Refunded` |
| `StripeSessionId` | `string(255)`, Indexed | Real Stripe session ID or `cs_sandbox_{orderId}` |
| `StripePaymentIntentId` | `string(255)`, Indexed | Used for mobile PaymentSheet & deterministic refunds |
| `CheckInCode` | `string(32)`, Unique Index | Generated on `MarkPaid`: `DEVMEET-{12-HEX}` |
| `CheckedInAtUtc` | `DateTimeOffset?` | Set once on door check-in |
| `CheckedInByUserId` | `string(128)?` | Organizer/Admin who scanned the ticket |
| `CreatedAt` / `PaidAt` | `DateTimeOffset` | UTC timestamps |
| `xmin` / `RowVersion` | Concurrency token | PostgreSQL `xmin` / SQL Server `RowVersion` |

### `IdempotencyRecord` (`IdempotencyRecords` Table)
- **PK**: `ScopeKey` (`string(350)`) | **Index**: `ExpiresAtUtc`
- **Columns**: `StatusCode` (`int`), `ResponseJson` (`string`), `CreatedAtUtc`, `ExpiresAtUtc`

### `ProcessedWebhookEvent` (`ProcessedWebhookEvents` Table)
- **PK**: `EventId` (`string(255)`) | **Index**: `ProcessedAtUtc`
- **Columns**: `EventType` (`string(100)`), `OrderId` (`string(100)?`), `ProcessedAtUtc`

## API Contracts

| Method & Route | Auth Policy | Notes |
| :--- | :--- | :--- |
| `POST /api/payments/checkout/{activityId}` | Authenticated | Web Stripe/Sandbox Checkout; respects `Idempotency-Key` |
| `POST /api/payments/payment-intent/{activityId}` | Authenticated | Mobile Stripe PaymentSheet / Sandbox fallback |
| `POST /api/payments/sandbox-complete/{orderId}` | Authenticated | Completes `cs_sandbox_*` orders only |
| `POST /api/payments/webhook` | Anonymous (Stripe Signature) | Direct webhook; blocked in Next.js BFF proxy |
| `POST /api/payments/check-in` | `Roles(Admin, Organizer)` | Validates & redeems `DEVMEET-*` code + stages `AuditLog` |
| `POST /api/admin/orders/{orderId}/refund` | `Roles(Admin)` | Refunds un-checked-in order + FIFO waitlist promotion |
| `GET /api/payments/my-orders` | Authenticated | Lists caller's tickets & check-in codes |
| `GET /api/payments/orders/{orderId}/status` | Authenticated | Polls fulfillment state after checkout redirect |
