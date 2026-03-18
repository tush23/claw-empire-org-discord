import { describe, it, expect, vi, beforeEach } from "vitest";
import { createSocialTools } from "./social-tools.ts";

describe("SocialTools", () => {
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

  const tools = createSocialTools(deps);

  describe("post_to_social", () => {
    it("should fail if provider is not connected", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue(null);
      
      await expect(tools.post_to_social("x", "Hello")).rejects.toThrow(/not connected/);
    });

    it("should successfully post to X", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue({
        accessToken: "valid-token",
      });

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ data: { id: "123" } }),
      });

      const result = await tools.post_to_social("x", "Hello world!");
      expect(result).toEqual({ id: "123" });
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining("twitter.com"), expect.anything());
    });
  });

  describe("read_social_feed", () => {
    it("should successfully read from Reddit", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue({
        accessToken: "valid-token",
      });

      (fetch as any).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { children: [] } }),
      });

      const result = await tools.read_social_feed("reddit", { subreddit: "test" });
      expect(result.data.children).toBeDefined();
      expect(fetch).toHaveBeenCalledWith(expect.stringContaining("reddit.com"), expect.anything());
    });
  });
});
