import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

export interface OrgJson {
  name: string
  tagline?: string
  global_prompt?: string
}

export interface ScannedDepartment {
  slug: string
  name: string
  icon?: string
  color?: string
  agentCount: number
  hasDeptJson: boolean
}

export interface ScannedAgent {
  dept: string
  role: string
  skillPath: string   // relative to orgRoot, e.g. ".agents/skills/engineering/architect/SKILL.md"
  skillRepo: string   // DB skill_repo format: "local/.agents/skills/engineering/architect"
}

export interface ScanResult {
  isValid: boolean
  orgJson: OrgJson | null
  departments: ScannedDepartment[]
  agents: ScannedAgent[]
  knowledgeFiles: string[]   // relative paths from orgRoot
  projects: string[]         // relative paths from orgRoot
  missingRequired: string[]
  warnings: string[]
}

export async function scanOrgRoot(orgRoot: string): Promise<ScanResult> {
  const missingRequired: string[] = []
  const warnings: string[] = []

  // 1. Check .agents/skills/ exists
  const skillsRoot = path.join(orgRoot, '.agents', 'skills')
  if (!existsSync(skillsRoot)) {
    missingRequired.push('.agents/skills/')
    return { isValid: false, orgJson: null, departments: [], agents: [], knowledgeFiles: [], projects: [], missingRequired, warnings }
  }

  // 2. Read .aion/org.json (optional)
  let orgJson: OrgJson | null = null
  const orgJsonPath = path.join(orgRoot, '.aion', 'org.json')
  if (existsSync(orgJsonPath)) {
    try {
      orgJson = JSON.parse(readFileSync(orgJsonPath, 'utf-8')) as OrgJson
    } catch {
      warnings.push('.aion/org.json is not valid JSON — skipped')
    }
  } else {
    warnings.push('.aion/org.json not found — using folder name as org name')
  }

  // 3. Discover departments and agents
  const departments: ScannedDepartment[] = []
  const agents: ScannedAgent[] = []

  const deptEntries = readdirSync(skillsRoot, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))

  for (const deptEntry of deptEntries) {
    const dept = deptEntry.name
    const deptDir = path.join(skillsRoot, dept)
    let agentCount = 0

    // Read optional dept.json
    let deptMeta: { name?: string; icon?: string; color?: string } = {}
    const deptJsonPath = path.join(deptDir, 'dept.json')
    if (existsSync(deptJsonPath)) {
      try {
        deptMeta = JSON.parse(readFileSync(deptJsonPath, 'utf-8'))
      } catch {
        warnings.push(`${dept}/dept.json is invalid JSON — skipped`)
      }
    }

    // Dept-level SKILL.md (single-agent department)
    if (existsSync(path.join(deptDir, 'SKILL.md'))) {
      const relPath = path.join('.agents', 'skills', dept, 'SKILL.md').replace(/\\/g, '/')
      agents.push({
        dept,
        role: dept,
        skillPath: relPath,
        skillRepo: `local/.agents/skills/${dept}`,
      })
      agentCount++
    }

    // Sub-role SKILL.md files
    const roleEntries = readdirSync(deptDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))

    for (const roleEntry of roleEntries) {
      const skillFile = path.join(deptDir, roleEntry.name, 'SKILL.md')
      if (existsSync(skillFile)) {
        const relPath = path.join('.agents', 'skills', dept, roleEntry.name, 'SKILL.md').replace(/\\/g, '/')
        agents.push({
          dept,
          role: roleEntry.name,
          skillPath: relPath,
          skillRepo: `local/.agents/skills/${dept}/${roleEntry.name}`,
        })
        agentCount++
      }
    }

    if (agentCount === 0) {
      warnings.push(`Department "${dept}" has no SKILL.md files — skipped`)
      continue
    }

    departments.push({
      slug: dept,
      name: deptMeta.name ?? titleCase(dept),
      icon: deptMeta.icon,
      color: deptMeta.color,
      agentCount,
      hasDeptJson: existsSync(deptJsonPath),
    })
  }

  if (agents.length === 0) {
    missingRequired.push('At least one SKILL.md in .agents/skills/<dept>/')
    return { isValid: false, orgJson, departments, agents, knowledgeFiles: [], projects: [], missingRequired, warnings }
  }

  // 4. Discover knowledge files
  const knowledgeFiles: string[] = []
  const knowledgeDir = path.join(orgRoot, 'knowledge')
  if (existsSync(knowledgeDir)) {
    const files = readdirSync(knowledgeDir).filter(f => f.endsWith('.md'))
    for (const f of files) {
      knowledgeFiles.push(`knowledge/${f}`)
    }
  }

  // 5. Discover projects
  const projects: string[] = []
  const projectsDir = path.join(orgRoot, 'projects')
  if (existsSync(projectsDir)) {
    const entries = readdirSync(projectsDir, { withFileTypes: true })
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    for (const e of entries) {
      projects.push(`projects/${e.name}`)
    }
  }

  return { isValid: true, orgJson, departments, agents, knowledgeFiles, projects, missingRequired, warnings }
}

function titleCase(slug: string): string {
  return slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')
}
