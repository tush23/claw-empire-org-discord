import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { GoogleSheetsApiClient } from "./google-sheets.ts";

describe("GoogleSheetsApiClient", () => {
  const mockToken = "test-token";
  let client: GoogleSheetsApiClient;

  beforeEach(() => {
    client = new GoogleSheetsApiClient(mockToken);
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("getValues", () => {
    it("should successfully fetch sheet values", async () => {
      const mockResponse = {
        range: "Sheet1!A1:B2",
        majorDimension: "ROWS",
        values: [
          ["Name", "Score"],
          ["Alice", "90"],
        ],
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const result = await client.getValues("sheet-123", "Sheet1!A1:B2");
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/v4/spreadsheets/sheet-123/values/Sheet1!A1%3AB2"),
        expect.objectContaining({
          method: "GET",
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockToken}`,
          }),
        })
      );
      expect(result.values).toHaveLength(2);
      expect(result.values[1][0]).toBe("Alice");
    });

    it("should handle API errors", async () => {
      (fetch as any).mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ error: { message: "Spreadsheet not found" } }),
      });

      await expect(client.getValues("missing", "A1")).rejects.toThrow(/Spreadsheet not found/);
    });
  });

  describe("updateValues", () => {
    it("should successfully update sheet values", async () => {
      const mockResponse = { updatedCells: 4 };
      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const values = [["New Name", "New Score"]];
      const result = await client.updateValues("sheet-123", "Sheet1!A1:B1", values);
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/v4/spreadsheets/sheet-123/values/Sheet1!A1%3AB1?valueInputOption=USER_ENTERED"),
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ values }),
        })
      );
      expect(result.updatedCells).toBe(4);
    });
  });

  describe("appendValues", () => {
    it("should successfully append sheet values", async () => {
      const mockResponse = { updates: { updatedRange: "Sheet1!A3:B3" } };
      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const values = [["Bob", "85"]];
      const result = await client.appendValues("sheet-123", "Sheet1!A1", values);
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/v4/spreadsheets/sheet-123/values/Sheet1!A1:append?valueInputOption=USER_ENTERED"),
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ values }),
        })
      );
      expect(result.updates.updatedRange).toBe("Sheet1!A3:B3");
    });
  });
});
