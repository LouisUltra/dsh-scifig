import { afterEach, describe, expect, it } from 'vitest'
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import dshSystemPrompt from '@deepseek-ai/dsh-system-prompt'
import dshTools from '@deepseek-ai/dsh-tools'
import * as toolExecutor from '@deepseek-ai/dsh-tool-executor-native'
import dshFsLocal from '@deepseek-ai/dsh-fs-local'
import { SkillRegistry } from '@deepseek-ai/dsh-skill'
import SciFigRuntime from '../../src/core/index.ts'
import * as scifigTool from '../../src/tool/index.ts'

const PANEL_A = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'panel_a.svg'), 'utf8')
const PANEL_B = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'panel_b.svg'), 'utf8')
const SAMPLE_CSV = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'gene_expression.csv'), 'utf8')

const tempDirs: string[] = []

async function createHarness() {
  const workspace = await mkdtemp(join(tmpdir(), 'scifig-tool-test-'))
  tempDirs.push(workspace)
  const ctx = new Context()
  await ctx.plugin(dshSystemPrompt)
  await ctx.plugin(dshTools)
  await ctx.plugin({ apply: toolExecutor.apply, inject: toolExecutor.inject, name: toolExecutor.name })
  await ctx.plugin(dshFsLocal, { cwd: workspace })
  new SkillRegistry(ctx)
  await ctx.plugin(SciFigRuntime)
  await ctx.plugin({ apply: scifigTool.apply, inject: scifigTool.inject, Config: scifigTool.Config, name: scifigTool.name })

  const agent = {
    id: 'test-agent',
    ctx: new Context(),
    status: 'running',
    session: { header: { cwd: workspace } },
  }

  const execute = async (name: string, args: Record<string, unknown> = {}) => {
    const batch = await ctx.tools.execute({
      calls: [{ id: name, name, arguments: JSON.stringify(args) }],
      signal: new AbortController().signal,
      agent: agent as never,
    })
    return batch.results[0]!.result
  }

  return { ctx, workspace, execute }
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('SciFig model-facing tools (DSH runtime integration)', () => {
  it('scifig_env_check returns structured toolchain probe', async () => {
    const { execute } = await createHarness()
    const res = await execute('scifig_env_check')
    expect(res.isError).toBe(false)
    const val = res.value as { total: number; rows: Array<{ id: string }> }
    expect(val.total).toBe(7)
    expect(val.rows.map(r => r.id)).toContain('matplotlib')
  }, 30_000)

  it('scifig_dataset_profile profiles workspace CSV and rejects path escape', async () => {
    const { workspace, execute } = await createHarness()
    await writeFile(join(workspace, 'exp.csv'), SAMPLE_CSV)

    const ok = await execute('scifig_dataset_profile', { path: 'exp.csv' })
    expect(ok.isError).toBe(false)
    const val = ok.value as { rowCount: number; candidateGroups: string[]; candidateY: string[] }
    expect(val.rowCount).toBe(27)
    expect(val.candidateGroups).toContain('group')
    expect(val.candidateY).toContain('expression_fold')

    const escaped = await execute('scifig_dataset_profile', { path: '../etc/passwd' })
    expect(escaped.isError).toBe(true)
  })

  it('scifig_palettes returns exact IEEE double-column specs and Tol palette', async () => {
    const { execute } = await createHarness()
    const res = await execute('scifig_palettes', { journal: 'ieee', palette: 'tol-bright', columnMode: 'double' })
    expect(res.isError).toBe(false)
    const val = res.value as { journal: { selectedWidthMm: number }; palette: { id: string }; matplotlibSnippet: string }
    expect(val.journal.selectedWidthMm).toBe(181.8)
    expect(val.palette.id).toBe('tol-bright')
    expect(val.matplotlibSnippet).toContain('pdf.fonttype')
  })

  it('scifig_audit_svg audits clean and overlapping SVGs accurately', async () => {
    const { workspace, execute } = await createHarness()
    await writeFile(join(workspace, 'clean.svg'), PANEL_A)
    await writeFile(
      join(workspace, 'overlap.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120"><text x="40" y="50" font-size="10pt">Alpha Series</text><text x="45" y="51" font-size="10pt">Beta Series</text></svg>',
    )

    const rClean = await execute('scifig_audit_svg', { path: 'clean.svg' })
    expect(rClean.isError).toBe(false)
    expect((rClean.value as { status: string; score: number }).status).toBe('pass')

    const rBad = await execute('scifig_audit_svg', { path: 'overlap.svg' })
    expect(rBad.isError).toBe(false)
    const badVal = rBad.value as { status: string; findings: Array<{ rule: string }> }
    expect(badVal.status).toBe('fail')
    expect(badVal.findings.some(f => f.rule === 'text-overlap')).toBe(true)
  })

  it('scifig_compose_panels writes combined SVG atomically via ctx.fs and rejects symlink escape', async () => {
    const { workspace, execute } = await createHarness()
    const outside = await mkdtemp(join(tmpdir(), 'scifig-outside-'))
    tempDirs.push(outside)
    await writeFile(join(workspace, 'p1.svg'), PANEL_A)
    await writeFile(join(workspace, 'p2.svg'), PANEL_B)
    await symlink(outside, join(workspace, 'outlink'))

    const ok = await execute('scifig_compose_panels', {
      panels: ['p1.svg', 'p2.svg'],
      output: 'combined.svg',
      layout: '1x2',
    })
    expect(ok.isError).toBe(false)
    const val = ok.value as { output: string; audit: { status: string } }
    expect(val.output).toBe('combined.svg')
    expect(val.audit.status).toBe('pass')
    expect(await readFile(join(workspace, 'combined.svg'), 'utf8')).toContain('scifig-p1-plot-area')

    const escape = await execute('scifig_compose_panels', {
      panels: ['p1.svg', 'p2.svg'],
      output: 'outlink/evil.svg',
    })
    expect(escape.isError).toBe(true)
  })

  it('scifig_render runs Python script with PYTHONDONTWRITEBYTECODE=1, auto-audits SVG, and catches errors/timeouts', async () => {
    const { workspace, execute } = await createHarness()
    const script = [
      'import os, pathlib',
      'assert os.environ.get("PYTHONDONTWRITEBYTECODE") == "1"',
      'assert os.environ.get("MPLBACKEND") == "Agg"',
      'svg = """<svg xmlns="http://www.w3.org/2000/svg" width="220pt" height="140pt" viewBox="0 0 220 140">',
      '  <line x1="30" y1="110" x2="200" y2="110" stroke="#111" stroke-width="0.7"/>',
      '  <text x="115" y="130" text-anchor="middle" font-size="8pt">Generated Axis</text>',
      '</svg>"""',
      'pathlib.Path("generated.svg").write_text(svg, encoding="utf-8")',
      'print("rendered ok")',
    ].join('\n')
    await writeFile(join(workspace, 'make_fig.py'), script)

    const ok = await execute('scifig_render', {
      script: 'make_fig.py',
      expectedOutputs: ['generated.svg'],
    })
    expect(ok.isError).toBe(false)
    const val = ok.value as {
      exitCode: number
      stdout: string
      auditedOutputs: Array<{ path: string; audit: { status: string; score: number } }>
    }
    expect(val.exitCode).toBe(0)
    expect(val.stdout).toContain('rendered ok')
    expect(val.auditedOutputs).toHaveLength(1)
    expect(val.auditedOutputs[0]!.path).toBe('generated.svg')
    expect(val.auditedOutputs[0]!.audit.status).toBe('pass')

    // Failing script surfaces structured error.
    await writeFile(join(workspace, 'fail.py'), 'import sys; sys.stderr.write("boom\\n"); sys.exit(2)\n')
    const failed = await execute('scifig_render', { script: 'fail.py' })
    expect(failed.isError).toBe(true)

    // Timed-out script surfaces timeout error.
    await writeFile(join(workspace, 'slow.py'), 'import time; time.sleep(5)\n')
    const timedOut = await execute('scifig_render', { script: 'slow.py', timeoutMs: 1000 })
    expect(timedOut.isError).toBe(true)
  }, 20_000)
})
