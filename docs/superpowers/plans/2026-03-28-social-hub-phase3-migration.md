# Social & Data Hub Phase 3: Migration & Sync Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable bidirectional data synchronization between Google Sheets and the local marketing database.

**Architecture:**
- **Migration Service:** Map Google Sheet rows to local SQLite tables based on the `MARKETING-SHEETS-SPEC.md`.
- **Sync Engine:** A periodic job that pulls data from active Google Sheet tabs.

---

### Task 1: Implement Migration Service

**Files:**
- Create: `server/modules/marketing/migration-service.ts`
- Test: `server/modules/marketing/migration-service.test.ts`

- [ ] **Step 1: Write tests for the migration service**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { MigrationService } from './migration-service';
import { MarketingRepository } from './repository';

describe('MigrationService', () => {
  it('maps Content Calendar row correctly', async () => {
    const mockRepo = { saveCalendarEntry: vi.fn().mockResolvedValue({}) };
    const service = new MigrationService(mockRepo as any);
    const row = ['2026-03-28', 'x', 'Write about Claw-Empire', 'AI', 'Developers', 'CEO', 'Pending', '', ''];
    await service.importCalendarRow(row);
    expect(mockRepo.saveCalendarEntry).toHaveBeenCalledWith(expect.objectContaining({
      platform: 'x',
      brief: 'Write about Claw-Empire'
    }));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement MigrationService class**

```typescript
import { MarketingRepository } from './repository';
import { calendarSchema, leadCrmSchema } from './schema';

export class MigrationService {
  constructor(private repo: MarketingRepository) {}

  async importCalendarRow(row: string[]) {
    const entry = {
      date: row[0],
      platform: row[1].toLowerCase(),
      brief: row[2],
      keywords: row[3],
      audience: row[4],
      agent_id: row[5],
      status: row[6].toLowerCase() as any,
      post_url: row[7],
      notes: row[8]
    };
    return this.repo.saveCalendarEntry(calendarSchema.parse(entry));
  }
  
  // (Repeat for Leads, Analytics, Bulk Staging)
}
```

- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit Phase 3**
