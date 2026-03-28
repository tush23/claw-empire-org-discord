# UX Improvements Design Spec — AION Command Center
**Date:** 2026-03-29
**Branch:** feat/aion-rebranding
**Status:** Approved — Ready for Implementation
**Approach:** Option C — Layered Sprint (global frame first, then views)

---

## 0. Codebase Audit Findings (Pre-Implementation Baseline)

Verified state before planning:

| Area | Status | Detail |
|---|---|---|
| `lucide-react` | ✅ Installed (v0.511.0) | UNUSED — zero imports anywhere |
| Fonts | ❌ Missing | No Google Fonts, no `@font-face`. System fonts only. |
| Radix UI | ❌ Not installed | No `@radix-ui/*` packages at all |
| Shadcn components | ⚠️ Custom only | Button/Card/Badge/Input exist but are plain Tailwind wrappers |
| Dialog/Modal | ❌ No Radix | All modals are custom `fixed inset-0` div overlays |
| Tabs | ❌ No Radix | All tabs are custom button arrays |
| Tooltip | ❌ Not installed | No tooltip system |
| Cmd+K palette | ❌ Not installed | `cmdk` not installed, no keyboard navigation |
| DropdownMenu | ❌ No Radix | Native HTML or custom divs |
| ScrollArea | ❌ No Radix | Native CSS overflow |
| Progress | ❌ No Radix | No progress bar components |
| Sidebar icons | ⚠️ Emoji | All 11 nav items use emoji strings |
| Settings tab icons | ⚠️ Emoji | ⚙️🔧🔑🔌📡📦 |
| Decision Inbox icons | ⚠️ Emoji | 🧭🧑‍💼⏱️🧾🤖 |
| OrgFlowWalkthrough icons | ⚠️ Emoji | 📝🎯🤖⚡🔀✅📊 |
| Animation | ✅ CSS only | Tailwind transitions, no framer-motion needed |
| Dashboard widgets | ✅ High polish | 10+ widgets, recharts-like custom, low priority |
| Task board | ✅ Done | Kanban complete |
| Connectors panel | ✅ Done | 4 tabs, full API integration |

---

## 1. Design System Foundation

### 1.1 Typography Stack
Add to `index.html` `<head>`:
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
```

Add to `src/styles/theme.css` `@layer base`:
```css
body {
  font-family: "Sora", "Inter", system-ui, sans-serif;
}
code, pre, .font-mono {
  font-family: "JetBrains Mono", ui-monospace, monospace;
}
```

**Role assignments:**
- `Sora` — headings (`h1`–`h3`), sidebar labels, brand text, card titles
- `Inter` / system-ui — body text, form labels, descriptions
- `JetBrains Mono` — terminal output, CLI logs, code blocks, task IDs

### 1.2 Icon System
**Library:** `lucide-react` (already installed v0.511.0, MIT, tree-shakeable)

**Sidebar icon map** (replace emoji):
| View | Lucide Icon | Import |
|---|---|---|
| office | `LayoutGrid` | lucide-react |
| dashboard | `BarChart3` | lucide-react |
| tasks | `CheckSquare` | lucide-react |
| agents | `Users` | lucide-react |
| skills | `BookOpen` | lucide-react |
| marketing | `Megaphone` | lucide-react |
| connectors | `Plug` | lucide-react |
| org-guide | `Map` | lucide-react |
| docs | `FileText` | lucide-react |
| system-console | `Terminal` | lucide-react |
| settings | `Settings2` | lucide-react |

**Settings tab icon map:**
| Tab | Icon |
|---|---|
| General | `SlidersHorizontal` |
| CLI | `Terminal` |
| OAuth | `KeyRound` |
| API | `Cpu` |
| Gateway | `Globe` |
| Workflow Packs | `Package` |

**Decision Inbox icon map:**
| Use | Icon |
|---|---|
| Modal title | `Bell` |
| Agent/assignee | `Bot` |
| Time | `Clock` |
| Details | `ClipboardList` |
| Directive type | `Zap` |

**OrgFlowWalkthrough step icon map:**
| Step | Icon |
|---|---|
| Create | `PenLine` |
| Assign | `Target` |
| Execute | `Bot` |
| Spawn | `Zap` |
| Delegate | `GitBranch` |
| Complete | `CheckCircle2` |
| Report | `BarChart3` |

**Header/global icons:**
- Search: `Search`
- Notifications/Inbox: `Bell`
- Theme toggle: `Sun` / `Moon`
- Collapse sidebar: `PanelLeftClose` / `PanelLeftOpen`
- Breadcrumb separator: `ChevronRight`
- Close: `X`
- Refresh: `RefreshCw`

### 1.3 New Radix/Shadcn Components to Install
```
pnpm add @radix-ui/react-dialog @radix-ui/react-tabs @radix-ui/react-tooltip
         @radix-ui/react-dropdown-menu @radix-ui/react-scroll-area
         @radix-ui/react-progress @radix-ui/react-select @radix-ui/react-separator
         @radix-ui/react-slot cmdk
