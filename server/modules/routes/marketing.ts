import { Router } from 'express';
import type { RuntimeContext } from '../../types/runtime-context.js';
import { createMarketingRepository } from '../marketing/repository.js';
import { createMigrationService } from '../marketing/migration-service.js';
import { connectorRegistry } from '../../connectors/registry.js';
import type { SheetsConnector } from '../../connectors/google-sheets/sheets-connector.js';

export function registerMarketingRoutes(ctx: RuntimeContext) {
  const router = Router();
  const repo = createMarketingRepository(ctx.db);
  const migration = createMigrationService(repo);

  router.get('/calendar', async (req, res) => {
    try {
      const rows = repo.getCalendarEntries();
      res.json({ rows });
    } catch (err) {
      res.status(500).json({ error: 'failed_to_fetch_calendar' });
    }
  });

  router.get('/leads', async (req, res) => {
    try {
      const rows = repo.getLeads();
      res.json({ rows });
    } catch (err) {
      res.status(500).json({ error: 'failed_to_fetch_leads' });
    }
  });

  router.get('/analytics', async (req, res) => {
    try {
      const rows = repo.getAnalytics();
      res.json({ rows });
    } catch (err) {
      res.status(500).json({ error: 'failed_to_fetch_analytics' });
    }
  });

  router.get('/inbound', async (req, res) => {
    try {
      const rows = repo.getInboundEvents();
      res.json({ rows });
    } catch (err) {
      res.status(500).json({ error: 'failed_to_fetch_inbound' });
    }
  });

  router.post('/sync', async (req, res) => {
    try {
      if (!connectorRegistry.isConnected('google-sheets')) {
        return res.status(400).json({ error: 'google_sheets_not_connected' });
      }
      const connector = connectorRegistry.get('google-sheets') as SheetsConnector;
      const results = await migration.syncSheetsToLocal(connector.getReader());
      res.json(results);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'sync_failed' });
    }
  });

  return router;
}
