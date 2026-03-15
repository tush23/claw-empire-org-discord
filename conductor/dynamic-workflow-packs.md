# Plan: Dynamic Workflow Packs Management

## Objective
Convert Workflow Packs from a static, hardcoded list into a fully dynamic, user-manageable feature. This will allow users to create, update, and manage custom Workflow Packs through the UI, complete with custom routing rules, prompts, and schemas.

## What is a Workflow Pack?
A **Workflow Pack** is a set of configuration rules that dictates how tasks are processed. It acts as an overarching "template" that affects the workflow by:
1. **Agent & Department Isolation:** Filtering which agents and departments are available or relevant to a specific context (e.g., developers for "development", writers for "novel").
2. **Behavioral Guidelines:** Providing specific prompt presets, QA rules, and output schemas (e.g., requiring test evidence for code, or shot lists for video production).
3. **Auto-Routing:** Defining keywords so that tasks can automatically be assigned to the correct pack (e.g., "fix" -> development).

## Implementation Steps

### Step 1: Loosen Static Types
Update `src/types/index.ts` and `server/modules/workflow/packs/definitions.ts`.
- Remove the strict `as const` array `WORKFLOW_PACK_KEYS` and change `WorkflowPackKey` to `string`.
- Keep the `DEFAULT_WORKFLOW_PACK_SEEDS` purely for initial database seeding.

### Step 2: Backend API Expansion
Update `server/modules/routes/ops/workflow-packs.ts`.
- Add `POST /api/workflow-packs` to create a new workflow pack.
- Ensure the existing `PATCH/PUT /api/workflow-packs/:key` supports full updates (including name, routing keywords, JSON schemas).
- Add `DELETE /api/workflow-packs/:key` to allow removal of custom packs (while protecting default seeds if necessary).

### Step 3: Frontend Types & API Client
Update `src/api/workflow-skills-subtasks.ts`.
- Add client functions: `createWorkflowPack`, `updateWorkflowPack`, `deleteWorkflowPack`.

### Step 4: Frontend UI (Settings Panel)
Create a new management UI, likely inside `src/components/settings/`.
- Create a `WorkflowPacksSettingsTab.tsx` component.
- Display a list of current Workflow Packs.
- Add a form/modal to Create and Edit Workflow Packs (fields for Name, Key, Routing Keywords, Prompt Presets JSON, etc.).
- Integrate this new tab into `SettingsPanel.tsx`.

## Verification
1. Ensure the app builds without type errors after relaxing the `WorkflowPackKey` type.
2. Navigate to the new Workflow Packs settings tab.
3. Create a custom Workflow Pack (e.g., "Data Science") with specific keywords.
4. Verify it saves to the database and appears in the UI.
5. Create a new task with a keyword matching the new pack and verify it automatically routes to the new custom Workflow Pack.