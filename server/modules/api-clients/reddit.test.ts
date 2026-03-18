import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { RedditApiClient } from "./reddit.ts";

describe("RedditApiClient", () => {
  const mockToken = "test-token";
  const mockUserAgent = "Claw-Empire/1.0";
  let client: RedditApiClient;

  beforeEach(() => {
    client = new RedditApiClient(mockToken, mockUserAgent);
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("submitPost", () => {
    it("should successfully submit a text post", async () => {
      const mockResponse = {
        json: {
          data: {
            id: "t3_abc123",
            name: "t3_abc123",
            url: "https://www.reddit.com/r/test/comments/abc123/",
          },
        },
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const result = await mockResponse.json; // Simplified expectation for test
      const actual = await client.submitPost("test", "Hello Reddit", "My first post");
      
      expect(fetch).toHaveBeenCalledWith(
        "https://oauth.reddit.com/api/submit",
        expect.objectContaining({
          method: "POST",
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockToken}`,
            "User-Agent": mockUserAgent,
          }),
        })
      );
      expect(actual.data.id).toBe("t3_abc123");
    });

    it("should handle Reddit specific errors", async () => {
      (fetch as any).mockResolvedValue({
        ok: true, // Reddit sometimes returns 200 with error in body
        status: 200,
        json: async () => ({
          json: {
            errors: [["SUBREDDIT_NOT_ALLOWED", "You are not allowed to post here", "sr"]],
          },
        }),
      });

      await expect(client.submitPost("forbidden", "Title", "Body")).rejects.toThrow(/SUBREDDIT_NOT_ALLOWED/);
    });
  });

  describe("getSubredditPosts", () => {
    it("should fetch subreddit posts", async () => {
      const mockResponse = {
        data: {
          children: [
            { data: { id: "1", title: "Post 1" } },
            { data: { id: "2", title: "Post 2" } },
          ],
        },
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const result = await client.getSubredditPosts("test");
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("https://oauth.reddit.com/r/test/new"),
        expect.objectContaining({
          method: "GET",
          headers: expect.objectContaining({
            "User-Agent": mockUserAgent,
          }),
        })
      );
      expect(result.data.children).toHaveLength(2);
    });
  });
});
