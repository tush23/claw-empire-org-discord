# UX Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform AION's UI from emoji-driven custom components to a professional Radix UI + lucide-react design system while maintaining full functionality and zero regressions.

**Architecture:** Layered sprint — Phase 0 adds zero-dep wins (fonts, icons), Phase 1 installs and scaffolds Radix primitives, Phases 2–6 migrate each surface area in priority order. Existing custom Button/Card/Badge/Input are kept as-is.

**Tech Stack:** React 19, Tailwind CSS v4, `lucide-react` (already installed), `@radix-ui/*` (to install), `cmdk` (to install), Google Fonts (Sora + JetBrains Mono)

**Verification method:** `pnpm tsc --noEmit` after each task confirms no TypeScript errors. `pnpm dev` for visual spot-check at phase boundaries.

**Spec:** `docs/superpowers/specs/2026-03-29-ux-improvements-design.md`

---

## File Map

| File | Action | Phase |
|---|---|---|
| `index.html` | Modify — add Google Fonts link tags | 0 |
| `src/styles/theme.css` | Modify — add font-family rules | 0 |
| `src/components/Sidebar.tsx` | Modify — replace emoji with Lucide + section groups + Tooltip | 0, 2 |
| `src/app/AppHeaderBar.tsx` | Modify — replace emoji with Lucide icons, add Cmd+K trigger | 0, 6 |
| `src/components/ui/Dialog.tsx` | Create — Radix Dialog primitive | 1 |
| `src/components/ui/Tabs.tsx` | Create — Radix Tabs primitive | 1 |
| `src/components/ui/Tooltip.tsx` | Create — Radix Tooltip primitive | 1 |
| `src/components/ui/ScrollArea.tsx` | Create — Radix ScrollArea primitive | 1 |
| `src/components/ui/Separator.tsx` | Create — Radix Separator primitive | 1 |
| `src/components/ui/Command.tsx` | Create — cmdk Command primitive | 1 |
| `src/components/settings/SettingsTabNav.tsx` | Modify — Radix Tabs + Lucide icons | 3 |
| `src/components/ConnectorsPanel.tsx` | Modify — Radix Tabs for 4-tab navigation | 3 |
| `src/components/AgentDetail.tsx` | Modify — Radix Tabs for info/tasks/alba | 3 |
| `src/components/DecisionInboxModal.tsx` | Modify — Radix Dialog + ScrollArea + Lucide icons | 4 |
| `src/components/org/OrgFlowWalkthrough.tsx` | Modify — numbered step indicator, Lucide icons | 5 |
| `src/components/org/OrgTopologyMap.tsx` | Modify — replace any emoji icons with Lucide | 5 |
| `src/components/org/DepartmentGuide.tsx` | Modify — replace any emoji icons with Lucide | 5 |
| `src/components/CommandPalette.tsx` | Create — cmdk + Dialog command palette | 6 |
| `src/App.tsx` | Modify — add Cmd+K global keyboard handler + CommandPalette | 6 |

---

## Phase 0 — Foundation (Zero Regressions, Pure Additions)

### Task 1: Load Google Fonts

**Files:**
- Modify: `index.html`
- Modify: `src/styles/theme.css`

- [ ] **Step 1: Add Google Fonts preconnects and stylesheet to index.html**

Open `index.html`. The current `<head>` has no font links. Add immediately before `</head>`:

```html
<!doctype html>
<html lang="ko">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AION - Autonomous Intelligent Organizational Network</title>
    <link rel="icon" type="image/svg+xml" href="/aion-logo.svg" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Sora:wght@400;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
  </head>
  <body class="antialiased transition-colors duration-300">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Add font-family rules to theme.css**

Open `src/styles/theme.css`. In the second `@layer base` block (the one with `*` and `body` rules), add font-family declarations:

```css
@layer base {
  * {
    border-color: hsl(var(--border));
  }
  body {
    background-color: hsl(var(--background));
    color: hsl(var(--foreground));
    font-feature-settings: "rlig" 1, "calt" 1;
    font-family: "Sora", "Inter", system-ui, sans-serif;
  }
  code, pre, kbd, .font-mono {
    font-family: "JetBrains Mono", ui-monospace, "Fira Code", monospace;
  }
}
```

- [ ] **Step 3: Verify TypeScript still compiles**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add index.html src/styles/theme.css
git commit -m "feat(ux): load Sora + JetBrains Mono via Google Fonts"
```

---

### Task 2: Replace Sidebar Emoji with Lucide Icons

**Files:**
- Modify: `src/components/Sidebar.tsx`

- [ ] **Step 1: Update NAV_ITEMS type to accept Lucide icon components**

Open `src/components/Sidebar.tsx`. The file currently imports nothing from lucide-react.

Replace the top of the file (imports + NAV_ITEMS definition):

```tsx
import { useState } from "react";
import {
  LayoutGrid,
  BarChart3,
  CheckSquare,
  Users,
  BookOpen,
  Megaphone,
  Plug,
  Map,
  FileText,
  Terminal,
  Settings2,
} from "lucide-react";
import type { Department, Agent, CompanySettings } from "../types";
import { useI18n, localeName } from "../i18n";

type View = "office" | "agents" | "dashboard" | "tasks" | "skills" | "settings" | "system-console" | "connectors" | "org-guide" | "docs" | "marketing";

type NavIcon = React.ComponentType<{ className?: string; size?: number }>;

interface NavItem {
  view: View;
  icon: NavIcon;
  sprite?: string;
}

const NAV_ITEMS: NavItem[] = [
  { view: "office",          icon: LayoutGrid },
  { view: "dashboard",       icon: BarChart3 },
  { view: "tasks",           icon: CheckSquare },
  { view: "agents",          icon: Users },
  { view: "skills",          icon: BookOpen },
  { view: "marketing",       icon: Megaphone },
  { view: "connectors",      icon: Plug },
  { view: "org-guide",       icon: Map },
  { view: "docs",            icon: FileText },
  { view: "system-console",  icon: Terminal },
  { view: "settings",        icon: Settings2 },
];
```

