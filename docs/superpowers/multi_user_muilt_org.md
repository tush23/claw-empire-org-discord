# Plan: Multi-User Auth + Multi-Org Support

## Context
The app currently has no user concept — auth is a single shared API token in `.env`, there is no login screen, and all data lives in one `aion.sqlite` with no org isolation. The user wants:
1. Email/password registration + login
2. Each user can own multiple isolated orgs (separate data)
3. Onboarding captures user details + org name before folder scan
4. Org switcher in sidebar; switching reloads the app for the new org
5. Logout → back to login screen

## Architecture Decision

**Separate DB files per org + meta.sqlite for identity**
- `data/aion-meta.sqlite` — users, sessions, org registry
- `data/aion-org-<uuid>.sqlite` — one per org, contains full existing schema
- `AsyncLocalStorage` proxy on `db` so all 20 existing route files work unchanged
- Legacy Bearer token auth (`API_AUTH_TOKEN`) kept as programmatic fallback

---

## Phase 1 — Backend Foundation

### 1.1 New file: `server/db/meta.ts`
Opens/creates `data/aion-meta.sqlite`, applies this schema, exports `metaDb` singleton:

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,             -- "scrypt:N:r:p:<salt-hex>:<hash-hex>"
  created_at INTEGER DEFAULT (unixepoch()*1000)
);
CREATE TABLE orgs (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, tagline TEXT DEFAULT '',
  db_path TEXT NOT NULL UNIQUE,            -- absolute path to aion-org-{id}.sqlite
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER DEFAULT (unixepoch()*1000)
);
CREATE TABLE org_members (
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  org_id  TEXT REFERENCES orgs(id)  ON DELETE CASCADE,
  role TEXT DEFAULT 'owner',
  PRIMARY KEY (user_id, org_id)
);
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,                     -- randomBytes(32).toString('hex')
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  active_org_id TEXT REFERENCES orgs(id) ON DELETE SET NULL,
  expires_at INTEGER NOT NULL,             -- now + 30 days
  last_seen_at INTEGER DEFAULT (unixepoch()*1000)
);
```

Also export `DATA_DIR = path.join(process.cwd(), 'data')`.

### 1.2 New file: `server/db/org-pool.ts`
```typescript
const pool = new Map<string, DatabaseSync>();
export function getOrgDb(dbPath: string): DatabaseSync  // open+cache
export function seedOrgDb(db: DatabaseSync): void       // applyBaseSchema + all migrations + applyDefaultSeeds
export function closeAllOrgDbs(): void
```

### 1.3 New file: `server/db/request-db-proxy.ts`
```typescript
import { AsyncLocalStorage } from "node:async_hooks";
export const requestDbStore = new AsyncLocalStorage<DatabaseSync>();

