# Implementation Plan: AION (Autonomous Intelligent Organizational Network)

This plan outlines the complete professional rebranding and structural migration of "Claw-Empire" to **AION**, a high-performance Autonomous AI Organizational System.

## Objective
- **Complete Rebranding:** Replace all instances of "Claw-Empire" and "Climpire" with **AION**.
- **Professional Aesthetic:** Implement the "Emerald-SaaS" design system (Shadcn/UI + Tailwind v4).
- **Structural Overhaul:** Transition from an "Office Sim" to a "Command Center" layout with a collapsible sidebar and breadcrumb navigation.
- **Tone Shift:** Update all UI labels, tooltips, and documentation from "Game-like" (Empire, CEO, Lobster) to "Enterprise-grade" (Organization, Director, AION).

## Implementation Steps

### Phase 1: Global Brand Migration (The "AION" Pivot)
1.  **Codebase Search & Replace:** Systematically replace "Claw-Empire" and "Climpire" (case-sensitive) in:
    *   `src/` (UI labels, constants, storage keys).
    *   `server/` (Logs, DB paths, environment variables).
    *   `scripts/` (Setup and sync scripts).
    *   `package.json` (Project metadata).
2.  **Storage Key Migration:** Update `localStorage` keys (e.g., `climpire_theme` -> `aion_theme`) with a migration script to prevent user data loss.
3.  **Asset Replacement:** Swap `claw-empire.svg` and `ceo-lobster.png` with a new, minimalist **AION** logo (Professional geometric mark).

### Phase 2: Design Foundation (Emerald-SaaS)
1.  **CSS Tokens:** Initialize `src/styles/theme.css` with professional HSL semantic tokens using the Emerald palette.
2.  **Tailwind v4:** Configure the dynamic primary-color engine to allow UI-driven accent customization.
3.  **Atomic UI:** Scaffold the `src/components/ui/` directory with Radix-powered primitives.

### Phase 3: Structural Command Center
1.  **AION Sidebar:** Implement the collapsible "Slim" sidebar with icons-only state for maximum workspace.
2.  **Navigation Context:** Implement the Breadcrumb system (`Organization / Department / Agent`).
3.  **Shell Refactor:** Replace `AppMainLayout.tsx` with the new AION Shell, removing all "Office-Sim" visual legacy.

### Phase 4: Tone & Content Refactor
1.  **Label Updates:** 
    *   "CEO" -> "Director" or "System Lead"
    *   "Empire" -> "Organization" or "Network"
    *   "Agents" -> "Autonomous Units" or "Network Nodes" (where appropriate)
2.  **Cleanup:** Remove all legacy `index.part01-05.css` files and inline `!important` style overrides.

## Verification
- **Brand Consistency:** No mentions of "Claw" or "Empire" remain in the public UI or logs.
- **Functional Integrity:** All local storage data (settings, themes) migrated correctly to AION keys.
- **Visual Polish:** High-contrast, emerald-themed professional SaaS interface with 8px grid alignment.
- **Performance:** Ensure zero regression in loading speed or websocket connectivity during the transition.
