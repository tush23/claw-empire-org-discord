import { GoogleSheetsApiClient } from "../../../api-clients/google-sheets.ts";
import type { DecryptedOAuthToken } from "./types.ts";

type CreateGoogleSheetsToolsDeps = {
  db: any;
  getDecryptedOAuthToken: (provider: string, accountId?: string | null) => DecryptedOAuthToken | null;
};

export function createGoogleSheetsTools(deps: CreateGoogleSheetsToolsDeps) {
  const { getDecryptedOAuthToken } = deps;

  async function getClient(accountId?: string | null) {
    const token = getDecryptedOAuthToken("google", accountId);
    if (!token || !token.accessToken) {
      throw new Error(`Google Sheets is not connected. Please connect via Settings -> OAuth.`);
    }
    return new GoogleSheetsApiClient(token.accessToken);
  }

  async function read_google_sheet(spreadsheetId: string, range: string, accountId?: string | null) {
    const client = await getClient(accountId);
    return client.getValues(spreadsheetId, range);
  }

  async function update_google_sheet(spreadsheetId: string, range: string, values: any[][], accountId?: string | null) {
    const client = await getClient(accountId);
    return client.updateValues(spreadsheetId, range, values);
  }

  async function append_google_sheet(spreadsheetId: string, range: string, values: any[][], accountId?: string | null) {
    const client = await getClient(accountId);
    return client.appendValues(spreadsheetId, range, values);
  }

  return {
    read_google_sheet,
    update_google_sheet,
    append_google_sheet,
  };
}
