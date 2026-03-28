# AION UI/UX Design Guide

> **Brand:** AION — Autonomous Intelligent Organizational Network
> **Theme:** Emerald-SaaS Command Center
> **Stack:** React 19, Tailwind CSS v4, Radix UI (Shadcn), `lucide-react`

---

## 1. Design Philosophy

AION is built on the **Emerald-SaaS** aesthetic — a professional enterprise command center for AI organizational management. The interface prioritizes data density, visual hierarchy, and structural symmetry over decoration.

- **High Contrast & Precision:** Clean white (light) or deep charcoal (dark) surfaces with emerald accents on critical actions and live data.
- **Atomic Structure:** UI built from standardized primitives (`src/components/ui/`) using Radix UI for accessibility and Tailwind for styling.
- **Command Shell:** Collapsible sidebar with section grouping and a contextual header with breadcrumb navigation and Cmd+K omni-search.
- **Professional Icons:** `lucide-react` throughout — no emoji in structural UI. Emojis permitted only in user-generated content (agent names, department slugs).

---

## 2. Color System (HSL Tokens)

Defined in `src/styles/theme.css`. Full light/dark mode via `.dark` class on `<html>`.

### Core Surface Tokens
| Token | Light | Dark | Role |
|---|---|---|---|
| `--background` | `0 0% 100%` | `240 10% 4%` | Main workspace surface |
| `--foreground` | `240 10% 4%` | `0 0% 98%` | Primary text |
| `--card` | `0 0% 100%` | `240 10% 4%` | Elevated container surface |
| `--muted` | `240 5% 96%` | `240 4% 16%` | Secondary backgrounds |
| `--sidebar` | `240 5% 98%` | `240 10% 2%` | Navigation surface |

### Brand & Status Tokens
| Token | Value | Usage |
|---|---|---|
| `--primary` | `142 70% 45%` (Emerald) | Primary CTAs, active states, brand marks |
| `--destructive` | `0 84% 60%` (Red) | Errors, stop actions, destructive ops |
| `--border` | `240 6% 90%` (L) / `240 4% 16%` (D) | Container outlines, separators |
| `--ring` | `142 70% 45%` | Focus rings (same as primary) |

---

## 3. Typography

Loaded via Google Fonts in `index.html`.

| Font | Weight | Role |
|---|---|---|
| `Sora` | 400, 600, 700, 800 | Headings, sidebar labels, brand marks, card titles |
| `Inter` / system-ui | 400, 500 | Body text, form labels, descriptions |
| `JetBrains Mono` | 400, 500 | Terminal output, CLI logs, code blocks, task IDs |

**Scale:** 8px grid alignment. Body `text-sm` (14px) baseline.

---

## 4. Icon System

**Library:** `lucide-react` v0.511.0 (MIT, tree-shakeable, 1400+ icons)

All structural UI icons must use `lucide-react`. Emoji are only acceptable in user-configurable fields (e.g. agent emoji picker, department color emoji).

### Sidebar Navigation Icons
| View | Icon | Component |
|---|---|---|
| Office | `LayoutGrid` | `lucide-react` |
| Dashboard | `BarChart3` | `lucide-react` |
| Tasks | `CheckSquare` | `lucide-react` |
| Agents | `Users` | `lucide-react` |
| Library (Skills) | `BookOpen` | `lucide-react` |
| Marketing Hub | `Megaphone` | `lucide-react` |
| Connectors | `Plug` | `lucide-react` |
| Org Guide | `Map` | `lucide-react` |
| Docs | `FileText` | `lucide-react` |
| System Console | `Terminal` | `lucide-react` |
| Settings | `Settings2` | `lucide-react` |

### Settings Tab Icons
| Tab | Icon |
|---|---|
| General | `SlidersHorizontal` |
| CLI | `Terminal` |
| OAuth | `KeyRound` |
| API | `Cpu` |
| Gateway | `Globe` |
| Workflow Packs | `Package` |

### Global UI Icons
| Role | Icon |
|---|---|
| Search / Cmd+K | `Search` |
| Notifications | `Bell` |
| Theme (light) | `Sun` |
| Theme (dark) | `Moon` |
| Sidebar expand | `PanelLeftOpen` |
| Sidebar collapse | `PanelLeftClose` |
| Breadcrumb sep | `ChevronRight` |
| Close | `X` |
| Connected | `Wifi` |
| Disconnected | `WifiOff` |
| Agent/Bot | `Bot` |
| Mobile menu | `Menu` |

---

## 5. UI Architecture (Component Inventory)

Components live in `src/components/ui/`. Two tiers:

