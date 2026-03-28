# Implementation Plan: AION (Autonomous Intelligent Organizational Network)

This plan outlines the complete professional rebranding and structural migration of "Claw-Empire" to **AION**.

## Objective
- **Complete Rebranding:** Replace all instances of "Claw-Empire" and "Climpire" with **AION**.
- **Professional Aesthetic:** Implement the "Emerald-SaaS" design system.
- **Structural Overhaul:** Transition to a "Command Center" layout with a collapsible sidebar and breadcrumb navigation.
- **Tone Shift:** Update all UI labels, tooltips, and documentation to "Enterprise-grade."

## Implementation Steps

### Phase 1: Global Brand Migration (The "AION" Pivot)
1.  **Codebase Search & Replace:** Systematically replace "Claw-Empire" and "Climpire" (case-sensitive) in `src/`, `server/`, `scripts/`, and `package.json`.
2.  **Storage Key Migration:** Update `localStorage` keys (e.g., `climpire_theme` -> `aion_theme`) with a migration script.
3.  **Asset Replacement:** Swap `claw-empire.svg` and `ceo-lobster.png` with new minimalist AION logos.

### Phase 2: Design Foundation (Emerald-SaaS)
1.  **CSS Tokens:** Initialize `src/styles/theme.css` with professional HSL semantic tokens.
2.  **Tailwind v4:** Configure the dynamic primary-color engine.
3.  **Atomic UI:** Scaffold the `src/components/ui/` directory with Radix-powered primitives.

### Phase 3: Structural Command Center
1.  **AION Sidebar:** Implement the collapsible "Slim" sidebar with icons-only state.
2.  **Navigation Context:** Implement the Breadcrumb system (`Organization / Department / Node`).
3.  **Shell Refactor:** Replace `AppMainLayout.tsx` with the new AION Shell.

### Phase 4: Tone & Content Refactor
1.  **Label Updates:** Standardize all UI labels (CEO -> Director, Empire -> Organization, etc.).
2.  **Cleanup:** Remove all legacy `index.part01-05.css` files and inline `!important` style overrides.

## Verification
- **Brand Consistency:** No mentions of "Claw" or "Empire" remain in the public UI or logs.
- **Functional Integrity:** All local storage data (settings, themes) migrated correctly to AION keys.
- **Visual Polish:** High-contrast, emerald-themed professional SaaS interface with 8px grid alignment.
