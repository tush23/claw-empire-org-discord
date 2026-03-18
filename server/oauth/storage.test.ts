import { describe, it, expect, beforeEach, vi } from "vitest";
import { DatabaseSync } from "node:sqlite";
import { encryptSecret, decryptSecret } from "./helpers.ts";

describe("OAuth Storage & Encryption", () => {
  const TEST_SECRET = "test-encryption-secret-32-chars-!!";
  
  beforeEach(() => {
    vi.stubEnv("OAUTH_ENCRYPTION_SECRET", TEST_SECRET);
  });

  describe("Encryption Helpers", () => {
    it("should encrypt and decrypt a secret correctly", () => {
      const plaintext = "my-super-secret-token";
      const encrypted = encryptSecret(plaintext);
      expect(encrypted).not.toBe(plaintext);
      expect(encrypted.split(":")).toHaveLength(4);
      
      const decrypted = decryptSecret(encrypted);
      expect(decrypted).toBe(plaintext);
    });

    it("should fail to decrypt with a different secret", () => {
      const plaintext = "my-super-secret-token";
      const encrypted = encryptSecret(plaintext);
      
      vi.stubEnv("OAUTH_ENCRYPTION_SECRET", "different-secret-for-failure-!!!!");
      expect(() => decryptSecret(encrypted)).toThrow();
    });
  });

  describe("Database Storage (oauth_accounts)", () => {
    let db: DatabaseSync;

    beforeEach(() => {
      db = new DatabaseSync(":memory:");
      // Re-create a minimal version of the oauth_accounts table for testing
      db.exec(`
        CREATE TABLE oauth_accounts (
          id TEXT PRIMARY KEY,
          provider TEXT NOT NULL,
          label TEXT,
          access_token_enc TEXT,
          refresh_token_enc TEXT,
          created_at INTEGER DEFAULT (unixepoch()*1000),
          updated_at INTEGER DEFAULT (unixepoch()*1000)
        )
      `);
    });

    it("should store and retrieve encrypted tokens for a new provider (e.g., 'x')", () => {
      const provider = "x";
      const accessToken = "x-access-token-123";
      const refreshToken = "x-refresh-token-456";
      
      const encryptedAccess = encryptSecret(accessToken);
      const encryptedRefresh = encryptSecret(refreshToken);

      db.prepare(`
        INSERT INTO oauth_accounts (id, provider, label, access_token_enc, refresh_token_enc)
        VALUES (?, ?, ?, ?, ?)
      `).run("acc-1", provider, "X Account", encryptedAccess, encryptedRefresh);

      const row = db.prepare("SELECT * FROM oauth_accounts WHERE provider = ?").get(provider) as any;
      
      expect(row).toBeDefined();
      expect(row.access_token_enc).toBe(encryptedAccess);
      expect(decryptSecret(row.access_token_enc)).toBe(accessToken);
      expect(decryptSecret(row.refresh_token_enc)).toBe(refreshToken);
    });
  });
});
