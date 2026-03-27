// server/connectors/google-sheets/sheets-types.ts

export interface ContentCalendarRow {
  rowIndex: number           // 1-based row number in the sheet (for updates)
  scheduledDate: string      // ISO date string
  platform: string
  contentBrief: string
  keywords: string
  targetAudience: string
  assignedAgent: string
  status: string
  postUrl: string
  notes: string
}

export interface ConfigRow {
  key: string
  value: string
  description: string
}

export interface LeadRow {
  dateFound: string
  platform: string
  handle: string
  discoveryContext: string
  leadScore: string
  status: string
  followUpDate: string
  assignedAgent: string
  notes: string
  outcome: string
}

export interface AnalyticsRow {
  date: string
  platform: string
  metricName: string
  value: string
  period: string
  notes: string
}

export type SheetsAuthMode = 'personal_oauth' | 'service_account'

export interface SheetsCredentialExtra {
  spreadsheetId: string
  authMode: SheetsAuthMode
  serviceAccountEmail?: string
}
