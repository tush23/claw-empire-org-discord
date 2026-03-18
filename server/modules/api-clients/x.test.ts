import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { XApiClient } from "./x.ts";

describe("XApiClient", () => {
  const mockToken = "test-token";
  let client: XApiClient;

  beforeEach(() => {
    client = new XApiClient(mockToken);
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("postTweet", () => {
    it("should successfully post a tweet", async () => {
      const mockResponse = {
        data: {
          id: "123456",
          text: "Hello world!",
        },
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => mockResponse,
      });

      const result = await client.postTweet("Hello world!");
      
      expect(fetch).toHaveBeenCalledWith(
        "https://api.twitter.com/2/tweets",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockToken}`,
            "Content-Type": "application/json",
          }),
          body: JSON.stringify({ text: "Hello world!" }),
        })
      );
      expect(result).toEqual(mockResponse.data);
    });

    it("should handle rate limiting (429)", async () => {
      (fetch as any).mockResolvedValue({
        ok: false,
        status: 429,
        headers: new Headers({ "x-rate-limit-reset": "1600000000" }),
        text: async () => "Rate limit exceeded",
      });

      await expect(client.postTweet("Hello world!")).rejects.toThrow(/Rate limit exceeded/);
    });
  });

  describe("getTimeline", () => {
    it("should fetch user timeline", async () => {
      const mockResponse = {
        data: [
          { id: "1", text: "Tweet 1" },
          { id: "2", text: "Tweet 2" },
        ],
        meta: { next_token: "next123" },
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const result = await client.getTimeline("user123");
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("https://api.twitter.com/2/users/user123/tweets"),
        expect.objectContaining({
          method: "GET",
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockToken}`,
          }),
        })
      );
      expect(result.data).toHaveLength(2);
      expect(result.meta.next_token).toBe("next123");
    });
  });
});
