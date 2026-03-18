# Security Audit Report - 2026-03-18

## Objective
Audit the codebase for security risks related to environment variables, repository hygiene, and hardcoded secrets. Ensure that sensitive information is not pushed to GitHub and that environment variables are handled safely.

## 1. Repository Hygiene & Integrity
- **`.gitignore` Compliance:** Verified that `.env` and `.env.*` files are correctly ignored.
- **Tracked Files Check:** Ran `glob` for `.env` files; only `.env.example` files were found. No actual `.env` files are tracked in the repository.
- **CI/CD Security:** `.github/workflows/ci.yml` includes a sophisticated "Guard against hidden or bidi Unicode" step, which prevents sophisticated "Trojan Source" attacks in workflow files.

## 2. Environment Variable Handling
- **Centralization:** There is a central loader in `server/config/runtime.ts`, but it is not consistently used.
- **"Naked" `process.env` Usage:** Found 100+ instances of direct `process.env` usage across the codebase, including in critical logic like OAuth helpers and update registration.
- **Normalization:** Inconsistent application of `normalizeSecret`. While defined in `server/config/runtime.ts`, it is only applied to a few variables (`API_AUTH_TOKEN`, `INBOX_WEBHOOK_SECRET`). Other sensitive variables like `OAUTH_GITHUB_CLIENT_SECRET` or `SECURITY_AUDIT_CHAIN_KEY` are read directly from `process.env` without normalization (e.g., removing quotes or checking for placeholder values).
- **Validation:** There is no strict schema validation (e.g., Zod) for environment variables at startup, which can lead to runtime failures or insecure defaults if variables are misconfigured.

## 3. Hardcoded Credentials
- **Built-in OAuth Credentials:** `server/oauth/helpers.ts` contains hardcoded "BUILTIN" credentials for GitHub and Google.
    - `BUILTIN_GITHUB_CLIENT_ID`: `Iv1.b507a08c87ecfe98`
    - `BUILTIN_GOOGLE_CLIENT_ID`: (Base64 encoded)
    - `BUILTIN_GOOGLE_CLIENT_SECRET`: (Base64 encoded)
- **Status:** While labeled as "fallbacks" for ease of setup, committing client secrets to a repository is generally discouraged unless they are intentionally public "community" credentials.

## 4. Security Audit Mechanisms
- **Log Verification:** `scripts/verify-security-audit-log.mjs` implements a SHA-256 hash-chain verification for security logs, ensuring they are tamper-evident. This is a strong positive finding.

## Recommendations

### Short-Term (Critical)
1.  **Rotate/Remove Built-in Secrets:** If the Google Client Secret is not intended to be public, it should be removed from `server/oauth/helpers.ts` and provided only via environment variables.
2.  **Consolidate Env Access:** Move all `process.env` reads from business logic (routes, helpers) into `server/config/runtime.ts` or a dedicated `env.ts` file.

### Medium-Term (Best Practices)
1.  **Strict Normalization:** Apply `normalizeSecret` to ALL environment variables that are intended to be secrets or keys.
2.  **Schema Validation:** Implement a schema-based validation (e.g., using `zod`) in `server/config/runtime.ts` to ensure all required environment variables are present and correctly formatted at startup.
3.  **Constant-Time Comparisons:** Ensure all secret comparisons (like the one in `directives-inbox-routes.ts`) use `safeSecretEquals` to prevent timing attacks.

## Conclusion
The project has a solid foundation with good CI/CD guards and audit log verification. However, the widespread and inconsistent use of `process.env` and the presence of hardcoded OAuth credentials present a moderate security risk that should be addressed through refactoring and better configuration management.
