import { createHash, randomUUID } from "node:crypto";
import type { RuntimeContext } from "../../../../types/runtime-context.ts";
import {
  BUILTIN_GITHUB_CLIENT_ID,
  BUILTIN_GOOGLE_CLIENT_ID,
  BUILTIN_GOOGLE_CLIENT_SECRET,
  OAUTH_BASE_URL,
  OAUTH_STATE_TTL_MS,
  appendOAuthQuery,
  b64url,
  decryptSecret,
  encryptSecret,
  pkceVerifier,
  sanitizeOAuthRedirect,
} from "../../../../oauth/helpers.ts";

type OAuthStateRow = {
  provider: string;
  verifier_enc: string;
  redirect_to: string | null;
  created_at: number;
};

export function createOAuthRouteHelpers(ctx: RuntimeContext) {
  const { db, nowMs, getNextOAuthLabel, normalizeOAuthProvider, setActiveOAuthAccount, ensureOAuthActiveAccount } = ctx;

  function consumeOAuthState(
    stateId: string,
    provider: string,
  ): { verifier_enc: string; redirect_to: string | null } | null {
    const row = db
      .prepare("SELECT provider, verifier_enc, redirect_to, created_at FROM oauth_states WHERE id = ?")
      .get(stateId) as OAuthStateRow | undefined;
    if (!row) return null;
    db.prepare("DELETE FROM oauth_states WHERE id = ?").run(stateId);
    if (Date.now() - row.created_at > OAUTH_STATE_TTL_MS) return null;
    if (row.provider !== provider) return null;
    return { verifier_enc: row.verifier_enc, redirect_to: row.redirect_to };
  }

  function upsertOAuthCredential(input: {
    provider: string;
    source: string;
    email: string | null;
    scope: string | null;
    access_token: string;
    refresh_token: string | null;
    expires_at: number | null;
    label?: string | null;
    model_override?: string | null;
    make_active?: boolean;
  }): string {
    const normalizedProvider = normalizeOAuthProvider(input.provider) ?? input.provider;
    const now = nowMs();
    const accessEnc = encryptSecret(input.access_token);
    const refreshEnc = input.refresh_token ? encryptSecret(input.refresh_token) : null;
    const encData = encryptSecret(JSON.stringify({ access_token: input.access_token }));

    db.prepare(
      `
    INSERT INTO oauth_credentials (provider, source, encrypted_data, email, scope, expires_at, created_at, updated_at, access_token_enc, refresh_token_enc)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(provider) DO UPDATE SET
      source = excluded.source,
      encrypted_data = excluded.encrypted_data,
      email = excluded.email,
      scope = excluded.scope,
      expires_at = excluded.expires_at,
      updated_at = excluded.updated_at,
      access_token_enc = excluded.access_token_enc,
      refresh_token_enc = excluded.refresh_token_enc
  `,
    ).run(
      normalizedProvider,
      input.source,
      encData,
      input.email,
      input.scope,
      input.expires_at,
      now,
      now,
      accessEnc,
      refreshEnc,
    );

    let accountId: string | null = null;
    if (input.email) {
      const existing = db
        .prepare("SELECT id FROM oauth_accounts WHERE provider = ? AND email = ? ORDER BY updated_at DESC LIMIT 1")
        .get(normalizedProvider, input.email) as { id: string } | undefined;
      if (existing) accountId = existing.id;
    }

    if (!accountId) {
      const nextPriority = (
        db
          .prepare("SELECT COALESCE(MAX(priority), 90) + 10 AS p FROM oauth_accounts WHERE provider = ?")
          .get(normalizedProvider) as { p: number }
      ).p;
      const defaultLabel = getNextOAuthLabel(normalizedProvider);
      accountId = randomUUID();
      db.prepare(
        `
      INSERT INTO oauth_accounts (
        id, provider, source, label, email, scope, expires_at,
        access_token_enc, refresh_token_enc, status, priority, model_override,
        failure_count, last_error, last_error_at, last_success_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, 0, NULL, NULL, ?, ?, ?)
    `,
      ).run(
        accountId,
        normalizedProvider,
        input.source,
        input.label ?? defaultLabel,
        input.email,
        input.scope,
        input.expires_at,
        accessEnc,
        refreshEnc,
        nextPriority,
        input.model_override ?? null,
        now,
        now,
        now,
      );
    } else {
      let resolvedLabel: string | null = input.label ?? null;
      if (!resolvedLabel) {
        const current = db.prepare("SELECT label, email FROM oauth_accounts WHERE id = ?").get(accountId) as
          | { label: string | null; email: string | null }
          | undefined;
        if (!current?.label || (current.email && current.label === current.email)) {
          resolvedLabel = getNextOAuthLabel(normalizedProvider);
        }
      }
      db.prepare(
        `
      UPDATE oauth_accounts
      SET source = ?,
          label = COALESCE(?, label),
          email = ?,
          scope = ?,
          expires_at = ?,
          access_token_enc = ?,
          refresh_token_enc = ?,
          model_override = COALESCE(?, model_override),
          status = 'active',
          updated_at = ?,
          last_success_at = ?,
          failure_count = 0,
          last_error = NULL,
          last_error_at = NULL
      WHERE id = ?
    `,
      ).run(
        input.source,
        resolvedLabel,
        input.email,
        input.scope,
        input.expires_at,
        accessEnc,
        refreshEnc,
        input.model_override ?? null,
        now,
        now,
        accountId,
      );
    }

    if (input.make_active !== false && accountId) {
      setActiveOAuthAccount(normalizedProvider, accountId);
    }

    ensureOAuthActiveAccount(normalizedProvider);
    return accountId;
  }

  function startGitHubOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_GITHUB_CLIENT_ID ?? BUILTIN_GITHUB_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_GITHUB_CLIENT_ID");
    const stateId = randomUUID();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "github", Date.now(), "none", safeRedirect);

    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set("state", stateId);
    url.searchParams.set("scope", "read:user user:email repo");
    return url.toString();
  }

  function startGoogleAntigravityOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_GOOGLE_CLIENT_ID");
    const stateId = randomUUID();
    const verifier = pkceVerifier();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    const verifierEnc = encryptSecret(verifier);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "google_antigravity", Date.now(), verifierEnc, safeRedirect);

    const challenge = b64url(createHash("sha256").update(verifier, "ascii").digest());

    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set(
      "scope",
      ["https://www.googleapis.com/auth/cloud-platform", "openid", "email", "profile"].join(" "),
    );
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", stateId);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    return url.toString();
  }

  async function handleGitHubCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "github");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_GITHUB_CLIENT_ID ?? BUILTIN_GITHUB_CLIENT_ID;
    const clientSecret = process.env.OAUTH_GITHUB_CLIENT_SECRET;

    const tokenBody: Record<string, string> = {
      client_id: clientId,
      code,
      redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
    };
    if (clientSecret) tokenBody.client_secret = clientSecret;

    const tokenResp = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(tokenBody),
      signal: AbortSignal.timeout(10000),
    });
    const tokenData = (await tokenResp.json()) as { access_token?: string; error?: string; scope?: string };
    if (!tokenData.access_token) throw new Error(tokenData.error || "No access token received");

    let email: string | null = null;
    try {
      const emailResp = await fetch("https://api.github.com/user/emails", {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          "User-Agent": "climpire",
          Accept: "application/vnd.github+json",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (emailResp.ok) {
        const emails = (await emailResp.json()) as Array<{ email: string; primary: boolean; verified: boolean }>;
        const primary = emails.find((e) => e.primary && e.verified);
        if (primary) email = primary.email;
      }
    } catch {
      // email fetch is best-effort
    }

    const grantedScope = tokenData.scope?.trim() || null;
    upsertOAuthCredential({
      provider: "github",
      source: "web-oauth",
      email,
      scope: grantedScope,
      access_token: tokenData.access_token,
      refresh_token: null,
      expires_at: null,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "github-copilot",
      ),
    };
  }

  async function handleGoogleAntigravityCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "google_antigravity");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
    const clientSecret = process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? BUILTIN_GOOGLE_CLIENT_SECRET;
    const verifier = decryptSecret(stateRow.verifier_enc);

    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      error?: string;
      scope?: string;
    };
    if (!tokenData.access_token) throw new Error(tokenData.error || "No access token received");

    let email: string | null = null;
    try {
      const userResp = await fetch("https://www.googleapis.com/oauth2/v1/userinfo?alt=json", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (userResp.ok) {
        const ui = (await userResp.json()) as { email?: string };
        if (ui?.email) email = ui.email;
      }
    } catch {
      // userinfo best-effort
    }

    const expiresAt = tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : null;

    upsertOAuthCredential({
      provider: "google_antigravity",
      source: "web-oauth",
      email,
      scope: tokenData.scope || "openid email profile",
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || null,
      expires_at: expiresAt,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "antigravity",
      ),
    };
  }

  function startGoogleOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_GOOGLE_CLIENT_ID");
    const stateId = randomUUID();
    const verifier = pkceVerifier();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "google", Date.now(), encryptSecret(verifier), safeRedirect);

    const challenge = b64url(createHash("sha256").update(verifier, "ascii").digest());
    const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set(
      "scope",
      ["https://www.googleapis.com/auth/spreadsheets", "https://www.googleapis.com/auth/drive.file", "openid", "email", "profile"].join(" "),
    );
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", stateId);
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
    return url.toString();
  }

  function startXOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_X_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_X_CLIENT_ID");
    const stateId = randomUUID();
    const verifier = pkceVerifier();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "x", Date.now(), encryptSecret(verifier), safeRedirect);

    const challenge = b64url(createHash("sha256").update(verifier, "ascii").digest());
    const url = new URL("https://twitter.com/i/oauth2/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set("scope", ["tweet.read", "tweet.write", "users.read", "offline.access"].join(" "));
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("state", stateId);
    return url.toString();
  }

  function startInstagramOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_INSTAGRAM_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_INSTAGRAM_CLIENT_ID");
    const stateId = randomUUID();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "instagram", Date.now(), "none", safeRedirect);

    const url = new URL("https://www.facebook.com/v22.0/dialog/oauth");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set("state", stateId);
    url.searchParams.set("scope", ["instagram_basic", "instagram_content_publish", "instagram_manage_comments"].join(","));
    return url.toString();
  }

  function startRedditOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_REDDIT_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_REDDIT_CLIENT_ID");
    const stateId = randomUUID();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "reddit", Date.now(), "none", safeRedirect);

    const url = new URL("https://www.reddit.com/api/v1/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", stateId);
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set("duration", "permanent");
    url.searchParams.set("scope", ["identity", "read", "submit"].join(" "));
    return url.toString();
  }

  function startThreadsOAuth(redirectTo: string | undefined, callbackPath: string): string {
    const clientId = process.env.OAUTH_THREADS_CLIENT_ID;
    if (!clientId) throw new Error("missing_OAUTH_THREADS_CLIENT_ID");
    const stateId = randomUUID();
    const safeRedirect = sanitizeOAuthRedirect(redirectTo);
    db.prepare(
      "INSERT INTO oauth_states (id, provider, created_at, verifier_enc, redirect_to) VALUES (?, ?, ?, ?, ?)",
    ).run(stateId, "threads", Date.now(), "none", safeRedirect);

    const url = new URL("https://threads.net/oauth/authorize");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    url.searchParams.set("state", stateId);
    url.searchParams.set("scope", ["threads_basic", "threads_content_publish", "threads_manage_replies"].join(","));
    return url.toString();
  }

  async function handleGoogleCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "google");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_GOOGLE_CLIENT_ID ?? BUILTIN_GOOGLE_CLIENT_ID;
    const clientSecret = process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? BUILTIN_GOOGLE_CLIENT_SECRET;
    const verifier = decryptSecret(stateRow.verifier_enc);

    const tokenResp = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
        grant_type: "authorization_code",
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const tokenData = (await tokenResp.json()) as any;
    if (!tokenData.access_token) throw new Error(tokenData.error || "No access token received");

    let email: string | null = null;
    try {
      const userResp = await fetch("https://www.googleapis.com/oauth2/v1/userinfo?alt=json", {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
        signal: AbortSignal.timeout(8000),
      });
      if (userResp.ok) {
        const ui = (await userResp.json()) as { email?: string };
        if (ui?.email) email = ui.email;
      }
    } catch {
      // ignore
    }

    const expiresAt = tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : null;

    upsertOAuthCredential({
      provider: "google",
      source: "web-oauth",
      email,
      scope: tokenData.scope,
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || null,
      expires_at: expiresAt,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "google",
      ),
    };
  }

  async function handleXCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "x");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_X_CLIENT_ID;
    const clientSecret = process.env.OAUTH_X_CLIENT_SECRET;
    if (!clientId) throw new Error("missing_OAUTH_X_CLIENT_ID");
    const verifier = decryptSecret(stateRow.verifier_enc);

    const basicAuth = Buffer.from(`${clientId}:${clientSecret || ""}`).toString("base64");

    const tokenResp = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: new URLSearchParams({
        code,
        grant_type: "authorization_code",
        redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
        code_verifier: verifier,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const tokenData = (await tokenResp.json()) as any;
    if (!tokenData.access_token) throw new Error(tokenData.error_description || tokenData.error || "No access token");

    const expiresAt = tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : null;

    upsertOAuthCredential({
      provider: "x",
      source: "web-oauth",
      scope: tokenData.scope,
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || null,
      expires_at: expiresAt,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "x",
      ),
    };
  }

  async function handleInstagramCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "instagram");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_INSTAGRAM_CLIENT_ID;
    const clientSecret = process.env.OAUTH_INSTAGRAM_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("missing_OAUTH_INSTAGRAM_CREDENTIALS");

    const exchangeUrl = new URL("https://graph.facebook.com/v22.0/oauth/access_token");
    exchangeUrl.searchParams.set("client_id", clientId);
    exchangeUrl.searchParams.set("client_secret", clientSecret);
    exchangeUrl.searchParams.set("redirect_uri", `${OAUTH_BASE_URL}${callbackPath}`);
    exchangeUrl.searchParams.set("code", code);

    const resp = await fetch(exchangeUrl.toString());
    const data = (await resp.json()) as any;
    if (!data.access_token) throw new Error(data.error?.message || "No access token");

    const longLivedUrl = new URL("https://graph.facebook.com/v22.0/oauth/access_token");
    longLivedUrl.searchParams.set("grant_type", "fb_exchange_token");
    longLivedUrl.searchParams.set("client_id", clientId);
    longLivedUrl.searchParams.set("client_secret", clientSecret);
    longLivedUrl.searchParams.set("fb_exchange_token", data.access_token);

    const llResp = await fetch(longLivedUrl.toString());
    const llData = (await llResp.json()) as any;
    if (!llData.access_token) throw new Error("Failed to get long-lived token");

    const meResp = await fetch(`https://graph.facebook.com/v22.0/me?fields=id&access_token=${llData.access_token}`);
    const meData = (await meResp.json()) as any;

    upsertOAuthCredential({
      id: meData.id,
      provider: "instagram",
      source: "web-oauth",
      access_token: llData.access_token,
      refresh_token: null,
      expires_at: llData.expires_in ? Date.now() + llData.expires_in * 1000 : null,
      email: null,
      scope: null,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "instagram",
      ),
    };
  }

  async function handleRedditCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "reddit");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_REDDIT_CLIENT_ID;
    const clientSecret = process.env.OAUTH_REDDIT_CLIENT_SECRET;
    if (!clientId) throw new Error("missing_OAUTH_REDDIT_CLIENT_ID");

    const basicAuth = Buffer.from(`${clientId}:${clientSecret || ""}`).toString("base64");

    const tokenResp = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
        "User-Agent": "Claw-Empire/1.0",
      },
      body: new URLSearchParams({
        code,
        grant_type: "authorization_code",
        redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const tokenData = (await tokenResp.json()) as any;
    if (!tokenData.access_token) throw new Error(tokenData.error || "No access token");

    upsertOAuthCredential({
      provider: "reddit",
      source: "web-oauth",
      scope: tokenData.scope,
      access_token: tokenData.access_token,
      refresh_token: tokenData.refresh_token || null,
      expires_at: tokenData.expires_in ? Date.now() + tokenData.expires_in * 1000 : null,
      email: null,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "reddit",
      ),
    };
  }

  async function handleThreadsCallback(
    code: string,
    stateId: string,
    callbackPath: string,
  ): Promise<{ redirectTo: string }> {
    const stateRow = consumeOAuthState(stateId, "threads");
    if (!stateRow) throw new Error("Invalid or expired state");

    const redirectTo = stateRow.redirect_to || "/";
    const clientId = process.env.OAUTH_THREADS_CLIENT_ID;
    const clientSecret = process.env.OAUTH_THREADS_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("missing_OAUTH_THREADS_CREDENTIALS");

    const tokenResp = await fetch("https://graph.threads.net/access_token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        code,
        grant_type: "authorization_code",
        redirect_uri: `${OAUTH_BASE_URL}${callbackPath}`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const data = (await tokenResp.json()) as any;
    if (!data.access_token) throw new Error(data.error?.message || "No access token");

    const meResp = await fetch(`https://graph.threads.net/me?fields=id&access_token=${data.access_token}`);
    const meData = (await meResp.json()) as any;

    upsertOAuthCredential({
      id: meData.id,
      provider: "threads",
      source: "web-oauth",
      access_token: data.access_token,
      refresh_token: null,
      expires_at: data.expires_in ? Date.now() + data.expires_in * 1000 : null,
      email: null,
      scope: null,
    });

    return {
      redirectTo: appendOAuthQuery(
        redirectTo.startsWith("/") ? `${OAUTH_BASE_URL}${redirectTo}` : redirectTo,
        "oauth",
        "threads",
      ),
    };
  }

  return {
    consumeOAuthState,
    upsertOAuthCredential,
    startGitHubOAuth,
    startGoogleAntigravityOAuth,
    startGoogleOAuth,
    startXOAuth,
    startInstagramOAuth,
    startRedditOAuth,
    startThreadsOAuth,
    handleGitHubCallback,
    handleGoogleAntigravityCallback,
    handleGoogleCallback,
    handleXCallback,
    handleInstagramCallback,
    handleRedditCallback,
    handleThreadsCallback,
  };
}
