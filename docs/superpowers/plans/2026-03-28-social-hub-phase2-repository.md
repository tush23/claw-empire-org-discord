# Social & Data Hub Phase 2: Repository & Local Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the `MarketingRepository` to handle SQLite CRUD operations for all marketing modules.

**Architecture:**
- **Repository Pattern:** Centralized data access layer in `server/modules/marketing/repository.ts`.
- **Zod Integration:** Use schemas from Phase 1 to validate data before insertion and after retrieval.

---

### Task 1: Implement MarketingRepository

**Files:**
- Create: `server/modules/marketing/repository.ts`
- Test: `server/modules/marketing/repository.test.ts`

- [ ] **Step 1: Write failing integration tests for the repository**

```typescript
import { describe, it, expect, beforeEach } from 'vitest';
import { MarketingRepository } from './repository';
import { initializeDatabaseRuntime } from '../../db/runtime';

describe('MarketingRepository', () => {
  let repo: MarketingRepository;
  
  beforeEach(() => {
    const { db } = initializeDatabaseRuntime();
    repo = new MarketingRepository(db);
    // Clear tables before tests
    db.exec('DELETE FROM marketing_leads_crm');
  });

  it('saves and retrieves a lead', async () => {
    const lead = {
      timestamp: new Date().toISOString(),
      platform: 'x' as const,
      handle: '@testuser',
      content: 'Love this!',
      score: 85,
      status: 'new' as const
    };
    const saved = await repo.saveLead(lead);
    expect(saved.id).toBeDefined();
    const retrieved = await repo.getLead(saved.id!);
    expect(retrieved.handle).toBe('@testuser');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement MarketingRepository class**

```typescript
import { DatabaseSync } from 'node:sqlite';
import { v4 as uuidv4 } from 'uuid';
import { leadCrmSchema, calendarSchema, analyticsSchema, postArchiveSchema, inboundEventSchema, bulkStagingSchema } from './schema';

export class MarketingRepository {
  constructor(private db: DatabaseSync) {}

  async saveLead(data: any) {
    const lead = leadCrmSchema.parse(data);
    const id = lead.id || uuidv4();
    const stmt = this.db.prepare(`
      INSERT INTO marketing_leads_crm (id, timestamp, platform, handle, content, score, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        score = excluded.score,
        status = excluded.status
    `);
    stmt.run(id, lead.timestamp, lead.platform, lead.handle, lead.content, lead.score, lead.status);
    return { ...lead, id };
  }

  async getLead(id: string) {
    const stmt = this.db.prepare('SELECT * FROM marketing_leads_crm WHERE id = ?');
    const row = stmt.get(id) as any;
    return row ? leadCrmSchema.parse(row) : null;
  }
  
  // ... (Repeat similar patterns for Calendar, Analytics, Archive, etc.)
}
```

- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit Phase 2**
