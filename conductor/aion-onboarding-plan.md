# Implementation Plan: AION Organizational Onboarding

## Objective
Implement a guided onboarding flow in the Claw-Empire Web UI to connect a local folder as an AION organization, featuring automatic structural discovery and optional bootstrapping (scaffolding).

---

## Key Files & Context
- **Spec:** `conductor/aion-onboarding-spec.md`
- **Existing Logic:** `scripts/seed-agents.mjs` (for folder-based agent seeding)
- **Frontend:** `src/components/OrgGuidePanel.tsx`, `src/api/organization-projects.ts`
- **Backend:** `server/modules/routes/org.ts`

---

## Phase 1: Scanner & Scaffolder (Backend)
Implement the core logic to analyze and generate the AION folder structure.

- [ ] **Task 1: Scanner Logic**
    - Create a `server/modules/org/scanner.ts` service.
    - Implement `scanOrgRoot(path)`: Discovers `.aion/org.json`, `Departments/`, and `Projects/`.
- [ ] **Task 2: Scaffolder Logic**
    - Create a `server/modules/org/scaffolder.ts` service.
    - Implement `scaffoldOrgRoot(path)`: Creates the standard directory tree and default JSON files.
- [ ] **Task 3: API Integration**
    - Update `server/modules/routes/org.ts` with `/api/org/scan` and `/api/org/scaffold` endpoints.

---

## Phase 2: Synchronization & State (Integration)
Connect the scanned folder data to the SQLite database.

- [ ] **Task 4: Initialization Logic**
    - Create `server/modules/org/initialize.ts` to sync the `OrgRoot` to the `settings` table.
    - Implement the logic to populate `departments` and `agents` from the scanned folder.
- [ ] **Task 5: Global Context Injection**
    - Ensure global knowledge from `Global_Knowledge/*.md` is loaded into the agent's system prompt.

---

## Phase 3: Onboarding Flow (Frontend)
Build the user-facing onboarding wizard.

- [ ] **Task 6: Onboarding Wizard Component**
    - Create `src/components/org/OnboardingWizard.tsx`.
    - Features: Folder picker, "Discovery Report" summary, and "Scaffold" button.
- [ ] **Task 7: Layout Integration**
    - Integrate the wizard into the main app layout (e.g., when no Org Root is set in settings).
- [ ] **Task 8: Global Org Guide Refresh**
    - Update the existing `OrgGuidePanel.tsx` to display the "Live Sync" status and org metadata.

---

## Verification & Testing
- **Unit Test (Scanner):** Verify it correctly identifies departments and agents in a mock folder.
- **Unit Test (Scaffolder):** Verify it creates the full hierarchy without overwriting existing files.
- **Manual Verification:**
    1. Open Web UI.
    2. Click "Onboard New Org."
    3. Select an empty folder.
    4. Click "Scaffold Structure."
    5. Confirm that the folders appear on disk.
    6. Confirm that the UI now shows the default departments.
