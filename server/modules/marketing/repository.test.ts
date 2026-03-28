import { describe, it, expect, beforeEach } from 'vitest';
import { createMarketingRepository } from './repository.ts';
import { initializeDatabaseRuntime } from '../../db/runtime.ts';
import { applyMarketingSchema } from '../bootstrap/schema/marketing-schema.ts';

describe('MarketingRepository', () => {
  let repo: ReturnType<typeof createMarketingRepository>;
  const { db } = initializeDatabaseRuntime();
  
  beforeEach(() => {
    applyMarketingSchema(db);
    repo = createMarketingRepository(db);
    db.exec('DELETE FROM marketing_leads_crm');
    db.exec('DELETE FROM marketing_calendar');
  });

  it('saves and retrieves a lead', async () => {
    const lead = {
      timestamp: new Date().toISOString(),
      platform: 'x',
      handle: '@testuser',
      content: 'Love this!',
      score: 85,
      status: 'new'
    };
    const saved = repo.saveLead(lead);
    expect(saved.id).toBeDefined();
    
    const leads = repo.getLeads();
    expect(leads.length).toBe(1);
    expect(leads[0].handle).toBe('@testuser');
  });

  it('saves and retrieves a calendar entry', async () => {
    const entry = {
      date: '2026-03-28',
      platform: 'x',
      brief: 'Post about Claw-Empire',
      status: 'pending'
    };
    const saved = repo.saveCalendarEntry(entry);
    expect(saved.id).toBeDefined();
    
    const entries = repo.getCalendarEntries();
    expect(entries.length).toBe(1);
    expect(entries[0].brief).toBe('Post about Claw-Empire');
  });
});
