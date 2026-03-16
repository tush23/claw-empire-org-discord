# Specification: Managed AI Agent Context (3-Tier Architecture)

## 1. Overview
Implement a robust architecture for managing AI agent context as a tiered resource. This system optimizes token usage and persistence by moving data between **Hot** (immediate window), **Warm** (SQLite project ledger), and **Cold** (Vector DB archive) tiers.

## 2. Functional Requirements

### Section 1: Tier 1 – Hot Memory (Immediate Window)
- **Sliding Window:** Maintain the last *N* messages in full detail. Implement a dynamic `N` based on the model's context window.
- **System Prompt Anchoring:** Pin critical project rules (`product.md`, `tech-stack.md`, `workflow.md`) and architecture constraints at the top of the context window.
- **Pruning Logic:** Automatically remove "filler" messages (e.g., "thanks," "okay") while preserving all technical instructions and code snippets.

### Section 2: Tier 2 – Warm Memory (Project Ledger)
- **Structured Source of Truth:** Store project state, goals, and technical decisions in SQLite.
- **Entity Ledger (State File):** Maintain a record of all components, API endpoints, and database schemas. This is the "First Read" upon session start.
- **Progress Tracking:** Maintain a dynamic list of "What we did" vs. "What is next" to prevent repetitive work.
- **Automated Summarization:** Trigger an LLM call to generate a high-level summary of the "Hot Memory" and save it to Tier 2 when compaction occurs.

### Section 3: Tier 3 – Cold Memory (Knowledge Archive)
- **Semantic Search (RAG):** Integrate a local Vector Database (e.g., ChromaDB) for deep historical lookups.
- **Embedding & Chunking:** Implement a strategy to break down massive documentation and 100+ message threads into searchable "chunks."
- **Just-in-Time Injection:** Inject relevant data from Tier 3 into Tier 1 only when a query requires historical context.

### Section 4: Orchestration Logic (Context Flow)
- **Compaction Trigger:** A logic gate that fires when Tier 1 reaches 70% of the token limit. This triggers summarization and moves data to Tier 2 or 3.
- **Conflict Resolution:** Give priority to Tier 1 (live data) over Tier 2 (database) if contradictions arise.
- **Cost Management:** Keep Tier 1 lean and use Tier 3 only for on-demand lookups to minimize token costs and latency.

### Section 5: Implementation Roadmap (Phases)
- **Phase 1: State Persistence:** Create database schemas for "Project Summaries" and "Task Lists".
- **Phase 2: Summarization Loop:** Implement the prompt logic to "summarize this session" before ending or at compaction.
- **Phase 3: Vector Integration:** Connect a Vector DB for RAG capabilities.
- **Phase 4: Handshake Logic:** Automate the movement of data from Chat -> Summary -> Database.

## 3. Acceptance Criteria
- [ ] Tier 2 SQLite schema supports `entity_ledger`, `progress_tracking`, and `project_summaries`.
- [ ] Compaction trigger successfully reduces Tier 1 tokens by 30-50% while preserving a functional summary in Tier 2.
- [ ] Agents can "recall" technical constraints from the Entity Ledger using a new tool.
- [ ] Semantic search in Tier 3 returns relevant historical chunks for queries about "past sessions".
- [ ] "Hot Memory" correctly anchors the System Prompt at the top of all LLM requests.
