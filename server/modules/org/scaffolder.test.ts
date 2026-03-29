import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdirSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { scaffoldOrgRoot } from './scaffolder.ts'

function mkTmp(name: string): string {
  const p = join(tmpdir(), `aion-test-scaffold-${name}-${Date.now()}`)
  mkdirSync(p, { recursive: true })
  return p
}

describe('scaffoldOrgRoot', () => {
  let root: string
  beforeEach(() => { root = mkTmp('scaffold') })
  afterEach(() => { rmSync(root, { recursive: true, force: true }) })

  it('creates the full standard structure in an empty folder', async () => {
    const r = await scaffoldOrgRoot(root)
    expect(r.success).toBe(true)
    expect(existsSync(join(root, '.aion', 'org.json'))).toBe(true)
    expect(existsSync(join(root, '.agents', 'skills', 'engineering', 'architect', 'SKILL.md'))).toBe(true)
    expect(existsSync(join(root, 'knowledge', 'brand-voice.md'))).toBe(true)
    expect(existsSync(join(root, 'projects', 'my-project', 'product.md'))).toBe(true)
    expect(r.created.length).toBeGreaterThan(0)
  })

  it('never overwrites existing files', async () => {
    // Pre-create org.json with custom content
    mkdirSync(join(root, '.aion'), { recursive: true })
    const original = JSON.stringify({ name: 'My Existing Org', global_prompt: 'custom' })
    writeFileSync(join(root, '.aion', 'org.json'), original)

    await scaffoldOrgRoot(root)

    // Content must be unchanged
    const content = readFileSync(join(root, '.aion', 'org.json'), 'utf-8')
    expect(JSON.parse(content).name).toBe('My Existing Org')
  })

  it('reports skipped for existing files', async () => {
    mkdirSync(join(root, '.aion'), { recursive: true })
    writeFileSync(join(root, '.aion', 'org.json'), '{}')
    const r = await scaffoldOrgRoot(root)
    expect(r.skipped).toContain('.aion/org.json')
  })
})
