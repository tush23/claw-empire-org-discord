// server/connectors/google-sheets/sheets-reader.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'

// Mock the googleapis module
vi.mock('googleapis', () => {
  const mockSpreadsheets = {
    values: {
      get: vi.fn(),
    },
  }
  return {
    google: {
      sheets: vi.fn(() => ({ spreadsheets: mockSpreadsheets })),
      auth: { GoogleAuth: vi.fn(), OAuth2: vi.fn() },
    },
  }
})

import { google } from 'googleapis'
import { SheetsReader } from './sheets-reader.js'

describe('SheetsReader', () => {
  let reader: SheetsReader
  const fakeAuth = {} as Parameters<typeof SheetsReader.prototype.setAuth>[0]

  beforeEach(() => {
    reader = new SheetsReader('spreadsheet-id-123')
    reader.setAuth(fakeAuth)
    vi.clearAllMocks()
  })

  it('getConfig returns key-value map from Config tab', async () => {
    const mockGet = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.get)
    mockGet.mockResolvedValue({
      data: {
        values: [
          ['brand_voice', 'Professional yet approachable', 'Brand voice guidelines'],
          ['approved_hashtags', '#legaltech #lawtech', 'Approved hashtags'],
        ],
      },
    } as Awaited<ReturnType<typeof mockGet>>)

    const config = await reader.getConfig()
    expect(config['brand_voice']).toBe('Professional yet approachable')
    expect(config['approved_hashtags']).toBe('#legaltech #lawtech')
  })

  it('getContentCalendar returns only Pending rows', async () => {
    const mockGet = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.get)
    mockGet.mockResolvedValue({
      data: {
        values: [
          // Header row
          ['Scheduled Date', 'Platform', 'Content Brief', 'Keywords', 'Target', 'Agent', 'Status', 'Post URL', 'Notes'],
          // Pending row (today's date to avoid cutoff filter)
          [new Date().toISOString().slice(0, 10), 'x', 'Startup legal tips', 'lawunbox', 'Founders', 'Buzz', 'Pending', '', ''],
          // Published row (should be filtered out)
          ['2026-03-20', 'reddit', 'Old post', 'lawtech', 'Devs', 'Buzz', 'Published', 'https://...', ''],
        ],
      },
    } as Awaited<ReturnType<typeof mockGet>>)

    const calendar = await reader.getContentCalendar()
    expect(calendar).toHaveLength(1)
    expect(calendar[0].platform).toBe('x')
    expect(calendar[0].status).toBe('Pending')
    expect(calendar[0].rowIndex).toBe(2) // row 2 (header=1, first data row=2 in 1-indexed sheets)
  })

  it('getRange returns raw rows', async () => {
    const mockGet = vi.mocked(google.sheets({} as Parameters<typeof google.sheets>[0]).spreadsheets.values.get)
    mockGet.mockResolvedValue({
      data: { values: [['a', 'b'], ['c', 'd']] },
    } as Awaited<ReturnType<typeof mockGet>>)

    const result = await reader.getRange('X Posts', 'A1:B2')
    expect(result.rows).toEqual([['c', 'd']])   // first row treated as header
    expect(result.totalRows).toBe(1)
  })
})
