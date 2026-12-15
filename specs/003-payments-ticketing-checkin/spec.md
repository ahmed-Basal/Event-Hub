# Feature Specification: Payments, Ticketing, Webhooks & Venue QR Check-In

**Feature Branch**: `003-payments-ticketing-checkin`

**Created**: 2026-12-11

**Status**: Baseline (Implemented)

**Input**: Reverse-engineered baseline specification for `backend/src/DevMeet.API/Features/Payments/`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Concurrency-Safe Paid Checkout (Web Stripe, Mobile PaymentSheet & Sandbox Mode) (Priority: P1)

Attendees purchase tickets for paid meetups through Stripe Checkout (Web), Stripe PaymentIntent / PaymentSheet (Mobile), or the built-in Sandbox Demo Checkout (`cs_sandbox_*`) when Stripe keys are unconfigured, with 30-minute seat holds and idempotent replay protection.

**Why this priority**: Revenue integrity and zero seat overbooking are mission-critical for paid developer workshops and conferences.

**Independent Test**: Call `POST /api/payments/checkout/{activityId}` (or `/payment-intent/{activityId}`) with an `Idempotency-Key`, verify pending seat reservation, and confirm duplicate concurrent requests replay the exact cached `200` response.

**Acceptance Scenarios**:

1. **Given** a paid upcoming activity with available capacity (`Attendees + activePendingOrders < MaxCapacity`), **When** an authenticated user calls `POST /api/payments/checkout/{activityId}` with an `Idempotency-Key`, **Then** under the `activity:{id}` lock a `Pending` `TicketOrder` is created holding the seat for 30 minutes and a Stripe or `cs_sandbox_{orderId}` checkout session is returned.
2. **Given** two simultaneous checkout requests sharing the same `Idempotency-Key`, **When** both reach the server, **Then** the in-lock `IdempotencyRecords` check replays the cached response instead of returning `409 Conflict` or creating duplicate orders.
3. **Given** an unconfigured Stripe environment, **When** a user completes `POST /api/payments/sandbox-complete/{orderId}` for a `cs_sandbox_*` order, **Then** the order transitions to `Paid`, generates a unique `DEVMEET-*` `CheckInCode`, adds the attendee, and dispatches confirmation email/notification idempotently.

---

### User Story 2 - Atomic Webhook Fulfillment & Late-Payment Auto-Refund Safety Net (Priority: P1)

Stripe webhooks (`checkout.session.completed`, `payment_intent.succeeded`, `charge.refunded`, etc.) are signature-verified, deduplicated atomically via `ProcessedWebhookEvents`, and handle late payments arriving after order expiration by issuing an automatic Stripe refund.

**Why this priority**: Guarantees attendees are never charged without receiving a ticket, and duplicate webhook deliveries never corrupt capacity or duplicate notifications.

**Independent Test**: Deliver a signed Stripe webhook twice to `POST /api/payments/webhook` and verify the second delivery is a no-op via `ProcessedWebhookEvents`; deliver a paid webhook for an already-expired `Failed` order and verify automatic external refund execution.

**Acceptance Scenarios**:

1. **Given** a valid Stripe webhook event ID already stored in `ProcessedWebhookEvents`, **When** Stripe redelivers the event, **Then** the endpoint returns `200 OK` without mutating state.
2. **Given** a `Pending` order expired to `Failed` by `ExpireStalePendingOrdersJob` (>35m), **When** a late paid webhook arrives, **Then** the endpoint logs a critical alert and invokes `StripePaymentService.RefundPaymentAsync(paymentIntentId)` outside the DB transaction using `IdempotencyKey = "refund:{paymentIntentId}"`.

---

### User Story 3 - Venue Door QR Check-In & Ticket Wallet (Priority: P1)

Attendees view their purchased tickets and unique `DEVMEET-*` codes (`GET /api/payments/my-orders`, `GET /api/payments/orders/{orderId}/status`), while `Organizer` and `Admin` staff scan or submit `CheckInCode` at the venue door with double-scan protection and atomic audit logging.

**Why this priority**: Enables fast, fraud-resistant door operations on both web and mobile (including offline queue replay).

**Independent Test**: Call `POST /api/payments/check-in` as Organizer/Admin with a valid paid `DEVMEET-*` code, verify `CheckedInAtUtc` + `TicketCheckedIn` audit log, and verify a second scan returns `409 Conflict`.

**Acceptance Scenarios**:

1. **Given** a `Paid` un-scanned `TicketOrder`, **When** an `Organizer` or `Admin` calls `POST /api/payments/check-in` with its `CheckInCode`, **Then** `CheckedInAtUtc` and `CheckedInByUserId` are saved atomically with a `TicketCheckedIn` `AuditLog`.
2. **Given** two simultaneous venue scans of the same `CheckInCode`, **When** optimistic concurrency (`xmin`/`RowVersion`) trips, **Then** the loser returns `409 Conflict` cleanly without double check-in.

---

