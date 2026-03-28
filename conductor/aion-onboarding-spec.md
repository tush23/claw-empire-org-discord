# Technical Specification: AION Organizational Onboarding

## 1. Overview
The AION Organizational Onboarding system enables users to connect a local folder as an "AI Agent Organization." This folder serves as the source of truth for departments, agents, global knowledge, and project contexts. The onboarding flow provides a guided experience to scan, validate, and (if necessary) scaffold a standard organizational structure.

---

## 2. The AION Standard Hierarchy

To enable automatic discovery, the system enforces the following directory structure:

```text
[Org_Root]/
├── .aion/
│   └── org.json            # Org metadata: name, tagline, global_prompt
├── Global_Knowledge/       # Cross-departmental documentation
│   ├── brand_voice.md
│   ├── security_policy.md
│   └── engineering_standards.md
├── Departments/           # Departmental silos
│   └── [dept_slug]/        # e.g., engineering, marketing
│       ├── dept.json       # Metadata: icon, color, department_prompt
│       ├── Agents/
│       │   └── [role_slug]/ # e.g., architect, senior-dev
│       │       └── SKILL.md # Role-specific system prompt and tools
│       └── Projects/      # (Optional) Dept-specific projects
│           └── ...
└── Projects/              # Global project contexts
    └── [project_name]/
        ├── product.md      # Product Definition
        ├── tech-stack.md   # Tech Stack
        └── workflow.md     # Workflow and Guidelines
```

---

## 3. Data Schema & Metadata

### 3.1 `org.json` (Root Level)
```json
{
  "name": "Acme AI Corp",
  "tagline": "The Future of Autonomous Engineering",
  "global_prompt": "You are part of Acme AI Corp. Follow our brand voice and security policies at all times."
}
```

### 3.2 `dept.json` (Department Level)
```json
{
  "name": "Engineering",
  "icon": "💻",
  "color": "#3b82f6",
  "prompt": "You are the Engineering department. Focus on clean code, scalability, and technical excellence."
}
```

---

## 4. API Endpoints

### 4.1 `POST /api/org/scan`
- **Request:** `{ "path": "/absolute/path/to/org" }`
- **Response:**
    - `isValid`: boolean
    - `discovery`: { `depts`: [], `agents`: [], `projects`: [], `missingRequired`: [] }
    - `message`: string

### 4.2 `POST /api/org/scaffold`
- **Request:** `{ "path": "/absolute/path/to/org" }`
- **Response:** `{ "success": true, "message": "Standard AION structure created." }`

### 4.3 `POST /api/org/initialize`
- **Request:** `{ "path": "/absolute/path/to/org" }`
- **Action:** Syncs all discovered data into the SQLite database (`departments`, `agents`, `projects`).

---

## 5. Implementation Strategy

1.  **Scanner Logic:** Implement a recursive folder walker that identifies `dept.json`, `SKILL.md`, and project files.
2.  **Scaffolder Logic:** A template-based writer that creates the standard folders and default JSON/MD files.
3.  **DB Integration:** 
    -   Store `ORG_ROOT` in the `settings` table.
    -   Map discovered departments to the `departments` table.
    -   Map discovered agents to the `agents` table.
    -   Map discovered projects to the `projects` table.
