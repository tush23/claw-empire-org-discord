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
