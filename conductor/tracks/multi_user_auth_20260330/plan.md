# Implementation Plan: Multi-User Auth + Multi-Org Support

## Phase 1 — Backend Foundation

- [x] **1.1 Meta Database**: Create `server/db/meta.ts` with identity schema. 578f1e9
- [x] **1.2 Org Pool**: Create `server/db/org-pool.ts` for managing multi-org SQLite files. 1b56639
- [x] **1.3 Request DB Proxy**: Implement `AsyncLocalStorage` proxy in `server/db/request-db-proxy.ts`. 01cbef9
- [x] **1.4 Legacy Migration**: Create `server/db/migrate-legacy.ts` to move existing `aion.sqlite` to an "Org" file. c37cfe7
- [x] **1.5 Security Helpers**: Implement password hashing and session/cookie management. 409d8ee
- [x] **1.6 Auth Routes**: `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`. 01b5885
- [x] **1.7 Organization Routes**: `POST /api/orgs`, `GET /api/org/status` (multi-tenant version). c7beb07
- [x] **1.8 Middleware Wiring**: Update `server/security/auth.ts` to use session cookies and scope the DB. 52c5c57
- [x] **1.9 WebSocket Auth**: Ensure real-time connections verify sessions and scope. f1d70fd

## Phase 2 — Frontend & Onboarding

- [x] **2.1 Frontend API**: Create `src/api/auth.ts` with wrapper functions. d205aaa
- [x] **2.2 Auth Gate UI**: Implement `AuthGate.tsx` (Login/Register cards). 0eda515

- [x] **2.3 Org Selection UI**: Implement `OrgPicker.tsx` for organization listing/creation. 45e5cb9
- [x] **2.4 Sidebar Org Switcher**: Add `OrgSwitcher.tsx` to the sidebar with dropdown and "New workspace" options. c2c7abc
- [x] **2.5 App Auth State Machine**: Update `App.tsx` with loading/gate/picker/ready phases. c9f2158
- [x] **2.6 Onboarding Wizard Expansion**: Add "Org Identity" (Step 0) to `OnboardingWizard.tsx`. 0229005
- [x] **2.7 Context Reset Logic**: Ensure `window.location.reload()` is called on org switch to clear React state. c9f2158

## Verification

- [ ] Verify clean install shows registration screen.
- [ ] Verify multi-org creation and isolation (Org A data vs Org B data).
- [ ] Verify legacy `aion.sqlite` migration on first run.
- [ ] Verify CSRF protection for all POST/PUT/DELETE routes.
