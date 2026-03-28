import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { 
  calendarSchema, 
  bulkStagingSchema, 
  analyticsSchema, 
  postArchiveSchema, 
  inboundEventSchema, 
  leadCrmSchema, 
  marketingConfigSchema 
} from './schema.ts';

export function createMarketingRepository(db: DatabaseSync) {
  return {
    // Content Calendar
    saveCalendarEntry(data: any) {
      const entry = calendarSchema.parse(data);
      const id = entry.id || randomUUID();
      const now = Date.now();
      
      db.prepare(`
        INSERT INTO marketing_calendar (
          id, date, platform, brief, keywords, audience, agent_id, status, post_url, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          date = excluded.date,
          platform = excluded.platform,
          brief = excluded.brief,
          keywords = excluded.keywords,
          audience = excluded.audience,
          agent_id = excluded.agent_id,
          status = excluded.status,
          post_url = excluded.post_url,
          notes = excluded.notes,
          updated_at = excluded.updated_at
      `).run(
        id, entry.date, entry.platform, entry.brief, 
        entry.keywords || null, entry.audience || null, entry.agent_id || null,
        entry.status, entry.post_url || null, entry.notes || null,
        entry.created_at || now, now
      );
      return { ...entry, id };
    },

    getCalendarEntries(filters: { platform?: string, status?: string } = {}) {
      let sql = 'SELECT * FROM marketing_calendar WHERE 1=1';
      const params: any[] = [];
      if (filters.platform) { sql += ' AND platform = ?'; params.push(filters.platform); }
      if (filters.status) { sql += ' AND status = ?'; params.push(filters.status); }
      sql += ' ORDER BY date ASC';
      const rows = db.prepare(sql).all(...params) as any[];
      return rows.map(row => calendarSchema.parse(row));
    },

    // Leads & CRM
    saveLead(data: any) {
      const lead = leadCrmSchema.parse(data);
      const id = lead.id || randomUUID();
      const now = Date.now();

      db.prepare(`
        INSERT INTO marketing_leads_crm (
          id, timestamp, platform, handle, content, score, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          score = excluded.score,
          status = excluded.status
      `).run(
        id, lead.timestamp, lead.platform, lead.handle, lead.content, 
        lead.score, lead.status, lead.created_at || now
      );
      return { ...lead, id };
    },

    getLeads(filters: { platform?: string, status?: string } = {}) {
      let sql = 'SELECT * FROM marketing_leads_crm WHERE 1=1';
      const params: any[] = [];
      if (filters.platform) { sql += ' AND platform = ?'; params.push(filters.platform); }
      if (filters.status) { sql += ' AND status = ?'; params.push(filters.status); }
      sql += ' ORDER BY created_at DESC';
      const rows = db.prepare(sql).all(...params) as any[];
      return rows.map(row => leadCrmSchema.parse(row));
    },

    // Analytics
    logAnalytics(data: any) {
      const stats = analyticsSchema.parse(data);
      const id = stats.id || randomUUID();
      const now = Date.now();

      db.prepare(`
        INSERT INTO marketing_analytics (
          id, timestamp, platform, likes, shares, comments, impressions, post_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, stats.timestamp, stats.platform, stats.likes, 
        stats.shares, stats.comments, stats.impressions || 0,
        stats.post_id || null, stats.created_at || now
      );
      return { ...stats, id };
    },

    getAnalytics(platform?: string) {
      let sql = 'SELECT * FROM marketing_analytics';
      const params: any[] = [];
      if (platform) { sql += ' WHERE platform = ?'; params.push(platform); }
      sql += ' ORDER BY timestamp DESC LIMIT 100';
      const rows = db.prepare(sql).all(...params) as any[];
      return rows.map(row => analyticsSchema.parse(row));
    },

    // Inbound Events
    logInboundEvent(data: any) {
      const event = inboundEventSchema.parse(data);
      const id = event.id || randomUUID();
      const now = Date.now();

      db.prepare(`
        INSERT INTO marketing_inbound_events (
          id, timestamp, platform, type, author, content, task_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, event.timestamp, event.platform, event.type, 
        event.author, event.content, event.task_id || null, 
        event.created_at || now
      );
      return { ...event, id };
    },

    getInboundEvents(filters: { platform?: string, type?: string } = {}) {
      let sql = 'SELECT * FROM marketing_inbound_events WHERE 1=1';
      const params: any[] = [];
      if (filters.platform) { sql += ' AND platform = ?'; params.push(filters.platform); }
      if (filters.type) { sql += ' AND type = ?'; params.push(filters.type); }
      sql += ' ORDER BY timestamp DESC LIMIT 50';
      const rows = db.prepare(sql).all(...params) as any[];
      return rows.map(row => inboundEventSchema.parse(row));
    }
  };
}
