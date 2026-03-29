# Technical Specification: AION Organizational Onboarding
**Date:** 2026-03-29 (revised — aligned with actual codebase)
**Status:** Approved — Ready for Implementation

---

## 1. Overview

The AION Organizational Onboarding system enables users to connect a local folder as an "AI Agent Organization." This folder contains departments, agent skill definitions, global knowledge docs, and project contexts. The onboarding flow guides users through scanning, validating, and scaffolding a standard structure, then syncs everything into the SQLite database so all agents gain proper context.

---

## 2. Actual Codebase Context (Alignment Notes)

These are the real conventions in the existing system — **all new code must match these**:

| Area | Convention |
|---|---|
| Agent skills | Stored in DB as `skill_repo: "local/.agents/skills/<dept>/<role>"` |
| Skill files | `.agents/skills/<dept>/<role>/SKILL.md` or `.agents/skills/<dept>/SKILL.md` |
| Skills injected | `prompt-enrichment-tools.ts` reads `skill_repo` paths prefixed `local/` from DB |
| Seeder script | `scripts/seed-agents.mjs` — full agent seeding from `.agents/skills/` |
| Project context | `project_path` column in `projects` table; Tier 2 via `context-tool.mjs` |
| Settings | Key-value in `settings` table — `org_root` key does NOT exist yet |
| Context enrichment | `server/modules/workflow/core/prompt-enrichment-tools.ts` — 5 blocks |
| Global knowledge | No injection mechanism today — **new feature** |
| Context doc update | No auto-update mechanism today — **new feature** |

---

## 3. The AION Standard Hierarchy (Corrected)

The hierarchy uses the **existing** `.agents/skills/` convention:

```
[Org_Root]/
├── .aion/
│   └── org.json                  # Org metadata: name, tagline, global_prompt
├── .agents/
│   └── skills/
│       └── <dept_slug>/          # Department folder (e.g. engineering, marketing)
│           ├── dept.json         # Optional: name, icon, color overrides
│           ├── SKILL.md          # Dept-level single-agent (skipped if sub-roles exist)
│           └── <role_slug>/      # Role folder (e.g. architect, senior-dev)
│               └── SKILL.md     # Role-specific skill + system prompt
├── knowledge/
│   ├── brand-voice.md            # Global: injected into ALL agents
│   ├── security-policy.md
│   └── engineering-standards.md
└── projects/
    └── <project_slug>/
        ├── product.md            # Product definition
        ├── tech-stack.md         # Tech stack and architecture
        └── workflow.md           # Workflow and contribution guidelines
```

### Why This Structure

- `.agents/skills/` — matches `scripts/seed-agents.mjs` exactly, zero migration cost
- `knowledge/` — new global docs folder, injected into agent prompts as a new context block
- `projects/` — maps to `projects.project_path` column in DB
- `.aion/org.json` — single metadata file, stored as `settings.org_root`

---

## 4. Metadata Files

### 4.1 `.aion/org.json`
```json
{
  "name": "Acme AI Corp",
  "tagline": "The Future of Autonomous Engineering",
  "global_prompt": "You are part of Acme AI Corp. Always follow our brand voice and security policies."
}
```
Stored in settings table as:
- `org_root` → absolute path to `[Org_Root]`
- `org_name` → `org.json.name` (overwrites `companyName` if set)
- `org_tagline` → `org.json.tagline`
- `org_global_prompt` → `org.json.global_prompt`

### 4.2 `.agents/skills/<dept>/dept.json` (optional)
```json
{
  "name": "Engineering",
  "icon": "💻",
  "color": "#3b82f6",
  "sort_order": 2
}
```
Overrides `seed-agents.mjs` DEPT_META for unknown departments. Scanner reads this if present.

### 4.3 `knowledge/*.md`
Freeform Markdown. All files in this directory are concatenated and injected into every agent's system prompt under a new `[Org Knowledge]` block in `prompt-enrichment-tools.ts`.

---

## 5. API Endpoints

### 5.1 `POST /api/org/scan`
Scans a local path for the AION org structure.

**Request:** `{ "path": "/absolute/path/to/org" }`

**Response:**
```json
{
  "isValid": true,
  "orgJson": { "name": "...", "tagline": "...", "global_prompt": "..." },
  "departments": [
    { "slug": "engineering", "name": "Engineering", "agentCount": 3, "hasDeptJson": true }
  ],
  "agents": [
    { "dept": "engineering", "role": "architect", "skillPath": ".agents/skills/engineering/architect/SKILL.md" }
  ],
  "knowledgeFiles": ["knowledge/brand-voice.md"],
  "projects": ["projects/my-app"],
  "missingRequired": [],
  "warnings": []
}
```

**Validation:** `isValid` = false if `.agents/skills/` is missing OR has zero SKILL.md files. Missing `.aion/org.json` is a warning (not an error).

