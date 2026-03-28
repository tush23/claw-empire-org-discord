# Social & Data Hub Phase 1: Foundation & Schema Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Define the Zod schemas and SQLite table structures for the 7 marketing modules.

**Architecture:**
- **Zod Validation:** Centralized schemas in `server/modules/marketing/schema.ts` to ensure data integrity.
- **SQLite Migrations:** Persistent storage in the main `claw-empire.sqlite` database using dedicated tables.

**Tech Stack:**
- **Backend:** Node.js, TypeScript, Zod, node:sqlite (DatabaseSync).

---

### Task 1: Define Marketing Schemas

**Files:**
- Create: `server/modules/marketing/schema.ts`
- Test: `server/modules/marketing/schema.test.ts`

- [ ] **Step 1: Write failing tests for marketing schemas**

```typescript
import { describe, it, expect } from 'vitest';
import { 
  calendarSchema, 
  bulkStagingSchema, 
  analyticsSchema, 
  postArchiveSchema, 
  inboundEventSchema, 
  leadCrmSchema, 
  marketingConfigSchema 
} from './schema';

describe('Marketing Schemas', () => {
  it('validates calendar entry', () => {
    const valid = {
      date: '2026-03-28',
      platform: 'x',
      brief: 'Post about Claw-Empire',
      status: 'pending'
    };
    expect(calendarSchema.parse(valid)).toMatchObject(valid);
  });
  
  it('fails on invalid platform', () => {
    const invalid = { platform: 'invalid' };
    expect(() => calendarSchema.parse(invalid)).toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest server/modules/marketing/schema.test.ts`
Expected: FAIL (module not found)

- [ ] **Step 3: Implement Zod schemas**

```typescript
import { z } from 'zod';

export const calendarSchema = z.object({
  id: z.string().uuid().optional(),
  date: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin']),
  brief: z.string(),
  keywords: z.string().optional(),
  audience: z.string().optional(),
  agent_id: z.string().optional(),
  status: z.enum(['pending', 'in_progress', 'completed', 'failed']).default('pending'),
  post_url: z.string().url().optional().or(z.literal('')),
  notes: z.string().optional(),
  created_at: z.string().optional(),
  updated_at: z.string().optional(),
});

export const bulkStagingSchema = z.object({
  id: z.string().uuid().optional(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin']),
  content: z.string(),
  scheduled_at: z.string().optional(),
  media_url: z.string().url().optional().or(z.literal('')),
  status: z.enum(['pending', 'imported', 'failed']).default('pending'),
});

export const analyticsSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin']),
  likes: z.number().int().nonnegative(),
  shares: z.number().int().nonnegative(),
  comments: z.number().int().nonnegative(),
  impressions: z.number().int().nonnegative().optional(),
  post_id: z.string().optional(),
});

export const postArchiveSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  agent_id: z.string(),
  task_id: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin']),
  content: z.string(),
  url: z.string().url(),
  status: z.string().default('published'),
});

export const inboundEventSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin']),
  type: z.enum(['dm', 'mention', 'keyword_match']),
  author: z.string(),
  content: z.string(),
  task_id: z.string().optional(),
});

export const leadCrmSchema = z.object({
  id: z.string().uuid().optional(),
  timestamp: z.string(),
  platform: z.enum(['x', 'reddit', 'instagram', 'linkedin']),
  handle: z.string(),
  content: z.string(),
  score: z.number().int().min(0).max(100).default(0),
  status: z.enum(['new', 'contacted', 'converted', 'ignored']).default('new'),
});

export const marketingConfigSchema = z.object({
  key: z.string(),
  value: z.string(),
});
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest server/modules/marketing/schema.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/modules/marketing/schema.ts server/modules/marketing/schema.test.ts
git commit -m "feat(marketing): Add Zod schemas for marketing modules"
```

---

### Task 2: Implement SQLite Migrations

**Files:**
- Create: `server/modules/bootstrap/schema/marketing-schema.ts`
- Modify: `server/server-main.ts`

- [ ] **Step 1: Create marketing schema migration**

Create `server/modules/bootstrap/schema/marketing-schema.ts`:

```typescript
import type { DatabaseSync } from "node:sqlite";

type DbLike = Pick<DatabaseSync, "exec">;

export function applyMarketingSchema(db: DbLike): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS marketing_calendar (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      platform TEXT NOT NULL,
      brief TEXT NOT NULL,
      keywords TEXT,
      audience TEXT,
      agent_id TEXT,
      status TEXT DEFAULT 'pending',
      post_url TEXT,
      notes TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000),
      updated_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_bulk_staging (
      id TEXT PRIMARY KEY,
      platform TEXT NOT NULL,
      content TEXT NOT NULL,
      scheduled_at TEXT,
      media_url TEXT,
      status TEXT DEFAULT 'pending',
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_analytics (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      platform TEXT NOT NULL,
      likes INTEGER DEFAULT 0,
      shares INTEGER DEFAULT 0,
      comments INTEGER DEFAULT 0,
      impressions INTEGER DEFAULT 0,
      post_id TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_posts_archive (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      task_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      content TEXT NOT NULL,
      url TEXT NOT NULL,
      status TEXT DEFAULT 'published',
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_inbound_events (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      platform TEXT NOT NULL,
      type TEXT NOT NULL,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      task_id TEXT,
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_leads_crm (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      platform TEXT NOT NULL,
      handle TEXT NOT NULL,
      content TEXT NOT NULL,
      score INTEGER DEFAULT 0,
      status TEXT DEFAULT 'new',
      created_at INTEGER DEFAULT (unixepoch()*1000)
    );

    CREATE TABLE IF NOT EXISTS marketing_config (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER DEFAULT (unixepoch()*1000)
    );
  `);
}
```

- [ ] **Step 2: Register migration in server-main.ts**

```typescript
import { applyMarketingSchema } from "./modules/bootstrap/schema/marketing-schema.ts";
// ...
applyBaseSchema(db);
applyMarketingSchema(db); // Add this
const oauthRuntime = initializeOAuthRuntime({ db, nowMs, runInTransaction });
```

- [ ] **Step 3: Verification - Database Initialization**

Run: `pnpm test:api` or check logs during startup to ensure tables are created.

