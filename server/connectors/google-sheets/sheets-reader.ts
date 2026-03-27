// server/connectors/google-sheets/sheets-reader.ts
import { google } from 'googleapis'
import type { ContentCalendarRow } from './sheets-types.js'
import type { ReadQuery, ReadResult } from '../types.js'

export class SheetsReader {
  private spreadsheetId: string
  private auth: Parameters<typeof google.sheets>[0]['auth'] | null = null

  constructor(spreadsheetId: string) {
    this.spreadsheetId = spreadsheetId
  }

  setAuth(auth: Parameters<typeof google.sheets>[0]['auth']): void {
    this.auth = auth
  }

  private getSheets() {
    if (!this.auth) throw new Error('SheetsReader: auth not set')
    return google.sheets({ version: 'v4', auth: this.auth as Parameters<typeof google.sheets>[0]['auth'] })
  }

  async getConfig(): Promise<Record<string, string>> {
    const sheets = this.getSheets()
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: 'Config!A2:B100',
    })
    const rows = res.data.values ?? []
    const config: Record<string, string> = {}
    for (const row of rows) {
      if (row[0] && row[1]) config[row[0] as string] = row[1] as string
    }
    return config
  }

  async getContentCalendar(): Promise<ContentCalendarRow[]> {
    const sheets = this.getSheets()
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: 'Content Calendar!A1:I200',
    })
    const all = res.data.values ?? []
    if (all.length < 2) return []

    const now = new Date()
    const cutoff = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10)

    const results: ContentCalendarRow[] = []
    for (let i = 1; i < all.length; i++) {
      const row = all[i] as string[]
      const [scheduledDate, platform, contentBrief, keywords, targetAudience, assignedAgent, status, postUrl, notes] = row
      if (status !== 'Pending') continue
      if (scheduledDate && scheduledDate > cutoff) continue
      results.push({
        rowIndex: i + 1, // +1 because sheets rows are 1-indexed, and +1 for header row
        scheduledDate: scheduledDate ?? '',
        platform: platform ?? '',
        contentBrief: contentBrief ?? '',
        keywords: keywords ?? '',
        targetAudience: targetAudience ?? '',
        assignedAgent: assignedAgent ?? '',
        status: status ?? '',
        postUrl: postUrl ?? '',
        notes: notes ?? '',
      })
    }
    return results
  }

  async getRange(tabName: string, range?: string): Promise<ReadResult> {
    const sheets = this.getSheets()
    const fullRange = range ? `'${tabName}'!${range}` : `'${tabName}'`
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: fullRange,
    })
    const rows = (res.data.values ?? []) as string[][]
    const headers = rows[0] ?? []
    const data = rows.slice(1)
    return { rows: data, headers, totalRows: data.length }
  }

  async read(query: ReadQuery): Promise<ReadResult> {
    return this.getRange(query.tabName, query.range)
  }
}
