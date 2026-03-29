# Specification: Multi-User Auth + Multi-Org Support

## 1. Goal
Transition AION from a single-user, path-based local app to a multi-tenant, authenticated platform where users can manage multiple isolated organizations.

## 2. Core Architecture Decisions

### 2.1 Identity & Registry (Meta Database)
- **File**: `data/aion-meta.sqlite`
- **Purpose**: Global user accounts, organization ownership/membership, and active session management.
- **Key Tables**: `users`, `orgs`, `org_members`, `sessions`.

### 2.2 Organization Data Isolation (Org Databases)
- **Pattern**: **One SQLite file per Organization**.
- **File Name**: `data/aion-org-<uuid>.sqlite`
- **Purpose**: Full existing AION schema (agents, tasks, departments, messages) scoped to a single organization.
- **Connection Strategy**: Pooled and cached connections (`org-pool.ts`).

### 2.3 Transparent Scoping (Request DB Proxy)
- **Mechanism**: Use `node:async_hooks`'s `AsyncLocalStorage` to track the `orgDb` for the current request.
- **Proxy**: A `Proxy` wrapper on the global `db` object intercepts all calls and routes them to the correct organization's database file automatically.
- **Benefit**: Zero-refactoring required for existing agent/route logic.

### 2.4 Authentication Flow
- **Registration**: Email/Password + Name.
- **Sessions**: Cookie-based (`aion_session`), 30-day expiry.
- **CSRF**: Per-session dynamic tokens derived from the session ID.

### 2.5 Enhanced Onboarding
- **Identity First**: Capture Organization Name and Industry *before* scanning the local folder.
- **Multi-Step Wizard**: Name → Connect Folder → Review → Initialize.

## 3. Security Requirements
- All API routes (except `/api/auth/*`) must be session-protected.
- `org_id` lookup must verify that the authenticated user is a member of that organization.
- Password hashing via `scrypt` with unique salts.
- Session cookie must be `httpOnly`, `secure` (in production), and `sameSite: strict`.
