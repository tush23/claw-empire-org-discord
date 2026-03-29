import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { scanOrgRoot } from './scanner.ts'

function mkTmp(name: string): string {
  const p = join(tmpdir(), `aion-test-${name}-${Date.now()}`)
  mkdirSync(p, { recursive: true })
  return p
}

describe('scanOrgRoot', () => {
  let root: string
  beforeEach(() => { root = mkTmp('scan') })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('returns isValid=false when .agents/skills is missing', async () => {
    const r = await scanOrgRoot(root)
    expect(r.isValid).toBe(false)
    expect(r.missingRequired).toContain('.agents/skills/')
  })

  it('returns isValid=true with one SKILL.md found', async () => {
    mkdirSync(join(root, '.agents', 'skills', 'engineering', 'architect'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'engineering', 'architect', 'SKILL.md'), '# Architect\nrole: team_leader')
    const r = await scanOrgRoot(root)
    expect(r.isValid).toBe(true)
    expect(r.agents).toHaveLength(1)
    expect(r.agents[0].dept).toBe('engineering')
    expect(r.agents[0].role).toBe('architect')
    expect(r.departments).toHaveLength(1)
    expect(r.departments[0].slug).toBe('engineering')
  })

  it('reads org.json when present', async () => {
    mkdirSync(join(root, '.aion'), { recursive: true })
    mkdirSync(join(root, '.agents', 'skills', 'ops'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'ops', 'SKILL.md'), '# Ops')
    writeFileSync(join(root, '.aion', 'org.json'), JSON.stringify({ name: 'Test Co', tagline: 'T', global_prompt: 'Be good.' }))
    const r = await scanOrgRoot(root)
    expect(r.orgJson?.name).toBe('Test Co')
  })

  it('discovers knowledge files', async () => {
    mkdirSync(join(root, '.agents', 'skills', 'eng'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'eng', 'SKILL.md'), '# Eng')
    mkdirSync(join(root, 'knowledge'), { recursive: true })
    writeFileSync(join(root, 'knowledge', 'brand-voice.md'), '# Brand Voice')
    const r = await scanOrgRoot(root)
    expect(r.knowledgeFiles).toContain('knowledge/brand-voice.md')
  })

  it('discovers projects folders', async () => {
    mkdirSync(join(root, '.agents', 'skills', 'dev'), { recursive: true })
    writeFileSync(join(root, '.agents', 'skills', 'dev', 'SKILL.md'), '# Dev')
    mkdirSync(join(root, 'projects', 'my-app'), { recursive: true })
    writeFileSync(join(root, 'projects', 'my-app', 'product.md'), '# My App')
    const r = await scanOrgRoot(root)
    expect(r.projects).toContain('projects/my-app')
  })
})