```

**New files to scaffold in `src/components/ui/`:**
| File | Radix Base | Replaces |
|---|---|---|
| `Dialog.tsx` | `@radix-ui/react-dialog` | custom `fixed inset-0` overlays |
| `Tabs.tsx` | `@radix-ui/react-tabs` | custom button tab arrays |
| `Tooltip.tsx` | `@radix-ui/react-tooltip` | — (new capability) |
| `DropdownMenu.tsx` | `@radix-ui/react-dropdown-menu` | custom divs |
| `ScrollArea.tsx` | `@radix-ui/react-scroll-area` | native overflow |
| `Progress.tsx` | `@radix-ui/react-progress` | — (new capability) |
| `Select.tsx` | `@radix-ui/react-select` | native `<select>` elements |
| `Separator.tsx` | `@radix-ui/react-separator` | border utilities |
| `Command.tsx` | `cmdk` | — (new capability) |

**Existing custom components to keep as-is** (already well-built):
- `Button.tsx` — keep, already solid
- `Card.tsx` — keep
- `Badge.tsx` — keep
- `Input.tsx` — keep
- `Breadcrumbs.tsx` — keep, minor icon update only

---

## 2. Global Shell

### 2.1 Sidebar Overhaul
**File:** `src/components/Sidebar.tsx`

**Section grouping** (new `WORKSPACE / PERSONNEL / OPERATIONS / SYSTEM` labels):
```
WORKSPACE
  [LayoutGrid]  Office
  [BarChart3]   Dashboard
  [CheckSquare] Tasks

PERSONNEL
  [Users]       Agents
  [BookOpen]    Library

OPERATIONS
  [Megaphone]   Marketing Hub
  [Plug]        Connectors      [badge: pending drafts]
  [Map]         Org Guide
  [FileText]    Docs

SYSTEM
  [Terminal]    Console
  [Settings2]   Settings
```

**Active item styling** (replace current logic, keep same tokens):
```
bg-primary/10 text-primary border-l-2 border-primary rounded-r-lg
```

**Collapsed state:** Icons only, `Tooltip` on hover (needs new `Tooltip.tsx` component).

**Collapse toggle:** Replace `setCollapsed` button text with `PanelLeftClose` / `PanelLeftOpen` Lucide icons.

**Bottom bar:** Replace emoji connection dot with `Wifi` / `WifiOff` Lucide icon. Keep agent count and pending drafts count.

**Section labels:** `text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 px-3 pt-4 pb-1`

### 2.2 Header Polish
**File:** `src/app/AppHeaderBar.tsx`

**Changes:**
- Replace `☰` hamburger emoji with `Menu` Lucide icon
- Replace theme toggle emoji/text with `Sun` / `Moon` Lucide icons
- Add `Search` icon + `⌘K` shortcut hint to search trigger button
- Decision inbox trigger: replace any emoji with `Bell` + animated pulse dot when count > 0

**Cmd+K Command Palette** (new feature, uses `cmdk`):
- Trigger: `Cmd+K` global keyboard shortcut + search button in header
- Component: `src/components/CommandPalette.tsx` using `Command.tsx`
- Commands: navigate to any view, open create task, open settings
- Render inside a `Dialog` with `Command` as content
- Search filters views, agents by name, tasks by title

---

## 3. Component Migrations (Priority Order)

### 3.1 Settings Tabs → Radix Tabs
**File:** `src/components/SettingsPanel.tsx` + `src/components/settings/SettingsTabNav.tsx`

**Change:** Replace custom button array with `Tabs` / `TabsList` / `TabsTrigger` / `TabsContent` from new `Tabs.tsx`.
Each tab trigger shows Lucide icon + label (see §1.2 icon map).

### 3.2 ConnectorsPanel Tabs → Radix Tabs
**File:** `src/components/ConnectorsPanel.tsx`

Same pattern as Settings — replace custom tab button array with `Tabs` component.

### 3.3 AgentDetail Tabs → Radix Tabs
**File:** `src/components/AgentDetail.tsx`

Replace the custom 3-tab button row with `Tabs` component.

### 3.4 DecisionInboxModal → Radix Dialog
**File:** `src/components/DecisionInboxModal.tsx`

**Change:** Replace `fixed inset-0` custom overlay with `Dialog` / `DialogContent` / `DialogHeader` / `DialogTitle`.
- Title row: `Bell` icon + "Decisions Required" + `Badge` with count
- Each decision item: wrapped in `Card` with consistent padding
- Scrollable content: wrapped in `ScrollArea`
- Action buttons: keep existing logic, upgrade to `Button` with Lucide icons

### 3.5 OrgFlowWalkthrough — Step Redesign
**File:** `src/components/org/OrgFlowWalkthrough.tsx`

**Change:** Replace emoji-button nav with a numbered step indicator:
```
 ●━━━━━○━━━━━○━━━━━○
