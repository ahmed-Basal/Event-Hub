# Implementation Plan: Web Application (Next.js 15 App Router + BFF)

**Branch**: `006-web-bff-frontend` | **Date**: 2026-12-11 | **Spec**: [spec.md](spec.md)

**Input**: Baseline specification from `/specs/006-web-bff-frontend/spec.md`

## Summary

Maintain the Next.js 15 standalone App Router web frontend organized into a hardened BFF (`src/app/api/auth/*`, `src/app/api/proxy/[...path]`, `src/middleware.ts`), resilient SSR data fetching (`serverFetch.ts`), OpenAPI-generated TypeScript contracts (`schema.d.ts`), MUI v7 dark theme (`src/theme/`), and 8 modular UI domains verified by 4 Playwright E2E suites.

## Technical Context

**Language/Version**: TypeScript 5.8 / React 19.1 / Next.js 15.3 (App Router, Turbopack, `output: 'standalone'`)

**Primary Dependencies**: `@mui/material` 7, `@tanstack/react-query` 5, `zustand` 5, `react-hook-form` + `zod`, `@clerk/nextjs` 7, `@microsoft/signalr` 8, `leaflet` / `react-leaflet` 5, `react-cropper`, `react-dropzone`, `axios`, `openapi-typescript`

**Storage**: AES-256-GCM encrypted `HttpOnly` cookie (`devmeet_session`) for Keycloak BFF; browser storage only for non-sensitive UI state (e.g., bookmarks)

**Testing**: ESLint (`npm run lint`), TypeScript (`npx tsc --noEmit`), Playwright E2E (`frontend/e2e/*.spec.ts`)

**Target Platform**: Modern web browsers + Node.js 22 Linux container (Docker & Azure `F1 Free` Spain Central)

**Project Type**: Full-stack web frontend + BFF

**Performance Goals**: SSR initial hydration with 15s cold-start timeout ceiling; TanStack Query client caching

**Constraints**: Zero raw JWTs in browser; 10 MB proxy body cap; strict CSRF and route allowlist

**Scale/Scope**: 14 App Router pages, 7 BFF API routes, 8 feature modules, 4 E2E test suites

## Constitution Check

*GATE: Passed against Constitution v1.0.0.*

- **III. Cold-Start Resilience**: `serverFetch.ts` catches timeouts (`AbortSignal.timeout(15000)`) and falls back to client hydration.
- **IV. Zero-JWT Browser Posture**: Dual Clerk/Keycloak BFF keeps all tokens server-side; enforces CSRF, allowlist, and webhook exclusion.
- **V. Contract-Driven Clients**: `npm run generate:api-types` syncs `src/core/api/schema.d.ts` from `backend/src/DevMeet.API/openapi.v1.json`.
- **VI. Verification**: CI runs `lint`, `tsc --noEmit`, `next build`, and Docker image verification; Playwright validates RBAC & mutations.

## Project Structure

### Documentation (this feature)

```text
specs/006-web-bff-frontend/
├── spec.md
└── plan.md
```

### Source Code (repository root)

```text
frontend/
├── Dockerfile
├── next.config.ts
├── playwright.config.ts
├── e2e/
│   ├── roles-and-flows.spec.ts
│   ├── full-mutations.spec.ts
│   ├── complete-coverage.spec.ts
│   └── live-production-smoke.spec.ts
└── src/
    ├── middleware.ts                         # Route guards (/createActivity, /manage, /admin)
    ├── app/
    │   ├── page.tsx, activities/, createActivity/, manage/[id]/, admin/, tickets/, profiles/[username]/
    │   ├── payment/ (checkout/, success/)
    │   ├── login/, register/, forgot-password/
    │   └── api/
    │       ├── auth/ (login, register, callback, logout, session, forgot-password)
    │       └── proxy/[...path]/route.ts      # Hardened dual-IDP BFF proxy
    ├── core/                                 # api/ (client, schema.d.ts, serverFetch), auth/bffSession, providers, store
    ├── layout/                               # AppShell, NavBar, Footer
    ├── modules/                              # activities, admin, comments, home, identity, notifications, payments, profiles
    ├── theme/                                # theme.ts, tokens.ts, clerkAppearance.ts
    └── ui/                                   # MapComponent, UserAvatar, form/
```

**Structure Decision**: Feature-modular Next.js App Router structure under `frontend/src/modules/` decoupled from `src/core/` and BFF routes.

## Complexity Tracking

No constitution violations.