### Tier 1 — Custom Tailwind Primitives (keep as-is)
These are well-built, don't replace them:
| Component | File | Notes |
|---|---|---|
| `Button` | `ui/Button.tsx` | 6 variants, 4 sizes, `active:scale-95` |
| `Card` | `ui/Card.tsx` | Header/Content/Footer slots |
| `Badge` | `ui/Badge.tsx` | 5 semantic variants |
| `Input` | `ui/Input.tsx` | Theme-aware |
| `Breadcrumbs` | `ui/Breadcrumbs.tsx` | View-aware, i18n |

### Tier 2 — Radix UI (Shadcn-style, to be scaffolded)
These use `@radix-ui/*` for accessibility and composability:
| Component | File | Radix Base | Replaces |
|---|---|---|---|
| `Dialog` | `ui/Dialog.tsx` | `@radix-ui/react-dialog` | Custom `fixed inset-0` overlays |
| `Tabs` | `ui/Tabs.tsx` | `@radix-ui/react-tabs` | Custom button tab arrays |
| `Tooltip` | `ui/Tooltip.tsx` | `@radix-ui/react-tooltip` | None (new) |
| `DropdownMenu` | `ui/DropdownMenu.tsx` | `@radix-ui/react-dropdown-menu` | Custom divs |
| `ScrollArea` | `ui/ScrollArea.tsx` | `@radix-ui/react-scroll-area` | Native overflow |
| `Progress` | `ui/Progress.tsx` | `@radix-ui/react-progress` | None (new) |
| `Select` | `ui/Select.tsx` | `@radix-ui/react-select` | Native `<select>` |
| `Separator` | `ui/Separator.tsx` | `@radix-ui/react-separator` | Border utilities |
| `Command` | `ui/Command.tsx` | `cmdk` | None (new — Cmd+K) |

---

## 6. Layout Shell

### Sidebar (Collapsible)
- **Expanded:** 240px — Logo, section labels, icon + label nav items, status bar
- **Collapsed:** 64px — Logo icon, icons only with `Tooltip` labels on hover
- **Sections:** `WORKSPACE` | `PERSONNEL` | `OPERATIONS` | `SYSTEM`
- **Section label style:** `text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground/40`
- **Active item:** `bg-primary/10 text-primary border-l-2 border-primary rounded-r-lg`
- **Persistence:** `collapsed` state in `localStorage`
- **Bottom bar:** `Wifi`/`WifiOff` icon + working agent count + pending drafts badge

### Header (Contextual)
- **Breadcrumbs:** `AION` `›` `{Current View}` using `ChevronRight`
- **Search trigger:** `Search` icon + `⌘K` label — opens `CommandPalette`
- **Inbox bell:** `Bell` icon with animated pulse badge when decisions pending
- **Theme toggle:** `Sun` / `Moon` icons
- **Mobile:** `Menu` icon hamburger

### Command Palette (Cmd+K)
- **Trigger:** `Cmd+K` global shortcut + header search button
- **Component:** `src/components/CommandPalette.tsx` (cmdk + Dialog)
- **Commands:** Navigate to any view, create task, open settings, search agents by name

---

## 7. Animation & Feedback

CSS-only — no JS animation libraries. Tailwind transition utilities only.

| Animation | Usage | CSS |
|---|---|---|
| `pulse` | Status dots, pending badges | `animate-pulse` |
| `shimmer` | Loading states | `animate-pulse` on skeleton divs |
| `scale-active` | Button clicks | `active:scale-95` |
| Slide transitions | Sidebar collapse | `transition-all duration-300` |
| Fade | Modal overlays | `animate-in fade-in` (Radix built-in) |

---

## 8. Tone & Nomenclature

AION communicates as a **Professional AI Infrastructure Platform**.

| Old (Claw-Empire) | New (AION) |
|---|---|
| CEO / Boss | Director / System Lead |
| Empire / Company | Organization / Network |
| Agents | Autonomous Units / Network Nodes |
| Tasks / Jobs | Missions / Directives |
| Office | Command Center |
| Workers | Network Nodes |

---

## 9. Component Status Reference

Quick reference for developers: what's done, what's Radix, what needs work.

| Component | Status | Notes |
|---|---|---|
| Sidebar | ⚠️ Icons need migration | Lucide icons replacing emoji — see Phase 2 |
| AppHeaderBar | ⚠️ Minor polish | Emoji → Lucide, add Cmd+K trigger |
| Dashboard | ✅ High polish | 10+ widgets, leave alone |
| TaskBoard | ✅ Complete | Kanban, filters, modals |
| AgentDetail | ⚠️ Tabs migration | Switch to Radix Tabs |
| SettingsPanel | ⚠️ Tabs + icons | Radix Tabs + Lucide icons |
| ConnectorsPanel | ⚠️ Tabs migration | Radix Tabs |
| DecisionInboxModal | ⚠️ Dialog migration | Radix Dialog + ScrollArea |
| OrgFlowWalkthrough | ⚠️ Step redesign | Numbered step indicator |
| CommandPalette | ❌ Not built | New — cmdk + Dialog |
| MarketingHub | ✅ Done | Leave alone |