### User Story 4 - Admin Refunds with FIFO Waitlist Promotion & Scheduled Sweeps (Priority: P2)

Admins refund un-checked-in paid orders (`POST /api/admin/orders/{orderId}/refund`), automatically freeing the seat and promoting the next waitlisted developer, while Hangfire jobs expire abandoned pending orders and prune old idempotency/webhook records.

**Why this priority**: Keeps financial operations accurate, releases abandoned seats automatically, and bounds operational table growth.

**Independent Test**: Refund a paid order as Admin, verify Stripe refund executes outside DB transaction, DB order becomes `Refunded`, attendee is removed, next waitlisted user is promoted, and `AuditLog` is staged atomically.

**Acceptance Scenarios**:

1. **Given** a `Paid` order with `CheckedInAtUtc == null`, **When** an `Admin` invokes `POST /api/admin/orders/{orderId}/refund`, **Then** Stripe refund runs with `IdempotencyKey = "refund:{paymentIntentId}"` outside the DB transaction, then under `activity:{id}` the order becomes `Refunded`, attendee is removed, waitlist promotes FIFO, and `AuditLog` commits atomically.
2. **Given** a ticket that has already been checked in (`CheckedInAtUtc != null`), **When** an Admin requests a refund, **Then** `TicketOrder.ValidateRefund()` rejects the request.
3. **Given** `Pending` orders older than 35 minutes, **When** `ExpireStalePendingOrdersJob` runs (`*/15 * * * *`), **Then** set-based `ExecuteUpdateAsync` transitions them to `Failed`, releasing held seats.

---

### Edge Cases

- What happens when a non-sandbox Stripe order hits `POST /api/payments/sandbox-complete/{orderId}`? Strictly rejected to prevent unpaid ticket forgery.
- What happens when an admin clicks Refund at the exact moment Stripe delivers `charge.refunded`? Both paths serialize on `activity:{id}` and check `Status != Refunded` idempotently so waitlist promotion occurs at most once.
- What happens when a user attempts to buy a second ticket for an activity they already attend? `Activity.ValidatePaidCheckout` rejects with `409 Conflict`.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide `POST /api/payments/checkout/{activityId}` (Web) and `POST /api/payments/payment-intent/{activityId}` (Mobile) serialized under `activity:{activityId}` with in-lock `Idempotency-Key` replay and 30-minute pending seat reservation.
- **FR-002**: System MUST support Sandbox mode (`cs_sandbox_*`) when Stripe keys are unconfigured while blocking `POST /api/payments/sandbox-complete/{orderId}` for real Stripe orders.
- **FR-003**: System MUST verify Stripe webhook signatures at `POST /api/payments/webhook` (excluded from BFF proxy), deduplicate via `ProcessedWebhookEvents`, and auto-refund late payments on expired orders.
- **FR-004**: System MUST generate unique `DEVMEET-{12-hex}` `CheckInCode` values upon `TicketOrder.MarkPaid(...)` and enforce single-use check-in at `POST /api/payments/check-in` (`Roles(Admin, Organizer)`).
- **FR-005**: System MUST support Admin refunds at `POST /api/admin/orders/{orderId}/refund` (`Roles(Admin)`), executing Stripe refunds outside DB transactions and updating order, attendance, FIFO waitlist, and `AuditLog` atomically under `activity:{id}`.
- **FR-006**: System MUST expose `GET /api/payments/my-orders` and `GET /api/payments/orders/{orderId}/status` to the owning user.
- **FR-007**: System MUST run `ExpireStalePendingOrdersJob` (`*/15 * * * *`, `default` queue) and `CleanupPaymentRecordsJob` (`0 */6 * * *`, `maintenance` queue, 90-day retention).

### Key Entities

- **TicketOrder**: Paid ticket lifecycle (`Pending` → `Paid` → `Refunded` | `Failed`) with `CheckInCode`, `CheckedInAtUtc`, `CheckedInByUserId`, Stripe IDs, and row-version concurrency token.
- **IdempotencyRecord**: Scoped cached response (`ScopeKey`, `StatusCode`, `ResponseJson`, `ExpiresAtUtc`) preventing duplicate checkout execution.
- **ProcessedWebhookEvent**: Atomic webhook deduplication record keyed by Stripe `EventId`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Zero overbookings or duplicate orders under parallel checkout & webhook concurrency tests (`PaymentReliabilityTests`, `ConcurrencyAndLockingTests`, `PostgresReliabilityIntegrationTests`).
- **SC-002**: 100% of check-ins and refunds record an atomic `AuditLog` entry and handle simultaneous conflicting writes with `409 Conflict`.
- **SC-003**: Stale pending seat holds are automatically released within 50 minutes (35m threshold + 15m cron interval).

## Assumptions

- Refunds are initiated exclusively by `Admin` users (and gated by biometric confirmation on the Mobile Admin Command Center).
- Currency defaults to `"usd"` (lowercase ISO-4217) stored with `decimal(18,2)` precision.
