// server/connectors/growth-service.ts
import type { DatabaseSync } from 'node:sqlite'

export type Sentiment = 'positive' | 'neutral' | 'negative'

export class GrowthService {
  constructor(private db: DatabaseSync) {}

  analyzeSentiment(text: string): Sentiment {
    const pos = [/good/i, /great/i, /awesome/i, /love/i, /thanks/i, /thank you/i, /좋아요/i, /최고/i, /감사/i]
    const neg = [/bad/i, /terrible/i, /worst/i, /hate/i, /slow/i, /expensive/i, /안좋아요/i, /싫어/i, /느려/i]

    if (neg.some(r => r.test(text))) return 'negative'
    if (pos.some(r => r.test(text))) return 'positive'
    return 'neutral'
  }

  async processInboundEvent(eventId: string, platform: string): Promise<void> {
    const event = this.db.prepare('SELECT * FROM connector_inbound_events WHERE id = ? AND platform = ?').get(eventId, platform) as any
    if (!event) return

    const sentiment = this.analyzeSentiment(event.content)
    
    // Update metadata with sentiment
    const metadata = JSON.parse(event.metadata_json || '{}')
    metadata.sentiment = sentiment
    
    this.db.prepare('UPDATE connector_inbound_events SET metadata_json = ? WHERE id = ? AND platform = ?')
      .run(JSON.stringify(metadata), eventId, platform)

    // Lead generation: if positive sentiment and unique author
    if (sentiment === 'positive') {
      this.db.prepare(`
        INSERT INTO connector_leads (handle, platform, first_contact_at, source_event_id)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(handle, platform) DO NOTHING
      `).run(event.author, platform, Date.now(), eventId)
    }
  }
}
