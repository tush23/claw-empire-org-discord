import { describe, it, expect, vi, beforeEach } from "vitest";
import { createGoogleSheetsTools } from "./google-sheets-tools.ts";

describe("GoogleSheetsTools", () => {
  const mockDb = {
    prepare: vi.fn().mockReturnValue({
      get: vi.fn(),
      all: vi.fn(),
    }),
  };

  const deps = {
    db: mockDb as any,
    getDecryptedOAuthToken: vi.fn(),
  };

  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  const tools = createGoogleSheetsTools(deps);

  describe("read_google_sheet", () => {
    it("should successfully read from a sheet", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue({
        accessToken: "valid-token",
      });

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ values: [["A1", "B1"]] }),
      });

      const result = await tools.read_google_sheet("sheet-123", "Sheet1!A1:B1");
      expect(result.values).toEqual([["A1", "B1"]]);
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining("sheets.googleapis.com"), expect.anything());
    });
  });

  describe("update_google_sheet", () => {
    it("should successfully update a sheet", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue({
        accessToken: "valid-token",
      });

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ updatedCells: 1 }),
      });

      const result = await tools.update_google_sheet("sheet-123", "A1", [["New Value"]]);
      expect(result.updatedCells).toBe(1);
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("sheet-123/values/A1"),
        expect.objectContaining({ method: "PUT" })
      );
    });
  });

  describe("append_google_sheet", () => {
    it("should successfully append to a sheet", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue({
        accessToken: "valid-token",
      });

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ updates: { updatedRange: "A2" } }),
      });

      const result = await tools.append_google_sheet("sheet-123", "A1", [["Appended Value"]]);
      expect(result.updates.updatedRange).toBe("A2");
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(":append"),
        expect.objectContaining({ method: "POST" })
      );
    });
  });
});
