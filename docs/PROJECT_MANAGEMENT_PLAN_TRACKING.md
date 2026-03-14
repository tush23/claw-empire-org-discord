# Project Management Improvement Plan — Tracking Document

**Version:** 1.0
**Last Updated:** 2026-03-13
**Source:** `PROJECT_MANAGEMENT_IMPROVEMENT_PLAN.md` + planner replanning sessions

---

## 7 Original Issues

| # | Issue | Priority | Status |
|---|-------|----------|--------|
| 1 | Poor project selection UX (no recents, no favorites) | HIGH | ✅ Phase 1 done |
| 2 | No change tracking across worktrees | CRITICAL | ⏳ Phase 4 |
| 3 | Inadequate project state management | HIGH | ✅ Phase 1 done |
| 4 | No git integration for change tracking | CRITICAL | ⏳ Phase 4 |
| 5 | Poor multi-project task management | HIGH | ⏳ Phase 5 (TaskBoard filter) |
| 6 | Inadequate project path management | MEDIUM | ⏳ Phase 3 |
| 7 | No project recovery/rollback | HIGH | ⏳ Phase 4 |

---

## Phase 1 — DB Migrations, Bug Fixes, Core Types ✅ DONE

**Implemented 2026-03-13**

### DB Migrations (`task-schema-migrations.ts`)
- [x] `ALTER TABLE projects ADD COLUMN status TEXT NOT NULL DEFAULT 'active'`
- [x] `ALTER TABLE projects ADD COLUMN tags TEXT`
- [x] `ALTER TABLE projects ADD COLUMN color TEXT`
- [x] `ALTER TABLE projects ADD COLUMN icon TEXT`
- [x] `ALTER TABLE projects ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0`
- [x] `CREATE TABLE task_import_batches (...)`
- [x] `ALTER TABLE tasks ADD COLUMN import_batch_id TEXT`
- [x] `ALTER TABLE tasks ADD COLUMN worktree_summary_json TEXT`
- [x] `ALTER TABLE tasks ADD COLUMN deadline INTEGER`
- [x] Indexes on `projects(is_favorite, last_used_at)` and `projects(status, last_used_at)`

### Bug Fix
- [x] **`execution-run.ts`** — `last_used_at` now updated on task run start (was never updated, only on task creation). Fixed in all 3 code paths.

### TypeScript Types (`src/types/index.ts`)
- [x] `Project` extended: `status`, `tags`, `color`, `icon`, `is_favorite`
- [x] `Task` extended: `import_batch_id`, `worktree_summary_json`, `deadline`
- [x] New type `ProjectStatus = "active" | "on_hold" | "archived" | "completed"`
- [x] New interface `BulkImportPreviewItem`
- [x] New interface `BulkImportResult`

### Project PATCH endpoint (`server/modules/routes/core/projects.ts`)
- [x] Added `status`, `is_favorite`, `tags`, `color`, `icon` fields to `PATCH /api/projects/:id`

### API Client (`src/api/organization-projects.ts`)
- [x] `toggleProjectFavorite(id, bool)`
- [x] `updateProjectStatus(id, status)`
- [x] `bulkImportTasksDryRun(projectId, csvContent)` — returns preview
- [x] `bulkImportTasksExecute(projectId, items)` — creates tasks

### ProjectSelect (`src/components/ProjectSelect.tsx`)
- [x] Smart sort: favorites first → recents → alphabetical
- [x] Grouped sections: Favorites / Recent / All Projects
- [x] Star toggle button per project (optimistic update)
- [x] Status badge, icon, color dot inline

---

## Phase 2 — CSV Bulk Import with Auto-Assignment ✅ DONE

**Implemented 2026-03-13**

### CSV Format Supported
```
title,description,department,priority,task_type,labels,assignee,due_date,project,status,estimated_hours,story_points,parent_task
```

- `title` — **required**
- All other fields optional; department + assignee auto-assigned if blank
- Priority: 1–5 (also accepts low/medium/high/critical as text)
- task_type: development/design/analysis/presentation/documentation/general
- due_date: any ISO date string → stored as `deadline` (Unix ms)

### Files Created
- [x] `server/modules/routes/core/tasks/bulk-import-csv.ts` — CSV parser, handles quoted fields, escaped quotes, blank lines
- [x] `server/modules/routes/core/tasks/bulk-import-auto-assign.ts` — Keyword scoring for dept + agent
- [x] `server/modules/routes/core/tasks/bulk-import.ts` — `POST /api/projects/:id/tasks/bulk-import`
- [x] `src/components/taskboard/BulkImportModal.tsx` — 3-step modal (input → preview → done)

### Auto-Assignment Logic
1. If `department` column provided → exact match by id/name, then partial match
2. If blank → keyword matching on task title+description against department heuristics
3. If `assignee` column provided → match by agent name prefix
4. If blank → score agents by personality + skill label keyword overlap + role + idle status
5. Returns `confidence` (0–1) and `match_reason` for UI display

### API Endpoint
- **Dry-run**: `POST /api/projects/:id/tasks/bulk-import` `{dry_run: true, content: "csv..."}` → returns preview array
- **Execute**: `POST /api/projects/:id/tasks/bulk-import` `{dry_run: false, items: [...]}` → creates tasks, returns batch_id

