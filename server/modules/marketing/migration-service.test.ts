import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createMigrationService } from './migration-service.ts';

describe('MigrationService', () => {
  let service: ReturnType<typeof createMigrationService>;
  let mockRepo: any;

  beforeEach(() => {
    mockRepo = {
      saveCalendarEntry: vi.fn().mockResolvedValue({}),
      saveLead: vi.fn().mockResolvedValue({}),
      logAnalytics: vi.fn().mockResolvedValue({}),
      logInboundEvent: vi.fn().mockResolvedValue({}),
    };
    service = createMigrationService(mockRepo);
  });

  it('syncs calendar rows from mock reader', async () => {
    const mockReader = {
      getRange: vi.fn().mockResolvedValue({
        rows: [['2026-03-28', 'X', 'Test Brief', 'key', 'aud', 'agent', 'Pending', '', '']],
        headers: [],
        totalRows: 1
      })
    };

    const results = await service.syncSheetsToLocal(mockReader as any);
    expect(results.calendar).toBe(1);
    expect(mockRepo.saveCalendarEntry).toHaveBeenCalledWith(expect.objectContaining({
      platform: 'x',
      brief: 'Test Brief'
    }));
  });
});
