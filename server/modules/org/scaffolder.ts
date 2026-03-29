import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export interface ScaffoldResult {
  success: boolean
  created: string[]
  skipped: string[]
  error?: string
}

interface FileSpec { relPath: string; content: string }

const TEMPLATE_FILES: FileSpec[] = [
  {
    relPath: '.aion/org.json',
    content: JSON.stringify({
      name: 'My AION Organization',
      tagline: 'Autonomous AI Workforce',
      global_prompt: 'You are part of this organization. Follow company standards at all times.',
    }, null, 2),
  },
  {
    relPath: '.agents/skills/engineering/architect/SKILL.md',
    content: `---
name: Architect Agent
role: team_leader
description: >
  Senior system architect. Designs scalable, maintainable solutions.
  Reviews code for architectural concerns and leads technical strategy.
---

# Architect Agent

## Core Responsibilities
- System design and architecture planning
- Code review and technical standards enforcement
- Breaking down complex tasks into implementable sub-tasks

## Guidelines
- Always write tests before implementation (TDD)
- Prefer simple solutions over complex ones (YAGNI)
- Document architectural decisions in task reports
`,
  },
  {
    relPath: '.agents/skills/engineering/senior-dev/SKILL.md',
    content: `---
name: Senior Developer Agent
role: senior
description: >
  Full-stack senior developer. Implements features, fixes bugs,
  and mentors junior agents.
---

# Senior Developer Agent

## Core Responsibilities
- Feature implementation with clean, tested code
- Bug investigation and resolution
- Code review participation

## Guidelines
- Write unit tests for all new functions
- Use TypeScript strict mode
- Follow existing codebase patterns
`,
  },
  {
    relPath: '.agents/skills/operations/ops-lead/SKILL.md',
    content: `---
name: Operations Lead Agent
role: team_leader
description: >
  Infrastructure and operations specialist. Manages deployments,
  monitors system health, and maintains reliability.
---

# Operations Lead Agent

## Core Responsibilities
- Deployment orchestration and monitoring
- Infrastructure as code management
- Incident response and post-mortems
`,
  },
  {
    relPath: 'knowledge/brand-voice.md',
    content: `# Brand Voice Guidelines

## Tone
- Professional but approachable
- Clear and concise — no jargon without explanation
- Action-oriented

## Writing Standards
- Use active voice
- Short sentences (max 25 words)
- Headlines in title case
`,
  },
  {
    relPath: 'knowledge/engineering-standards.md',
    content: `# Engineering Standards

## Code Quality
- All code must have unit tests
- TypeScript strict mode required
- No commented-out code in commits

## Git Workflow
- One logical change per commit
- Commit messages: \`type(scope): description\`
- Branch naming: \`feat/\`, \`fix/\`, \`chore/\`
`,
  },
  {
    relPath: 'projects/my-project/product.md',
    content: `# Product Definition

## Overview
Describe the product here.

## Core Goals
- Goal 1
- Goal 2

## Target Users
Describe your target users.
`,
  },
  {
    relPath: 'projects/my-project/tech-stack.md',
    content: `# Tech Stack

## Frontend
- Framework:
- Styling:

## Backend
- Runtime:
- Database:

## Deployment
- Platform:
`,
  },
  {
    relPath: 'projects/my-project/workflow.md',
    content: `# Workflow & Guidelines

## Development Process
1. Create task in AION
2. Agent implements with TDD
3. Review and approve
4. Deploy

## Contribution Rules
- Always branch from main
- PRs require passing tests
`,
  },
]

export async function scaffoldOrgRoot(orgRoot: string): Promise<ScaffoldResult> {
  const created: string[] = []
  const skipped: string[] = []

  try {
    for (const spec of TEMPLATE_FILES) {
      const absPath = path.join(orgRoot, spec.relPath)
      const relPath = spec.relPath.replace(/\\/g, '/')

      if (existsSync(absPath)) {
        skipped.push(relPath)
        continue
      }

      // Create parent directories
      mkdirSync(path.dirname(absPath), { recursive: true })
      writeFileSync(absPath, spec.content, 'utf-8')
      created.push(relPath)
    }

    return { success: true, created, skipped }
  } catch (err: any) {
    return { success: false, created, skipped, error: err.message }
  }
}
