## Plan: Fix Bulk Import 404 Error

### Problem
The bulk import preview functionality is returning a 404 error. Investigation revealed that the `BulkImportModal` is receiving an empty `projectId` when opened from the `TaskBoard` component. This empty `projectId` is then sent to the server-side bulk import endpoint, which fails to find a project with an empty ID, resulting in a 404 "project_not_found" error.

### Root Cause
The `TaskBoard` component explicitly sets its internal `bulkImportProjectId` state to an empty string (`""`) just before opening the `BulkImportModal`. Furthermore, the `TaskBoard` itself does not receive a `projectId` prop from its parent (`AppMainLayout`), preventing it from passing a meaningful project ID to the modal.

### Proposed Solution
1.  **Refactor `TaskBoard` to receive a `projectId` prop:** This prop will provide the necessary context about the active project to the `TaskBoard` component.
2.  **Pass the `projectId` from `AppMainLayout` to `TaskBoard`:** `AppMainLayout` will derive the `projectId` from the `tasksForActivePack` that it already manages and passes to `TaskBoard`.
3.  **Update `TaskBoard` to use the `projectId` prop:** The `BulkImportModal` will then receive the correct `projectId` from `TaskBoard`.

### Detailed Plan

#### Step 1: Modify `src/components/TaskBoard.tsx`

**Instruction:** Update the `TaskBoardProps` interface to include `projectId`, modify the `TaskBoard` function signature to accept this prop, remove the redundant `bulkImportProjectId` state, and ensure the `BulkImportModal` receives the correct `projectId`.

**Changes to be made:**

1.  **Add `projectId` to `TaskBoardProps`:**
    Locate `interface TaskBoardProps` and add the following line:
    ```typescript
    projectId: string | null;
    ```

2.  **Update `TaskBoard` function signature:**
    Locate the `export function TaskBoard(...)` declaration and add `projectId` to the destructured props:
    ```typescript
    export function TaskBoard({
      // ...
      subtasks,
      projectId, // Add this line
      onCreateTask,
      // ...
    }: TaskBoardProps) {
    ```

3.  **Remove `bulkImportProjectId` state variable:**
    Locate the `useState` declarations and remove the line:
    ```typescript
    const [bulkImportProjectId, setBulkImportProjectId] = useState<string>("");
    ```

4.  **Modify "Import CSV" button `onClick` handler:**
    Locate the `<button>` element with the title "Bulk import tasks from CSV" and change its `onClick` handler to:
    ```typescript
    onClick={() => {
      setShowBulkImport(true);
    }}
    ```

5.  **Pass `projectId` directly to `BulkImportModal`:**
    Locate the `BulkImportModal` component and change its `projectId` prop to:
    ```typescript
    projectId={projectId || ""}
    ```

#### Step 2: Modify `src/app/AppMainLayout.tsx`

**Instruction:** Derive the `projectId` from the `tasksForActivePack` and pass it as a prop to the `TaskBoard` component.

**Changes to be made:**

1.  **Derive `currentProjectId` using `useMemo`:**
    Add the following `useMemo` hook within the `AppMainLayout` functional component (e.g., near other `useMemo` hooks, before the main `return` statement):
    ```typescript
    const currentProjectId = useMemo(() => {
        if (tasksForActivePack.length > 0 && tasksForActivePack[0].project_id) {
            return tasksForActivePack[0].project_id;
        }
        return null;
    }, [tasksForActivePack]);
    ```

2.  **Pass `currentProjectId` to `TaskBoard` component:**
    Locate the `TaskBoard` component within the `view === "tasks"` block and add the `projectId` prop:
    ```typescript
    <TaskBoard
      // ...
      subtasks={subtasks}
      projectId={currentProjectId} // Pass the derived project ID
      onCreateTask={handleCreateTaskForActivePack}
      // ...
    />
    ```

### Verification Steps

1.  **Compile the project:** Ensure that all changes compile without errors.
2.  **Access the Task Board UI:** Open the application and navigate to the Task Board section.
3.  **Open the Bulk Import Modal:** Click the "Import CSV" button.
4.  **Provide CSV content:** Paste the content of `docs/dummy_task_checker.csv` into the provided text area.
5.  **Initiate Preview:** Click the "Preview" button.
6.  **Verify 404 Resolution:** Confirm that the 404 error no longer occurs and the tasks are correctly displayed in the preview table.
7.  **Check Console for Errors:** Inspect the browser's developer console for any unexpected errors.
