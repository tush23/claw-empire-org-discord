The Complete Flow: From Launch to Agent Context

  ---
  1. App Launch — Wizard Appears

  When you open the app, AppMainLayout.tsx fires a useEffect that immediately calls GET /api/org/status.

  - If settings.org_root is not set in the DB → connected: false → showOnboarding = true → the OnboardingWizard modal
  renders on top of everything (z-index 70, blocks the UI)
  - If already connected → wizard stays hidden, you go straight to the office

  ---
  2. The OnboardingWizard — 3 Steps

  Step 1 — Connect

  You paste an absolute path like /Users/you/acme-org and click Scan.

  This calls POST /api/org/scan { path } → server runs scanOrgRoot():

  scanOrgRoot() walks your folder looking for:
    ├── .aion/org.json          → org name, tagline, global_prompt
    ├── .agents/skills/
    │   └── engineering/
    │       └── architect/SKILL.md   → 1 agent discovered
    ├── knowledge/
    │   └── brand-voice.md           → 1 knowledge file discovered
    └── projects/
        └── my-app/                  → 1 project discovered

  Returns a ScanResult: isValid, list of departments, agents, knowledge files, projects, warnings.

  Step 2 — Review

  You see a report: "3 departments, 7 agents, 2 knowledge files, 1 project". If .agents/skills/ is missing entirely,
  isValid = false and you get a Scaffold button — this creates the standard template structure without touching existing
   files.

  Step 3 — Connect to AION

  Click Connect to AION → POST /api/org/initialize { path } → runs initializeOrgRoot():

  initializeOrgRoot() does 4 things:
    1. Writes settings table:
         org_root     = "/Users/you/acme-org"
         org_name     = "Acme Corp"
         org_global_prompt = "You are part of Acme Corp..."
         org_synced_at = ISO timestamp

    2. Upserts departments into `departments` table
         (engineering, operations, etc.)

    3. Upserts agents + skills into `agents` + `agent_skills` tables
         agent id:         "skill-seed-engineering-architect"
         skill_repo:       "local/.agents/skills/engineering/architect"
         role:             "team_leader" (inferred from folder name)

    4. Creates projects rows in `projects` table
         name:         "My App"
         project_path: "/Users/you/acme-org/projects/my-app"

  WebSocket event org_initialized fires → all connected clients update.

  Wizard closes. You're in.

  ---
  3. What Happens When an Agent Runs a Task

  Every time an agent is spawned to work on a task, getEnrichedContext() in prompt-enrichment-tools.ts builds its system
   prompt. Here's the exact order of context blocks:

  Block 0 — [Org Knowledge]           ← NEW (what we just built)
  Block 1 — [Assigned Skill Directives]
  Block 2 — [Learned Best Practices]
  Block 3 — [Core Memories]
  Block 4 — [Tier 2: Project Ledger]
  Block 5 — [Recent Conversation]

  Block 0 — Org Knowledge (the new one) is built like this:

  // 1. Read org_global_prompt from settings
  //    → "You are part of Acme Corp. Always follow our brand voice."

  // 2. Read every *.md file from /Users/you/acme-org/knowledge/
  //    → knowledge/brand-voice.md
  //    → knowledge/engineering-standards.md

  // Concatenate them:
  [Org Knowledge]
  You are part of Acme Corp...

  ---

  # Brand Voice Guidelines
  - Professional but approachable
  ...

  ---

  # Engineering Standards
  - All code must have unit tests
  ...

  Every agent on every task gets this block — it's the org-wide "ground truth" that all agents share.

  Block 1 — Assigned Skill Directives reads the specific SKILL.md file for that agent:

  skill_repo = "local/.agents/skills/engineering/architect"
  → reads: /Users/you/acme-org/.agents/skills/engineering/architect/SKILL.md

  [Assigned Skill Directives]
  # Architect Agent
  ## Core Responsibilities
  - System design and architecture planning
  ...

  This is the agent's role-specific instructions — what this particular agent does and how.

  ---
  4. How Context Stays Fresh

  On every task completion, run-complete-handler.ts checks if org_root is set and calls initializeOrgRoot() again as a
  background job. This means:

  - You edit a SKILL.md file → next task completion re-reads it → next agent spawn picks it up automatically
  - You add a new knowledge/security-policy.md → same thing
  - No server restart needed

  The OrgGuidePanel (sidebar view) shows live sync status — department count, agent count, last synced timestamp — and
  has a Re-Sync button you can hit manually at any time to force POST /api/org/resync.

  ---
  Summary: The Data Flow

  Your Folder                    SQLite DB                    Agent Prompt
  ──────────────                 ─────────────────            ────────────────────
  .aion/org.json     ──scan──►  settings.org_root            [Org Knowledge]
                                settings.org_name        ◄── org_global_prompt
  knowledge/*.md     ──scan──►  (read live at runtime)        + knowledge/*.md
                                                               (all knowledge files)
  .agents/skills/    ──seed──►  agents table               ◄── [Assigned Skill]
    dept/role/          →       agent_skills table             SKILL.md content
    SKILL.md            →       skill_repo = "local/..."

  projects/          ──seed──►  projects table
    my-app/                     project_path = "/..."

  The key distinction: skill files and knowledge files are read from disk at runtime (not stored in DB). The DB only
  stores pointers (skill_repo, org_root). So editing a file is immediately reflected on the next task — no re-seed
  needed unless you add entirely new agents or departments.

✻ Brewed for 36s

❯ lets plan optimization and memory improvemt for performance and dont overlad agent with too muc information chekc     
this find issues first create deteailed report thna we  plan                                                            

⏺ Explore(Deep audit of prompt enrichment and agent context system)
  ⎿  Done (36 tool uses · 71.2k tokens · 2m 13s)
  (ctrl+o to expand)

⏺ Good, deep audit done. Here is the full report:

  ---
  Performance & Context Overload Audit Report

  The Core Problem

  Every time an agent runs a task, getEnrichedContext() builds the system prompt fresh — no caching, no size budgets, no
   deduplication. The 6 blocks stack additively. Here's the actual worst-case math:

  ┌───────────────────────┬──────────────────────────────────────────────┬────────────────────────────────────────┐
  │         Block         │               What it injects                │           Worst-case tokens            │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ 0 — Org Knowledge     │ All knowledge/*.md concatenated              │ 200K (unbounded, disk read every time) │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ 1 — Skill Directives  │ All agent skill files from disk              │ 400K (32KB SKILL.md found, no limit)   │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ 2 — Learning Patterns │ 5 patterns, free-form text, no size limit    │ 10K                                    │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ 3 — Core Memories     │ Fetches 100 rows, ranks in JS, injects 15    │ 48K                                    │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ 4 — Project Ledger    │ Summary (unbounded) + ALL entities, no LIMIT │ 400K (grows forever)                   │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ 5 — Conversation      │ 20 messages × 1000 chars                     │ 80K                                    │
  ├───────────────────────┼──────────────────────────────────────────────┼────────────────────────────────────────┤
  │ TOTAL                 │                                              │ ~1.1M tokens                           │
  └───────────────────────┴──────────────────────────────────────────────┴────────────────────────────────────────┘

  Claude's context window is 200K. The system can inject 5× that amount.

  ---
  Issue Breakdown by Severity

  ---
  CRITICAL — Org Knowledge: No Cache, No Size Limit

  prompt-enrichment-tools.ts lines 63–93

  Every single agent invocation calls fs.readdirSync() + fs.readFileSync() on every .md file in knowledge/. No cache, no
   size cap, no per-file limit. 10 files averaging 5KB = 50KB injected every time. Files grow → tokens explode.

  ---
  CRITICAL — Skill Files: Disk I/O Every Invocation

  prompt-enrichment-tools.ts lines 123–145

  fs.readFileSync() on every skill file, every invocation. The audit found a real 31KB SKILL.md in the repo. An agent
  with 3 skills = 90KB injected, no truncation, joined raw with --- separators.

  ---
  CRITICAL — Project Ledger: Unbounded Entity Fetch

  persistence.ts lines 58–67

  getEntityLedger() does SELECT * FROM entity_ledger WHERE project_id = ? with no LIMIT. A mature project with 200
  entities injects 200 × description strings. Combined with an unbounded project summary, this block alone can exhaust
  the context window.

  ---
  HIGH — Memory Service: Fetches 100, Ranks in JavaScript

  memory.ts lines 36–65

  db.prepare("SELECT * FROM agent_memories WHERE agent_id = ? LIMIT 100").all()
  → 100 rows loaded into Node heap
  → .toLowerCase() copy per row
  → keyword substring loop (45+ regex ops per invocation)
  → .sort() → .slice(0, 15)

  SQL does the disk work to load 100 rows, JavaScript does the ranking. Should be LIMIT 15 at the SQL layer with a
  relevance score sort.

  ---
  HIGH — Conversation Context: 20 Messages Hardcoded

  conversation-context-tools.ts lines 19–64, caller execution-start-task.ts line 241

  Default convLimit = 20. Each message truncated at 1,000 chars. That's 20,000 chars = 80K tokens just for recent chat —
   before any actual task content. The query also matches receiver_type = 'all' (broadcasts), which can pull in hundreds
   of org-wide messages.

  ---
  MEDIUM — safeTruncate Overflows Its Own Limit

  prompt-enrichment-tools.ts lines 16–42

  After truncating to maxLen, the function appends \n\``or...[JSON truncated]— adding characters **after** the cut.
  IfmaxLen = 800and 15 memories are injected, actual output is15 × 820 = 12,300 chars`, not 12,000. Small per-item,
  compounds across 15 memories.

  ---
  MEDIUM — Learning Patterns: No TTL, Grows Forever

  base-schema.ts — agent_learning_patterns table

  No cleanup job, no max-rows policy. After 6 months of use an agent can have 1,000+ patterns. The query takes LIMIT 5
  from the top, but the description field has no size limit so 5 patterns could still be 50KB.

  ---
  MEDIUM — No Deduplication Across Blocks

  prompt-enrichment-tools.ts line 178

  All 6 blocks joined with \n\n — no check for duplicate content. Org knowledge says "use TypeScript strict mode." Skill
   file says the same. Memory says the same. All 3 are injected. Estimated 10–30% of total context is repeated
  information.

  ---
  Token Budget Reality Check

  Claude context window:    200,000 tokens
  Task prompt itself:       ~2,000 tokens
  Code/files to work on:    ~20,000–50,000 tokens
  ──────────────────────────────────────────
  Budget left for enrichment: ~150,000 tokens

  Current realistic injection: 530,000 tokens
  Current worst-case injection: 1,166,000 tokens

  The system silently truncates to fit — meaning the agent loses context with no error, no warning, no log. Which blocks
   get cut is unpredictable. An agent might lose its skill file, its relevant memories, or the project ledger entirely.

  ---
  Summary Table

  ┌──────────────────────────────────┬───────────────────────────────┬────────────────┬──────────┬───────────────────┐
  │              Issue               │             File              │     Lines      │ Severity │   Token Impact    │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ Org knowledge: no cache/limit    │ prompt-enrichment-tools.ts    │ 63–93          │ CRITICAL │ 0–200K unbounded  │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ Skill files: disk I/O every call │ prompt-enrichment-tools.ts    │ 123–145        │ CRITICAL │ 0–400K unbounded  │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ Project ledger: no entity limit  │ persistence.ts                │ 58–67          │ CRITICAL │ 0–400K unbounded  │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ Memory: 100-row fetch in JS      │ memory.ts                     │ 36–65          │ HIGH     │ extra DB overhead │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ Conversation: 20 msgs hardcoded  │ conversation-context-tools.ts │ 19–64          │ HIGH     │ ~80K fixed        │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ safeTruncate overflows maxLen    │ prompt-enrichment-tools.ts    │ 16–42          │ MEDIUM   │ ~300 chars/memory │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ Patterns: no TTL/size limit      │ base-schema.ts                │ patterns table │ MEDIUM   │ grows unbounded   │
  ├──────────────────────────────────┼───────────────────────────────┼────────────────┼──────────┼───────────────────┤
  │ No dedup across blocks           │ prompt-enrichment-tools.ts    │ 178            │ MEDIUM   │ 10–30% wasted     │
  └──────────────────────────────────┴───────────────────────────────┴────────────────┴──────────┴───────────────────┘

  ---
  Next Step

  Ready to write the implementation plan. The plan will introduce:
  - A token budget system (total cap, per-block budgets, priority ordering)
  - In-memory LRU caching for skill files and org knowledge
  - Smart truncation that respects the cap and preserves highest-priority content first
  - SQL-side limiting instead of JS-side ranking for memories
  - Configurable conversation window (5 msgs default, not 20)
  - Entity ledger pagination with relevance filtering
  - Deduplication via content fingerprinting

