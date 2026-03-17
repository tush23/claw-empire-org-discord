# Implementation Plan: Managed AI Agent Context (3-Tier Architecture)

## Phase 1: State Persistence (Tier 2 - Warm Memory) [checkpoint: 56f2ead]
Goal: Create a structured database schema to store project summaries, task lists, and the "Entity Ledger" for the AI agents.

- [x] Task: Create SQLite schema for `ProjectSummaries` and `EntityLedger` tables. 316bc7b
- [x] Task: Implement `PersistenceService` in Express to CRUD Tier 2 data. 1eaa38e
- [x] Task: Create a TDD test for the `PersistenceService` to ensure correct state storage and retrieval. 1eaa38e
- [x] Task: Implement `get_project_summary` and `get_entity_ledger` tools for AI agents. 452a318
- [x] Task: Conductor - User Manual Verification 'Phase 1: State Persistence' (Protocol in workflow.md) 56f2ead

## Phase 2: Hot Memory & Summarization Loop (Tier 1 - Hot Memory)
Goal: Implement the "Immediate Window" with a sliding window, rule anchoring, and automated summarization.

- [ ] Task: Implement a `SlidingWindowService` that manages the last *N* messages and anchors rules from `product.md`, `tech-stack.md`, and `workflow.md`.
- [ ] Task: Create pruning logic to remove "filler" messages from Tier 1.
- [ ] Task: Write TDD tests for `SlidingWindowService` ensuring correct anchoring and pruning.
- [ ] Task: Implement the "Summarization Loop" that calls the LLM to summarize Tier 1 into a Tier 2 entry.
- [ ] Task: Conductor - User Manual Verification 'Phase 2: Hot Memory' (Protocol in workflow.md)

## Phase 3: Vector Integration (Tier 3 - Cold Memory)
Goal: Integrate a local vector database for RAG capabilities and semantic search of historical data.

- [ ] Task: Integrate `ChromaDB` (or a similar local-first alternative) into the Express backend.
- [ ] Task: Implement document chunking and embedding logic for Tier 3 storage.
- [ ] Task: Create a `search_archive` tool that performs semantic search against the vector database.
- [ ] Task: Write integration tests for the `VectorSearchService` to verify relevant retrieval.
- [ ] Task: Conductor - User Manual Verification 'Phase 3: Vector Integration' (Protocol in workflow.md)

## Phase 4: Orchestration & Handshake Logic (The "Brain")
Goal: Automate the flow of data between all tiers based on token thresholds and context relevance.

- [ ] Task: Implement a `CompactionOrchestrator` that monitors Tier 1 token usage and triggers the Tier 1 -> Tier 2/3 flow at 70% capacity.
- [ ] Task: Implement conflict resolution logic to prioritize live data (Tier 1) over historical summaries (Tier 2).
- [ ] Task: Integrate the "Handshake Logic" into the core agent loop, ensuring agents load the "Project Ledger" (Tier 2) upon every session start.
- [ ] Task: Write end-to-end tests for the full context flow (compaction, storage, and retrieval).
- [ ] Task: Conductor - User Manual Verification 'Phase 4: Handshake Logic' (Protocol in workflow.md)
