# Design Specification: AION (Autonomous Intelligent Organizational Network)

**Date:** 2026-03-28  
**Status:** Approved  
**Foundations:** Emerald-SaaS Aesthetic, Shadcn/UI (Radix UI), Tailwind CSS v4  

---

## 1. Executive Summary
AION is a high-performance Autonomous AI Organizational System. This design specification shifts the platform from its **Claw-Empire** origins to a professional, enterprise-grade interface. The system prioritizes space utilization, data clarity, and dynamic user customization.

---

## 2. Design Foundations

### 2.1 Color Palette & Semantic Tokens
The system uses an **Emerald-Gray** foundation with a dynamic primary color engine. All components utilize HSL-based semantic tokens to ensure seamless Light/Dark mode transitions.

| Token | HSL Value (Default) | Role |
| :--- | :--- | :--- |
| `--background` | `0 0% 100%` (L) / `240 10% 4%` (D) | Main workspace surface |
| `--foreground` | `240 10% 4%` (L) / `0 0% 98%` (D) | Main text color |
| `--primary` | `142 70% 45%` (Emerald) | Dynamic accent color for actions |
| `--muted` | `240 5% 96%` (L) / `240 4% 16%` (D) | Backgrounds for secondary elements |
| `--border` | `240 6% 90%` (L) / `240 4% 16%` (D) | Standard separator color |
| `--sidebar` | `240 5% 98%` (L) / `240 10% 2%` (D) | Navigation-specific neutral surface |

### 2.2 Typography
- **Display/Headings:** `Sora` (for high-brand impact) — loaded via Google Fonts in `index.html`.
- **Body:** `Inter` / system-ui (for professional legibility) — system font, no load needed.
- **Monospace:** `JetBrains Mono` (for terminal and system data) — loaded via Google Fonts in `index.html`.
- **Note:** `IBM Plex Sans KR` removed in favour of system-ui fallback for CJK (Korean/Japanese/Chinese rendered by OS fonts via `lang` attribute).

---

## 3. UI Architecture & Structuring

### 3.1 Folder Pattern
- `src/components/ui/`: Atomic primitives based on Shadcn/UI (Button, Card, Badge, Input).
- `src/components/layout/`: Structural shells (Sidebar, AppHeaderBar, Breadcrumbs).
- `src/styles/theme.css`: Core Tailwind v4 configuration and HSL token definitions.

### 3.2 Atomic UI (Shadcn Primitives)
AION uses two tiers of UI components:

**Tier 1 — Custom Tailwind (keep):** `Button`, `Card`, `Badge`, `Input`, `Breadcrumbs`

**Tier 2 — Radix UI (Shadcn-style, installed as needed):**
- **Dialog** (`@radix-ui/react-dialog`) — replaces custom `fixed inset-0` overlays
- **Tabs** (`@radix-ui/react-tabs`) — replaces custom button tab arrays
- **Tooltip** (`@radix-ui/react-tooltip`) — collapsed sidebar labels, icon hints
- **DropdownMenu** (`@radix-ui/react-dropdown-menu`) — header actions, context menus
- **ScrollArea** (`@radix-ui/react-scroll-area`) — modals with long content
- **Progress** (`@radix-ui/react-progress`) — task/agent progress indicators
- **Select** (`@radix-ui/react-select`) — replaces native `<select>` elements
- **Separator** (`@radix-ui/react-separator`) — sidebar section dividers
- **Command** (`cmdk`) — Cmd+K omni-search palette

### 3.3 Icon System
**Library:** `lucide-react` (MIT, already installed, v0.511.0)
All structural UI icons use `lucide-react`. No emoji in nav, tabs, modals, or system UI.
See `docs/DESIGN.md` §4 for the full icon map.

### 3.3 Layout Shell
- **Collapsible Sidebar:** 
    - **Expanded (224px):** Icons, Labels, and Status indicators.
    - **Collapsed (64px):** Tooltip-enabled Icons only.
- **Header Context:** 
    - **Breadcrumbs:** `AION / {Current View}` (e.g., `AION / Organization Guide`).
    - **Theme Toggle:** Instant switching between Light and Dark modes via the root class pattern.

---

## 4. Rebranding & Tone
- **Tone:** Shift from "Game-like/Empire" to "Enterprise/Network."
- **Nomenclature:**
    - "CEO" -> "Director" or "System Lead"
    - "Empire" -> "Organization" or "Network"
    - "Agents" -> "Autonomous Units" or "Network Nodes"