### UI Features (BulkImportModal)
- File upload or paste CSV
- "Use example" button
- Preview table with editable department/agent/task_type/priority per row
- Confidence score badge (green/yellow/red)
- Duplicate detection warning per row
- Select/deselect rows (checkboxes)
- Parse error + header warning display

### Wiring
- [x] `src/components/TaskBoard.tsx` — "📊 Import CSV" button → opens BulkImportModal
- [x] `server/modules/routes/core.ts` — `registerBulkImportRoute` called

---

## Phase 3 — Project Discovery & Advanced State (TODO)

**Planned — not yet implemented**

### 3.1 Project Auto-Discovery
- [ ] `POST /api/projects/discover` — scan allowed roots for git repos
- [ ] `POST /api/projects/import-discovered` — bulk create from scan results
- [ ] `src/components/project/DiscoveryWizardModal.tsx`

### 3.2 Project Health Endpoint
- [ ] `GET /api/projects/:id/health` — computed from task data (completion_rate, stale_tasks, etc.)

### 3.3 Project Path Warnings
- [ ] Warn on duplicate path, nested project, non-git directory at creation time (non-blocking)

---

## Phase 4 — Worktree Change Visibility & Recovery (TODO)

**Planned — not yet implemented**

### 4.1 Worktree Changes
- [ ] `GET /api/tasks/:id/changes-summary` — reuse `inspectWorktreeVerification()`
- [ ] `GET /api/tasks/:id/diff/:filepath` — per-file diff with path traversal guard
- [ ] `GET /api/tasks/:id/merge-preview` — dry-run merge conflict check
- [ ] Persist `worktree_summary_json` on task completion (run-complete-handler.ts)
- [ ] `src/components/taskboard/TaskChangesPanel.tsx`

### 4.2 Failed Task Recovery
- [ ] `POST /api/tasks/:id/recover` with `action: keep | discard | create_fix_task`
- [ ] Recovery buttons on TaskCard for cancelled/pending tasks

### 4.3 Git History
- [ ] `GET /api/projects/:id/git/history` — commit log
- [ ] `GET /api/projects/:id/git/branches` — branch list with ahead/behind

---

## Phase 5 — Frontend Polish (TODO)

**Planned — not yet implemented**

- [ ] TaskBoard project filter dropdown (filter tasks by project_id)
- [ ] `src/components/project/GitHistoryPanel.tsx`
- [ ] `src/components/taskboard/TaskChangesPanel.tsx` wired into TaskCard
- [ ] Project status badge in project management views
- [ ] Tag chips with add/remove in project detail

---

## Files Changed Summary

### Phase 1 + 2 (this session)

| File | Change Type |
|------|-------------|
| `server/modules/bootstrap/schema/task-schema-migrations.ts` | Modified |
| `server/modules/routes/core/tasks/execution-run.ts` | Bug fix |
| `src/types/index.ts` | Extended |
| `server/modules/routes/core/projects.ts` | Modified (PATCH fields) |
| `src/api/organization-projects.ts` | Extended |
| `src/components/ProjectSelect.tsx` | Rewritten |
| `src/components/TaskBoard.tsx` | Modified |
| `server/modules/routes/core.ts` | Modified (import + register) |
| `server/modules/routes/core/tasks/bulk-import-csv.ts` | **New** |
| `server/modules/routes/core/tasks/bulk-import-auto-assign.ts` | **New** |
| `server/modules/routes/core/tasks/bulk-import.ts` | **New** |
| `src/components/taskboard/BulkImportModal.tsx` | **New** |

---

## Out of Scope (Deliberately Deferred)

- chokidar file watchers — on-demand git diff only
- `worktree_changes` table — too much write pressure, use git on-demand
- `project_access_log` table — `last_used_at` column is sufficient
- `project_dependencies` table — no user request yet
- `project_state_history` table — simple status column sufficient
- `project_health_metrics` table — compute from SQL inline
- Project auto-discovery recursive filesystem scan — security-sensitive, Phase 3
- Git blame view — IDE feature
- LLM-based auto-assignment scoring — keyword matching sufficient, lower latency

---

## CSV Import Field Mappings (Final Reference)

| CSV Column | Maps To | Type | Required | Example |
|------------|---------|------|----------|---------|
| title | task.title | string | ✅ YES | "Fix login bug" |
| description | task.description | string | No | "Users cannot login..." |
| department | dept auto-assign | string | No | "dev" or "Development" |
| priority | task.priority | integer | No | 1–5 (or low/medium/high) |
| task_type | task.task_type | string | No | "development", "design", "qa" |
| labels | (ignored for now) | string[] | No | "bug,urgent" |
| assignee | agent auto-assign | string | No | "aria" or partial name |
| due_date | task.deadline | date | No | "2026-03-20" |
| project | (ignored — set by URL) | string | No | "myapp" |
| status | (ignored, always inbox) | string | No | "todo" |
| estimated_hours | (stored, not surfaced yet) | number | No | 8 |
| story_points | (stored, not surfaced yet) | number | No | 5 |
| parent_task | (stored as raw ref) | string | No | "TASK-123" |
