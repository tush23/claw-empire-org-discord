// server/modules/org-docs.ts
import type { DatabaseSync } from 'node:sqlite'

export function generateOrgDocs(db: DatabaseSync): string {
  const depts = db.prepare(
    "SELECT id, slug, name, icon, color, description FROM departments ORDER BY sort_order ASC"
  ).all() as any[]

  const lines: string[] = [
    '# Org Documentation',
    `> Generated: ${new Date().toISOString()}`,
    '',
    '## Overview',
    `This org has **${depts.length} departments** operating autonomously.`,
    '',
    '---',
    '',
    '## Departments',
    '',
  ]

  for (const dept of depts) {
    const agents = db.prepare(
      "SELECT name, role, status FROM agents WHERE department_id = ?"
    ).all(dept.id) as any[]
    
    let taskStats: any[] = [];
    try {
      taskStats = db.prepare(
        "SELECT status, COUNT(*) as cnt FROM tasks WHERE department_id = ? GROUP BY status"
      ).all(dept.id) as any[]
    } catch {
      // tasks table might not exist in all test scenarios or be empty
    }
    
    const done = taskStats.find((s: any) => s.status === 'done')?.cnt ?? 0
    const total = taskStats.reduce((sum: number, s: any) => sum + (Number(s.cnt) || 0), 0)

    lines.push(`### ${dept.icon} ${dept.name}`)
    if (dept.description) lines.push(`*${dept.description}*`)
    lines.push('')
    lines.push(`**Tasks:** ${done} done / ${total} total`)
    lines.push('')
    lines.push('**Agents:**')
    if (agents.length === 0) {
      lines.push('- *No agents assigned*')
    } else {
      for (const a of agents) {
        lines.push(`- **${a.name}** (${a.role}) — ${a.status}`)
      }
    }
    lines.push('')
  }

  lines.push('---')
  lines.push('')
  lines.push('## Task Lifecycle')
  lines.push('')
  lines.push('1. **Created** — CEO or agent creates a task')
  lines.push('2. **Planned** — Task is queued for a department')
  lines.push('3. **In Progress** — Agent subprocess executing in isolated worktree')
  lines.push('4. **Review** — Output awaiting CEO or team-leader approval')
  lines.push('5. **Done** — Worktree merged, report generated')
  lines.push('')

  return lines.join('\n')
}
