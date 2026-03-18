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

      // This will fail because XApiClient is not used in social-tools yet
      // or social-tools is not implemented.
      const result = await tools.post_to_social("x", "Hello world!");
      expect(result).toBeDefined();
    });
  });

  describe("read_social_feed", () => {
    it("should successfully read from Reddit", async () => {
      deps.getDecryptedOAuthToken.mockReturnValue({
        accessToken: "valid-token",
      });

      const result = await tools.read_social_feed("reddit", { subreddit: "test" });
      expect(result).toBeDefined();
    });
  });
});
