export class GoogleSheetsApiClient {
  private readonly baseUrl = "https://sheets.googleapis.com";

  constructor(private readonly accessToken: string) {}

  private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = path.startsWith("http") ? path : `${this.baseUrl}${path}`;
    const response = await fetch(url, {
      ...options,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        "Content-Type": "application/json",
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorData = (await response.json().catch(() => ({}))) as any;
      const message = errorData.error?.message || "Unknown Google Sheets API error";
      throw new Error(`Google Sheets API error (${response.status}): ${message}`);
    }

    return response.json() as Promise<T>;
  }

  /**
   * Get values from a spreadsheet range.
   */
  async getValues(spreadsheetId: string, range: string): Promise<{ range: string; majorDimension: string; values: any[][] }> {
    return this.request(`/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}`, {
      method: "GET",
    });
  }

  /**
   * Update values in a spreadsheet range.
   */
  async updateValues(spreadsheetId: string, range: string, values: any[][]): Promise<any> {
    return this.request(
      `/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        body: JSON.stringify({ values }),
      },
    );
  }

  /**
   * Append values to a spreadsheet.
   */
  async appendValues(spreadsheetId: string, range: string, values: any[][]): Promise<any> {
    return this.request(
      `/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED`,
      {
        method: "POST",
        body: JSON.stringify({ values }),
      },
    );
  }
}
