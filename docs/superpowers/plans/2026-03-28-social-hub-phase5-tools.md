# Social & Data Hub Phase 5: Agent Tool Redirection Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redirect existing Google Sheets agent tools to the new local marketing repository.

**Architecture:**
- **Storage Toggle:** Use the `STORAGE_MODE` setting to determine where tools read/write.
- **Unified Interface:** Maintain the same tool interface for agents while swapping the implementation.

---

### Task 1: Redirect `read_google_sheet` and `update_google_sheet`

**Files:**
- Modify: `server/connectors/agent-tools.ts`
- Test: `server/connectors/agent-tools.test.ts`

- [ ] **Step 1: Write tests for redirected tools**

```typescript
import { describe, it, expect, vi } from 'vitest';
import { read_google_sheet } from './agent-tools';
import { MarketingRepository } from '../modules/marketing/repository';

describe('agent-tools: read_google_sheet redirection', () => {
  it('reads from local marketing repository if STORAGE_MODE=local', async () => {
    // Mock settings and repository
    process.env.STORAGE_MODE = 'local';
    const mockRepo = { getCalendarEntries: vi.fn().mockResolvedValue([{ brief: 'test' }]) };
    // Call tool
    const result = await read_google_sheet({ tabName: 'Content Calendar' });
    expect(mockRepo.getCalendarEntries).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**
- [ ] **Step 3: Implement redirection logic**

```typescript
// server/connectors/agent-tools.ts
export async function read_google_sheet(args: { tabName: string, range?: string }) {
  const mode = await getSetting('STORAGE_MODE', 'sheets');
  
  if (mode === 'local' || mode === 'hybrid') {
    const repo = new MarketingRepository(db);
    if (args.tabName === 'Content Calendar') {
      return repo.getCalendarEntries();
    }
    // ... map other tabs
  }
  
  if (mode === 'sheets' || mode === 'hybrid') {
    return sheetsConnector.read(args);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**
- [ ] **Step 5: Commit Phase 5**