[1]   [2]   [3]   [4]
```
- Active step: `bg-primary text-white rounded-full` + connecting line in `bg-primary/30`
- Inactive: `bg-muted text-muted-foreground border border-border`
- Step content card: keep existing structure, replace emoji icon with Lucide equivalent (see §1.2 map)
- Prev/Next: `Button` with `ChevronLeft` / `ChevronRight` icons

### 3.6 OrgTopologyMap + DepartmentGuide Icon Updates
**Files:** `src/components/org/OrgTopologyMap.tsx`, `src/components/org/DepartmentGuide.tsx`

Replace any emoji icons in these components with Lucide equivalents as encountered.

---

## 4. Design Doc Updates

### 4.1 Update `docs/DESIGN.md`
Full rewrite to reflect actual implemented state + new spec. Sections:
1. Design Philosophy (Emerald-SaaS Command Center)
2. Color System (current HSL tokens from theme.css)
3. Typography (Sora + Inter + JetBrains Mono)
4. Icon System (lucide-react, icon map)
5. UI Architecture (component inventory with Radix notes)
6. Layout Shell (sidebar with section groups, header with Cmd+K)
7. Animation & Feedback (CSS transitions, Tailwind only)
8. Tone & Nomenclature
9. Component Status Table (which are Radix-based vs custom)

### 4.2 Update `conductor/aion-design-spec.md`
Add typography implementation note (fonts now loaded via Google Fonts), add Radix component list, add lucide-react icon map.

---

## 5. Implementation Phases

### Phase 0 — Foundation (No Regressions, Pure Additions)
1. Add Google Fonts to `index.html` (Sora, JetBrains Mono)
2. Add `font-family` rules to `theme.css`
3. Activate `lucide-react` in `Sidebar.tsx` (replace 11 emoji with Lucide icons)
4. Replace emoji in `AppHeaderBar.tsx` (hamburger, theme toggle)

### Phase 1 — Install & Scaffold Radix
5. Install Radix packages + `cmdk`
6. Scaffold `Dialog.tsx`, `Tabs.tsx`, `Tooltip.tsx`, `DropdownMenu.tsx`, `ScrollArea.tsx`, `Progress.tsx`, `Select.tsx`, `Separator.tsx`, `Command.tsx` in `src/components/ui/`

### Phase 2 — Sidebar Full Overhaul
7. Add section group labels (WORKSPACE / PERSONNEL / OPERATIONS / SYSTEM)
8. Add `Tooltip` on collapsed state
9. Replace collapse toggle with Lucide icons
10. Update bottom bar icons (Wifi, agent count)

### Phase 3 — Tab Migrations
11. Migrate `SettingsPanel` / `SettingsTabNav` to Radix Tabs + Lucide icons
12. Migrate `ConnectorsPanel` to Radix Tabs
13. Migrate `AgentDetail` to Radix Tabs

### Phase 4 — Modal Migration
14. Migrate `DecisionInboxModal` to Radix Dialog + ScrollArea
15. Replace emoji icons in Decision Inbox with Lucide

### Phase 5 — OrgFlow + Org Components
16. Redesign `OrgFlowWalkthrough` step indicators
17. Replace Lucide icons in `OrgTopologyMap`, `DepartmentGuide`

### Phase 6 — Cmd+K Command Palette
18. Scaffold `CommandPalette.tsx` (cmdk + Dialog)
19. Wire global `Cmd+K` keyboard shortcut in `App.tsx`
20. Populate commands: view navigation, task creation shortcut, settings shortcut

### Phase 7 — Design Doc Updates
21. Rewrite `docs/DESIGN.md` to reflect actual state
22. Update `conductor/aion-design-spec.md`
23. Commit all docs

---

## 6. What We Are NOT Changing

- Dashboard widgets (already high polish, recharts not needed)
- Task board Kanban (fully implemented, no UX debt)
- Core business logic, API routes, WebSocket events
- existing custom `Button`, `Card`, `Badge`, `Input` (keep as-is)
- Pixel sprite agent avatars (intentional design choice)
- i18n support (touch only what's being refactored)
- Mobile hamburger layout (keep, just replace emoji icon)

---

## 7. Success Criteria

- [ ] Zero emoji icons remain in Sidebar, Header, Settings tabs, Decision Inbox, OrgFlow
- [ ] Sora font renders on all headings / sidebar labels
- [ ] JetBrains Mono renders in terminal / CLI output views
- [ ] Collapsed sidebar shows Lucide icons with Tooltip labels
- [ ] Settings, Connectors, AgentDetail tabs use Radix Tabs
- [ ] DecisionInboxModal uses Radix Dialog with ScrollArea
- [ ] OrgFlowWalkthrough shows numbered step progress indicator
- [ ] Cmd+K opens command palette with view navigation
- [ ] `docs/DESIGN.md` reflects actual implemented system
- [ ] No visual regressions on Dashboard, Task board, Connectors panel
