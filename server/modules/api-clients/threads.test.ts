import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { ThreadsApiClient } from "./threads.ts";

describe("ThreadsApiClient", () => {
  const mockToken = "test-token";
  const mockUserId = "threads-user-123";
  let client: ThreadsApiClient;

  beforeEach(() => {
    client = new ThreadsApiClient(mockToken, mockUserId);
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("publishThread", () => {
    it("should successfully publish a text thread", async () => {
      // Step 1: Create thread container
      const mockContainerResponse = { id: "container-777" };
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockContainerResponse,
      });

      // Step 2: Publish container
      const mockPublishResponse = { id: "thread-id-888" };
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockPublishResponse,
      });

      const text = "Hello Threads!";
      const result = await client.publishThread(text);
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/${mockUserId}/threads`),
        expect.objectContaining({ method: "POST" })
      );
      expect(result).toBe("thread-id-888");
    });

    it("should handle API errors", async () => {
      (fetch as any).mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: { message: "Param text is required" } }),
      });

      await expect(client.publishThread("")).rejects.toThrow(/Param text is required/);
    });
  });

  describe("getThreads", () => {
    it("should fetch user threads", async () => {
      const mockResponse = {
        data: [
          { id: "t1", text: "Thread 1" },
          { id: "t2", text: "Thread 2" },
        ],
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const result = await client.getThreads();
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/${mockUserId}/threads`),
        expect.objectContaining({ method: "GET" })
      );
      expect(result.data).toHaveLength(2);
    });
  });
});
