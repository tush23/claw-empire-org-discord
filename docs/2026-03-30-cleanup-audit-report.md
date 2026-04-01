# Cleanup & Audit Report — 2026-03-30

## 1. Auth Flow Bug — Create Organization Page (401/403)

### Symptom
After registering a new account, the user is taken to the OrgPicker/Create Organization page. Submitting the create org form fails with an error.

### Root Cause Analysis

There are **two sequential bugs**. Both must be fixed.

---

#### Bug 1 (Primary) — 401 Unauthorized on `POST /api/orgs`

**Location:** `server/security/auth.ts` → `installSecurityMiddleware` (lines 260–309)

**How it breaks:**

1. User registers → server creates user + session with `active_org_id = null`.
2. Client calls `refreshAuth()` → `GET /api/auth/me` → app enters `phase: "org_picker"`.
3. User fills org name, submits → `OrgPicker.handleCreate()` → `POST /api/orgs`.
4. Middleware (lines 260–289): looks up `aion_session` cookie, finds session, but `active_org_id = null` → `session.db_path = null` → `requestDbStore` is **never set**.
5. Authorization middleware (lines 291–309):
   ```ts
   const isSessionAuth = !!requestDbStore.getStore(); // false — no orgDb attached
   if (!isSessionAuth && !isAuthenticated(req)) {     // isAuthenticated = false (legacy bearer check)
     return res.status(401).json({ error: "unauthorized" });
   }
   ```
6. `isAuthenticated()` checks if the cookie value equals `SESSION_AUTH_TOKEN` (the legacy static token). The new `aion_session` cookie holds a UUID session ID — **not** that token → `false`.
7. **Returns 401** — even though the user is logged in.

**Fix required:** The `isSessionAuth` flag must be true whenever a valid user session exists, regardless of whether an active org is set. The middleware needs a separate check:

```ts
// In the session-loader middleware, track whether a valid session was found
res.locals.hasUserSession = !!session; // set even when session.db_path is null

// In the auth middleware
const isSessionAuth = !!requestDbStore.getStore() || !!res.locals.hasUserSession;
```

Or inline the metaDb check in the auth middleware.

---

#### Bug 2 (Secondary) — 403 csrf_mismatch

**Location:** `src/api/core.ts` + `src/App.tsx`

**How it breaks:**

Even after Bug 1 is fixed, the CSRF token is never stored in `sessionStorage` after registration/login:

1. `POST /api/auth/register` returns `{ ok: true, csrf_token: "abc..." }`.
2. `AuthGate` passes it to `onAuthenticated(res.csrf_token)`.
3. `App.tsx` `handleAuthenticated` **ignores** the token — just calls `refreshAuth()`.
4. `refreshAuth()` → `authApi.getMe()` → `request<AuthMe>(...)` — `request()` reads but does NOT save the `csrf_token` from the response (only `doBootstrapSession()` does that).
5. `runtimeCsrfToken` remains `undefined` → `readStoredCsrfToken()` returns `""`.
6. `POST /api/orgs` is sent **without `x-csrf-token`** header.
7. Server: `shouldRequireCsrf(req)` → true → `hasValidCsrfToken(req)` → false → **403 csrf_mismatch**.

Note: The 401 retry logic in `core.ts` only fires on status 401, not 403. So there is no auto-recovery.

**Fix required:** Store the CSRF token when auth succeeds. Two options:

**Option A** (simpler) — export a setter from `core.ts` and call it in `App.tsx`:
```ts
// core.ts — add export
export function setCsrfToken(token: string): void {
  writeStoredCsrfToken(token);
}

// App.tsx — handleAuthenticated
const handleAuthenticated = useCallback((csrfToken: string) => {
  setCsrfToken(csrfToken);
  void refreshAuth();
}, [refreshAuth]);
```

**Option B** — in `refreshAuth()`, after `getMe()`, store the csrf_token from the response (update `getMe()` to return it and store via `core.ts`).

---

### Full Correct Post-Registration Flow (After Fixes)

```
Register → csrf_token stored → refreshAuth() → getMe()
→ { status: "authenticated", orgs: [], activeOrg: null }
→ phase: "org_picker" (orgs.length=0 → showCreate=true)
→ User fills org name → POST /api/orgs (with session cookie + csrf header)
→ Server: valid session ✓, valid CSRF ✓ → creates org, sets active_org_id
→ onOrgSelected(org.id) → switchOrg() → reload
→ app boots into ready phase with activeOrg set
```

---

## 2. Conductor Track Audit

### Status Summary

| Track | metadata.json status | tracks.md status | Git history |
|-------|---------------------|------------------|-------------|
| `discord_ux_20260317` | `new` | `[x] complete` | Marked complete |
| `managed_context_20260316` | `new` | `[~] partial` | Not started |
| `memory_system_ui_20260318` | `new` | `[ ] pending` | Not started |
| `multi_user_auth_20260330` | `planned` | `[x] complete` | Marked complete (commit `85096d3`) |
| `social_sheets_integration_20260317` | `new` | `[x] complete` | Marked complete |

### Metadata Mismatches to Fix
- `discord_ux_20260317/metadata.json` — update status from `"new"` → `"complete"`
- `multi_user_auth_20260330/metadata.json` — update status from `"planned"` → `"complete"`
- `social_sheets_integration_20260317/metadata.json` — update status from `"new"` → `"complete"`

### Tracks to Archive (complete, no longer active)
- `conductor/tracks/discord_ux_20260317/`
- `conductor/tracks/multi_user_auth_20260330/`
- `conductor/tracks/social_sheets_integration_20260317/`

