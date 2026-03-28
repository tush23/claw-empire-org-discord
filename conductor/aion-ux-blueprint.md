# AION UX Blueprint: The Founder's Command Center (Comprehensive)

This document specifies the complete granular UX architecture for **AION** (Autonomous Intelligent Organizational Network).

---

## 1. The Global Frame (Persistent UI)

### 1.1 The "AION Slim" Sidebar
*   **Behavior:** Collapsible (Expanded: 240px, Slim: 64px).
*   **Sections:**
    *   **Strategic:** Command Deck (Home), Mission Control (Tasks), Project Nexus (New).
    *   **Personnel:** Network Registry (Agents/Nodes), Capability Matrix.
    *   **Intelligence:** Knowledge Base (Skills), Report Archive (New).
    *   **Ops:** External Pipelines (Connectors), System Console (Terminal).
*   **Pinned Items:** Top 3 active Missions or Units with real-time progress rings.

### 1.2 The Contextual Header
*   **Breadcrumbs:** `Organization / Project / Mission / Node`.
*   **AION Omni-search (Cmd+K):** A unified search and command interface.
*   **Approval Badge:** A pulsing indicator next to the Founder's avatar showing the number of "Pending Drafts" requiring signature.

---

## 2. Advanced Operation Views

### 2.1 Project Nexus (The Rebranded Project Manager)
*   **Objective:** Move beyond "Folders" to "Strategic Projects."
*   **UX:** 
    *   **Project Cards:** Show total missions, progress, and the "Primary Goal" of the project.
    *   **Project Path:** Direct integration with the local filesystem (click to browse).
    *   **Auto-Sync:** A toggle to automatically inform the Network of any manual code changes made to the project path.

### 2.2 The Approval Queue (Rebranded Draft Approval)
*   **Objective:** The Founder's final check before a unit's work is "deployed" or "committed."
*   **UX:**
    *   **Split-Screen Diff:** Left: Original; Right: Unit's Proposed Change.
    *   **Validation Log:** Results of automated tests/lints run by the unit.
    *   **Signature Bar:** Buttons for [Approve & Deploy], [Request Revision], or [Abort].

### 2.3 Report Archive (The Rebranded History)
*   **Objective:** Audit the network's long-term performance.
*   **UX:**
    *   **Mission Chronology:** A filterable list of every completed mission.
    *   **Post-Mortem View:** Clicking a report shows the "Intelligence Gained" (new skills learned) and "Resource Cost" (Tokens/Time).
    *   **Export:** One-click to generate a PDF summary of the last 24h of operations.

### 2.4 External Pipeline Hub (The Rebranded Connectors)
*   **Objective:** Monitor the "Nerves" of the system.
*   **UX:**
    *   **Health Grid:** Status cards for GitHub, Discord, Sheets, and custom OAuth providers.
    *   **Auth Flow:** A clean, professional wizard for connecting new external capabilities.
    *   **Traffic Monitor:** A subtle graph showing the data flowing in/out of the network.

---

## 3. Deep System Tools

### 3.1 The AION Terminal (System Console)
*   **Objective:** For when the Founder needs to see "Under the Hood."
*   **UX:**
    *   **Triage View:** A sidebar to jump between raw logs of different units.
    *   **Syntax Highlighting:** Professional, theme-aware coloring for CLI output.
    *   **Interactive Input:** A "Manual Override" line to send direct bash commands to a unit's environment.

### 3.2 System Settings & Identity
*   **Themer:** A professional color-wheel/preset picker for the Emerald-SaaS primary color.
*   **Node Defaults:** Global settings for unit personality, model selection (GPT-4, Claude 3.5), and execution safety levels.
*   **Local-First Config:** Management of local DB paths and log retention policies.

---

## 4. Interaction Detail: "The Collaborative Session"
*   **Meeting UX:** When multiple units collaborate on a mission:
    *   **Shared Workspace:** A view showing the "Discussion" between units before they reach a consensus.
    *   **Consensus Check:** The Founder can see "Unit A disagrees with Unit B's approach" and break the tie.

---

## 5. Notification & Action Matrix

| Event | Type | Interaction |
| :--- | :--- | :--- |
| Mission Complete | Toast (Success) | Click to view Report. |
| Node Stalled | Critical Alert | Opens Decision Review Modal. |
| Approval Needed | Badge Update | Jumps to Approval Queue. |
| Network Error | Banner (System) | One-click "Reconnect" or "Check Settings." |
| Skill Learned | Toast (Info) | Click to view Intelligence Core entry. |
