// Real DSH 0.2.2-rc.3 Runtime probe (synthetic workspace, zero remote model calls, zero network).
// Mounts the real Cordis Context, system-prompt, tool registry, native tool executor,
// local fs service, skill registry, ctx.scifig, and all 6 model-facing SciFig tools.
import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const { Context } = await import('@deepseek-ai/cordis')
const { SkillRegistry } = await import('@deepseek-ai/dsh-skill')
const core = await import('../lib/core/index.js')
const tool = await import('../lib/tool/index.js')

const workspace = await mkdtemp(join(tmpdir(), 'scifig-probe-'))
const outside = await mkdtemp(join(tmpdir(), 'scifig-probe-out-'))
const report = {
  success: false,
  scope: 'real DSH 0.2.2-rc.3 tools, skill registry, native executor, and fs-local; no remote model',
  checks: [],
}

try {
  const ctx = new Context()
  const systemPrompt = await import('@deepseek-ai/dsh-system-prompt')
  await ctx.plugin(systemPrompt.default)
  const dshTools = await import('@deepseek-ai/dsh-tools')
  await ctx.plugin(dshTools.default)

  let hasExecutor = false
  try {
    const toolExecutor = await import('@deepseek-ai/dsh-tool-executor-native')
    await ctx.plugin({ apply: toolExecutor.apply, inject: toolExecutor.inject, name: toolExecutor.name })
    hasExecutor = true
  } catch {
    hasExecutor = false
  }

  const fsLocal = await import('@deepseek-ai/dsh-fs-local')
  await ctx.plugin(fsLocal.default, { cwd: workspace })
  new SkillRegistry(ctx)

  await ctx.plugin(core.default)
  await ctx.plugin({ apply: tool.apply, inject: tool.inject, Config: tool.Config, name: tool.name })

  assert.ok(ctx.scifig, 'ctx.scifig service mounted')
  assert.ok(ctx.skills, 'ctx.skills registry mounted')
  report.checks.push('1. scifig service, tools, and skill registry mount on DSH 0.2.2-rc.3')

  // 2. Bundled skills registration
  const skills = await ctx.skills.list()
  const bundledNames = skills.filter(s => s.provider === 'scifig-bundled').map(s => s.name).sort()
  assert.deepEqual(bundledNames, ['publication-figure', 'statistical-comparison'])
  const pubSkill = await ctx.skills.get('publication-figure')
  assert.ok(pubSkill.content.includes('scifig_audit_svg'))
  assert.equal(pubSkill.resourceBase.kind, 'directory')
  report.checks.push('2. both bundled skills (publication-figure, statistical-comparison) register and load')

  const parent = {
    id: 'probe-session',
    ctx: new Context(),
    status: 'running',
    session: { header: { cwd: workspace } },
  }

  const execute = async (name, args = {}) => {
    const signal = new AbortController().signal
    if (hasExecutor) {
      const batch = await ctx.tools.execute({
        calls: [{ id: name, name, arguments: JSON.stringify(args) }],
        signal,
        agent: parent,
      })
      const settled = batch.results?.[0]?.result
      if (settled === undefined) throw new Error(`no result for ${name}`)
      return settled
    }
    return ctx.tools.execute({ callId: name, name, arguments: args, signal, agent: parent })
  }

  // 3. scifig_env_check
  const env = await execute('scifig_env_check')
  assert.equal(env.isError, false, JSON.stringify(env))
  assert.equal(env.value.total, 7)
  assert.deepEqual(
    env.value.rows.map(r => r.id),
    ['python', 'matplotlib', 'numpy', 'scipy', 'pymupdf', 'rsvg-convert', 'inkscape'],
  )
  assert.equal(env.value.pythonExecutable, ctx.scifig.resolvePythonExecutable())
  report.checks.push(`3. scifig_env_check probes 7 toolchain items concurrently (ready=${env.value.ready}/7)`)

  // 4. scifig_dataset_profile on CSV
  const csvSample = [
    'group,time_h,expression_fold,viability_pct',
    'Control,0,1.02,98.4',
    'Control,12,1.05,97.2',
    'DrugA,0,1.00,98.1',
    'DrugA,12,2.48,91.0',
    'DrugB,0,0.99,98.3',
    'DrugB,12,4.05,81.8',
  ].join('\n')
  await writeFile(join(workspace, 'experiment.csv'), csvSample, 'utf8')
  const prof = await execute('scifig_dataset_profile', { path: 'experiment.csv' })
  assert.equal(prof.isError, false, JSON.stringify(prof))
  assert.equal(prof.value.rowCount, 6)
  assert.equal(prof.value.columnCount, 4)
  assert.ok(prof.value.candidateGroups.includes('group'))
  assert.ok(prof.value.candidateX.includes('time_h'))
  assert.ok(prof.value.candidateY.includes('expression_fold'))
  report.checks.push('4. scifig_dataset_profile parses CSV and infers numeric stats and candidate roles')

  // 5. scifig_dataset_profile on TSV and JSON
  await writeFile(join(workspace, 'metrics.tsv'), 'model\tf1\nBase\t0.81\nSciFig\t0.93\n', 'utf8')
  const profTsv = await execute('scifig_dataset_profile', { path: 'metrics.tsv' })
  assert.equal(profTsv.isError, false, JSON.stringify(profTsv))
  assert.equal(profTsv.value.format, 'tsv')
  assert.equal(profTsv.value.rowCount, 2)
  report.checks.push('5. scifig_dataset_profile auto-detects TSV format and computes stats')

  // 6. scifig_palettes
  const pal = await execute('scifig_palettes', { journal: 'nature', palette: 'okabe-ito', columnMode: 'double' })
  assert.equal(pal.isError, false, JSON.stringify(pal))
  assert.equal(pal.value.journal.selectedWidthMm, 183)
  assert.equal(pal.value.palette.cvdSafe, true)
  assert.ok(pal.value.matplotlibSnippet.includes('"svg.fonttype": "none"'))
  assert.ok(pal.value.matplotlibSnippet.includes('"pdf.fonttype": 42'))
  report.checks.push('6. scifig_palettes returns Nature double-column specs, Okabe-Ito swatches, and rcParams')

  // 7. scifig_audit_svg passes clean publication figure
  const cleanSvg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="250pt" height="170pt" viewBox="0 0 250 170">',
    '  <defs><clipPath id="plot-clip"><rect x="40" y="20" width="190" height="115"/></clipPath></defs>',
    '  <line x1="40" y1="135" x2="230" y2="135" stroke="#111" stroke-width="0.7"/>',
    '  <line x1="40" y1="20" x2="40" y2="135" stroke="#111" stroke-width="0.7"/>',
    '  <g clip-path="url(#plot-clip)"><polyline fill="none" stroke="#0072B2" stroke-width="1.2" points="50,120 135,80 220,40"/></g>',
    '  <text x="135" y="14" text-anchor="middle" font-size="8pt">Clean Publication Panel</text>',
    '  <text x="135" y="160" text-anchor="middle" font-size="7.5pt">Time (h)</text>',
    '  <text x="14" y="78" text-anchor="middle" transform="rotate(-90 14 78)" font-size="7.5pt">Response</text>',
    '</svg>',
  ].join('\n')
  await writeFile(join(workspace, 'panel_a.svg'), cleanSvg, 'utf8')
  await writeFile(join(workspace, 'panel_b.svg'), cleanSvg.replace('Clean Publication Panel', 'Secondary Panel'), 'utf8')
  const auditClean = await execute('scifig_audit_svg', { path: 'panel_a.svg' })
  assert.equal(auditClean.isError, false, JSON.stringify(auditClean))
  assert.equal(auditClean.value.status, 'pass')
  assert.equal(auditClean.value.score, 100)
  report.checks.push('7. scifig_audit_svg passes a clean publication SVG with score 100')

  // 8. scifig_audit_svg detects overlap, overflow, small font, and hairline
  const defectiveSvg = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">',
    '  <line x1="20" y1="90" x2="180" y2="90" stroke="#111" stroke-width="0.2"/>',
    '  <text x="50" y="45" font-size="10pt">Alpha Condition</text>',
    '  <text x="58" y="47" font-size="10pt">Beta Condition</text>',
    '  <text x="175" y="75" font-size="9pt">Overflowing Right Label Text</text>',
    '  <text x="40" y="110" font-size="4pt">Tiny Note</text>',
    '</svg>',
  ].join('\n')
  await writeFile(join(workspace, 'defective.svg'), defectiveSvg, 'utf8')
  const auditBad = await execute('scifig_audit_svg', { path: 'defective.svg' })
  assert.equal(auditBad.isError, false, JSON.stringify(auditBad))
  assert.equal(auditBad.value.status, 'fail')
  const rules = new Set(auditBad.value.findings.map(f => f.rule))
  assert.ok(rules.has('text-overlap'), 'detected text-overlap')
  assert.ok(rules.has('text-overflow'), 'detected text-overflow')
  assert.ok(rules.has('font-size-too-small'), 'detected font-size-too-small')
  assert.ok(rules.has('hairline-stroke'), 'detected hairline-stroke')
  report.checks.push('8. scifig_audit_svg detects overlap, viewBox overflow, <6pt font, and <0.4pt hairline')

  // 9. scifig_compose_panels writes atomically via ctx.fs and namespaces IDs
  const composed = await execute('scifig_compose_panels', {
    panels: ['panel_a.svg', 'panel_b.svg'],
    output: 'plate_ab.svg',
    layout: '1x2',
    labelStyle: 'lowercase-bold',
    targetWidthMm: 180,
  })
  assert.equal(composed.isError, false, JSON.stringify(composed))
  assert.deepEqual(composed.value.layout, { rows: 1, cols: 2 })
  assert.deepEqual(composed.value.panels.map(p => p.label), ['a', 'b'])
  assert.equal(composed.value.audit.status, 'pass')
  const plateRaw = await readFile(join(workspace, 'plate_ab.svg'), 'utf8')
  assert.ok(plateRaw.includes('id="scifig-p0-plot-clip"'))
  assert.ok(plateRaw.includes('id="scifig-p1-plot-clip"'))
  report.checks.push('9. scifig_compose_panels writes 1x2 plate via ctx.fs with namespaced clipPath IDs and clean audit')

  // 10. scifig_compose_panels 2x2 uppercase-bold
  const plate4 = await execute('scifig_compose_panels', {
    panels: ['panel_a.svg', 'panel_b.svg', 'panel_a.svg', 'panel_b.svg'],
    output: 'plate_2x2.svg',
    layout: '2x2',
    labelStyle: 'uppercase-bold',
  })
  assert.equal(plate4.isError, false, JSON.stringify(plate4))
  assert.deepEqual(plate4.value.panels.map(p => p.label), ['A', 'B', 'C', 'D'])
  report.checks.push('10. scifig_compose_panels aligns 2x2 grid with uppercase-bold panel labels')

  // 11. scifig_render runs Python script, sets PYTHONDONTWRITEBYTECODE=1, and auto-audits output SVG
  const pyScript = [
    'import os, pathlib',
    'assert os.environ.get("PYTHONDONTWRITEBYTECODE") == "1"',
    'assert os.environ.get("MPLBACKEND") == "Agg"',
    'svg = """<svg xmlns="http://www.w3.org/2000/svg" width="240pt" height="150pt" viewBox="0 0 240 150">',
    '  <line x1="36" y1="120" x2="220" y2="120" stroke="#111" stroke-width="0.7"/>',
    '  <text x="128" y="140" text-anchor="middle" font-size="8pt">Simulated Concentration (uM)</text>',
    '  <text x="128" y="18" text-anchor="middle" font-size="8.5pt">Reproducible Output</text>',
    '</svg>"""',
    'pathlib.Path("rendered_plot.svg").write_text(svg, encoding="utf-8")',
    'print("probe-render-ok")',
  ].join('\n')
  await writeFile(join(workspace, 'plot_probe.py'), pyScript, 'utf8')
  const rendered = await execute('scifig_render', { script: 'plot_probe.py' })
  assert.equal(rendered.isError, false, JSON.stringify(rendered))
  assert.equal(rendered.value.exitCode, 0)
  assert.ok(rendered.value.stdout.includes('probe-render-ok'))
  assert.equal(rendered.value.auditedOutputs.length, 1)
  assert.equal(rendered.value.auditedOutputs[0].path, 'rendered_plot.svg')
  assert.equal(rendered.value.auditedOutputs[0].audit.status, 'pass')
  report.checks.push('11. scifig_render runs Python with PYTHONDONTWRITEBYTECODE=1 and auto-audits generated SVG')

  // 12. Security: workspace traversal and symlink escapes are refused across tools
  await writeFile(join(outside, 'secret.csv'), 'a,b\n1,2\n', 'utf8')
  await symlink(outside, join(workspace, 'escape-link'))
  const esc1 = await execute('scifig_dataset_profile', { path: '../etc/passwd' })
  const esc2 = await execute('scifig_dataset_profile', { path: 'escape-link/secret.csv' })
  const esc3 = await execute('scifig_compose_panels', { panels: ['panel_a.svg', 'panel_b.svg'], output: 'escape-link/out.svg' })
  const esc4 = await execute('scifig_render', { script: '../outside.py' })
  assert.equal(esc1.isError, true)
  assert.equal(esc2.isError, true)
  assert.equal(esc3.isError, true)
  assert.equal(esc4.isError, true)
  report.checks.push('12. workspace confinement blocks traversal and symlink escapes across profile, compose, and render')

  // 13. Error taxonomy: malformed SVG surfaces SCIFIG_SVG_INVALID cleanly
  await writeFile(join(workspace, 'broken.svg'), 'not valid svg content', 'utf8')
  const badSvg = await execute('scifig_audit_svg', { path: 'broken.svg' })
  assert.equal(badSvg.isError, true)
  assert.match(String(badSvg.content?.[0]?.text ?? badSvg.error ?? ''), /<svg>/)
  report.checks.push('13. invalid SVG surfaces structured SciFigError taxonomy')

  // 14. Error taxonomy: script non-zero exit surfaces SCIFIG_RENDER_FAILED cleanly
  await writeFile(join(workspace, 'broken.py'), 'import sys; sys.stderr.write("plot failed\\n"); sys.exit(3)\n', 'utf8')
  const badRun = await execute('scifig_render', { script: 'broken.py' })
  assert.equal(badRun.isError, true)
  assert.match(String(badRun.content?.[0]?.text ?? badRun.error ?? ''), /exited 3/)
  report.checks.push('14. failing Python plotting script surfaces exit code and captured stderr')

  // 15. Error taxonomy: scifig_render enforces timeout cleanly
  await writeFile(join(workspace, 'hang.py'), 'import time; time.sleep(5)\n', 'utf8')
  const timedOut = await execute('scifig_render', { script: 'hang.py', timeoutMs: 1000 })
  assert.equal(timedOut.isError, true)
  assert.match(String(timedOut.content?.[0]?.text ?? timedOut.error ?? ''), /timed out/)
  report.checks.push('15. scifig_render enforces hard timeout on hanging scripts')

  report.success = true
  console.log(JSON.stringify(report, null, 2))
} catch (error) {
  report.success = false
  report.error = String(error && error.stack ? error.stack : error)
  console.error(JSON.stringify(report, null, 2))
  process.exitCode = 1
} finally {
  await rm(workspace, { recursive: true, force: true }).catch(() => undefined)
  await rm(outside, { recursive: true, force: true }).catch(() => undefined)
}
