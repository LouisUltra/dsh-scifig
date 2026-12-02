import { afterEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { registerHttp, withinWorkspace } from '../../src/http.ts'

const PANEL_A = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'panel_a.svg'), 'utf8')
const PANEL_B = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'panel_b.svg'), 'utf8')
const SAMPLE_CSV = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'gene_expression.csv'), 'utf8')

const createdDirs: string[] = []

async function makeWorkspace(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'scifig-http-'))
  createdDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(createdDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

interface Registered {
  readonly path: string
  readonly methods: readonly string[]
  readonly requestBody?: 'buffered' | 'streaming'
  readonly fetch: (request: Request) => Promise<Response>
}

function mount(workspace: string, extras: { python?: () => string | undefined } = {}): Map<string, Registered> {
  const routes = new Map<string, Registered>()
  const connection = {
    fetch: {
      register: (route: Registered) => {
        routes.set(route.path, route)
      },
    },
  }
  const ok = registerHttp({
    workspace: () => workspace,
    ...(extras.python !== undefined ? { resolvePythonExecutable: extras.python } : {}),
  }, connection)
  expect(ok).toBe(true)
  return routes
}

async function callJson(routes: Map<string, Registered>, path: string, query = ''): Promise<{ status: number; body: any }> {
  const route = routes.get(path)
  expect(route, `${path} registered`).toBeDefined()
  const response = await route!.fetch(new Request(`http://localhost${path}${query}`))
  return { status: response.status, body: await response.json() }
}

async function callPost(routes: Map<string, Registered>, path: string, payload: unknown): Promise<{ status: number; body: any }> {
  const route = routes.get(path)
  expect(route, `${path} registered`).toBeDefined()
  const response = await route!.fetch(new Request(`http://localhost${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  }))
  return { status: response.status, body: await response.json() }
}

describe('withinWorkspace security guard', () => {
  it('allows existing and not-yet-existing files inside the workspace and normalizes macOS realpath', async () => {
    const ws = await makeWorkspace()
    const root = await realpath(ws)
    await writeFile(join(ws, 'data.csv'), 'x,y\n1,2\n')
    expect(await withinWorkspace(ws, 'data.csv')).toBe(join(root, 'data.csv'))
    expect(await withinWorkspace(ws, 'figures/new_plot.svg')).toBe(join(root, 'figures', 'new_plot.svg'))
  })

  it('rejects empty paths, workspace root dot, parent traversal, and absolute outside paths', async () => {
    const ws = await makeWorkspace()
    expect(await withinWorkspace(ws, '')).toBeUndefined()
    expect(await withinWorkspace(ws, '   ')).toBeUndefined()
    expect(await withinWorkspace(ws, '.')).toBeUndefined()
    expect(await withinWorkspace(ws, '../secret.csv')).toBeUndefined()
    expect(await withinWorkspace(ws, '/etc/passwd')).toBeUndefined()
  })

  it('rejects symlinks to outside directories, new files under escaping symlinks, and dangling symlinks', async () => {
    const ws = await makeWorkspace()
    const outside = await makeWorkspace()
    await writeFile(join(outside, 'secret.csv'), 'a,b\n1,2\n')
    await symlink(outside, join(ws, 'escape-dir'))
    await symlink(join(outside, 'nonexistent.svg'), join(ws, 'dangling.svg'))

    expect(await withinWorkspace(ws, 'escape-dir/secret.csv')).toBeUndefined()
    expect(await withinWorkspace(ws, 'escape-dir/new_output.svg')).toBeUndefined()
    expect(await withinWorkspace(ws, 'dangling.svg')).toBeUndefined()
  })
})

describe('SciFig HTTP routes', () => {
  it('returns false when host connection exposes no fetch.register', () => {
    expect(registerHttp({ workspace: () => '/tmp' }, undefined)).toBe(false)
    expect(registerHttp({ workspace: () => '/tmp' }, {})).toBe(false)
  })

  it('registers all 10 /api/scifig/* routes with explicit buffered requestBody and returns 400 when no workspace exists', async () => {
    const routes = mount(await makeWorkspace())
    const expected = [
      '/api/scifig/workspaces',
      '/api/scifig/env',
      '/api/scifig/datasets',
      '/api/scifig/dataset',
      '/api/scifig/figures',
      '/api/scifig/audit',
      '/api/scifig/figure-raw',
      '/api/scifig/compose',
      '/api/scifig/palettes',
      '/api/scifig/skills',
    ]
    for (const path of expected) {
      const route = routes.get(path)
      expect(route, path).toBeDefined()
      expect(route?.requestBody, `${path} buffered`).toBe('buffered')
    }

    const noWsRoutes = new Map<string, Registered>()
    registerHttp({ workspace: () => undefined, workspaces: () => [] }, {
      fetch: { register: (r: Registered) => { noWsRoutes.set(r.path, r) } },
    })
    expect((await callJson(noWsRoutes, '/api/scifig/datasets')).status).toBe(400)
    expect((await callJson(noWsRoutes, '/api/scifig/figures')).status).toBe(400)
    expect((await callJson(noWsRoutes, '/api/scifig/workspaces')).body.workspaces).toEqual([])
  })

  it('probes environment via runtime-configured python resolver', async () => {
    let called = 0
    const routes = mount(await makeWorkspace(), {
      python: () => {
        called += 1
        return '/nonexistent/fake-python-for-test'
      },
    })
    const { status, body } = await callJson(routes, '/api/scifig/env')
    expect(status).toBe(200)
    expect(called).toBe(1)
    expect(body.total).toBe(7)
    expect(body.rows.find((r: { id: string }) => r.id === 'python').state).toBe('missing')
  }, 20_000)

  it('lists and profiles workspace datasets and refuses workspace escapes', async () => {
    const ws = await makeWorkspace()
    await mkdir(join(ws, 'data'), { recursive: true })
    await writeFile(join(ws, 'data', 'gene_expression.csv'), SAMPLE_CSV)
    await writeFile(join(ws, 'package.json'), '{"name":"ignored"}')
    const routes = mount(ws)

    const list = await callJson(routes, '/api/scifig/datasets')
    expect(list.status).toBe(200)
    expect(list.body.datasets).toHaveLength(1)
    expect(list.body.datasets[0].path).toBe('data/gene_expression.csv')

    const detail = await callJson(routes, '/api/scifig/dataset', '?path=data/gene_expression.csv')
    expect(detail.status).toBe(200)
    expect(detail.body.rowCount).toBe(27)
    expect(detail.body.previewRows.length).toBeGreaterThan(0)

    const escape = await callJson(routes, '/api/scifig/dataset', '?path=../etc/passwd')
    expect(escape.status).toBe(400)
  })

  it('lists SVGs, returns full audit findings, and serves sandboxed figure-raw SVG', async () => {
    const ws = await makeWorkspace()
    await writeFile(join(ws, 'panel_a.svg'), PANEL_A)
    await writeFile(join(ws, 'notes.txt'), 'not an svg')
    const routes = mount(ws)

    const gallery = await callJson(routes, '/api/scifig/figures')
    expect(gallery.status).toBe(200)
    expect(gallery.body.figures).toHaveLength(1)
    expect(gallery.body.figures[0]).toMatchObject({ path: 'panel_a.svg', status: 'pass', score: 100 })

    const audit = await callJson(routes, '/api/scifig/audit', '?path=panel_a.svg')
    expect(audit.status).toBe(200)
    expect(audit.body.status).toBe('pass')
    expect(audit.body.textCount).toBeGreaterThan(5)

    // Preset minFontPt threshold re-audits accurately (panel_a has 7pt ticks, fails >= 9pt threshold)
    const strictAudit = await callJson(routes, '/api/scifig/audit', '?path=panel_a.svg&minFontPt=9')
    expect(strictAudit.status).toBe(200)
    expect(strictAudit.body.findings.some((f: { rule: string }) => f.rule === 'font-size-too-small')).toBe(true)

    const rawRoute = routes.get('/api/scifig/figure-raw')!
    const rawRes = await rawRoute.fetch(new Request('http://localhost/api/scifig/figure-raw?path=panel_a.svg'))
    expect(rawRes.status).toBe(200)
    expect(rawRes.headers.get('content-type')).toContain('image/svg+xml')
    expect(rawRes.headers.get('content-security-policy')).toContain('sandbox')
    expect(await rawRes.text()).toContain('<svg')

    const badExt = await callJson(routes, '/api/scifig/figure-raw', '?path=notes.txt')
    expect(badExt.status).toBe(400)
  })

  it('composes two workspace SVGs atomically via POST /api/scifig/compose and rejects escapes', async () => {
    const ws = await makeWorkspace()
    await writeFile(join(ws, 'a.svg'), PANEL_A)
    await writeFile(join(ws, 'b.svg'), PANEL_B)
    const routes = mount(ws)

    const ok = await callPost(routes, '/api/scifig/compose', {
      panels: ['a.svg', 'b.svg'],
      output: 'figures/plate.svg',
      layout: '1x2',
      labelStyle: 'lowercase-bold',
      targetWidthMm: 180,
    })
    expect(ok.status).toBe(200)
    expect(ok.body.output).toBe('figures/plate.svg')
    expect(ok.body.audit.status).toBe('pass')
    const written = await readFile(join(ws, 'figures', 'plate.svg'), 'utf8')
    expect(written).toContain('scifig-p0-plot-area')
    expect(written).toContain('scifig-p1-plot-area')

    const escapeOut = await callPost(routes, '/api/scifig/compose', {
      panels: ['a.svg', 'b.svg'],
      output: '../outside.svg',
    })
    expect(escapeOut.status).toBe(400)

    const tooFew = await callPost(routes, '/api/scifig/compose', {
      panels: ['a.svg'],
      output: 'out.svg',
    })
    expect(tooFew.status).toBe(400)
  })

  it('serves palettes and bundled skills metadata', async () => {
    const routes = mount(await makeWorkspace())
    const pal = await callJson(routes, '/api/scifig/palettes', '?journal=science&palette=tol-bright&columnMode=double')
    expect(pal.status).toBe(200)
    expect(pal.body.selected.journal.id).toBe('science')
    expect(pal.body.selected.palette.id).toBe('tol-bright')

    const skills = await callJson(routes, '/api/scifig/skills')
    expect(skills.status).toBe(200)
    expect(skills.body.skills.map((s: { name: string }) => s.name)).toEqual([
      'publication-figure',
      'statistical-comparison',
    ])
  })
})
