# Plan: Complete Dynamic Query Identification & Discord Formatting

## Identified Issues
1.  **Static Intent Routing:** The system currently relies on hardcoded regex patterns (`shouldTreatDirectChatAsTask` and `isProjectProgressInquiry`) to determine what the user wants. The user requested a "complete dynamic system" to identify query types automatically for any agent.
2.  **Unformatted Progress Reports (Hardcoded Discord Keys):** The Discord embed formatter (`discord-embed-utils.ts`) only looks for specific hardcoded keys (e.g., `TASK DELEGATION`, `PRIORITY`). When the progress report generates its own text (like "Project:", "Total:"), the parser ignores it, resulting in a flat, unreadable block of text in Discord.

## Proposed Solutions

### 1. Dynamic LLM Intent Classification (`server/modules/routes/collab/direct-chat-handlers.ts`)
*   **Action:** We will replace the rigid regex checks with a fast LLM classification call (using `runAgentOneShot`) at the start of `scheduleAgentReply`.
*   **Logic:** When a message arrives, the LLM will classify the user's intent into predefined categories: `progress_report`, `task_delegation`, or `casual_chat`.
*   **Result:** The system will dynamically understand natural language requests ("how's the marketing team doing?", "give me an update") and route them accurately without depending on exact keywords.

### 2. Fully Dynamic Discord Embed Parser (`server/modules/services/discord-embed-utils.ts`)
*   **Action:** Remove the hardcoded `keys` array.
*   **Logic:** Implement a dynamic regex (e.g., `/^\s*\*?([A-Z\s]+)\*?:\s*(.*)$/gm`) that detects *any* uppercase label followed by a colon (e.g., `STATUS:`, `CURRENT BLOCKERS:`, `KEY RESULTS:`).
*   **Result:** Any structured data output by any agent (or our internal progress system) will be automatically converted into beautiful Discord Embed Fields, ensuring perfectly formatted messages regardless of the context.

### 3. Progress Report Markdown Alignment (`server/modules/routes/collab/direct-chat-progress-summary.ts`)
*   **Action:** Update the string templates in `buildProjectProgressSummary`.
*   **Logic:** Change the text from `- Project: name` to `PROJECT: name`, `STATUS SUMMARY: ...`, etc.
*   **Result:** This ensures the new dynamic Discord parser instantly recognizes the progress data and formats it into distinct embed fields, solving the "unreadable format" issue.

## Verification
-   Send a natural language progress inquiry (e.g., "What's the status?") and verify the LLM routes it to the progress summary flow.
-   Verify the resulting Discord message separates the Project name, Total Tasks, and Updates into distinct, readable embed fields instead of a single text block.