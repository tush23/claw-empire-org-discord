# Plan: Add Global Log Console

## Objective
Introduce a Global Log Console view in the frontend that reuses the `TerminalPanel` component to show system-wide logs and task activity, accessible regardless of whether a specific task is currently running.

## Rationale
Currently, the log console (`TerminalPanel.tsx`) is only visible for running tasks. By capturing global server logs and adapting the terminal panel, we can provide a persistent system console view for monitoring overall application and agent activity.

## Implementation Steps

### Step 1: Backend System Log File Generation
Update `server/server-main.ts` to intercept standard `console` output.
- Intercept `console.log`, `console.info`, `console.warn`, and `console.error`.
- Pipe these outputs to a new file: `logs/server.log` (using `fs.createWriteStream` with append flags).
- Ensure original console output is maintained.

### Step 2: Global API Endpoint for Terminal
Update `server/modules/routes/ops/terminal/routes.ts`.
- Modify the `GET /api/tasks/:id/terminal` endpoint to handle a special `id` of `"system"`.
- When `id === "system"`:
  - Read from `logs/server.log` instead of a task-specific log file.
  - Query the `task_logs` table without filtering by `task_id` (globally), ordering by `created_at DESC`, to provide a unified stream of agent activity.
  - Omit task-specific interrupts or active sessions.

### Step 3: Frontend `TerminalPanel` Adaptation
Update `src/components/TerminalPanel.tsx` and `src/components/terminal-panel/model.ts`.
- Introduce a boolean prop (e.g., `isGlobal: boolean`) or handle `taskId === "system"`.
- If `isGlobal` is true:
  - Hide the "Intervention Prompt" input and buttons.
  - Hide the "Meeting Minutes" tab since it's a task-specific feature.
  - Adjust styling to indicate it's a global console view.

### Step 4: UI Integration
Update `src/components/Sidebar.tsx` and `src/app/AppMainLayout.tsx`.
- Add a new "System Console" (or "Logs") navigation item to the `Sidebar`.
- Add a corresponding view state in `AppMainLayout.tsx`.
- When the new view is active, render the `TerminalPanel` with `taskId="system"` and `isGlobal={true}` either in the main content area or as a persistent overlay.

## Verification
1. Ensure the backend starts without errors and `logs/server.log` is created.
2. Verify that interacting with the app (e.g., loading pages) appends lines to `logs/server.log`.
3. Open the "System Console" in the UI.
4. Verify the console displays a live feed of the backend terminal output and global `task_logs` events.
5. Verify task-specific terminal views still function normally.