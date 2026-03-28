# Social & Data Hub Phase 6: Cutover & Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finalize the migration and enable "Local-only" mode.

**Architecture:**
- **Storage Mode Control:** Add a UI toggle in Settings to control the storage behavior.
- **Legacy Cleanup:** Remove redundant code and update documentation.

---

### Task 1: Add `STORAGE_MODE` Setting to UI

**Files:**
- Modify: `src/components/settings/GeneralSettingsTab.tsx`
- Modify: `server/config/settings.ts`

- [ ] **Step 1: Add Storage Mode Toggle to Settings**

```tsx
// src/components/settings/GeneralSettingsTab.tsx
const [storageMode, setStorageMode] = useState(settings.storageMode || 'sheets');

<div className="space-y-2">
  <label className="text-xs font-semibold text-slate-400">Marketing Storage Mode</label>
  <select 
    value={storageMode}
    onChange={(e) => updateSetting('storageMode', e.target.value)}
    className="w-full bg-slate-800 border border-slate-700 rounded p-2 text-sm"
  >
    <option value="sheets">Google Sheets Only</option>
    <option value="hybrid">Hybrid (Local + Sheets Sync)</option>
    <option value="local">Local Database Only</option>
  </select>
  <p className="text-[10px] text-slate-500">Choose where marketing calendar and analytics data is stored.</p>
</div>
```

- [ ] **Step 2: Verification - Settings Persistence**

Save the setting and verify it persists in the SQLite `settings` table.

- [ ] **Step 3: Documentation Update**

Create `docs/superpowers/SOCIAL-HUB-GUIDE.md` explaining how to use the new Local Social Hub.

- [ ] **Step 4: Commit Phase 6**
- [ ] **Step 5: Final System Verification**

Run all tests across all phases to ensure the complete system is stable.