- [ ] **Step 2: Update icon rendering in the nav item JSX**

Find the section in Sidebar.tsx that renders each nav item's icon. It currently renders `{item.icon}` as a string (emoji). Replace with a component render.

Find the JSX that maps over NAV_ITEMS and renders the icon. It will look like:
```tsx
<span>{item.icon}</span>
```
or similar. Replace with:
```tsx
<item.icon className="w-4 h-4 shrink-0" />
```

- [ ] **Step 3: Run TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Spot-check visually**

```bash
pnpm dev
```
Open `http://localhost:5173`. Sidebar should show clean Lucide icons instead of emoji.

- [ ] **Step 5: Commit**

```bash
git add src/components/Sidebar.tsx
git commit -m "feat(ux): replace sidebar emoji with lucide-react icons"
```

---

### Task 3: Replace Header Emoji with Lucide Icons

**Files:**
- Modify: `src/app/AppHeaderBar.tsx`

- [ ] **Step 1: Add Lucide imports to AppHeaderBar**

Open `src/app/AppHeaderBar.tsx`. Add the following imports from lucide-react (add alongside existing imports):

```tsx
import { Menu, Sun, Moon, Search, Bell } from "lucide-react";
```

- [ ] **Step 2: Replace hamburger emoji**

Find the mobile hamburger button — it currently renders `☰`. Replace:
```tsx
// Before (find this pattern):
<button ... >☰</button>

// After:
<button ... >
  <Menu className="w-5 h-5" />
</button>
```

- [ ] **Step 3: Replace theme toggle emoji/text**

Find the theme toggle button. It currently uses text or emoji for sun/moon states. Replace:
```tsx
// The toggle renders based on dark mode state. Replace inner content with:
{isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
```
Note: the exact variable name for dark state may differ — check the file for the theme toggle button and adapt the condition accordingly.

- [ ] **Step 4: Add search trigger button (Cmd+K hint)**

Find the header action buttons area. Add a search trigger button before the decision inbox button:
```tsx
<button
  onClick={() => {/* wired in Task 17 */}}
  id="cmd-k-trigger"
  className="hidden md:flex items-center gap-2 px-3 h-8 rounded-lg border border-border bg-muted/50 text-xs text-muted-foreground hover:bg-muted transition-colors"
>
  <Search className="w-3.5 h-3.5" />
  <span>Search</span>
  <kbd className="ml-1 px-1.5 py-0.5 text-[10px] font-mono bg-background border border-border rounded">⌘K</kbd>
</button>
```

- [ ] **Step 5: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 6: Commit**

```bash
git add src/app/AppHeaderBar.tsx
git commit -m "feat(ux): replace header emoji with lucide icons, add cmd+k trigger"
```

---

## Phase 1 — Install & Scaffold Radix Primitives

### Task 4: Install Radix Packages

**Files:**
- Modify: `package.json` (via pnpm)

- [ ] **Step 1: Install all Radix packages and cmdk**

```bash
pnpm add @radix-ui/react-dialog @radix-ui/react-tabs @radix-ui/react-tooltip @radix-ui/react-dropdown-menu @radix-ui/react-scroll-area @radix-ui/react-progress @radix-ui/react-select @radix-ui/react-separator @radix-ui/react-slot cmdk
```

Expected output: packages installed, `pnpm-lock.yaml` updated.

- [ ] **Step 2: Verify install**

```bash
node -e "require('./node_modules/@radix-ui/react-dialog/dist/index.cjs'); console.log('ok')"
```
Expected: `ok`

- [ ] **Step 3: Commit lockfile**

```bash
git add package.json pnpm-lock.yaml
git commit -m "chore: install radix-ui primitives and cmdk"
```

---

### Task 5: Scaffold Dialog Component

**Files:**
- Create: `src/components/ui/Dialog.tsx`

- [ ] **Step 1: Create Dialog.tsx**

Create `src/components/ui/Dialog.tsx` with the following content:

```tsx
import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className = "", ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={`fixed inset-0 z-50 bg-background/70 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 ${className}`}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

interface DialogContentProps extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  showClose?: boolean;
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className = "", children, showClose = true, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={`fixed left-[50%] top-[50%] z-50 translate-x-[-50%] translate-y-[-50%] w-full max-w-lg bg-card border border-border rounded-2xl shadow-2xl shadow-black/20 p-6 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 ${className}`}
      {...props}
    >
      {children}
      {showClose && (
        <DialogClose className="absolute right-4 top-4 rounded-lg p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors">
          <X className="h-4 w-4" />
          <span className="sr-only">Close</span>
        </DialogClose>
      )}
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className = "", ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`flex flex-col gap-1.5 mb-4 ${className}`} {...props} />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className = "", ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={`flex items-center justify-end gap-2 mt-4 pt-4 border-t border-border ${className}`} {...props} />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className = "", ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={`text-base font-bold text-foreground leading-tight ${className}`}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className = "", ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={`text-sm text-muted-foreground ${className}`}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/ui/Dialog.tsx
git commit -m "feat(ui): add Radix Dialog component"
```

---

### Task 6: Scaffold Tabs Component

**Files:**
- Create: `src/components/ui/Tabs.tsx`

- [ ] **Step 1: Create Tabs.tsx**

