# Phase 4 Re-Audit: System Edge Cases & Hidden Data Loss Risks

## 1. Discord Embed API Limit Violations (Data Loss Risk)
**Issue:** While we switched to Discord Embeds and increased the chunk limit to 4000, we missed Discord's strict structural limits for Embeds:
- **Field Value Limit:** Embed fields (`value`) have a hard maximum of **1024 characters**. If our regex extracts a `TASK:` or `CRITERIA:` block that is longer than 1024 characters, the Discord API will reject the request with a `400 Bad Request`, causing silent data loss.
- **Field Name Limit:** Embed fields (`name`) have a max of **256 characters**.
- **Fix Required:** Update `discord-embed-utils.ts` to enforce a hard cap of 1024 characters on extracted field values. If a matched value exceeds this, it should be truncated with an ellipsis, or the excess should spill back into the main description.

## 2. Missing Send-Side Rate Limiting (429 Handling)
**Issue:** We added robust exponential backoff for *fetching* messages in `discord-receiver.ts`. However, the *sending* mechanism (`sendDiscordMessage` in `client.ts`) has no rate-limit handling. If Discord issues a `429 Too Many Requests` when the agent tries to reply, `sendDiscordMessage` simply throws an error, the task completes, and the message is permanently lost.
**Fix Required:** Implement a retry-with-backoff wrapper around the `fetch` call inside `sendDiscordMessage` that respects the `retry_after` header provided by Discord.

## 3. Destructive Context Truncation
**Issue:** In `PromptEnrichmentService`, memories are hard-sliced at 600 characters (`slice(0, 600) + "...[truncated]"`). 
- If a memory contains a JSON block, it will be left unclosed (`{"key": "va...`).
- If it contains a markdown code block, it will be left open, bleeding into the rest of the system prompt and confusing the LLM.
**Fix Required:** Implement a `safeTruncate` utility that checks for unclosed backticks (```) or brackets and either trims before the block starts or gracefully closes them.

## 4. `agent_learning_patterns` is still Dark Data
**Issue:** The database contains an `agent_learning_patterns` table meant for persistent agent instructions. It is still not queried or injected by the `PromptEnrichmentService`.
**Fix Required:** Add a query to fetch the agent's learning patterns and append them to the `[Core Memories]` block in the enriched context.

## Action Plan
1. **Patch Discord Utility:** Add 1024-character safety limits to Embed fields.
2. **Patch Gateway Client:** Add `retry-after` logic to `sendDiscordMessage`.
3. **Patch Prompt Enrichment:** Implement `safeTruncate` and inject `agent_learning_patterns`.