### 5.2 `POST /api/org/scaffold`
Creates the AION standard structure in an empty or partial folder.

**Request:** `{ "path": "/absolute/path/to/org" }`

**Response:** `{ "success": true, "created": ["..."], "skipped": ["..."] }`

**Safety:** Never overwrites existing files. Only creates missing files/folders.

### 5.3 `POST /api/org/initialize`
Syncs scanned folder data into SQLite.

**Request:** `{ "path": "/absolute/path/to/org" }`

**Actions:**
1. Writes `settings.org_root`, `settings.org_global_prompt`, `settings.org_name`
2. Runs the equivalent of `seed-agents.mjs` for the given path (upserts departments + agents)
3. Creates `projects` rows for each `projects/*/` folder
4. Emits `org_initialized` WebSocket event

**Response:** `{ "success": true, "departments": N, "agents": N, "projects": N }`

### 5.4 `GET /api/org/status`
Returns current org root connection status.

**Response:**
```json
{
  "connected": true,
  "orgRoot": "/absolute/path",
  "orgName": "Acme AI Corp",
  "syncedAt": "2026-03-29T10:00:00Z",
  "departments": 4,
  "agents": 12,
  "knowledgeFiles": 3
}
```

### 5.5 `POST /api/org/resync`
Re-runs initialize on the current `settings.org_root`. Used by OrgGuidePanel live sync button.

---

## 6. Context Injection (prompt-enrichment-tools.ts Extension)

A new **Block 0** is prepended to the existing prompt blocks:

```
[Org Knowledge]
<content of knowledge/*.md files, separated by ---  >
```

**Implementation:** In `getEnrichedContext()`, before the existing skill block, read `settings.org_global_prompt` from DB plus all `*.md` files under `${orgRoot}/knowledge/` and prepend them. This block is omitted if no `org_root` is set.

---

## 7. Context Doc Auto-Update

When a task completes (status → `done`), the system can auto-update context docs:

### 7.1 Project Summary Auto-Update
- Already exists via `persistenceService` (Tier 2 project summaries)
- Onboarding connects `project_path` from `projects/` folder to an existing project row

### 7.2 Org Docs Auto-Refresh
- `POST /api/org/resync` is called server-side after task completion (only if `org_root` is set)
- Refreshes agent skill content cache so new SKILL.md edits are picked up without restart
- Refreshes knowledge file cache

### 7.3 Knowledge File Watcher (Optional Phase 2)
- A `fs.watch` on `${orgRoot}/knowledge/` invalidates the injected knowledge cache on file change
- Ensures agents always see latest global knowledge without server restart

---

## 8. Frontend Components

### 8.1 `OnboardingWizard.tsx`
A 4-step modal wizard:

**Step 1 — Connect:** Folder path text input + "Scan" button
**Step 2 — Review:** Discovery report (departments found, agents found, knowledge files, warnings)
**Step 3 — Scaffold (optional):** "Create missing structure" button if missingRequired > 0
**Step 4 — Initialize:** "Connect to AION" button → calls `/api/org/initialize`

Shown when `settings.org_root` is unset (detected via `/api/org/status`).

### 8.2 `OrgGuidePanel.tsx` (updated)
Shows live sync status:
- Connected badge + org name
- Last synced timestamp
- Department/agent/knowledge counts
- "Re-Sync" button → calls `/api/org/resync`
- "Change Org Root" button → opens OnboardingWizard

---

## 9. Database Changes

### 9.1 New Settings Keys (no schema change needed — settings is key-value)
| Key | Value |
|---|---|
| `org_root` | Absolute path string |
| `org_name` | String (from org.json) |
| `org_tagline` | String |
| `org_global_prompt` | String |
| `org_synced_at` | ISO timestamp |

### 9.2 No New Tables Required
All synced data maps to existing tables: `departments`, `agents`, `agent_skills`, `projects`, `settings`.

---

## 10. WebSocket Events

| Event | When | Payload |
|---|---|---|
| `org_initialized` | After `/api/org/initialize` | `{ orgName, departments, agents, projects }` |
| `org_resynced` | After `/api/org/resync` | `{ orgName, syncedAt }` |

These events are added to the existing `WSEventType` union in `src/types/index.ts`.

---

## 11. Success Criteria

- [ ] User can paste a folder path and get a scan report without errors
- [ ] Scaffolder creates all missing files/folders without touching existing ones
- [ ] Initialize correctly seeds departments + agents into DB (same result as running `seed-agents.mjs`)
- [ ] `[Org Knowledge]` block appears in agent prompts when `knowledge/*.md` files exist
- [ ] OrgGuidePanel shows live connection status with last-sync timestamp
- [ ] Re-sync button picks up new SKILL.md / knowledge file changes without server restart
- [ ] All new routes registered in `lifecycle.ts` (not `routes.ts`)
- [ ] `WSEventType` union includes `org_initialized` and `org_resynced`
