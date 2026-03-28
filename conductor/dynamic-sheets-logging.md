# Dynamic Sheets Logging & System Logs

## Objective
Update the Google Sheets writer to support dynamic platform post logging (including Instagram and LinkedIn) and introduce a unified `System Logs` sheet for tracking all system-level actions.

## Key Files & Context
- `server/connectors/google-sheets/sheets-writer.ts`: Needs updates to `logPublishedPost` to remove hardcoded platform checks, and a new `logSystemEvent` method.
- `server/modules/lifecycle.ts`: Will utilize `logSystemEvent` to track publishing and approval activities.
- `docs/superpowers/MARKETING-SHEETS-SPEC.md`: Will be updated to include the new required tabs.

## Implementation Steps
1. **Dynamic Platform Routing**: Update `SheetsWriter.logPublishedPost` to capitalize the platform name dynamically (e.g., `instagram` -> `Instagram Posts`, `linkedin` -> `LinkedIn Posts`) instead of defaulting to Reddit.
2. **System Logs Method**: Add a `logSystemEvent(subsystem: string, action: string, details: string)` method to `SheetsWriter` that appends rows to a `System Logs` tab.
3. **Wire System Logs**: Update the `ApprovalFlow` in `server/modules/lifecycle.ts` to log events such as `PUBLISH_SUCCESS` to the master log.
4. **Update Specs**: Modify `MARKETING-SHEETS-SPEC.md` to include documentation for the new `Instagram Posts`, `LinkedIn Posts`, and `System Logs` tabs.

## Verification & Testing
- Run the full TypeScript compiler check (`npx tsc`).
- Execute all backend unit tests via `vitest` to ensure no regressions in the `SheetsWriter` or `ApprovalFlow`.
