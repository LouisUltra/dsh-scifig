import { describe, expect, it } from 'vitest'
import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'

const ROOT = join(__dirname, '..', '..')

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'lib') continue
    const full = join(dir, entry.name)
    const info = await stat(full)
    if (info.isDirectory()) files.push(...(await walk(full)))
    else files.push(full)
  }
  return files
}

describe('package and bundled skills hygiene', () => {
  it('contains no machine-local paths or hardcoded secret literals across source, skills, and docs', async () => {
    const targets = ['src', 'client', 'skills', 'docs']
    const offenders: string[] = []
    for (const sub of targets) {
      const files = await walk(join(ROOT, sub))
      for (const file of files) {
        if (!/\.(ts|tsx|js|mjs|md|py|yml|yaml|json|csv|svg)$/.test(file)) continue
        const content = await readFile(file, 'utf8')
        if (/\/Users\//.test(content) || /\/home\//.test(content)) offenders.push(`${file}: machine-local path`)
        if (/\b(sk-[A-Za-z0-9]{8,}|API_KEY\s*=\s*["'][^"']+["'])/.test(content)) offenders.push(`${file}: secret literal`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('keeps skills and docs free of caches and .DS_Store files', async () => {
    for (const sub of ['skills', 'docs']) {
      const files = await walk(join(ROOT, sub))
      for (const file of files) {
        expect(file).not.toContain('__pycache__')
        expect(file).not.toContain('.ruff_cache')
        expect(file).not.toContain('.DS_Store')
      }
    }
  })

  it('ships valid SKILL.md frontmatter for both bundled original skills', async () => {
    const expected = ['publication-figure', 'statistical-comparison']
    for (const name of expected) {
      const raw = await readFile(join(ROOT, 'skills', name, 'SKILL.md'), 'utf8')
      expect(raw).toMatch(new RegExp(`^---\\r?\\n[\\s\\S]*name:\\s*${name}`, 'm'))
      expect(raw).toMatch(/description:\s*.+/)
    }
  })
})
