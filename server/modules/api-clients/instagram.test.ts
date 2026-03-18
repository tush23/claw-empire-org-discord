import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { InstagramApiClient } from "./instagram.ts";

describe("InstagramApiClient", () => {
  const mockToken = "test-token";
  const mockUserId = "insta-user-123";
  let client: InstagramApiClient;

  beforeEach(() => {
    client = new InstagramApiClient(mockToken, mockUserId);
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("publishMedia", () => {
    it("should successfully publish a photo post", async () => {
      // Step 1: Create media container
      const mockContainerResponse = { id: "container-999" };
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockContainerResponse,
      });

      // Step 2: Publish container
      const mockPublishResponse = { id: "media-id-111" };
      (fetch as any).mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockPublishResponse,
      });

      const imageUrl = "https://example.com/image.jpg";
      const caption = "Check this out!";
      const result = await client.publishMedia(imageUrl, caption);
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/${mockUserId}/media`),
        expect.objectContaining({ method: "POST" })
      );
      expect(result).toBe("media-id-111");
    });

    it("should handle API errors", async () => {
      (fetch as any).mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({ error: { message: "Invalid image URL" } }),
      });

      await expect(client.publishMedia("bad-url", "caption")).rejects.toThrow(/Invalid image URL/);
    });
  });

  describe("getMedia", () => {
    it("should fetch user media list", async () => {
      const mockResponse = {
        data: [
          { id: "m1", caption: "Post 1" },
          { id: "m2", caption: "Post 2" },
        ],
      };

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockResponse,
      });

      const result = await client.getMedia();
      
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/${mockUserId}/media`),
        expect.objectContaining({ method: "GET" })
      );
      expect(result.data).toHaveLength(2);
    });
  });
});
