# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Angular 22 (Zoneless, standalone components, Signals, `httpResource`/`rxResource`, `@defer`, View Transitions), NgRx SignalStore (`@ngrx/signals`), Tailwind CSS v4, Angular CDK, Leaflet, `@microsoft/signalr`, `openapi-typescript`, connecting directly to the existing `.NET 11` FastEndpoints API and Keycloak OIDC PKCE. Replaces `frontend/` on branch `feat/angular-22-frontend`.

## Users

- **Software Engineers & Attendees (Primary):** Developers discovering technical meetups, workshops, and conferences; RSVPing or purchasing tickets; joining live Q&A discussions; saving events; and carrying QR passes to venues.
- **Event Organizers:** Community leads creating and managing meetups, uploading cover imagery, tracking attendance/waitlists, and running venue check-in.
- **Community Moderators:** Active community stewards participating in discussions and RSVPs with scoped permissions.
- **Platform Administrators:** Operators monitoring platform KPIs, managing user roles (RBAC), handling event cancellations/deletions, issuing ticket refunds, and reviewing audit logs.

## Product Purpose

DevMeet (Event-Hub) unifies technical event discovery, concurrency-safe free and paid ticketing, automated FIFO waitlists, live SignalR Q&A threads, real-time SSE notifications, developer profiles, and administrative governance into a single high-signal web platform.

## Positioning

Purpose-built for engineering communities rather than generic party or consumer ticketing: real-time seat-hold integrity, live SignalR session Q&A, instant SSE activity alerts, interactive venue mapping, and full organizer/admin lifecycle control backed by a `.NET 11` vertical-slice API.

## Operating Context

Developers browse upcoming engineering events during work breaks, commute planning, or evening study across desktop and mobile browsers, switching between ambient daylight offices and late-night coding setups. Organizers and admins operate dense management views (attendee lists, KPI dashboards, refund actions, audit trails) that demand clarity and zero ambiguity.

## Capabilities and Constraints

- Full 8-domain parity against `backend/src/DevMeet.API/openapi.v1.json`:
  1. **Home / Discovery Landing:** Hero showcase, featured upcoming meetup with live countdown, trending meetups strip, category/track entry points.
  2. **Activities Feed & Map:** Search, category/city/price/date-calendar/scope filters, sort modes, saved bookmarks, paginated cards view, and interactive Leaflet map view.
  3. **Activity Details & Live Q&A:** Event hero/metadata, host & attendee roster, free RSVP / FIFO waitlist / paid checkout flow, live SignalR comment thread.
  4. **Create & Edit Activity:** Typed reactive form, venue/coordinates selection, capacity & ticket pricing, category/tags, and cover photo upload/cropper.
  5. **My Tickets & Checkout:** Ticket wallet with QR check-in codes (`DEVMEET-*`), order status tracking, Stripe & Sandbox demo checkout completion.
  6. **Developer Profiles:** Public profile header, bio, follow/unfollow graph, hosted/attending tabs, and photo gallery management.
  7. **Real-Time Notifications:** Live SSE notification stream with unread counter bell, read/mark-all-read controls.
  8. **Admin Command Center:** Executive KPIs, user RBAC role management, event cancel/delete moderation, ticket refund actions, and searchable audit log feed.
- **Language:** Global English (LTR) only. No Arabic UI copy and no bilingual RTL toggle.
- **Theming:** Must provide both Light and Dark themes via an Angular Signal-based `ThemeService`, with the new visual world replacing the incumbent dark-navy/neon-cyan aesthetic.
- **Git Policy:** All work stays uncommitted on branch `feat/angular-22-frontend` until user review.

## Brand Commitments

- **Product Name:** DevMeet.
- **Tone & Voice:** Crisp, technical, global developer utility — informative, scannable, and high-signal without promotional hype.
- **Redesign Mandate:** Complete replacement of the incumbent MUI dark-navy + electric-cyan aesthetic with an elevated, distinct visual and color system.

## Evidence on Hand

- OpenAPI 3.x contract: `backend/src/DevMeet.API/openapi.v1.json`
- Backend vertical slices & seeded demo data: `backend/src/DevMeet.API/DbSeeder.cs`
- Keycloak OIDC PKCE realm configuration: `keycloak/realm-export.json`
- Demo roles and seeded accounts documented in `README.md`
- **Absences:** No external enterprise customer logos, press mentions, or user testimonials exist — do not fabricate any.

## Product Principles

1. **Signal over noise:** Surface dates, locations, seat counts, pricing, and technical tracks with instant scannability.
2. **Operational trustworthiness:** Live seat availability, waitlist status, ticket states, and role boundaries must always feel concrete and unambiguous.
3. **Idiomatic Angular 22 craft:** Zoneless Signals, NgRx SignalStore, `httpResource`, CDK accessibility, and clean feature boundaries.
4. **Refined color & dual-lighting legibility:** Both Light and Dark modes feel purposefully composed, never an inverted afterthought.

## Accessibility & Inclusion

- WCAG AA color contrast across both Light and Dark themes.
- Keyboard-navigable dialogs, dropdowns, tabs, and filter controls powered by Angular CDK A11y & Overlay primitives.
- Respects `prefers-reduced-motion`.
