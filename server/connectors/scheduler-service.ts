// server/connectors/scheduler-service.ts
import type { DatabaseSync } from 'node:sqlite'

export class QueueSchedulerService {
  constructor(private db: DatabaseSync) {}

  /**
   * Finds the next available slot for a platform, ensuring 2 hours gap.
   */
  async getNextAvailableSlot(platform: string): Promise<number> {
    const minGapMs = 2 * 60 * 60 * 1000 // 2 hours
    const now = Date.now()

    // 1. Get the most recently scheduled/published item
    const lastPost = this.db.prepare(`
      SELECT MAX(COALESCE(scheduled_at, published_at)) as last_ts
      FROM connector_drafts
      WHERE platform = ?
      AND status IN ('pending_approval', 'approved', 'published')
    `).get(platform) as { last_ts: number | null }

    if (!lastPost.last_ts || lastPost.last_ts < now) {
      return now + (15 * 60 * 1000) // Default: 15 mins from now
    }

    return lastPost.last_ts + minGapMs
  }

  async autoSchedulePendingDrafts(platform: string): Promise<number> {
    const pending = this.db.prepare(`
      SELECT id FROM connector_drafts 
      WHERE platform = ? AND status = 'pending_approval' AND scheduled_at IS NULL
      ORDER BY created_at ASC
    `).all() as Array<{ id: string }>

    let scheduledCount = 0
    for (const item of pending) {
      const nextSlot = await this.getNextAvailableSlot(platform)
      this.db.prepare('UPDATE connector_drafts SET scheduled_at = ? WHERE id = ?').run(nextSlot, item.id)
      scheduledCount++
    }
    return scheduledCount
  }
}
