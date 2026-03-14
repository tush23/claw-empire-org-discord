# Claw-Empire: Comprehensive Analysis & Improvement Plan
> Version 2.0.3 → v3.0 Roadmap | Generated: 2026-03-12

---

## Table of Contents

1. [System Overview & Current State](#1-system-overview--current-state)
2. [Agent Flow Analysis](#2-agent-flow-analysis)
3. [Communication System Review](#3-communication-system-review)
4. [Task Workflow Review](#4-task-workflow-review)
5. [Meeting Workflow Review](#5-meeting-workflow-review)
6. [Prompt Optimization](#6-prompt-optimization)
7. [Token Optimization](#7-token-optimization)
8. [Performance Improvements](#8-performance-improvements)
9. [Task Import System](#9-task-import-system)
10. [Project Management Feature Gaps](#10-project-management-feature-gaps)
11. [New Feature Scope](#11-new-feature-scope)
12. [Architecture Improvements](#12-architecture-improvements)
13. [Prioritized Roadmap](#13-prioritized-roadmap)
14. [Appendix: Quick Wins & Estimates](#14-appendix-quick-wins--estimates)

---

## 1. System Overview & Current State

### What Claw-Empire Is Today

Claw-Empire is an **AI-agent office simulator** that orchestrates multiple CLI and OAuth-connected AI providers (Claude, Codex, Gemini, Copilot, OpenCode, Antigravity, HTTP agents) as a virtual company with pixel-art office visualization. It is the most feature-complete multi-agent project management system of its kind.

### Tech Stack
- **Frontend**: React 19 + Vite 7 + Tailwind CSS 4 + TypeScript + React Router 7 + PixiJS 8
- **Backend**: Express 5 + SQLite (better-sqlite3, embedded, zero-config)
- **Real-time**: WebSocket (ws library)
- **Export**: PptxGenJS 3.12 (PowerPoint), Remotion 4 (video)
- **Validation**: Zod 4 | **Node.js**: v22+

### Core Strengths
- Full multi-provider agent execution (6+ providers) with OAuth rotation and failover
- Git worktree isolation per task — agents never corrupt each other's work
- Meeting system with multi-round review and human-in-loop decision inbox
- Skill library with 600+ categorized skills and proficiency tracking
- 6 workflow packs (development, report, web_research, novel, video_preprod, roleplay)
- Real-time WebSocket sync, multilingual UI (EN/KO/JA/ZH)
- Complete audit trail: task logs, creation audits, security events

### Current Gaps Summary
- No external data import (Google Sheets, Notion, Linear, Jira, GitHub Issues)
- No timeline/Gantt view or sprint system
- No task dependency graph
- No token budget awareness in prompt construction
- No agent performance analytics dashboard
- No async task queue (all execution is synchronous per session)
- No webhooks for external integrations
- Limited prompt template management
- Missing database indexes causing slow queries at scale

---

## 2. Agent Flow Analysis

### Current Execution Flow

```
CEO creates task
  └─► Task assigned to department or agent
        └─► execution-start-task.ts: buildTaskExecutionPrompt()
              ├─► project-context-tools.ts: file tree + tech stack
              ├─► conversation-context-tools.ts: recent messages + meeting highlights
              ├─► prompt-skills.ts: inject agent skill block
              └─► CLI/HTTP agent spawn (agents.ts)
                    ├─► Claude: `claude` CLI via child_process
                    ├─► Codex: OpenAI CLI
                    ├─► Gemini: Google CLI
                    ├─► HTTP: fetch to local agent endpoint
                    └─► Output streamed → terminal + task_logs
```

### Issues & Fixes

#### 2.1 Agent Spawning Counter Persistence
- **Issue**: `httpAgentCounter` is in-memory — restarting the server resets it, potentially re-using IDs.
- **Fix**: Persist the counter in the `settings` table, or switch to UUIDs for HTTP agent IDs.

#### 2.2 Agent Status Staleness on Reconnect
- **Issue**: If a WebSocket broadcast is missed (brief disconnect), agent status in the UI becomes stale.
- **Fix**: Add `GET /api/agents/status-snapshot` that returns all agent statuses atomically. Frontend calls this on WebSocket reconnect and reconciles local state.

#### 2.3 No Agent Load Balancing
- **Issue**: Multiple tasks assigned to the same agent queue up; no load-aware routing — CEO must manually balance.
- **Fix**: Add an "auto-assign to least-loaded agent in department" option. Count `tasks WHERE assigned_agent_id = X AND status IN ('in_progress', 'collaborating')` and route to the agent with the smallest count.

#### 2.4 Agent Memory Not Injected in Prompts
- **Issue**: `agent_memories` table exists with task outcomes and insights but `buildTaskExecutionPrompt()` does not use it.
- **Fix**: Before task execution, query agent memories with keyword match against task title/description. Inject top 5 (by recency + match score) as a `[AGENT MEMORY]` block in the prompt.

#### 2.5 Planning Leader Bottleneck
- **Issue**: Only one agent per pack can be `acts_as_planning_leader`. If that agent is busy, planning queue blocks.
- **Fix**: Add `planning_leader_fallback_agent_id` to the `departments` table. Orchestration falls back to this agent when primary is busy.

#### 2.6 Skill Proficiency Not Used at Runtime
- **Issue**: Proficiency levels (1–5) are tracked but prompts give identical instructions regardless of proficiency.
- **Fix**: In `prompt-skills.ts`, generate level-aware guidance text:
  - Level 1–2: "You are learning this skill — ask for clarification when unsure"
  - Level 3–4: "You are proficient — apply best practices proactively"
  - Level 5: "You are an expert — lead with confidence and mentor others"

---

## 3. Communication System Review

### Current Architecture

```
messages table:
  type: chat | task_assign | announcement | directive | report | status_update
  sender: CEO or agent_id
  recipient: agent_id | department_id | broadcast

WebSocket broadcast → all connected clients
Decision inbox → human-in-loop approval flow
```

### Issues & Fixes

#### 3.1 Flat Message Threading
- **Issue**: No `parent_message_id` — all conversations are flat lists, making it impossible to show reply chains.
- **Fix**: Add `parent_message_id REFERENCES messages(id)`. UI renders threaded conversation view.

#### 3.2 No Message Search
- **Issue**: No search endpoint. Finding a past directive requires infinite scrolling.
- **Fix**: Add FTS5 virtual table on `messages(content)`. Endpoint: `GET /api/messages/search?q=&agent_id=&type=&from=&to=`

#### 3.3 Broadcast Pollution in Agent Context
- **Issue**: All announcements are broadcast to all agents regardless of relevance. This pollutes `getRecentConversationContext()`.
- **Fix**: Add `target_department_ids` JSON array to announcements. `getRecentConversationContext()` filters to: agent's own department + global (null target).

#### 3.4 No Read Receipts
- **Issue**: CEO sends a directive with no confirmation that an agent has seen it.
- **Fix**: Add `acknowledged_at` column to messages. Agents auto-acknowledge when the message is included in their next prompt context injection.

#### 3.5 No Notification Center
- **Issue**: WebSocket broadcasts raw state changes. No aggregated "attention required" surface.
- **Fix**: Add `notifications` table and `GET /api/notifications` endpoint:
  - Types: `task_failed`, `review_pending`, `agent_offline`, `decision_required`, `task_overdue`, `budget_warning`
  - Show unread count badge in header; notification panel in UI.

#### 3.6 Direct Chat Context Too Narrow
- **Issue**: Direct chat only loads last N messages, dropping important earlier context (e.g., the original task brief).
- **Fix**: Add "pin message to context" feature. Pinned messages are always included in agent context regardless of recency window.

---

## 4. Task Workflow Review

### Current Status Flow

```
inbox → planned → collaborating → in_progress → review → done
                                                        └─► cancelled / pending_retry
```

### Issues & Fixes

#### 4.1 No Task Dependencies
- **Issue**: Tasks are independent — there is no way to define "Task B cannot start until Task A is done."
- **Fix**: Add `task_dependencies` table:
  ```sql
  CREATE TABLE task_dependencies (
    id INTEGER PRIMARY KEY,
    task_id INTEGER NOT NULL REFERENCES tasks(id),
    depends_on_task_id INTEGER NOT NULL REFERENCES tasks(id),
    dependency_type TEXT DEFAULT 'finish_to_start'
    -- finish_to_start | start_to_start | finish_to_finish
  );
  ```
  Orchestration blocks task execution start when any unmet `finish_to_start` dependency exists.

#### 4.2 No Task Templates
- **Issue**: Recurring task types (weekly report, sprint planning, code review) must be re-created from scratch every time.
- **Fix**: Add `task_templates` table. Include: title pattern, description, department, priority, workflow_pack_key, subtask structure. "Create from template" action in UI.

#### 4.3 No Recurring Tasks
- **Issue**: No cron-based scheduling. Weekly standups, daily reports must be manually created.
- **Fix**: Add `recurring_task_rules` table with cron expression, template_id, next_run_at. Server-side cron (node-cron) materializes tasks on schedule.

#### 4.4 Task Priority Ignored in Scheduling
- **Issue**: Priority field exists but tasks execute in creation order regardless.
- **Fix**: When auto-assigning tasks to agents, sort by: priority DESC, created_at ASC. Show a priority queue indicator in the TaskBoard inbox column.

#### 4.5 Subtask Completion Does Not Auto-Advance Parent
- **Issue**: When all subtasks are marked done, the parent task remains in `in_progress` indefinitely.
- **Fix**: In subtask PATCH route, after marking subtask `done`, check if all sibling subtasks are also done. If yes, automatically advance parent to `review` and broadcast.

#### 4.6 No Bulk Task Operations
- **Issue**: Can only operate on one task at a time.
- **Fix**: Add bulk selection checkbox to TaskBoard. Support bulk: assign to agent, change status, change priority, add to project, delete.

#### 4.7 No Task Time Tracking
- **Issue**: `started_at` and `completed_at` exist but no time estimate or logged hours.
- **Fix**: Add `estimated_hours` and `actual_hours` columns. Show time variance in TaskReportPopup. Add agent-accessible timer.

#### 4.8 No Blocked State with Blocker Reference
- **Issue**: No formal "blocked" state with a reference to what is blocking.
- **Fix**: Add `blocked_by_task_id` and `blocked_reason` columns. Show blocker badge on TaskCard with a link to the blocking task.

---

## 5. Meeting Workflow Review

### Current Architecture

```
Meeting types: planned (pre-execution approval) | review (post-execution)
Participants: seats with phase (kickoff/review), decisions (reviewing/approved/hold)
Multi-round: revision history tracked across rounds
Decision inlet: CEO approves / holds / requests revision
```

### Issues & Fixes

#### 5.1 No Transcript Export
- **Issue**: `meeting_minute_entries` are stored but not exportable.
- **Fix**: Add `POST /api/meetings/:id/export?format=md|pdf|slack`. Markdown is trivial to generate; PDF via existing PptxGenJS; Slack via configurable webhook URL.

#### 5.2 No Async Meeting Support
- **Issue**: Meetings are synchronous — if an agent is busy, the meeting blocks.
- **Fix**: Add `async_mode` flag to meetings. In async mode, agent responses are queued and the meeting progresses as each agent responds (within a configurable timeout window).

#### 5.3 No Structured Agenda
- **Issue**: Meetings have a title but no itemized agenda. Agents lack structure for what to address.
- **Fix**: Add `agenda_items` JSON column to `meeting_minutes`. UI allows CEO to add agenda items before the meeting starts. Each agenda item becomes a labeled section in the transcript.

#### 5.4 No Quorum Enforcement
- **Issue**: A meeting can reach a decision with only one agent responding.
- **Fix**: Add `min_quorum` to meeting config (default: majority). Meeting cannot advance to decision state without quorum.

#### 5.5 No Meeting Search
- **Issue**: No way to find past decisions or discussion points across meeting history.
- **Fix**: FTS5 index on `meeting_minute_entries(content)`. Endpoint: `GET /api/meetings/search?q=`

#### 5.6 No Meeting Templates
- **Issue**: Every meeting type starts from scratch (sprint planning, retrospective, design review).
- **Fix**: Add `meeting_templates` table with predefined agenda, required participants, and decision criteria.

#### 5.7 Infinite Revision Loop Risk
- **Issue**: Multi-round review has no maximum — a task could cycle between revision and review forever.
- **Fix**: Add `max_revision_rounds` setting (default: 3). After max rounds, task automatically escalates to CEO with a "max revisions reached" flag and requires manual resolution.

---

## 6. Prompt Optimization

### Current Prompt Construction

```
buildTaskExecutionPrompt()
  ├─► [PROJECT CONTEXT]: file tree + tech stack + key files
  ├─► [AGENT SKILLS]: skill list from agent_skills table
  ├─► [CONVERSATION CONTEXT]: last N messages
  ├─► [TASK BRIEF]: title + description + type
  ├─► [MEETING HIGHLIGHTS]: latest review excerpts
  └─► [EXECUTION POLICY]: code review policy + git guardrails
```

### Optimization Areas

#### 6.1 Dynamic Context Budget Allocation
**Problem**: All context sections are static-size with no budget awareness. On large projects the file tree alone can exceed 8K tokens.

**Solution**: Implement a `ContextBudget` class that trims lower-priority sections first when the total budget is exceeded:
```
Priority order (trim last-first):
  1. agent_memory      (max 1000 tokens)
  2. project_context   (max 3000 tokens)
  3. task_brief        (max 2000 tokens)
  4. conversation      (max 2000 tokens)
  5. skills            (max 1500 tokens)
  6. meeting_highlights(max 1500 tokens)
  7. execution_policy  (max 1000 tokens)
```

#### 6.2 Task-Type-Aware Prompt Sections
**Problem**: All tasks get identical context structure regardless of type.

**Solution**: Per-type prompt profiles:
| Task Type    | Include                              | Exclude              |
|-------------|--------------------------------------|----------------------|
| development | project_context, git_status, skills  | design_tokens        |
| design      | brand_guidelines, design_tokens      | file_tree            |
| report      | kpi_data, previous_reports           | code_context         |
| analysis    | data_sources, metrics                | git_context          |

#### 6.3 Prompt Template Versioning
**Problem**: Prompt strings are hardcoded in TypeScript. A/B testing requires code changes.

**Solution**: Store prompt templates in a `prompt_templates` DB table:
```sql
CREATE TABLE prompt_templates (
  id INTEGER PRIMARY KEY,
  template_key TEXT UNIQUE NOT NULL,
  version INTEGER DEFAULT 1,
  content TEXT NOT NULL,
  is_active INTEGER DEFAULT 1,
  created_at INTEGER
);
```
`buildTaskExecutionPrompt()` loads the active template by key and interpolates variables. Templates editable from Settings UI.

#### 6.4 Persona Consistency Anchor
**Problem**: Long-running tasks can show "persona drift" where agent tone shifts mid-task.

**Solution**: Inject a compact **persona anchor** at the start of each continuation prompt:
```
[PERSONA ANCHOR]
You are {agent_name}, {role} in {department}.
Core traits: {top 3 personality traits}
Communication style: {style}
Maintain this identity throughout.
```

#### 6.5 System Prompt vs. User Prompt Separation
**Problem**: All context is in a single monolithic block. Claude models benefit from proper system/user separation.

**Solution**:
- **System**: Persona anchor + execution policy + skills (changes rarely → cacheable)
- **User**: Project context + task brief + conversation context (task-specific)
- **Human turn**: "Begin working on the task described above."

#### 6.6 Structured Output Mode
**Problem**: Agent output is free-form text that requires fragile regex for status extraction.

**Solution**: For planning/review agents, request structured JSON at the end of response:
```json
{
  "status": "completed|needs_revision|blocked",
  "blockers": [],
  "next_steps": [],
  "confidence": 0.85
}
```
Parse this block for automated workflow state transitions.

---

## 7. Token Optimization

### Current Token Usage Baseline (Per Task Execution)
| Section              | Typical Tokens     |
|---------------------|--------------------|
| Project file tree   | 500–3,000          |
| Agent skills block  | 200–800            |
| Conversation context| 500–2,000          |
| Execution policy    | 300–500            |
| Task brief          | 100–2,000          |
| **Total context**   | **~2,000–8,000**   |

### Optimization Strategies

#### 7.1 Skills Block Compression (~60% savings)
**Current**: All agent skills listed verbatim with full names.
**Optimized**: Group by category, emit counts for low-proficiency, full list for high:
```
SKILLS (compact):
Core: TypeScript(5), React(4), Node.js(4)
Secondary: Docker(3), GraphQL(3)
Learning: Kubernetes(2), Rust(1)
```

#### 7.2 Smart File Tree Pruning (~40–70% savings on large projects)
**Current**: File tree up to 4 levels deep, always included in full.
**Optimized**:
- Include files modified in last 7 days (`git log --since=7.days --name-only`)
- Include files matching task keywords (fuzzy match against title/description)
- Always include: package.json, tsconfig.json, main entry points
- Collapse unchanged deep directories: `src/legacy/... (47 files)`

#### 7.3 Conversation Context Deduplication (~30–50% savings)
- Deduplicate consecutive messages from same sender with similar content
- Summarize message runs > 10 into a 3-sentence summary
- Keep only final decision messages from meetings, not full deliberation

#### 7.4 Meeting Highlights Compression (~50% savings)
Extract only:
- Decisions made (approved / hold / revision requested)
- Action items assigned to this agent
- Key blockers identified

#### 7.5 Prompt Caching Strategy (~40–60% cost reduction)
Use Claude's prompt caching (`cache_control: ephemeral`):
- **Cache**: system prompt (policy + persona) — changes rarely
- **Cache**: project context — changes only on file system changes
- **Fresh every time**: task brief, conversation context, meeting highlights

#### 7.6 Explicit Token Budget Signal
Add a budget indicator to the agent's instructions:
```
[BUDGET]
Context used: ~4,200 tokens | Response budget: ~4,000 tokens
Be concise. Use bullet points. Avoid restating the context.
```

#### 7.7 Per-Task-Type Model Selection
| Task Type         | Recommended Model              | Reason                        |
|------------------|-------------------------------|-------------------------------|
| Code execution   | claude-sonnet-4-6              | Best code understanding       |
| Meeting/planning | claude-haiku-4-5               | Fast, cheap deliberation      |
| Deep research    | claude-opus-4-6                | Complex reasoning needed      |
| Simple reports   | gemini-flash or haiku          | Cost-efficient                |
| Code review      | claude-sonnet-4-6              | Balanced quality/cost         |

---

## 8. Performance Improvements

### Backend

#### 8.1 SQLite WAL Mode (5 minutes, 3–5x write throughput)
At startup in `base-schema.ts`:
```typescript
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('cache_size = -64000'); // 64MB cache
db.pragma('temp_store = MEMORY');
db.pragma('mmap_size = 268435456'); // 256MB mmap
```

#### 8.2 Missing Database Indexes (15 minutes, 10–50x query speedup)
```sql
CREATE INDEX IF NOT EXISTS idx_tasks_status_dept ON tasks(status, department_id);
CREATE INDEX IF NOT EXISTS idx_tasks_project_status ON tasks(project_id, status);
CREATE INDEX IF NOT EXISTS idx_messages_agent_created ON messages(recipient_agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_meeting_entries ON meeting_minute_entries(meeting_id, seq);
CREATE INDEX IF NOT EXISTS idx_agent_skills_agent ON agent_skills(agent_id, proficiency_level DESC);
CREATE INDEX IF NOT EXISTS idx_task_logs_task ON task_logs(task_id, kind, created_at DESC);
```

#### 8.3 Process Map Memory Leak
**Current**: `activeProcesses` Map grows indefinitely — killed/completed processes never removed.
**Fix**: Call `activeProcesses.delete(pid)` in the task completion and task interrupt handlers.

#### 8.4 WebSocket Message Batching
**Current**: Every DB write triggers an individual broadcast.
**Fix**: 50ms debounce — accumulate broadcast payloads and flush as a single batched message. Reduces WebSocket storm during active execution.

#### 8.5 Terminal Output Buffering
**Current**: Every CLI output line immediately broadcast.
**Fix**: Buffer terminal lines in 100ms chunks. Send as `{ type: 'terminal_lines', data: [line1, line2, ...] }` instead of one message per line. ~5–10x reduction in WebSocket message count.

### Frontend

#### 8.6 TaskBoard Virtual Scrolling
**Current**: All tasks rendered regardless of count.
**Fix**: Use `@tanstack/react-virtual` for task columns with >20 cards.

#### 8.7 State Context Splitting
**Current**: `AppMainLayout.tsx` manages all state; every change re-renders all children.
**Fix**: Split into domain contexts: `AgentContext`, `TaskContext`, `MeetingContext`, `NotificationContext`. Children subscribe only to relevant context.

#### 8.8 PixiJS Dirty Flagging
**Current**: Office view re-renders all agents on every WebSocket message.
**Fix**: Track which agent IDs had status changes since last frame. Only update sprites for changed agents.

#### 8.9 API Request Deduplication
**Current**: Multiple components may independently fetch the same endpoint simultaneously.
**Fix**: In-flight request deduplication map in `api.ts`. If a request for the same URL is already in-flight, return the same Promise instead of issuing a duplicate fetch.

---

## 9. Task Import System

### 9.1 Google Sheets Import

**Flow**: Google Sheets → OAuth2 → Sheets API v4 → Column Mapper → Task Creator

**New Schema**:
```sql
CREATE TABLE import_sources (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  source_type TEXT NOT NULL,  -- 'google_sheets','csv','notion','linear','jira','github'
  config_json TEXT NOT NULL,  -- spreadsheet_id, sheet_name, column_map
  last_synced_at INTEGER,
  sync_mode TEXT DEFAULT 'manual',  -- 'manual','scheduled','webhook'
  cron_expression TEXT,
  created_at INTEGER
);

CREATE TABLE import_runs (
  id INTEGER PRIMARY KEY,
  source_id INTEGER REFERENCES import_sources(id),
  status TEXT DEFAULT 'running',
  tasks_imported INTEGER DEFAULT 0,
  tasks_updated INTEGER DEFAULT 0,
  tasks_skipped INTEGER DEFAULT 0,
  errors_json TEXT,
  started_at INTEGER,
  completed_at INTEGER
);
```

**Column Mapping**: UI lets users drag sheet columns onto task fields:
| Sheet Column | Task Field        | Transform        |
|-------------|-------------------|------------------|
| Task Name   | title             | direct           |
| Assignee    | assigned_agent_id | agent_name_match |
| Status      | status            | status_map       |
| Priority    | priority          | priority_map     |
| Due Date    | due_date          | date_parse       |
| Labels      | tags              | comma_split      |

**Deduplication**: Track `external_id` per source to prevent duplicate tasks on re-import.

**API Endpoints**:
```
POST /api/imports/google-sheets/connect   - OAuth2 connect
GET  /api/imports/google-sheets/sheets    - List available sheets
POST /api/imports/sources                 - Create import source
POST /api/imports/sources/:id/run         - Trigger manual run
GET  /api/imports/runs/:id                - Poll run status
```

### 9.2 CSV / Excel Import

**Endpoint**: `POST /api/imports/csv` (multipart form upload)

**Features**:
- Auto-detect columns from header row
- Preview first 5 rows before confirming import
- Support `.csv`, `.xlsx`, `.xls` (via `xlsx` npm package + `csv-parse`)
- Per-row validation errors shown before import proceeds

### 9.3 Notion Import

**Auth**: Notion integration token + database ID

**Mapping** (Notion property type → task field):
- Title → task title
- Select / Status → task status (with configurable status map)
- Person → assigned agent (matched by display name)
- Date → due_date
- Multi-select → tags
- Rich text → description

**Sync modes**: manual | webhook (Notion sends events on row changes)

### 9.4 Linear Import

**Auth**: Linear API key (personal or OAuth app)

**Features**:
- Import issues from a specified team or project
- Map Linear statuses → Claw statuses
- Bidirectional sync: task completion updates Linear issue status
- Import attached files as task attachments

### 9.5 Jira Import

**Auth**: Jira REST API v3, API token or OAuth

**Features**:
- Connect to any Jira Cloud or Server instance
- Import from project or board
- Map Jira issue types → workflow pack key
- Import subtasks as Claw subtasks
- Bidirectional status sync

### 9.6 GitHub Issues Enhanced Sync

**Extension of existing** `github-routes.ts`:
- Import issues from any repo (not just connected project repo)
- Map GitHub assignees → agents by username/display name
- Two-way status sync (auto-close issue when task done)
- Auto-create task when issue is opened with a specific label (e.g., `claw-import`)
- Show git diff summary in TaskReportPopup for dev tasks

### 9.7 Generic Webhook Receiver

```
POST /api/imports/webhook/:source_id
```
Validates HMAC signature, maps incoming payload to task create/update, processes asynchronously via job queue.

---

## 10. Project Management Feature Gaps

### 10.1 Timeline / Gantt View

**Schema additions**:
```sql
ALTER TABLE tasks ADD COLUMN due_date INTEGER;
ALTER TABLE tasks ADD COLUMN start_date INTEGER;
```

**Frontend**: SVG-based Gantt showing task bars, dependency arrows, milestones, agent avatar overlays. Date-zoom controls (day/week/month/quarter).

### 10.2 Sprint / Milestone System

```sql
CREATE TABLE sprints (
  id INTEGER PRIMARY KEY,
  project_id INTEGER REFERENCES projects(id),
  name TEXT NOT NULL,
  goal TEXT,
  start_date INTEGER,
  end_date INTEGER,
  status TEXT DEFAULT 'planning',  -- planning, active, completed, cancelled
  story_points_committed INTEGER,
  story_points_completed INTEGER,
  created_at INTEGER
);

ALTER TABLE tasks ADD COLUMN sprint_id INTEGER REFERENCES sprints(id);
ALTER TABLE tasks ADD COLUMN story_points INTEGER;
```

**Sprint Board**: Separate Kanban filtered by active sprint. Burn-down chart in sprint details view.

### 10.3 Labels / Tags

```sql
CREATE TABLE labels (
  id INTEGER PRIMARY KEY,
  project_id INTEGER REFERENCES projects(id),
  name TEXT NOT NULL,
  color TEXT DEFAULT '#6366f1'
);

CREATE TABLE task_labels (
  task_id INTEGER REFERENCES tasks(id),
  label_id INTEGER REFERENCES labels(id),
  PRIMARY KEY (task_id, label_id)
);
```

Label chip components on TaskCard. Filter by label in TaskBoard header.

### 10.4 Task Attachments

```sql
CREATE TABLE task_attachments (
  id INTEGER PRIMARY KEY,
  task_id INTEGER REFERENCES tasks(id),
  filename TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size INTEGER,
  mime_type TEXT,
  uploaded_by TEXT,
  created_at INTEGER
);
```

Served via `GET /api/tasks/:id/attachments/:attachment_id/download`. Drag-and-drop upload in task detail panel.

### 10.5 Task Comments (vs. Messages)

**Current**: `messages` table mixes announcements with task-specific discussion.
**Fix**: Separate `task_comments` table:
```sql
CREATE TABLE task_comments (
  id INTEGER PRIMARY KEY,
  task_id INTEGER REFERENCES tasks(id),
  author_type TEXT,   -- 'ceo', 'agent'
  author_id TEXT,
  content TEXT NOT NULL,
  parent_comment_id INTEGER REFERENCES task_comments(id),
  created_at INTEGER
);
```

### 10.6 Agent Performance Analytics Dashboard

**Metrics**:
| Metric                      | Calculation                              |
|-----------------------------|------------------------------------------|
| Task completion rate         | done / (done + cancelled) * 100          |
| Average task duration        | AVG(completed_at - started_at)           |
| Revision rate                | tasks with >1 review round / total       |
| First-pass approval rate     | approved on round 1 / total reviewed     |
| Skills growth                | new skills learned per week              |
| Token efficiency             | output quality score / tokens used       |

**Visualizations**: Recharts bar/line charts, date range filter, per-agent and per-department breakdown.

### 10.7 Project Health Score

Auto-computed score (0–100) shown as a badge on the project selector:
- % tasks on time (have due_date + not overdue): 30 pts
- % tasks done vs total: 25 pts
- Revision rate (lower = healthier): 20 pts
- Agent utilization balance: 15 pts
- Recent activity (updated in last 7 days): 10 pts

Color: green ≥ 75, yellow 50–74, red < 50.

### 10.8 Daily Standup Automation

Auto-generate a daily standup at configurable time (default 09:00):
- What each agent completed yesterday
- What each agent is working on today
- Current blockers
- Posted as an announcement + optionally to a Slack webhook

### 10.9 Token Budget Tracking

```sql
ALTER TABLE projects ADD COLUMN token_budget_per_month INTEGER;
ALTER TABLE tasks ADD COLUMN tokens_used INTEGER;
```

Show budget gauge in project view. Alert at 80% consumption. Optionally block new tasks when exceeded (with CEO override).

---

## 11. New Feature Scope

### 11.1 Agent-to-Agent Direct Communication (P2P)
Allow agents to send direct messages to peer agents without CEO involvement:
- `agent_direct_messages` table (sender_agent_id, recipient_agent_id, task_id, content)
- Agents can request clarification from other agents mid-task
- CEO sees all P2P messages in a "communication log" view
- Configurable: enable/disable per project

### 11.2 AI-Powered Task Decomposition
When a new task is created, optionally run a decomposition pass:
- Detect oversized tasks (heuristic: description > 500 words or multiple distinct goals)
- Suggest 3–7 subtasks with department assignments and story point estimates
- CEO reviews and accepts/modifies before confirming
- One-click "Accept all suggestions"

### 11.3 Intelligent Task Routing
AI-powered department/agent assignment:
- Analyze title + description for intent signals
- Suggest top 3 matches (department + agent) with confidence scores
- Auto-route when confidence > 90% (configurable threshold)
- Log routing decisions for future training

### 11.4 Visual Workflow Builder
Drag-and-drop workflow designer:
- Define multi-step task flows as connected nodes
- Set conditional transitions (QA fails → back to Dev, QA passes → Done)
- Save as reusable workflow templates
- Export/import as JSON

### 11.5 Project Knowledge Base / Wiki
Searchable knowledge base per project:
- Agents contribute articles from completed tasks
- CEO creates, edits, pins articles
- Optional: auto-generate wiki article from task outcome on completion
- FTS5 search across all articles
- Articles attachable to future tasks as reference context

### 11.6 Timezone-Aware Scheduling
For multi-timezone virtual teams:
- Each agent has `timezone` and `working_hours` fields
- Task scheduling respects working hours
- Meeting scheduling finds optimal overlapping time windows
- "Working now" indicator per agent in AgentManager

### 11.7 Agent Marketplace / Community Packs
Share agent configurations as portable files:
- Export agent (skills, personality, prompt templates) as `.clawpack` file
- Import community packs from filesystem or URL
- Built-in marketplace UI with curated packs by role/use-case
- Version-controlled pack updates

### 11.8 Slack / Discord / Teams Integration

**Inbound**: Slash commands to create tasks (`/claw create "Task title" @department`)

**Outbound**:
- Task status updates → designated channels
- Meeting summaries after completion
- Daily standup reports
- CEO @mention when decision is required

### 11.9 Enhanced Git Integration
- Auto-create GitHub PR when task moves to `review`
- Link CI check status back to task status badge
- Auto-merge PR when task is `approved`
- Show git diff summary (files changed, lines +/-) in TaskReportPopup
- Configurable branch naming convention templates

### 11.10 Multi-Project Dashboard
CEO-level view across all projects:
- Portfolio Kanban (tasks from all projects, color-coded by project)
- Cross-project agent utilization heatmap
- Aggregate KPIs: total tasks done, tokens used, team velocity
- Cross-project dependency visualization

### 11.11 Approval Workflow Engine
Custom multi-stage approval chains:
- Task requires approval from N agents/roles before proceeding
- Modes: single approver, majority vote, unanimous
- Approval chain templates (e.g., "Financial tasks: PM → CFO → CEO")
- Delegation: if approver is unavailable, route to designated backup

### 11.12 Agent OKRs (Objectives & Key Results)

```sql
CREATE TABLE agent_objectives (
  id INTEGER PRIMARY KEY,
  agent_id INTEGER REFERENCES agents(id),
  quarter TEXT NOT NULL,        -- '2026-Q1'
  objective TEXT NOT NULL,
  key_results_json TEXT NOT NULL,
  -- [{ "kr": "Ship 10 features", "target": 10, "current": 3 }]
  progress INTEGER DEFAULT 0,   -- 0-100
  created_at INTEGER
);
```

OKR progress shown in AgentManager. Auto-calculated from completed tasks. CEO sets quarterly goals per agent.

### 11.13 AI Code Review Assistant
On development task completion:
- Auto-run a code review pass using a designated "reviewer" agent
- Structured output: critical issues / warnings / suggestions / security flags
- Reviewer comments injected into the review meeting
- Configurable per-project checklist

### 11.14 Multi-Workspace Support
Multiple isolated workspaces:
- Each workspace: separate SQLite DB, separate agents, separate projects
- Switch workspaces from top nav (like Slack workspace selector)
- Import/export workspace configurations
- Workspace-level API key management

### 11.15 Export & Reporting Suite
- **PDF Report**: Project summary with charts, task breakdown, agent contributions
- **CSV Export**: All tasks with all fields for external analysis
- **JSON Export**: Complete project state for backup / migration
- **API Keys**: Generate read-only API keys for external stakeholders
- **Embed Widget**: Embeddable read-only task board for external stakeholders

---

## 12. Architecture Improvements

### 12.1 Internal Event Bus
**Current**: Direct function calls between modules with deferred runtime proxies.
**Proposed**: Internal event bus for loose coupling:
```typescript
type AppEvent =
  | { type: 'task.created'; taskId: number }
  | { type: 'task.status_changed'; taskId: number; from: string; to: string }
  | { type: 'agent.status_changed'; agentId: number; status: string }
  | { type: 'meeting.completed'; meetingId: number }
  | { type: 'review.decision'; taskId: number; decision: string };
```
Enables: webhooks, notifications, import sync triggers, analytics — all wired to events without touching core logic.

### 12.2 SQLite-Based Job Queue
Decouple task execution from the HTTP request-response cycle:
```sql
CREATE TABLE job_queue (
  id INTEGER PRIMARY KEY,
  job_type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT DEFAULT 'pending',  -- pending, running, completed, failed
  priority INTEGER DEFAULT 5,
  attempts INTEGER DEFAULT 0,
  max_attempts INTEGER DEFAULT 3,
  scheduled_at INTEGER,
  started_at INTEGER,
  completed_at INTEGER,
  error_message TEXT
);
```
Worker pool processes jobs concurrently (`MAX_CONCURRENT_JOBS` configurable). Enables: scheduled recurring tasks, retry-on-failure, import jobs, skill learning jobs.

### 12.3 Plugin System
Community-extensible architecture:
```typescript
interface ClawPlugin {
  name: string;
  version: string;
  register(app: Express, db: Database, events: EventEmitter): void;
  routes?: RouteDefinition[];
  dbMigrations?: Migration[];
  components?: Record<string, React.ComponentType>;
}
```
Plugins loaded from `~/.claw-empire/plugins/`. Examples: Slack plugin, Notion plugin, custom workflow pack plugin.

### 12.4 OpenTelemetry Tracing
Add distributed tracing for complex multi-agent workflows:
- Wrap task execution in trace spans (taskId, agentId, packKey as attributes)
- Export to Jaeger/Tempo for debugging orchestration flows
- Identify slow operations and bottlenecks in meeting/review cycles

---

## 13. Prioritized Roadmap

> **Status key:** ✅ Done · 🔄 Partial · ⬜ Not Started
> Last checked against codebase: 2026-03-12 (v2.0.3)

---

### Phase 1 — Foundation (v2.1, ~2 weeks)
High impact, low risk fixes and quick wins.

| # | Item                                  | Impact      | Effort | Status |
|---|---------------------------------------|-------------|--------|--------|
| 1 | SQLite WAL mode + missing indexes     | Performance | XS     | ✅ Done — WAL enabled in `server/db/runtime.ts`; comprehensive indexes in `base-schema.ts` and `task-schema-migrations.ts` |
| 2 | Agent memory injection in prompts     | AI quality  | S      | ✅ Done — `createMemoryService` queried in `execution-start-task.ts` lines 188–202; memories injected into prompt |
| 3 | Skills block compression              | Token cost  | S      | ✅ Done — `buildAvailableSkillsPromptBlock()` in `prompt-skills.ts` now includes per-agent proficiency tiers (expert/advanced/proficient/learning) |
| 4 | Smart file tree pruning               | Token cost  | S      | ✅ Done — `project-context-tools.ts` uses `git log --since=7.days.ago` to mark recent files; deep unchanged dirs collapsed |
| 5 | Subtask completion auto-advances parent | UX        | S      | ✅ Done — `subtasks.ts` PATCH handler checks siblings on `done`; advances parent to `review` when all complete |
| 6 | Task priority-based scheduling        | PM          | S      | ✅ Done — tasks API `ORDER BY t.priority DESC, t.created_at ASC`; priority badge in `TaskCard.tsx` |
| 7 | Notification system (table + API + UI)| UX          | M      | ✅ Done — `notifications` table + service + REST API + WS broadcast + `NotificationBell` in header |
| 8 | Max revision rounds limit             | Reliability | XS     | ✅ Done — `REVIEW_MAX_REMEDIATION_REQUESTS = 1` in `server/db/runtime.ts`; enforced in `review-finalize-tools.ts` |
| 9 | Process cleanup on task completion    | Memory      | XS     | ✅ Done — `activeProcesses.delete()` called in `run-complete-handler.ts`, `lifecycle.ts`, `execution-control.ts`, and `crud.ts` |

**Phase 1 progress: 9 / 9 done ✅**

---

### Phase 2 — Project Management Core (v2.2, ~3 weeks)
Core PM features that unlock real professional workflows.

| # | Item                                  | Impact      | Effort | Status |
|---|---------------------------------------|-------------|--------|--------|
| 1 | Task dependencies system              | PM          | M      | ⬜ Not Started — no `task_dependencies` table or dependency-aware execution gate |
| 2 | CSV / Excel task import               | Import      | M      | ⬜ Not Started — no import routes or schema |
| 3 | Google Sheets import                  | Import      | L      | ⬜ Not Started |
| 4 | Labels / tags system                  | PM          | S      | ⬜ Not Started — no `labels` or `task_labels` table |
| 5 | Sprint / milestone system             | PM          | M      | ⬜ Not Started — no `sprints` table or story points on tasks |
| 6 | Task time tracking (est + actual hrs) | PM          | S      | ⬜ Not Started — no `estimated_hours`, `actual_hours`, or `due_date` columns on tasks |
| 7 | Bulk task operations                  | UX          | M      | ⬜ Not Started — no bulk endpoints or multi-select UI |
| 8 | Message search (FTS5)                 | UX          | S      | ⬜ Not Started — no FTS5 virtual table or search endpoint |
| 9 | Meeting transcript export (MD + PDF)  | Collaboration | S    | ⬜ Not Started — no export endpoint for meeting minutes |

**Phase 2 progress: 0 / 9 done**

---

### Phase 3 — Intelligence Layer (v2.3, ~3 weeks)
AI-powered features that set Claw-Empire apart from conventional PM tools.

| # | Item                                  | Impact      | Effort | Status |
|---|---------------------------------------|-------------|--------|--------|
| 1 | AI task decomposition                 | Intelligence | M     | ⬜ Not Started |
| 2 | Intelligent task routing              | Intelligence | M     | ⬜ Not Started |
| 3 | Prompt template versioning + UI       | Prompt QA   | M      | ⬜ Not Started — prompts are hardcoded in TypeScript |
| 4 | Dynamic context budget allocation     | Token cost  | M      | 🔄 Partial — `meeting-prompt-utils.ts` has a budget-aware compaction for meeting prompts; task execution prompts still have no budget cap |
| 5 | Agent OKR system                      | Management  | M      | ⬜ Not Started — no `agent_objectives` table |
| 6 | Agent performance analytics dashboard | Analytics   | L      | ⬜ Not Started — raw data exists in task_logs but no analytics aggregation or UI |
| 7 | Daily standup automation              | Automation  | S      | ⬜ Not Started |
| 8 | AI code review assistant              | Dev quality | M      | ⬜ Not Started |

**Phase 3 progress: 0 / 8 done (1 partial)**

---

### Phase 4 — Integration & Scale (v3.0, ~4 weeks)
External integrations and architectural scalability.

| # | Item                                  | Impact      | Effort | Status |
|---|---------------------------------------|-------------|--------|--------|
| 1 | Notion import                         | Import      | L      | ⬜ Not Started |
| 2 | Linear import                         | Import      | L      | ⬜ Not Started |
| 3 | Jira import                           | Import      | L      | ⬜ Not Started |
| 4 | GitHub Issues enhanced sync           | Import      | M      | 🔄 Partial — `github-routes.ts` has OAuth + basic integration; issue import not yet built |
| 5 | Slack / Discord integration           | Collaboration | L    | ⬜ Not Started |
| 6 | Job queue system (SQLite-backed)      | Architecture | L     | ⬜ Not Started — all execution is synchronous per session |
| 7 | Internal event bus                    | Architecture | L     | ⬜ Not Started — deferred runtime proxy used; no EventEmitter bus |
| 8 | Timeline / Gantt view                 | PM          | XL     | ⬜ Not Started — no `due_date`/`start_date` on tasks yet |
| 9 | Multi-workspace support               | Scale       | XL     | ⬜ Not Started — single SQLite DB, no workspace isolation |
| 10| Webhook receiver                      | Integration | M      | ⬜ Not Started |

**Phase 4 progress: 0 / 10 done (1 partial)**

---

### Phase 5 — Advanced Power Features (v3.1+)
For sophisticated power users and community growth.

| # | Item                                  | Impact      | Effort | Status |
|---|---------------------------------------|-------------|--------|--------|
| 1 | Visual workflow builder               | Power users | XL     | ⬜ Not Started |
| 2 | Knowledge base / wiki per project     | Knowledge   | L      | ⬜ Not Started |
| 3 | Agent marketplace / community packs   | Community   | XL     | ⬜ Not Started |
| 4 | Multi-project portfolio dashboard     | Management  | L      | ⬜ Not Started |
| 5 | Plugin system                         | Extensibility | XL   | ⬜ Not Started |
| 6 | Export & reporting suite              | Reporting   | L      | 🔄 Partial — PPT export via PptxGenJS and video via Remotion exist; PDF/CSV/JSON/embed not yet built |
| 7 | OpenTelemetry tracing                 | Observability | M    | ⬜ Not Started |
| 8 | Agent-to-agent P2P communication      | Intelligence | M     | ⬜ Not Started |

**Phase 5 progress: 0 / 8 done (1 partial)**

---

### Overall Progress Summary

| Phase | Title                        | Done | Partial | Not Started | Total |
|-------|------------------------------|------|---------|-------------|-------|
| 1     | Foundation                   | 2    | 0       | 7           | 9     |
| 2     | Project Management Core      | 0    | 0       | 9           | 9     |
| 3     | Intelligence Layer           | 0    | 1       | 7           | 8     |
| 4     | Integration & Scale          | 0    | 1       | 9           | 10    |
| 5     | Advanced Power Features      | 0    | 1       | 7           | 8     |
| **Total** |                         | **2** | **3** | **39**      | **44** |

---

## 14. Appendix: Quick Wins & Estimates

### A.1 Enable WAL Mode (5 min)
In `server/modules/bootstrap/schema/base-schema.ts`, immediately after `db` is initialized:
```typescript
db.pragma('journal_mode = WAL');
db.pragma('synchronous = NORMAL');
db.pragma('temp_store = MEMORY');
db.pragma('mmap_size = 268435456');
```

### A.2 Add Missing Indexes (15 min)
Append to the schema setup in `base-schema.ts`:
```typescript
const INDEXES = [
  `CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status)`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_dept ON tasks(department_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id, status)`,
  `CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_agent_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_meeting_entries ON meeting_minute_entries(meeting_id, seq)`,
];
INDEXES.forEach(sql => db.exec(sql));
```

### A.3 Max Revision Rounds Guard (30 min)
In `review-finalize-tools.ts`, before starting a new revision round:
```typescript
const revisionCount = db.prepare(
  `SELECT COUNT(*) as cnt FROM review_revision_history WHERE task_id = ?`
).get(taskId)?.cnt ?? 0;

const maxRounds = parseInt(readSettingString('max_revision_rounds') ?? '3');
if (revisionCount >= maxRounds) {
  await notifyCEOMaxRevisionsReached(taskId);
  return; // halt revision loop
}
```

### A.4 Subtask Auto-Advance Parent (1 hour)
In the subtask PATCH handler, after updating status to `done`:
```typescript
const siblings = db.prepare(
  `SELECT status FROM subtasks WHERE parent_task_id = ? AND id != ?`
).all(parentTaskId, subtaskId);

if (siblings.length > 0 && siblings.every(s => s.status === 'done')) {
  db.prepare(
    `UPDATE tasks SET status = 'review', updated_at = ? WHERE id = ?`
  ).run(nowMs(), parentTaskId);
  broadcastTaskUpdate(parentTaskId);
}
```

### A.5 Token Reduction Estimate

| Optimization                | Avg Tokens Saved    | Applies To             |
|-----------------------------|---------------------|------------------------|
| Skills block compression    | 300–500 per task    | Every task             |
| Smart file tree pruning     | 500–2,000 per task  | Code tasks             |
| Context deduplication       | 200–800 per task    | Long-running tasks     |
| Meeting highlights trimming | 200–600 per task    | Post-review tasks      |
| Prompt caching (API-level)  | 40–60% cost savings | All API-mode tasks     |
| Budget-aware trimming       | variable            | All tasks              |
| **Estimated total savings** | **50–70% cost reduction across tasks** | |

---

*Document generated from analysis of Claw-Empire v2.0.3 codebase — 2026-03-12*
*Phase 1 complete — all 9 items shipped. Next review: after Phase 2 completion*