// Proxy: every method call resolves to per-request DB or fallback
export function createRequestDbProxy(fallback: DatabaseSync): DatabaseSync
```
The proxy's `get` trap: `const source = requestDbStore.getStore() ?? fallback; return value.bind(source)`.

### 1.4 New file: `server/db/migrate-legacy.ts`
Run once on first boot if `aion.sqlite` exists but `data/.migrated` lock file does not:
- Copy `aion.sqlite` → `data/aion-org-legacy.sqlite`
- INSERT into `metaDb.orgs`: id=`"legacy"`, name from `settings.companyName`, db_path=legacy path, created_by=`"__system__"`
- Write `data/.migrated` lock file

### 1.5 New file: `server/security/session-helpers.ts`
```typescript
export function hashPassword(password: string): string   // scrypt + random salt
export function verifyPassword(input: string, stored: string): boolean
export function issueSession(metaDb, userId, orgId): string   // INSERT + return sessionId
export function csrfTokenForSession(sessionId: string): string  // sha256("csrf:" + sessionId)
export function setSessionCookie(res, sessionId, expiresAt): void
export function clearSessionCookie(res): void
```

### 1.6 New file: `server/modules/routes/auth-routes.ts`
Public endpoints (no auth required):
- `POST /api/auth/register` → hash pw, INSERT user, issueSession (active_org from legacy if exists), set cookie
- `POST /api/auth/login` → verify pw, issueSession with last active org, set cookie
- `GET /api/auth/me` → session lookup → `{ status, user, orgs, activeOrg, csrf_token }`
- `GET /api/auth/has-users` → `{ hasUsers: boolean }` (for AuthGate mode detection)

Protected endpoints (session required):
- `POST /api/auth/logout` → DELETE session, clear cookie
- `POST /api/auth/switch-org` → verify membership, UPDATE session.active_org_id

### 1.7 New file: `server/modules/routes/orgs-routes.ts`
Protected:
- `POST /api/orgs` { name, tagline } → randomUUID orgId, CREATE new DB file, seedOrgDb, INSERT org+member, set session.active_org_id → `{ ok, org }`

### 1.8 Modify: `server/config/runtime.ts`
Add: `DATA_DIR`, `META_DB_PATH = path.join(DATA_DIR, 'aion-meta.sqlite')`

### 1.9 Modify: `server/db/runtime.ts`
In `initializeDatabaseRuntime()`:
- `fs.mkdirSync(DATA_DIR, { recursive: true })`
- Open `metaDb`, apply meta schema
- Run `runLegacyMigration(metaDb)` if needed
- Wrap the org DB in `createRequestDbProxy(fallbackDb)` and return it

### 1.10 Modify: `server/security/auth.ts`
Add `metaDb` param to `installSecurityMiddleware(app, { metaDb })`.

New middleware path (added before legacy token check):
```
cookie "aion_session" → metaDb sessions lookup → slide expiry →
requestDbStore.run(orgDb, next)
```
If no cookie or expired → fall through to legacy `SESSION_AUTH_TOKEN` bearer check → 401.

Update `isPublicApiPath` to include: `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/has-users`.

Update CSRF: use `csrfTokenForSession(sessionId)` instead of the static `CSRF_TOKEN`.

### 1.11 Modify: `server/server-main.ts`
- Destructure `{ db, metaDb }` from `initializeDatabaseRuntime()`
- Pass `metaDb` to `installSecurityMiddleware`
- Register `registerAuthRoutes(ctx)` and `registerOrgsRoutes(ctx)`

### 1.12 Modify: `server/modules/lifecycle.ts`
WS upgrade check: `isIncomingMessageSessionAuthenticated(req, metaDb)` — same cookie lookup.

---

## Phase 2 — Frontend

### 2.1 New file: `src/api/auth.ts`
```typescript
export async function getMe(): Promise<AuthMe>
export async function register(name, email, password): Promise<{csrf_token: string}>
export async function login(email, password): Promise<{csrf_token: string}>
export async function logout(): Promise<void>
export async function switchOrg(orgId: string): Promise<void>
export async function createOrg(name: string, tagline: string): Promise<{org:{id,name}}>
export async function hasUsers(): Promise<{hasUsers: boolean}>
```

### 2.2 New file: `src/components/auth/AuthGate.tsx`
Centered card, no external deps.
- On mount: `getMe()` → if no_session → `hasUsers()` → if false → force register mode
- Register form: Name, Email, Password → `register()` → `onAuthenticated(csrf_token)`
- Login form: Email, Password → `login()` → `onAuthenticated(csrf_token)`
- Toggle link between modes (hidden if no users exist)

### 2.3 New file: `src/components/auth/OrgPicker.tsx`
- Shows list of user's org cards (name, tagline, "Open" button)
- Expandable inline form: org name + tagline → `createOrg()` → `onOrgSelected(orgId)`
- "Sign out" link at bottom

### 2.4 New file: `src/components/auth/OrgSwitcher.tsx`
Placed at bottom of sidebar (replaces current user avatar section).
- Shows current org name + dropdown arrow
- Dropdown: list orgs (click → `switchOrg(id)` → `window.location.reload()`)
- "＋ New workspace" → triggers OrgPicker flow
- "Sign out" → `logout()` → `window.location.href = "/"`

### 2.5 Modify: `src/api/core.ts`
Replace `doBootstrapSession`:
```typescript
async function doBootstrapSession(): Promise<boolean> {
  const me = await fetch("/api/auth/me", { credentials: "include" }).then(r=>r.json()).catch(()=>null);
  if (me?.csrf_token) writeStoredCsrfToken(me.csrf_token);
  return me?.status === "authenticated";
}
```
Keep Bearer-token fallback for `API_AUTH_TOKEN` programmatic clients.

### 2.6 Modify: `src/App.tsx`
Add auth state machine **before** the existing bootstrap:
```typescript
type AppAuthState =
  | { phase: "loading" }
  | { phase: "auth_gate"; hasUsers: boolean }
  | { phase: "org_picker"; user: User; orgs: Org[] }
  | { phase: "ready"; user: User; orgs: Org[]; activeOrg: Org };
