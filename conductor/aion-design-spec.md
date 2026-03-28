# Design Specification: AION (Autonomous Intelligent Organizational Network)

**Date:** 2026-03-28  
**Status:** Approved  
**Foundations:** Emerald-SaaS Aesthetic, Shadcn/UI (Radix UI), Tailwind CSS v4  

---

## 1. Executive Summary
AION is a high-performance Autonomous AI Organizational System. This design specification shifts the platform from its "Claw-Empire" origins to a professional, enterprise-grade interface. The system prioritizes space utilization, data clarity, and dynamic user customization.

---

## 2. Design Foundations

### 2.1 Color Palette & Semantic Tokens
The system uses an **Emerald-Gray** foundation with a dynamic primary color engine.

| Token | HSL Value (Default) | Role |
| :--- | :--- | :--- |
| `--background` | `0 0% 100%` (L) / `240 10% 4%` (D) | Main workspace surface |
| `--foreground` | `240 10% 4%` (L) / `0 0% 98%` (D) | Main text color |
| `--primary` | `142 70% 45%` (Emerald) | Dynamic accent color for actions |
| `--muted` | `240 5% 96%` (L) / `240 4% 16%` (D) | Backgrounds for secondary elements |
| `--sidebar` | `240 5% 98%` (L) / `240 10% 2%` (D) | Navigation-specific neutral surface |

### 2.2 Typography
- **Display/Headings:** `Sora` (for high-brand impact).
- **Body:** `IBM Plex Sans KR` / `Inter` (for professional legibility).
- **Monospace:** `JetBrains Mono` (for terminal and system data).

---

## 3. UI Architecture & Structuring

### 3.1 Tiered Folder Pattern
To maintain a professional codebase, we will adopt the following structure:
- `src/components/ui/`: Atomic primitives (Button, Card, Sidebar, Dialog, Input).
- `src/components/layout/`: Structural shells (AppSidebar, AppHeader, Breadcrumbs, AppShell).
- `src/features/`: Feature-specific UI grouped by domain (e.g., `src/features/tasks/`).
- `src/lib/design-system/`: Design system utilities, Tailwind config, and HSL mapping.

### 3.2 Layout Shell
- **Collapsible Sidebar:** 
    - **Expanded (240px):** Icons, Labels, and Navigation groups.
    - **Collapsed (64px):** Tooltip-enabled Icons only.
- **Header Context:** 
    - **Breadcrumbs:** `Organization / Department / Node: Lobster`.
    - **Global Search:** Command-menu pattern (Cmd+K).

---

## 4. Rebranding & Tone
- **Tone:** Shift from "Game-like/Empire" to "Enterprise/Network."
- **Nomenclature:**
    - "CEO" -> "Director" or "System Lead"
    - "Empire" -> "Organization" or "Network"
    - "Agents" -> "Autonomous Units" or "Network Nodes"
