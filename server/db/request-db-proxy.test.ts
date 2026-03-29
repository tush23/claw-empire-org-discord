import { describe, expect, it, vi } from "vitest";
import { AsyncLocalStorage } from "node:async_hooks";
// @ts-ignore
import { requestDbStore, createRequestDbProxy } from "./request-db-proxy.ts";

describe("Request DB Proxy", () => {
  it("should export requestDbStore", () => {
    expect(requestDbStore).toBeInstanceOf(AsyncLocalStorage);
  });

  it("should route calls to the store database if present", () => {
    const mockStoreDb = {
      prepare: vi.fn().mockReturnValue("store-result")
    };
    const mockFallbackDb = {
      prepare: vi.fn().mockReturnValue("fallback-result")
    };
    
    const proxy = createRequestDbProxy(mockFallbackDb as any);
    
    requestDbStore.run(mockStoreDb as any, () => {
      const result = proxy.prepare("SELECT 1");
      expect(result).toBe("store-result");
      expect(mockStoreDb.prepare).toHaveBeenCalledWith("SELECT 1");
      expect(mockFallbackDb.prepare).not.toHaveBeenCalled();
    });
  });

  it("should route calls to fallback if store is empty", () => {
    const mockFallbackDb = {
      prepare: vi.fn().mockReturnValue("fallback-result")
    };
    
    const proxy = createRequestDbProxy(mockFallbackDb as any);
    
    const result = proxy.prepare("SELECT 1");
    expect(result).toBe("fallback-result");
    expect(mockFallbackDb.prepare).toHaveBeenCalledWith("SELECT 1");
  });

  it("should proxy non-function properties", () => {
    const mockFallbackDb = {
      dbPath: "test-path"
    };
    const proxy = createRequestDbProxy(mockFallbackDb as any);
    // @ts-ignore
    expect(proxy.dbPath).toBe("test-path");
  });
});