```tsx
import * as React from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

const Tabs = TabsPrimitive.Root;

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className = "", ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={`inline-flex items-center gap-0.5 rounded-xl bg-muted p-1 ${className}`}
    {...props}
  />
));
TabsList.displayName = TabsPrimitive.List.displayName;

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className = "", ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider transition-all disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-primary data-[state=active]:shadow-sm text-muted-foreground hover:text-foreground ${className}`}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className = "", ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={`mt-4 focus-visible:outline-none ${className}`}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/ui/Tabs.tsx
git commit -m "feat(ui): add Radix Tabs component"
```

---

### Task 7: Scaffold Tooltip Component

**Files:**
- Create: `src/components/ui/Tooltip.tsx`

- [ ] **Step 1: Create Tooltip.tsx**

```tsx
import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";

const TooltipProvider = TooltipPrimitive.Provider;
const Tooltip = TooltipPrimitive.Root;
const TooltipTrigger = TooltipPrimitive.Trigger;

const TooltipContent = React.forwardRef<
  React.ElementRef<typeof TooltipPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>
>(({ className = "", sideOffset = 6, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={`z-50 overflow-hidden rounded-lg border border-border bg-foreground px-3 py-1.5 text-[11px] font-semibold text-background shadow-md animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 ${className}`}
      {...props}
    />
  </TooltipPrimitive.Portal>
));
TooltipContent.displayName = TooltipPrimitive.Content.displayName;

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/ui/Tooltip.tsx
git commit -m "feat(ui): add Radix Tooltip component"
```

---

### Task 8: Scaffold ScrollArea and Separator

**Files:**
- Create: `src/components/ui/ScrollArea.tsx`
- Create: `src/components/ui/Separator.tsx`

- [ ] **Step 1: Create ScrollArea.tsx**

```tsx
import * as React from "react";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

const ScrollArea = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>
>(({ className = "", children, ...props }, ref) => (
  <ScrollAreaPrimitive.Root
    ref={ref}
    className={`relative overflow-hidden ${className}`}
    {...props}
  >
    <ScrollAreaPrimitive.Viewport className="h-full w-full rounded-[inherit]">
      {children}
    </ScrollAreaPrimitive.Viewport>
    <ScrollBar />
    <ScrollAreaPrimitive.Corner />
  </ScrollAreaPrimitive.Root>
));
ScrollArea.displayName = ScrollAreaPrimitive.Root.displayName;

const ScrollBar = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>
>(({ className = "", orientation = "vertical", ...props }, ref) => (
  <ScrollAreaPrimitive.ScrollAreaScrollbar
    ref={ref}
    orientation={orientation}
    className={`flex touch-none select-none transition-colors ${
      orientation === "vertical" ? "h-full w-2 border-l border-l-transparent p-[1px]" : "h-2 flex-col border-t border-t-transparent p-[1px]"
    } ${className}`}
    {...props}
  >
    <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 rounded-full bg-border" />
  </ScrollAreaPrimitive.ScrollAreaScrollbar>
));
ScrollBar.displayName = ScrollAreaPrimitive.ScrollAreaScrollbar.displayName;

export { ScrollArea, ScrollBar };
```

- [ ] **Step 2: Create Separator.tsx**

```tsx
import * as React from "react";
import * as SeparatorPrimitive from "@radix-ui/react-separator";

const Separator = React.forwardRef<
  React.ElementRef<typeof SeparatorPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SeparatorPrimitive.Root>
>(({ className = "", orientation = "horizontal", decorative = true, ...props }, ref) => (
  <SeparatorPrimitive.Root
    ref={ref}
    decorative={decorative}
    orientation={orientation}
    className={`shrink-0 bg-border ${
      orientation === "horizontal" ? "h-px w-full" : "h-full w-px"
    } ${className}`}
    {...props}
  />
));
Separator.displayName = SeparatorPrimitive.Root.displayName;

export { Separator };
```

- [ ] **Step 3: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/ui/ScrollArea.tsx src/components/ui/Separator.tsx
git commit -m "feat(ui): add Radix ScrollArea and Separator components"
```

---

### Task 9: Scaffold Command Component

**Files:**
- Create: `src/components/ui/Command.tsx`

- [ ] **Step 1: Create Command.tsx**

```tsx
import * as React from "react";
import { Command as CommandPrimitive } from "cmdk";
import { Search } from "lucide-react";

const Command = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive>
>(({ className = "", ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={`flex h-full w-full flex-col overflow-hidden rounded-xl bg-card text-foreground ${className}`}
    {...props}
  />
));
Command.displayName = CommandPrimitive.displayName;

const CommandInput = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Input>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Input>
>(({ className = "", ...props }, ref) => (
  <div className="flex items-center gap-3 border-b border-border px-4" cmdk-input-wrapper="">
    <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
    <CommandPrimitive.Input
      ref={ref}
      className={`flex h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  </div>
));
CommandInput.displayName = CommandPrimitive.Input.displayName;