```
Early returns:
```tsx
if (authState.phase === "loading")    return <AppLoadingScreen />;
if (authState.phase === "auth_gate")  return <AuthGate hasUsers={...} onAuthenticated={handleAuth} />;
if (authState.phase === "org_picker") return <OrgPicker user={...} orgs={...} onOrgSelected={handleOrgSelect} />;
// phase === "ready" → existing AppMainLayout render
```
Pass `currentOrg`, `allOrgs`, `onSwitchOrg`, `onLogout` into AppMainLayout.

### 2.7 Modify: `src/app/AppMainLayout.tsx`
Accept + forward: `currentOrg`, `allOrgs`, `onSwitchOrg`, `onLogout` to `Sidebar`.

### 2.8 Modify: `src/components/Sidebar.tsx`
- Accept new props: `currentOrg`, `allOrgs`, `onSwitchOrg`, `onLogout`
- Replace the current CEO user-avatar section with `<OrgSwitcher ...>`

### 2.9 Modify: `src/components/org/OnboardingWizard.tsx`
Add step `'name'` as step 0 (NEW first step):
- Fields: Org Name (required), Tagline (optional)
- "Continue →" advances to existing `'connect'` step
- When `handleInitialize` runs: calls `POST /api/orgs` (creates org shell + DB + seeds) then `POST /api/org/initialize` (populates from scanned folder path)
- Step dots: **Name → Connect → Review → Initialize** (4 steps)

---

## Auth Flow Summary

**First boot:**
```
GET /api/auth/me → no_session
GET /api/auth/has-users → false
→ AuthGate (register mode, no toggle)
→ register(name, email, pw) → session cookie set
→ OrgPicker (empty) → "Create workspace" form → POST /api/orgs
→ org created, session.active_org_id set
→ App renders (ready phase)
```

**Returning user:**
```
GET /api/auth/me → { status: "authenticated", user, orgs, activeOrg, csrf_token }
→ writeStoredCsrfToken, authState = "ready"
→ App renders, every API call uses aion_session cookie
→ Middleware resolves cookie → session → org DB → requestDbStore.run(orgDb, next)
```

**Org switch:**
```
Click org in OrgSwitcher
→ POST /api/auth/switch-org { orgId }
→ UPDATE sessions SET active_org_id = orgId
→ window.location.reload()   // clean state reset
```

**Logout:**
```
POST /api/auth/logout → DELETE session, clear cookie
→ window.location.href = "/"
→ AuthGate (login mode)
```

---

## Files Summary

| Action | File | Change |
|--------|------|--------|
| CREATE | `server/db/meta.ts` | Meta DB schema + singleton |
| CREATE | `server/db/org-pool.ts` | Org DB connection cache + seeder |
| CREATE | `server/db/request-db-proxy.ts` | AsyncLocalStorage proxy |
| CREATE | `server/db/migrate-legacy.ts` | One-time aion.sqlite migration |
| CREATE | `server/security/session-helpers.ts` | scrypt, cookie, CSRF helpers |
| CREATE | `server/modules/routes/auth-routes.ts` | register, login, logout, me, has-users, switch-org |
| CREATE | `server/modules/routes/orgs-routes.ts` | POST /api/orgs |
| CREATE | `src/api/auth.ts` | Frontend auth API wrappers |
| CREATE | `src/components/auth/AuthGate.tsx` | Register/login form |
| CREATE | `src/components/auth/OrgPicker.tsx` | Org list + create form |
| CREATE | `src/components/auth/OrgSwitcher.tsx` | Sidebar org dropdown + logout |
| MODIFY | `server/config/runtime.ts` | Add DATA_DIR, META_DB_PATH |
| MODIFY | `server/db/runtime.ts` | Init meta DB + legacy migration |
| MODIFY | `server/security/auth.ts` | Session-cookie auth path + per-session CSRF |
| MODIFY | `server/server-main.ts` | Wire metaDb, new routes, proxy db |
| MODIFY | `server/modules/lifecycle.ts` | WS auth via session |
| MODIFY | `src/api/core.ts` | bootstrapSession → GET /api/auth/me |
| MODIFY | `src/App.tsx` | AppAuthState machine, early returns |
| MODIFY | `src/app/AppMainLayout.tsx` | Pass org props to Sidebar |
| MODIFY | `src/components/Sidebar.tsx` | OrgSwitcher at bottom |
| MODIFY | `src/components/org/OnboardingWizard.tsx` | Add step 0: Name/Tagline |

---

## Verification

1. **First boot**: Start dev server with clean DB → app opens to AuthGate in register mode → register → OrgPicker shows empty → create org → app loads
2. **Login**: Logout → login with email+password → OrgPicker with existing orgs → open org → app loads with that org's data
3. **Multi-org**: In app, create second org via sidebar → switch to it → tasks/agents are empty (isolated) → switch back → original data intact
4. **OnboardingWizard**: Click "Connect Organization Folder" in OrgGuide → wizard shows Name step first → fill name+tagline → connect folder → scan → review → initialize → folder data appears
5. **401 fix**: All 401 errors from `/api/settings`, `/api/meeting-presence` resolve once session cookie is set
6. **TypeScript**: `pnpm tsc --noEmit` passes
7. **No regressions**: Bearer token `API_AUTH_TOKEN` in `.env` still works for programmatic use
