import type { SheetsReader } from '../../connectors/google-sheets/sheets-reader.js';
import { createMarketingRepository } from './repository.js';

export function createMigrationService(repo: ReturnType<typeof createMarketingRepository>) {
  return {
    async syncSheetsToLocal(reader: SheetsReader) {
      const results = {
        calendar: 0,
        leads: 0,
        analytics: 0,
        inbound: 0,
      };

      try {
        // 1. Sync Calendar
        const calendarRows = await reader.getRange('Content Calendar');
        for (const row of calendarRows.rows) {
          if (row[0] && row[1] && row[2]) { // Date, Platform, Brief
            await repo.saveCalendarEntry({
              date: row[0],
              platform: row[1].toLowerCase(),
              brief: row[2],
              keywords: row[3] || '',
              audience: row[4] || '',
              agent_id: row[5] || '',
              status: (row[6] || 'Pending').toLowerCase() as any,
              post_url: row[7] || '',
              notes: row[8] || '',
            });
            results.calendar++;
          }
        }

        // 2. Sync Leads
        const leadRows = await reader.getRange('Leads & Outreach');
        for (const row of leadRows.rows) {
          if (row[2]) { // Handle is mandatory
            await repo.saveLead({
              timestamp: row[0] || new Date().toISOString(),
              platform: (row[1] || 'unknown').toLowerCase() as any,
              handle: row[2],
              content: row[3] || '',
              score: parseInt(row[4] || '0', 10),
              status: (row[5] || 'New').toLowerCase() as any,
            });
            results.leads++;
          }
        }

        // 3. Sync Analytics
        const analyticsRows = await reader.getRange('Analytics Hub');
        for (const row of analyticsRows.rows) {
          if (row[1]) { // Platform
            await repo.logAnalytics({
              timestamp: row[0] || new Date().toISOString(),
              platform: row[1].toLowerCase() as any,
              likes: parseInt(row[2] || '0', 10),
              shares: parseInt(row[3] || '0', 10),
              comments: parseInt(row[4] || '0', 10),
              impressions: parseInt(row[5] || '0', 10),
            });
            results.analytics++;
          }
        }

        // 4. Sync Inbound Events
        const inboundRows = await reader.getRange('Inbound Events');
        for (const row of inboundRows.rows) {
          if (row[3]) { // Author
            await repo.logInboundEvent({
              timestamp: row[0] || new Date().toISOString(),
              platform: (row[1] || 'unknown').toLowerCase() as any,
              type: (row[2] || 'mention').toLowerCase() as any,
              author: row[3],
              content: row[4] || '',
              task_id: row[5] || '',
            });
            results.inbound++;
          }
        }

        return results;
      } catch (err) {
        console.error('[MarketingMigration] Sync failed:', err);
        throw err;
      }
    }
  };
}
