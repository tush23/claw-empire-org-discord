# Implementation Plan: Social & Data Hub (Google Sheets Migration)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the current Google Sheets-based "Autonomous Marketing Ecosystem" to a local-first, modular database system within Claw-Empire, providing a unified internal UI for Social Media details, Analytics, and CRM.

**Architecture:**
- **Modular Storage Driver:** Introduce a `MarketingRepository` that abstracts storage between SQLite (Local) and Google Sheets.
- **Unified Schema:** Seven core modules (Calendar, Staging, Analytics, Archive, Inbound, CRM, Config) with Zod validation.
- **Hub UI:** A centralized "Marketing Hub" in the frontend with specialized views for each module.
- **Agent Tool Redirect:** Seamlessly transition agent tools to use the new repository without changing agent logic.

**Tech Stack:**
- **Backend:** SQLite (new tables), Zod (schema), Express 5.
- **Frontend:** React 19, Lucide React (icons), Tailwind CSS 4.
- **Testing:** Vitest (unit/integration), Playwright (E2E).

---

### Phase 1: Foundation & Schema Design
**Goal:** Define the local database structure and validation schemas.

**Tasks:**
- [ ] **Step 1.1: Define Zod schemas for all 7 modules**
  - Create `server/modules/marketing/schema.ts` for: `Calendar`, `BulkStaging`, `Analytics`, `PostArchive`, `InboundEvent`, `LeadCRM`, `Config`.
- [ ] **Step 1.2: Implement SQLite Migrations**
  - Add logic in `server/db/runtime.ts` or a new migration file to create the 7 `marketing_*` tables.
- [ ] **Step 1.3: Verification - Schema Unit Tests**
  - Create `server/modules/marketing/schema.test.ts` to verify validation and default values.
- [ ] **Step 1.4: Commit Phase 1**
  - `git commit -m "feat(marketing): Define marketing schemas and database tables"`

---

### Phase 2: Marketing Repository & Local Storage
**Goal:** Build the core logic for data access and storage abstraction.

**Tasks:**
- [ ] **Step 2.1: Create `MarketingRepository` class**
  - Implement `server/modules/marketing/repository.ts` with CRUD methods for each module.
  - Support a "Storage Driver" pattern (initially just `local`).
- [ ] **Step 2.2: Implement Local Storage Driver**
  - Connect repository methods to SQLite using the schemas from Phase 1.
- [ ] **Step 2.3: Verification - Integration Tests**
  - Create `server/modules/marketing/repository.test.ts` to verify local CRUD operations (Save Lead, Read Calendar, Log Post).
- [ ] **Step 2.4: Commit Phase 2**
  - `git commit -m "feat(marketing): Implement MarketingRepository and SQLite storage"`

---

### Phase 3: Automated Migration & Sync Engine
**Goal:** Enable data import from existing Google Sheets to the local database.

**Tasks:**
- [ ] **Step 3.1: Create `MigrationService`**
  - Implement `server/modules/marketing/migration-service.ts` to map Google Sheets columns to local DB fields.
- [ ] **Step 3.2: Implement "Import from Sheets" API**
  - Add `POST /api/marketing/sync-sheets` to fetch and persist data from an active Google Sheets connection.
- [ ] **Step 3.3: Verification - Migration Test**
  - Create `server/modules/marketing/migration.test.ts` mocking `SheetsReader` and verifying local persistence.
- [ ] **Step 3.4: Commit Phase 3**
  - `git commit -m "feat(marketing): Add Google Sheets migration and sync engine"`

---

### Phase 4: Social & Marketing Hub UI
**Goal:** Provide a unified dashboard for viewing and managing marketing data.

**Tasks:**
- [ ] **Step 4.1: Create "Marketing Hub" Layout**
  - Add `src/components/marketing/MarketingHub.tsx` with a sidebar/tab navigation for the 7 modules.
- [ ] **Step 4.2: Implement Specialized Views**
  - **Calendar View:** List/Grid of upcoming posts.
  - **CRM View:** Lead list with scoring and status toggles.
  - **Analytics View:** Basic charts/stats for post engagement.
- [ ] **Step 4.3: Verification - UI Smoke Test**
  - Use Playwright to verify the "Marketing Hub" tab loads and displays mock data.
- [ ] **Step 4.4: Commit Phase 4**
  - `git commit -m "feat(marketing): Create Social & Marketing Hub frontend"`

---

### Phase 5: Agent Tool Redirection
**Goal:** Point agent tools to the new repository instead of direct Sheets access.

**Tasks:**
- [ ] **Step 5.1: Update `agent-tools.ts`**
  - Modify `read_google_sheet` and `update_google_sheet` to check the repository first.
  - If `STORAGE_MODE` is `local`, use `MarketingRepository` instead of `SheetsConnector`.
- [ ] **Step 5.2: Implement new `marketing_*` tools**
  - Add `get_marketing_calendar`, `add_marketing_lead`, `log_marketing_post` for more precise agent control.
- [ ] **Step 5.3: Verification - Agent E2E**
  - Run a mock agent task that "reads the calendar" and verify it pulls from the local DB.
- [ ] **Step 5.4: Commit Phase 5**
  - `git commit -m "feat(marketing): Redirect agent tools to local repository"`

---

### Phase 6: Final Cutover & Cleanup
**Goal:** Enable "Local-only" mode and finalize the system.

**Tasks:**
- [ ] **Step 6.1: Add `STORAGE_MODE` Setting**
  - Update `Settings` UI to allow users to choose between `local`, `sheets`, or `hybrid`.
- [ ] **Step 6.2: Final Audit & Refactoring**
  - Clean up legacy code in `SheetsConnector` that is no longer needed.
  - Update documentation in `docs/superpowers/SOCIAL-HUB-GUIDE.md`.
- [ ] **Step 6.3: Final System Verification**
  - Run all marketing-related tests in "Local" mode.
- [ ] **Step 6.4: Commit Phase 6**
  - `git commit -m "feat(marketing): Final cutover to local-first social hub"`

---
