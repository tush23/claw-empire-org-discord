# AION UI/UX Design Guide

> **Theme:** "Emerald-SaaS"
> **Goal:** High-performance AI Organizational Management.

---

## 1. Design Philosophy

AION is built on the **Emerald-SaaS** aesthetic, combining the power of a modern Command Center with the clarity of professional enterprise software. The system prioritizes data density, visual hierarchy, and structural symmetry.

-   **High Contrast & Precision:** Clean white or deep charcoal backgrounds with emerald accents to highlight critical actions and data points.
-   **Atomic Structure:** Every UI element is built from standardized primitives (Shadcn/UI), ensuring a predictable and symmetrical user experience.
-   **Responsive Command Shell:** A persistent, collapsible sidebar and dynamic header with breadcrumb navigation provide constant organizational context.

---

## 2. Color System (HSL Tokens)

AION utilizes a semantic HSL token system, enabling perfect Light and Dark mode synchronization.

### Core Surface Tokens
| Token | Role | Visual Meaning |
| :--- | :--- | :--- |
| `--background` | Main Surface | The foundation of the current view. |
| `--card` | Container | Elevated surfaces for grouping information. |
| `--muted` | Secondary | Neutral backgrounds for less critical elements. |
| `--sidebar` | Navigation | Dedicated surface for the primary sidebar. |

### Brand & Status Tokens
| Token | Color | Usage |
| :--- | :--- | :--- |
| `--primary` | Emerald | Primary actions, success states, and brand marks. |
| `--accent` | Varied | Contextual highlights (e.g., Amber for pending tasks). |
| `--destructive` | Red | Critical errors, process termination, and destructive actions. |
| `--border` | Gray | Symmetrical separators and container outlines. |

---

## 3. UI Architecture (Atomic Primitives)

AION UI is composed of small, reusable atoms located in `src/components/ui/`.

### Button System
-   **Primary:** High-impact brand color (`--primary`). Used for main CTA (e.g., "Create Task").
-   **Outline/Ghost:** Subtle interactions that maintain the grid without adding visual weight.
-   **Destructive:** High-visibility red for stopping processes or deleting data.

### Card Architecture
Cards are the primary container for all AION data.
-   **Symmetry:** Standardized 1rem padding and 0.75rem (12px) border radius.
-   **Structure:** Header (Title + Icons), Content, and Footer (Actions).

### Status Badges
-   **Semantic Variants:** Primary (Working), Secondary (Idle), Amber (Pending), Destructive (Failed).
-   **Typography:** Bold, uppercase, tracked text for rapid scanning.

---

## 4. Typography & Grid

-   **Scale:** 8px grid alignment throughout the system.
-   **Body:** `Inter` or system-sans for maximum legibility.
-   **Monospace:** `JetBrains Mono` for terminal logs and raw system data.
-   **Headings:** Bold tracking with tight letter-spacing for an enterprise feel.

---

## 5. Animation & Feedback

Animations are used functionally to indicate system state rather than for decoration.

| Animation | Usage | Intent |
| :--- | :--- | :--- |
| `pulse` | Status Dots | Indicates an active background process or connection. |
| `shimmer` | Loading | Provides perceived performance during data fetching. |
| `scale-active` | Buttons | Immediate tactile feedback on user click. |
| `drift-slow` | Background | Subtle depth in the Command Center dashboard. |

---

## 6. Layout Shell

The **AION Shell** provides the structural framework for the application.

### Sidebar (Collapsible)
-   **Width:** 224px (Expanded) / 64px (Collapsed).
-   **Logic:** Stores `collapsed` state in LocalStorage for persistence.
-   **Contents:** Brand Logo, Navigation Items, Node Status, and Connection Sync.

### Header (Contextual)
-   **Breadcrumbs:** Shows the path `AION / {View}`.
-   **Global Actions:** Persistent access to the Decision Inbox and Task Creation.
-   **Theme Engine:** Seamlessly toggles the `.dark` class on the root element.

---

## 7. Tone & Nomenclature

AION communicates with the user as a **Professional AI Infrastructure**.

-   **User Role:** Director / System Lead.
-   **Environment:** Organization / Network.
-   **AI Units:** Network Nodes / Autonomous Agents.
-   **Directives:** Efficient, command-driven communication.