### Tracks to Keep (not yet integrated)
- `conductor/tracks/managed_context_20260316/` — 3-tier memory system, partially started
- `conductor/tracks/memory_system_ui_20260318/` — Memory management UI, not started

---

## 3. Docs & Plans Cleanup

### `conductor/` (root docs directory)

The `conductor/index.md` links to many historic plans that have been fully implemented. These are stale references with no future value. Recommend archiving to `conductor/archive/`:

**Archive (completed):**
- `add-global-log-console.md`
- `fix-bulk-import-404.md`
- `fix-discord-messenger.md`
- `improve-discord-notifications.md`
- `fix-discord-embed-missing-text.md`
- `fix-discord-data-loss.md`
- `fix-discord-status-report.md`
- `dynamic-workflow-packs.md`
- `dynamic-intent-and-formatting.md`
- `dynamic-sheets-logging.md`
- `social-data-hub-migration.md`
- `memory-notification-audit-report.md`
- `memory-notification-stabilization-v2.md`
- `memory-notification-stabilization-v3.md`
- `master-plan-stabilization.md`
- `master-plan-implementation-summary.md`
- `final-reaudit-report.md`
- `phase4-audit-findings.md`
- `phase4-reaudit.md`
- `phase2-dynamic-intent-verified-plan.md`
- `ppm-v3-status-report.md`
- `security-audit-report.md`

**Keep (still active/reference):**
- `product.md`, `product-guidelines.md`, `tech-stack.md` — core project reference
- `workflow.md` — development workflow
- `code_styleguides/` — coding standards
- `DESIGN.md`, `DESIGN_SKILLS.md` — design reference
- `architecture/` — architecture docs
- `tracks.md`, `tracks/` — track registry (update metadata)
- `memory_imrvent_f2_implemented.md` — recent implementation notes

### `docs/plans/`

| File | Status |
|------|--------|
| `2026-02-25-server-types-nocheck-removal.md` | Archive — completed Feb 2026 |
| `2026-02-27-workflow-pack-mvp.md` | Archive — completed Feb 2026 |
| `oauth-scopes-endpoints.md` | Review — may still be relevant |
| `org-hierarchy-design-plan.md` | Keep — untracked, new/active plan |

### `docs/superpowers/plans/`

All plans here are for completed tracks. Can be archived or left as historical record.

| File | Status |
|------|--------|
| `2026-03-27-social-media-connectors-phase1.md` through `phase3.md` | Archive — social track complete |
| `2026-03-28-social-hub-foundation.md` through `phase6-cutover.md` | Archive — social hub complete |
| `2026-03-28-autonomous-org-complete.md` | Archive — complete |
| `2026-03-28-org-alignment-analysis.md` | Archive — complete |
| `2026-03-29-org-onboarding.md` | Archive — part of multi-user auth, complete |
| `2026-03-29-ux-improvements.md`, `ux-improvements-v2.md` | Review — UX improvements may be ongoing |

### `docs/superpowers/specs/`

| File | Status |
|------|--------|
| `2026-03-25-social-media-connectors-design.md` | Archive — track complete |
| `2026-03-29-ux-improvements-design.md` | Review — check if improvements fully shipped |

### `docs/superpowers/` (root level)

| File | Status |
|------|--------|
| `AUTONOMOUS-MARKETING-SETUP.md` | Review — is this still active? |
| `MARKETING-SHEETS-SPEC.md` | Review — social track is complete, check if this was part of it |
| `SOCIAL-MARKETING-MANUAL.md` | Review — same |
| `multi_user_muilt_org.md` | Archive — track is complete, this was the original spec |

---

## 4. What Has Been Implemented vs. Pending

### Implemented & Integrated

| Feature | Status |
|---------|--------|
| Multi-User Auth (register/login/logout) | ✅ Complete |
| Multi-Org support (create/switch orgs) | ✅ Complete (with auth bug above) |
| Auth state machine in App.tsx | ✅ Complete |
| AuthGate component | ✅ Complete |
| OrgPicker component | ✅ Complete |
| OrgSwitcher in sidebar | ✅ Complete |
| Discord UX optimizations | ✅ Complete |
| Social media connectors (X, Reddit, Instagram) | ✅ Complete |
| Google Sheets integration | ✅ Complete |
| Social data hub migration | ✅ Complete |
| Workflow packs | ✅ Complete |
| Memory notification system | ✅ Complete |

### Not Yet Implemented (Keep)

| Feature | Track | Notes |
|---------|-------|-------|
| 3-Tier Memory Management (Hot/Warm/Cold) | `managed_context_20260316` | Partial — design exists, not built |
| Memory System Management UI | `memory_system_ui_20260318` | Not started |
| Org Hierarchy (design plan exists) | `docs/plans/org-hierarchy-design-plan.md` | New, untracked, not started |

---

## 5. Recommended Action Plan

### Immediate (Auth Bug Fix — High Priority)
1. Fix `installSecurityMiddleware` to detect user sessions without active org
2. Export/use CSRF token setter in `App.tsx` `handleAuthenticated`

### Short Term (Cleanup)
3. Update 3 conductor track metadata.json files to `"complete"`
4. Archive completed conductor track folders
5. Archive stale conductor docs to `conductor/archive/`
6. Clean up `docs/plans/` — remove/archive 2 old plans
7. Update `conductor/index.md` to remove stale links

### Keep Active
- `managed_context_20260316` track + plan
- `memory_system_ui_20260318` track + plan
- `docs/plans/org-hierarchy-design-plan.md`
- All core reference docs (product, tech-stack, workflow, etc.)