const CommandList = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.List>
>(({ className = "", ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    className={`max-h-[320px] overflow-y-auto overflow-x-hidden p-2 ${className}`}
    {...props}
  />
));
CommandList.displayName = CommandPrimitive.List.displayName;

const CommandEmpty = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Empty>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Empty>
>((props, ref) => (
  <CommandPrimitive.Empty
    ref={ref}
    className="py-8 text-center text-sm text-muted-foreground"
    {...props}
  />
));
CommandEmpty.displayName = CommandPrimitive.Empty.displayName;

const CommandGroup = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Group>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Group>
>(({ className = "", ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={`overflow-hidden [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-2 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-black [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.15em] [&_[cmdk-group-heading]]:text-muted-foreground/50 ${className}`}
    {...props}
  />
));
CommandGroup.displayName = CommandPrimitive.Group.displayName;

const CommandSeparator = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Separator>
>(({ className = "", ...props }, ref) => (
  <CommandPrimitive.Separator
    ref={ref}
    className={`-mx-1 h-px bg-border my-1 ${className}`}
    {...props}
  />
));
CommandSeparator.displayName = CommandPrimitive.Separator.displayName;

const CommandItem = React.forwardRef<
  React.ElementRef<typeof CommandPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof CommandPrimitive.Item>
>(({ className = "", ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={`relative flex cursor-pointer select-none items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium outline-none transition-colors data-[disabled=true]:pointer-events-none data-[selected=true]:bg-primary/10 data-[selected=true]:text-primary data-[disabled=true]:opacity-50 hover:bg-muted ${className}`}
    {...props}
  />
));
CommandItem.displayName = CommandPrimitive.Item.displayName;

const CommandShortcut = ({ className = "", ...props }: React.HTMLAttributes<HTMLSpanElement>) => (
  <span
    className={`ml-auto text-[10px] font-mono tracking-widest text-muted-foreground ${className}`}
    {...props}
  />
);
CommandShortcut.displayName = "CommandShortcut";

export {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandSeparator,
  CommandShortcut,
};
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/ui/Command.tsx
git commit -m "feat(ui): add cmdk Command palette component"
```

---

## Phase 2 — Sidebar Full Overhaul

### Task 10: Sidebar Section Groups + Tooltip on Collapsed State

**Files:**
- Modify: `src/components/Sidebar.tsx`

- [ ] **Step 1: Add Tooltip + Separator imports**

At the top of `src/components/Sidebar.tsx`, add:
```tsx
import { Wifi, WifiOff, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./ui/Tooltip";
import { Separator } from "./ui/Separator";
```

- [ ] **Step 2: Define section groups**

After the `NAV_ITEMS` array, add:

```tsx
const NAV_SECTIONS: Array<{ label: string; views: View[] }> = [
  { label: "Workspace", views: ["office", "dashboard", "tasks"] },
  { label: "Personnel", views: ["agents", "skills"] },
  { label: "Operations", views: ["marketing", "connectors", "org-guide", "docs"] },
  { label: "System", views: ["system-console", "settings"] },
];
```

- [ ] **Step 3: Replace collapse toggle button**

Find the collapse toggle button (currently uses text/arrow). Replace its inner content with:
```tsx
{collapsed
  ? <PanelLeftOpen className="w-4 h-4" />
  : <PanelLeftClose className="w-4 h-4" />
}
```

- [ ] **Step 4: Replace the nav items render with section-grouped version**

Find the `<nav>` or `<ul>` that maps over `NAV_ITEMS`. Replace entirely with:

```tsx
<nav className="flex-1 overflow-y-auto py-2">
  <TooltipProvider delayDuration={0}>
    {NAV_SECTIONS.map((section) => {
      const items = NAV_ITEMS.filter((item) => section.views.includes(item.view));
      return (
        <div key={section.label} className="mb-1">
          {!collapsed && (
            <div className="px-3 pt-3 pb-1 text-[9px] font-black uppercase tracking-[0.2em] text-muted-foreground/40 select-none">
              {section.label}
            </div>
          )}
          {collapsed && <Separator className="my-2 mx-2 w-auto" />}
          {items.map((item) => {
            const isActive = currentView === item.view;
            const label = navLabels[item.view];
            const hasBadge = item.view === "connectors" && pendingDrafts > 0;
            return (
              <Tooltip key={item.view}>
                <TooltipTrigger asChild>
                  <button
                    onClick={() => onChangeView(item.view)}
                    className={`flex w-full items-center gap-3 px-3 py-2.5 text-xs font-semibold transition-all ${
                      isActive
                        ? "bg-primary/10 text-primary border-l-2 border-primary"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50 border-l-2 border-transparent"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <item.icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="flex-1 text-left truncate">{label}</span>}
                    {!collapsed && hasBadge && (
                      <span className="ml-auto flex h-4 w-4 items-center justify-center rounded-full bg-primary text-[9px] font-black text-primary-foreground">
                        {pendingDrafts}
                      </span>
                    )}
                  </button>
                </TooltipTrigger>
                {collapsed && (
                  <TooltipContent side="right">
                    {label}
                    {hasBadge && ` (${pendingDrafts})`}
                  </TooltipContent>
                )}
              </Tooltip>
            );
          })}
        </div>
      );
    })}
  </TooltipProvider>
</nav>
```

- [ ] **Step 5: Replace connection status bottom bar icons**

Find the bottom bar section that shows connection status. Replace emoji/text dot with Lucide:
```tsx
// Replace whatever dot/indicator renders connection status with:
{connected
  ? <Wifi className="w-3.5 h-3.5 text-primary" />
  : <WifiOff className="w-3.5 h-3.5 text-destructive" />
}
```

- [ ] **Step 6: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 7: Commit**

```bash
git add src/components/Sidebar.tsx
git commit -m "feat(ux): sidebar section grouping, tooltip collapsed state, lucide status icons"
```

---

## Phase 3 — Tab Migrations

### Task 11: Settings Tabs → Radix Tabs

**Files:**
- Modify: `src/components/settings/SettingsTabNav.tsx`
- Modify: `src/components/SettingsPanel.tsx`

- [ ] **Step 1: Rewrite SettingsTabNav.tsx**

Open `src/components/settings/SettingsTabNav.tsx`. Replace entire file content:

```tsx
import { SlidersHorizontal, Terminal, KeyRound, Cpu, Globe, Package } from "lucide-react";
import { TabsList, TabsTrigger } from "../ui/Tabs";
import type { SettingsTab, TFunction } from "./types";

type TabIcon = React.ComponentType<{ className?: string }>;

const TAB_ITEMS: Array<{ key: SettingsTab; icon: TabIcon; label: (t: TFunction) => string }> = [
  { key: "general",        icon: SlidersHorizontal, label: (t) => t({ ko: "일반 설정",    en: "General",         ja: "一般設定",          zh: "常规设置" }) },
  { key: "cli",            icon: Terminal,           label: (t) => t({ ko: "CLI 도구",    en: "CLI Tools",       ja: "CLI ツール",        zh: "CLI 工具" }) },
  { key: "oauth",          icon: KeyRound,           label: (t) => t({ ko: "OAuth 인증",  en: "OAuth",           ja: "OAuth 認証",        zh: "OAuth 认证" }) },
  { key: "api",            icon: Cpu,                label: (t) => t({ ko: "API 연동",    en: "API",             ja: "API 連携",          zh: "API 集成" }) },
  { key: "gateway",        icon: Globe,              label: (t) => t({ ko: "채널 메시지", en: "Channel",         ja: "チャネル",          zh: "频道" }) },
  { key: "workflow_packs", icon: Package,            label: (t) => t({ ko: "워크플로우 팩", en: "Workflow Packs", ja: "ワークフローパック", zh: "工作流包" }) },
];

interface SettingsTabNavProps {
  t: TFunction;
}

export default function SettingsTabNav({ t }: SettingsTabNavProps) {
  return (
    <TabsList className="flex-wrap h-auto gap-1">
      {TAB_ITEMS.map((item) => (
        <TabsTrigger key={item.key} value={item.key}>
          <item.icon className="w-3.5 h-3.5" />
          <span>{item.label(t)}</span>
        </TabsTrigger>
      ))}
    </TabsList>
  );
}
```

- [ ] **Step 2: Wrap SettingsPanel with Radix Tabs**

Open `src/components/SettingsPanel.tsx`. Add the Tabs imports at the top:

```tsx
import { Tabs, TabsContent } from "./ui/Tabs";
```

Find where `SettingsTabNav` is rendered and where the tab `setTab`/`tab` state is managed. The current pattern uses `useState<SettingsTab>` + `SettingsTabNav` receiving `tab` and `setTab`. Wrap the settings content with Radix Tabs:

```tsx
// Replace:
// const [tab, setTab] = useState<SettingsTab>("general");
// <SettingsTabNav tab={tab} setTab={setTab} t={t} />
// {tab === "general" && <GeneralTab ... />}
// {tab === "cli" && <CliTab ... />}
// etc.

// With:
<Tabs defaultValue="general">
  <SettingsTabNav t={t} />
  <TabsContent value="general"><GeneralTab ... /></TabsContent>
  <TabsContent value="cli"><CliTab ... /></TabsContent>
  <TabsContent value="oauth"><OAuthSettingsTab ... /></TabsContent>
  <TabsContent value="api"><ApiTab ... /></TabsContent>
  <TabsContent value="gateway"><GatewayTab ... /></TabsContent>
  <TabsContent value="workflow_packs"><WorkflowPacksTab ... /></TabsContent>
</Tabs>
```

Note: the exact prop names for each tab component must match the existing code — read the current `SettingsPanel.tsx` prop threading carefully and keep all existing props intact.

- [ ] **Step 3: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/settings/SettingsTabNav.tsx src/components/SettingsPanel.tsx
git commit -m "feat(ux): migrate settings tabs to Radix Tabs + Lucide icons"
```

---

### Task 12: ConnectorsPanel Tabs → Radix Tabs

**Files:**
- Modify: `src/components/ConnectorsPanel.tsx`

- [ ] **Step 1: Add Tabs imports and icon imports**

At the top of `src/components/ConnectorsPanel.tsx`, add:
```tsx
import { Plug, ClipboardCheck, Activity, BarChart2 } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/Tabs";
```

- [ ] **Step 2: Replace the custom tab buttons with Radix Tabs**

The current implementation has a `type Tab = 'connectors' | 'drafts' | 'monitor' | 'analytics'` and `useState<Tab>` + a row of custom buttons.

Remove the `activeTab` state, the custom button row, and the `switch(activeTab)` or conditional rendering. Replace with:

```tsx
<Tabs defaultValue="connectors" className="flex flex-col h-full">
  <div className="px-4 pt-4 pb-0 border-b border-border">
    <TabsList>
      <TabsTrigger value="connectors">
        <Plug className="w-3.5 h-3.5" />
        Connectors
      </TabsTrigger>
      <TabsTrigger value="drafts">
        <ClipboardCheck className="w-3.5 h-3.5" />
        Drafts
      </TabsTrigger>
      <TabsTrigger value="monitor">
        <Activity className="w-3.5 h-3.5" />
        Monitor
      </TabsTrigger>
      <TabsTrigger value="analytics">
        <BarChart2 className="w-3.5 h-3.5" />
        Analytics
      </TabsTrigger>
    </TabsList>
  </div>
  <TabsContent value="connectors" className="flex-1 overflow-auto p-4">
    {/* existing connectors grid content */}
  </TabsContent>
  <TabsContent value="drafts" className="flex-1 overflow-auto p-4">
    {/* existing DraftApprovalQueue */}
  </TabsContent>
  <TabsContent value="monitor" className="flex-1 overflow-auto p-4">
    {/* existing ConnectorMonitor */}
  </TabsContent>
  <TabsContent value="analytics" className="flex-1 overflow-auto p-4">
    {/* existing AnalyticsDashboard */}
  </TabsContent>
</Tabs>
```

Keep all existing child components and their props unchanged — only the tab nav and conditional rendering logic changes.

- [ ] **Step 3: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/ConnectorsPanel.tsx
git commit -m "feat(ux): migrate ConnectorsPanel to Radix Tabs with Lucide icons"
```

---

### Task 13: AgentDetail Tabs → Radix Tabs

**Files:**
- Modify: `src/components/AgentDetail.tsx`

- [ ] **Step 1: Add Tabs imports**

At the top of `src/components/AgentDetail.tsx`, add:
```tsx
import { Info, ClipboardList, Users } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "./ui/Tabs";
```

- [ ] **Step 2: Remove tab state and replace tab rendering**

The current code has:
```tsx
const [tab, setTab] = useState<"info" | "tasks" | "alba">("info");
```
And a custom button row that maps over tab items.

Remove the `[tab, setTab]` state. Find the three-button tab row (currently near line 556) and replace with:

```tsx
<Tabs defaultValue="info" className="w-full">
  <TabsList className="w-full">
    <TabsTrigger value="info" className="flex-1">
      <Info className="w-3.5 h-3.5" />
      {t({ ko: "정보", en: "Info", ja: "情報", zh: "信息" })}
    </TabsTrigger>
    <TabsTrigger value="tasks" className="flex-1">
      <ClipboardList className="w-3.5 h-3.5" />
      {t({ ko: "업무", en: "Tasks", ja: "タスク", zh: "任务" })}
    </TabsTrigger>
    <TabsTrigger value="alba" className="flex-1">
      <Users className="w-3.5 h-3.5" />
      {t({ ko: "서브에이전트", en: "Sub-Agents", ja: "サブエージェント", zh: "子代理" })}
    </TabsTrigger>
  </TabsList>

  <TabsContent value="info">
    {/* existing info tab content — the AgentDetailTabContent component with tab="info" */}
  </TabsContent>
  <TabsContent value="tasks">
    {/* existing tasks tab content */}
  </TabsContent>
  <TabsContent value="alba">
    {/* existing alba tab content */}
  </TabsContent>
</Tabs>
```

Note: `AgentDetailTabContent` is the child component that receives `tab` as a prop. After migration, the `tab` prop is no longer needed — instead each section lives inside its own `TabsContent`. Read the current tab content rendering structure carefully and move each block into the matching `TabsContent`.

- [ ] **Step 3: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/AgentDetail.tsx
git commit -m "feat(ux): migrate AgentDetail to Radix Tabs with Lucide icons"
```

---

## Phase 4 — Modal Migration

### Task 14: DecisionInboxModal → Radix Dialog + ScrollArea

**Files:**
- Modify: `src/components/DecisionInboxModal.tsx`

- [ ] **Step 1: Add Radix imports**

At the top of `src/components/DecisionInboxModal.tsx`, add:
```tsx
import { Bell, Bot, Clock, ClipboardList, Zap, RefreshCw } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/Dialog";
import { ScrollArea } from "./ui/ScrollArea";
```

- [ ] **Step 2: Replace the outer modal shell**

The current code has:
```tsx
if (!open) return null;

return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/60 backdrop-blur-sm" onClick={onClose}>
    <Card ...>
      ...
    </Card>
  </div>
);
```

Replace the entire return with:

```tsx
return (
  <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) onClose(); }}>
    <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
      <DialogHeader className="flex-row items-center justify-between px-6 pt-6 pb-4 border-b border-border mb-0">
        <div className="flex items-center gap-3">
          <Bell className="w-5 h-5 text-primary" />
          <DialogTitle>
            {t({ ko: "결재함", en: "Decision Inbox", ja: "決裁箱", zh: "审批箱" })}
          </DialogTitle>
          {items.length > 0 && (
            <Badge variant="primary">{items.length}</Badge>
          )}
        </div>
        <button
          onClick={onRefresh}
          className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </DialogHeader>

      <ScrollArea className="flex-1 px-6 py-4">
        {/* Move all existing item rendering here — the loading state, empty state, and items.map() */}
        {/* Keep all existing logic unchanged, just remove the CardContent wrapper */}
      </ScrollArea>

      {/* Move existing followup footer here if present */}
    </DialogContent>
  </Dialog>
);
```

- [ ] **Step 3: Replace emoji kind icons with Lucide**

Find the `getKindIcon` helper function (currently returns emoji strings like `"🧑‍💼"`, `"⏱️"`, `"🧾"`, `"🤖"`). Replace:

```tsx
function getKindIcon(kind: string): React.ReactNode {
  if (kind === "project_review_ready") return <Bot className="w-4 h-4 text-primary" />;
  if (kind === "task_timeout_resume") return <Clock className="w-4 h-4 text-amber-500" />;
  if (kind === "review_round_pick") return <ClipboardList className="w-4 h-4 text-blue-400" />;
  return <Zap className="w-4 h-4 text-muted-foreground" />;
}
```

Update all call sites from rendering the string directly to rendering the JSX: `{getKindIcon(item.kind)}`.

- [ ] **Step 4: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 5: Commit**

```bash
git add src/components/DecisionInboxModal.tsx
git commit -m "feat(ux): migrate DecisionInboxModal to Radix Dialog + ScrollArea + Lucide icons"
```

---

## Phase 5 — Org Component Polish

### Task 15: OrgFlowWalkthrough Numbered Step Redesign

**Files:**
- Modify: `src/components/org/OrgFlowWalkthrough.tsx`

- [ ] **Step 1: Replace emoji step icons with Lucide + numbered indicator**

Open `src/components/org/OrgFlowWalkthrough.tsx`. Replace entire file:

```tsx
import { useState } from "react";
import {
  PenLine, Target, Bot, Zap, GitBranch, CheckCircle2, BarChart3,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { Button } from "../ui/Button";

interface FlowStep { step: number; title: string; description: string }

type StepIconComponent = React.ComponentType<{ className?: string }>;

const STEP_ICONS: StepIconComponent[] = [
  PenLine, Target, Bot, Zap, GitBranch, CheckCircle2, BarChart3,
];

export function OrgFlowWalkthrough({ steps }: { steps: FlowStep[] }) {
  const [active, setActive] = useState(0);

  return (
    <div className="flex flex-col gap-6">
      {/* Step indicator track */}
      <div className="flex items-center gap-0">
        {steps.map((s, i) => {
          const isActive = i === active;
          const isDone = i < active;
          return (
            <div key={s.step} className="flex items-center flex-1 min-w-0">
              <button
                onClick={() => setActive(i)}
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black border-2 transition-all ${
                  isActive
                    ? "bg-primary border-primary text-primary-foreground scale-110 shadow-md shadow-primary/30"
                    : isDone
                    ? "bg-primary/20 border-primary/40 text-primary"
                    : "bg-muted border-border text-muted-foreground hover:border-primary/40"
                }`}
              >
                {isDone ? <CheckCircle2 className="w-3.5 h-3.5" /> : s.step}
              </button>
              {i < steps.length - 1 && (
                <div
                  className={`flex-1 h-0.5 mx-1 rounded-full transition-colors ${
                    isDone ? "bg-primary/40" : "bg-border"
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Active step detail */}
      {steps[active] && (() => {
        const IconComponent = STEP_ICONS[active] ?? BarChart3;
        return (
          <div className="p-6 rounded-2xl bg-muted/40 border border-border shadow-sm">
            <div className="flex items-center gap-3 mb-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                <IconComponent className="w-5 h-5 text-primary" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-primary/80">
                  Step {steps[active].step}
                </span>
                <h3 className="font-bold text-lg text-foreground leading-tight">
                  {steps[active].title}
                </h3>
              </div>
            </div>
            <p className="text-sm text-foreground/80 leading-relaxed font-medium">
              {steps[active].description}
            </p>
            <div className="flex gap-2 mt-6 pt-4 border-t border-border/50">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActive((p) => Math.max(0, p - 1))}
                disabled={active === 0}
                className="h-8 gap-1.5"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </Button>
              <Button
                variant={active === steps.length - 1 ? "secondary" : "primary"}
                size="sm"
                onClick={() => setActive((p) => Math.min(steps.length - 1, p + 1))}
                disabled={active === steps.length - 1}
                className="h-8 gap-1.5"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/org/OrgFlowWalkthrough.tsx
git commit -m "feat(ux): redesign OrgFlowWalkthrough with numbered step indicator + Lucide icons"
```

---

### Task 16: OrgTopologyMap + DepartmentGuide Icon Updates

**Files:**
- Modify: `src/components/org/OrgTopologyMap.tsx`
- Modify: `src/components/org/DepartmentGuide.tsx`

- [ ] **Step 1: Read OrgTopologyMap and identify emoji usage**

Open `src/components/org/OrgTopologyMap.tsx`. Search for any emoji string literals used as icons in JSX (look for `"🏢"`, `"👤"`, `"🔗"`, etc. in className-adjacent render positions).

For each emoji found in a structural/icon role (not user-content), replace with the appropriate Lucide icon:
- Department icon placeholder → `<Building2 className="w-4 h-4" />`
- Agent icon → `<Bot className="w-4 h-4" />`
- Connection/link → `<GitBranch className="w-4 h-4" />`
- Task → `<CheckSquare className="w-4 h-4" />`

Add necessary imports at the top:
```tsx
import { Building2, Bot, GitBranch, CheckSquare, Users } from "lucide-react";
```

- [ ] **Step 2: Read DepartmentGuide and identify emoji usage**

Open `src/components/org/DepartmentGuide.tsx`. Apply the same approach — replace structural emoji icons with Lucide equivalents. Keep user-configured department emoji (stored in `department.icon` field from DB) as-is, since those are user content.

- [ ] **Step 3: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/org/OrgTopologyMap.tsx src/components/org/DepartmentGuide.tsx
git commit -m "feat(ux): replace structural emoji with Lucide in org topology and department guide"
```

---

## Phase 6 — Cmd+K Command Palette

### Task 17: Build CommandPalette Component

**Files:**
- Create: `src/components/CommandPalette.tsx`

- [ ] **Step 1: Create CommandPalette.tsx**

```tsx
import {
  LayoutGrid, BarChart3, CheckSquare, Users, BookOpen, Megaphone,
  Plug, Map, FileText, Terminal, Settings2, Plus,
} from "lucide-react";
import { Dialog, DialogContent } from "./ui/Dialog";
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem,
  CommandList, CommandSeparator, CommandShortcut,
} from "./ui/Command";

type View = "office" | "agents" | "dashboard" | "tasks" | "skills" | "settings" | "system-console" | "connectors" | "org-guide" | "docs" | "marketing";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (view: View) => void;
  onCreateTask: () => void;
}

const NAV_COMMANDS: Array<{ view: View; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { view: "office",         label: "Office",        icon: LayoutGrid },
  { view: "dashboard",      label: "Dashboard",     icon: BarChart3 },
  { view: "tasks",          label: "Tasks",         icon: CheckSquare },
  { view: "agents",         label: "Agents",        icon: Users },
  { view: "skills",         label: "Library",       icon: BookOpen },
  { view: "marketing",      label: "Marketing Hub", icon: Megaphone },
  { view: "connectors",     label: "Connectors",    icon: Plug },
  { view: "org-guide",      label: "Org Guide",     icon: Map },
  { view: "docs",           label: "Docs",          icon: FileText },
  { view: "system-console", label: "System Console",icon: Terminal },
  { view: "settings",       label: "Settings",      icon: Settings2 },
];

export function CommandPalette({ open, onOpenChange, onNavigate, onCreateTask }: CommandPaletteProps) {
  function handleSelect(fn: () => void) {
    onOpenChange(false);
    fn();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showClose={false} className="p-0 max-w-xl overflow-hidden">
        <Command>
          <CommandInput placeholder="Search views, actions..." />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>

            <CommandGroup heading="Actions">
              <CommandItem onSelect={() => handleSelect(onCreateTask)}>
                <Plus className="w-4 h-4 text-primary" />
                <span>Create New Task</span>
                <CommandShortcut>⌘N</CommandShortcut>
              </CommandItem>
            </CommandGroup>

            <CommandSeparator />

            <CommandGroup heading="Navigate">
              {NAV_COMMANDS.map((cmd) => (
                <CommandItem
                  key={cmd.view}
                  value={cmd.label}
                  onSelect={() => handleSelect(() => onNavigate(cmd.view))}
                >
                  <cmd.icon className="w-4 h-4 text-muted-foreground" />
                  <span>{cmd.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
```

- [ ] **Step 2: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/CommandPalette.tsx
git commit -m "feat(ux): create CommandPalette component with view navigation and create task action"
```

---

### Task 18: Wire Cmd+K into App.tsx

**Files:**
- Modify: `src/App.tsx`

- [ ] **Step 1: Add CommandPalette import and state**

At the top of `src/App.tsx`, add:
```tsx
import { CommandPalette } from "./components/CommandPalette";
```

Inside the `App` component (alongside existing `useState` hooks), add:
```tsx
const [cmdPaletteOpen, setCmdPaletteOpen] = useState(false);
```

- [ ] **Step 2: Add global Cmd+K keyboard listener**

After the existing `useEffect` hooks in `App.tsx`, add:
```tsx
useEffect(() => {
  function handleKeyDown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key === "k") {
      e.preventDefault();
      setCmdPaletteOpen((prev) => !prev);
    }
  }
  window.addEventListener("keydown", handleKeyDown);
  return () => window.removeEventListener("keydown", handleKeyDown);
}, []);
```

- [ ] **Step 3: Wire header search trigger**

In `App.tsx`, pass `onOpenCmdPalette` down to `AppMainLayout` → `AppHeaderBar`. Find where `AppHeaderBar` receives props and add a callback:

```tsx
// In AppMainLayout or AppHeaderBar props, add:
onOpenSearch={() => setCmdPaletteOpen(true)}
```

In `AppHeaderBar.tsx`, find the `id="cmd-k-trigger"` button added in Task 3 and wire `onClick`:
```tsx
<button
  onClick={onOpenSearch}
  id="cmd-k-trigger"
  ...
>
```

- [ ] **Step 4: Render CommandPalette in App.tsx**

Inside the `App` component return, alongside the existing `<AppOverlays>` or modal components, add:

```tsx
<CommandPalette
  open={cmdPaletteOpen}
  onOpenChange={setCmdPaletteOpen}
  onNavigate={(view) => {
    // Use the same view change mechanism as the sidebar
    // Find the existing setCurrentView or onChangeView function and call it here
    setCurrentView(view); // adapt to actual state setter name in App.tsx
  }}
  onCreateTask={() => {
    // Find the existing "open create task" action — e.g. setShowCreateTask(true)
    // and call it here
  }}
/>
```

Note: The exact state setter names (`setCurrentView`, `setShowCreateTask`) must be read from the actual App.tsx code — look for where the sidebar's `onChangeView` prop is wired and use the same setter.

- [ ] **Step 5: TypeScript check**

```bash
pnpm tsc --noEmit
```
Expected: No errors.

- [ ] **Step 6: Visual integration test**

```bash
pnpm dev
```
Press `Cmd+K` (Mac) or `Ctrl+K` (Windows/Linux). Command palette should open. Type "dash", select Dashboard — view should change. Press `Esc` — palette should close.

- [ ] **Step 7: Commit**

```bash
git add src/App.tsx src/app/AppHeaderBar.tsx
git commit -m "feat(ux): wire Cmd+K global shortcut and header trigger to CommandPalette"
```

---

## Final Verification

### Task 19: End-to-End Visual Check + TypeScript Final Pass

- [ ] **Step 1: Full TypeScript compile**

```bash
pnpm tsc --noEmit
```
Expected: Zero errors.

- [ ] **Step 2: Build check**

```bash
pnpm build
```
Expected: Build succeeds, no chunk errors. (Bundle size may increase slightly from Radix packages.)

- [ ] **Step 3: Visual checklist**

Start `pnpm dev` and verify each item:

| Check | Expected |
|---|---|
| Sidebar expanded | Lucide icons + section labels (WORKSPACE / PERSONNEL / OPERATIONS / SYSTEM) |
| Sidebar collapsed | Icons only, Tooltip label on hover |
| Header | No emoji, Search button with `⌘K` hint, Moon/Sun toggle |
| Cmd+K | Palette opens, navigation works, Esc closes |
| Settings | Radix tabs with Lucide icons |
| Connectors | Radix tabs with Lucide icons |
| Agent detail | Radix tabs with Lucide icons |
| Decision inbox | Radix Dialog with bell icon, ScrollArea |
| OrgFlowWalkthrough | Numbered step track, Lucide step icons |
| Dashboard | Unchanged, still works |
| Task board | Unchanged, still works |
| Fonts | Sora renders on headings/sidebar labels, JetBrains Mono in terminal |

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "feat(ux): complete UX improvements — Radix UI, lucide-react, Sora fonts, Cmd+K palette"
```

---

## Self-Review Notes

**Spec coverage check:**
- ✅ Typography (Sora + JetBrains Mono) — Task 1
- ✅ lucide-react activation — Tasks 2, 3, 10, 11, 13, 14, 15, 16
- ✅ Radix install — Task 4
- ✅ Dialog, Tabs, Tooltip, ScrollArea, Separator, Command — Tasks 5–9
- ✅ Sidebar section groups + collapse tooltip — Task 10
- ✅ Settings tabs migration — Task 11
- ✅ ConnectorsPanel tabs migration — Task 12
- ✅ AgentDetail tabs migration — Task 13
- ✅ DecisionInboxModal → Radix Dialog — Task 14
- ✅ OrgFlowWalkthrough numbered steps — Task 15
- ✅ OrgTopologyMap + DepartmentGuide — Task 16
- ✅ CommandPalette component — Task 17
- ✅ Cmd+K wiring — Task 18

**Scoped OUT (as per spec §6):**
- Dashboard widgets (no changes)
- Task board (no changes)
- MarketingHub (no changes)
- Custom Button/Card/Badge/Input (keep as-is)
