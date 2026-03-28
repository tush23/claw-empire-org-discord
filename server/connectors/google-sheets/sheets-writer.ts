// server/connectors/google-sheets/sheets-writer.ts
import { google } from 'googleapis'
import type { InboundEvent, ContentDraft, PublishResult, WritePayload, WriteResult } from '../types.js'
import { withRetry } from '../retry.js'

export class SheetsWriter {
  private spreadsheetId: string
  private auth: Parameters<typeof google.sheets>[0]['auth'] | null = null
  private writeQueue = new Map<string, string[][]>()
  private flushTimer: ReturnType<typeof setTimeout> | null = null

  constructor(spreadsheetId: string) {
    this.spreadsheetId = spreadsheetId
  }

  setAuth(auth: Parameters<typeof google.sheets>[0]['auth']): void {
    this.auth = auth
  }

  private getSheets() {
    if (!this.auth) throw new Error('SheetsWriter: auth not set')
    return google.sheets({ version: 'v4', auth: this.auth as Parameters<typeof google.sheets>[0]['auth'] })
  }

  private queueRow(tabName: string, row: string[]): void {
    if (!this.writeQueue.has(tabName)) this.writeQueue.set(tabName, [])
    this.writeQueue.get(tabName)!.push(row)
    this.scheduleFlush()
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null
      void this.flushAll()
    }, 5000)
  }

  async flushAll(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer)
      this.flushTimer = null
    }
    const tabsToFlush = Array.from(this.writeQueue.keys())
    for (const tabName of tabsToFlush) {
      const rows = this.writeQueue.get(tabName)
      if (!rows || rows.length === 0) continue
      this.writeQueue.delete(tabName)
      try {
        await withRetry(
          () => this.getSheets().spreadsheets.values.append({
            spreadsheetId: this.spreadsheetId,
            range: `'${tabName}'`,
            valueInputOption: 'RAW',
            insertDataOption: 'INSERT_ROWS',
            requestBody: { values: rows },
          }),
          { maxAttempts: 3, backoffMs: 2000, backoffMultiplier: 2 },
        )
      } catch (err) {
        console.error(`[SheetsWriter] Failed to write to tab "${tabName}":`, err)
      }
    }
  }

  logPublishedPost(draft: ContentDraft, result: PublishResult): void {
    const platformNames: Record<string, string> = {
      'x': 'X',
      'reddit': 'Reddit',
      'instagram': 'Instagram',
      'linkedin': 'LinkedIn',
    }
    const platformName = platformNames[draft.platform] || draft.platform
    const tabName = `${platformName} Posts`
    
    this.queueRow(tabName, [
      new Date().toISOString(),
      draft.agentId,
      draft.taskId,
      draft.content.slice(0, 200),
      result.platformPostUrl,
      '', '', '', '', // engagement metrics — filled later by Lens
      'Published',
    ])
  }

  logSystemEvent(subsystem: string, action: string, details: string): void {
    this.queueRow('System Logs', [
      new Date().toISOString(),
      subsystem,
      action,
      details,
    ])
  }

  logInboundEvent(event: InboundEvent, taskId: string): void {
    this.queueRow('Inbound Events', [
      event.receivedAt.toISOString(),
      event.platform,
      event.type,
      `@${event.author}`,
      event.content.slice(0, 200),
      taskId,
      '',    // Assigned Agent (filled by router)
      'Open',
      '',    // Notes
    ])
  }

  logLead(event: InboundEvent, leadScore: string, notes: string): void {
    this.queueRow('Leads & Outreach', [
      new Date().toISOString(),
      event.platform,
      `@${event.author}`,
      event.content.slice(0, 150),
      leadScore,
      'New',
      '', // follow-up date
      '', // assigned agent
      notes,
      '', // outcome
    ])
  }

  logMetricSnapshot(platform: string, metrics: { likes: number; shares: number; comments: number; impressions?: number }): void {
    this.queueRow('Analytics Hub', [
      new Date().toISOString(),
      platform,
      String(metrics.likes),
      String(metrics.shares),
      String(metrics.comments),
      String(metrics.impressions ?? 0),
    ])
  }

  async updateCalendarRowStatus(rowIndex: number, status: string, postUrl?: string): Promise<void> {
    await this.getSheets().spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `'Content Calendar'!G${rowIndex}:H${rowIndex}`,
      valueInputOption: 'RAW',
      requestBody: { values: [[status, postUrl ?? '']] },
    })
  }

  appendRow(tabName: string, row: string[]): void {
    this.queueRow(tabName, row)
  }

  async write(payload: WritePayload): Promise<WriteResult> {
    if (payload.mode === 'append') {
      for (const row of payload.rows) {
        this.queueRow(payload.tabName, row)
      }
      return { rowsWritten: payload.rows.length, updatedRange: `'${payload.tabName}'` }
    }
    // update mode
    await this.getSheets().spreadsheets.values.update({
      spreadsheetId: this.spreadsheetId,
      range: `'${payload.tabName}'!${payload.rangeStart ?? 'A1'}`,
      valueInputOption: 'RAW',
      requestBody: { values: payload.rows },
    })
    return { rowsWritten: payload.rows.length, updatedRange: `'${payload.tabName}'!${payload.rangeStart ?? 'A1'}` }
  }
}
