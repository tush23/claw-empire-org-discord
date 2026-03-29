# UX Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform AION's UI from emoji-driven custom components to a professional Radix UI + lucide-react design system.

**Architecture:** Layered migration across 6 phases: Foundation (Fonts/Icons), Scaffolding (Radix Primitives), Sidebar Overhaul, Tab Migrations, Modal Migration, and Command Palette Integration.

**Tech Stack:** React 19, Tailwind CSS v4, `lucide-react`, `@radix-ui/*`, `cmdk`, Google Fonts (Sora + JetBrains Mono).

---

## Phase 0: Foundation (Typography & Initial Icons)

### Task 1: Load Google Fonts & Update Theme
**Files:**
- Modify: `index.html`
- Modify: `src/styles/theme.css`

- [ ] **Step 1: Add Google Fonts to index.html**
Add preconnects and the stylesheet link for `Sora` and `JetBrains Mono` before the `</head>` tag.
- [ ] **Step 2: Update font-family in theme.css**
Update `@layer base` to set `Sora` as the primary font and `JetBrains Mono` for code/mono elements.
- [ ] **Step 3: Verify build**
Run: `pnpm build` (Expected: Success)
- [ ] **Step 4: Commit**
`git commit -m "feat(ux): load Sora and JetBrains Mono fonts"`

### Task 2: Replace Sidebar Emoji Icons
**Files:**
- Modify: `src/components/Sidebar.tsx`

- [ ] **Step 1: Import Lucide icons and update NAV_ITEMS**
Replace emoji strings with Lucide components (e.g., `LayoutGrid` for office, `Users` for agents).
- [ ] **Step 2: Update rendering logic**
Change `{item.icon}` to `<item.icon className="w-4 h-4" />`.
- [ ] **Step 3: Commit**
`git commit -m "feat(ux): replace sidebar emoji with Lucide icons"`

---

## Phase 1: Radix Scaffolding

### Task 3: Install Dependencies
- [ ] **Step 1: Install Radix UI and cmdk**
`pnpm add @radix-ui/react-dialog @radix-ui/react-tabs @radix-ui/react-tooltip @radix-ui/react-scroll-area @radix-ui/react-separator cmdk`

### Task 4: Scaffold UI Primitives
**Files:**
- Create: `src/components/ui/Dialog.tsx`
- Create: `src/components/ui/Tabs.tsx`
- Create: `src/components/ui/Tooltip.tsx`
- Create: `src/components/ui/ScrollArea.tsx`
- Create: `src/components/ui/Separator.tsx`

- [ ] **Step 1: Create each primitive using Radix base**
- [ ] **Step 2: Verify TypeScript**
`pnpm tsc --noEmit`
- [ ] **Step 3: Commit**
`git commit -m "feat(ui): add Radix UI primitives"`

---

## Phase 2: Shell Overhaul

### Task 5: Sidebar Visual Hierarchy
**Files:**
- Modify: `src/components/Sidebar.tsx`

- [ ] **Step 1: Add NAV_SECTIONS grouping**
Group views into WORKSPACE, PERSONNEL, OPERATIONS, and SYSTEM.
- [ ] **Step 2: Add Tooltips for collapsed state**
Wrap nav items in Radix `Tooltip`.
- [ ] **Step 3: Commit**
`git commit -m "feat(ux): sidebar section grouping and tooltips"`

### Task 6: Header Modernization
**Files:**
- Modify: `src/app/AppHeaderBar.tsx`

- [ ] **Step 1: Replace ☰ and emoji buttons with Lucide**
- [ ] **Step 2: Add Cmd+K Search trigger button**
- [ ] **Step 3: Commit**
`git commit -m "feat(ux): modernize header icons and add search trigger"`

---

## Phase 4: Tab & Modal Migrations

### Task 7: Migrate Settings & Connectors to Radix Tabs
**Files:**
- Modify: `src/components/SettingsPanel.tsx`
- Modify: `src/components/ConnectorsPanel.tsx`

- [ ] **Step 1: Replace custom tab state with Radix <Tabs>**
- [ ] **Step 2: Update SettingsTabNav to use Lucide icons**
- [ ] **Step 3: Commit**
`git commit -m "feat(ux): migrate settings and connectors to Radix Tabs"`

### Task 8: DecisionInbox Modal Migration
**Files:**
- Modify: `src/components/DecisionInboxModal.tsx`

- [ ] **Step 1: Replace Card-based modal with Radix <Dialog>**
- [ ] **Step 2: Use <ScrollArea> for item list**
- [ ] **Step 3: Replace kind emojis with Lucide status icons**
- [ ] **Step 4: Commit**
`git commit -m "feat(ux): migrate DecisionInbox to Radix Dialog"`

---

## Phase 4: Command Palette

### Task 9: Implement Cmd+K Palette
**Files:**
- Create: `src/components/CommandPalette.tsx`
- Modify: `src/App.tsx`

- [ ] **Step 1: Build CommandPalette using cmdk**
- [ ] **Step 2: Wire global keyboard listener in App.tsx**
- [ ] **Step 3: Commit**
`git commit -m "feat(ux): implement Cmd+K command palette"`
