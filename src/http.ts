/**
 * Host-side HTTP routes backing the SciFig 4-tab browser panel.
 *
 * Every route sets `requestBody: 'buffered'`, confines workspace paths through
 * the shared `withinWorkspace` guard (resolving symlinks and rejecting dangling
 * links / escapes / macOS `/var` prefix drift), and returns structured JSON.
 *
 * @module @louisultra/dsh-scifig/http
 */
import { mkdir, readdir, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  auditSvg,
  composeSvgPanels,
  listJournals,
  listPalettes,
  lookupSciFigSpecs,
  probeSciFigEnvironment,
  profileDatasetContent,
  SciFigError,
  withinWorkspace,
  type DatasetProfile,
  type PanelLabelStyle,
  type SvgAuditOptions,
  type SvgAuditResult,
} from './core/index.ts'

export interface WorkspaceEntry {
  readonly id: string
  readonly path: string
  readonly name: string
}

export interface ConnectionLike {
  readonly fetch?: {
    readonly register?: (route: {
      readonly path: string
      readonly methods: readonly string[]
      readonly requestBody?: 'buffered' | 'streaming'
      readonly fetch: (request: Request) => Promise<Response>
    }) => unknown
  }
}

export interface HttpContext {
  /** Workspace root the panel browses; undefined when no workspace is registered/selected. */
  readonly workspace: (request?: Request) => string | undefined
  readonly workspaces?: () => readonly WorkspaceEntry[]
  readonly log?: (message: string) => void
  readonly withWrite?: <T>(path: string, task: () => Promise<T>) => Promise<T>
  readonly resolvePythonExecutable?: () => string | undefined
}

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' } as const
const SKIP_DIRS = new Set(['node_modules', '.git', 'lib', 'dist', 'build', '.next', '.venv', 'venv', '__pycache__'])
const DATASET_EXTS = new Set(['.csv', '.tsv', '.tab', '.json'])
const MAX_CACHE_ENTRIES = 200

function setBoundedCache<T>(cache: Map<string, T>, key: string, value: T): void {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value
    if (oldest !== undefined) cache.delete(oldest)
  }
  cache.set(key, value)
}

function parseAuditQueryOptions(url: URL | undefined): {
  readonly auditOpts: SvgAuditOptions
  readonly cacheTag: string
  readonly targetWidthMm?: number
} {
  if (url === undefined) return { auditOpts: {}, cacheTag: '' }
  const parsePos = (name: string, min: number, max: number): number | undefined => {
    const raw = url.searchParams.get(name)
    if (raw === null || raw.trim().length === 0) return undefined
    const n = Number(raw)
    if (!Number.isFinite(n) || n < min || n > max) return undefined
    return n
  }
  const minFontPt = parsePos('minFontPt', 1, 72)
  const minStrokePt = parsePos('minStrokePt', 0.05, 20)
  const targetWidthMm = parsePos('targetWidthMm', 20, 500)
  const auditOpts: SvgAuditOptions = {
    ...(minFontPt !== undefined ? { minFontPt } : {}),
    ...(minStrokePt !== undefined ? { minStrokePt } : {}),
  }
  const cacheTag = `${minFontPt ?? ''}|${minStrokePt ?? ''}`
  return {
    auditOpts,
    cacheTag,
    ...(targetWidthMm !== undefined ? { targetWidthMm } : {}),
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS })
}

function safeUrl(request: Request): URL | undefined {
  try {
    return new URL(request.url)
  } catch {
    return undefined
  }
}

async function writeTextAtomic(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temp = `${path}.scifig-tmp-${process.pid}-${Date.now()}`
  try {
    await writeFile(temp, content, 'utf8')
    await rename(temp, path)
  } catch (error) {
    await unlink(temp).catch(() => undefined)
    throw error
  }
}

async function canonicalWorkspace(raw: string): Promise<string> {
  return await realpath(resolve(raw)).catch(() => resolve(raw))
}

/** Find tabular CSV/TSV/JSON files inside the workspace (bounded depth <= 3, max 50). */
async function findDatasets(workspaceRaw: string): Promise<Array<{ path: string; format: string; sizeBytes: number; updatedAt: string }>> {
  const root = await canonicalWorkspace(workspaceRaw)
  const found: Array<{ path: string; format: string; sizeBytes: number; updatedAt: string }> = []

  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 3 || found.length >= 50) return
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (found.length >= 50) return
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full, depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      const ext = extname(entry.name).toLowerCase()
      if (!DATASET_EXTS.has(ext)) continue
      // Skip common manifest/config JSONs when scanning for datasets.
      if (ext === '.json' && /^(package|package-lock|tsconfig|cordis-patch\.schema|pyrightconfig|UPSTREAM)\b/i.test(entry.name)) {
        continue
      }
      try {
        const info = await stat(full)
        if (info.size > 10 * 1024 * 1024) continue
        if (ext === '.json') {
          const text = await readFile(full, 'utf8')
          profileDatasetContent(text, { filePath: full, previewLimit: 0 })
        }
        found.push({
          path: relative(root, full).split(sep).join('/'),
          format: ext === '.tsv' || ext === '.tab' ? 'tsv' : ext.slice(1),
          sizeBytes: info.size,
          updatedAt: new Date(info.mtimeMs).toISOString().slice(0, 10),
        })
      } catch {
        // Ignore non-tabular JSON or unreadable files.
      }
    }
  }

  await walk(root, 0)
  return found.sort((left, right) => left.path.localeCompare(right.path))
}

/** Find SVG figures inside the workspace with quick publication audit summaries. */
async function findFigures(
  workspaceRaw: string,
  auditOpts: SvgAuditOptions,
  cacheTag: string,
  auditCache: Map<string, SvgAuditResult>,
): Promise<Array<{
  path: string
  sizeBytes: number
  updatedAt: string
  widthPt: number
  heightPt: number
  status: 'pass' | 'warn' | 'fail'
  score: number
  errorCount: number
  warnCount: number
}>> {
  const root = await canonicalWorkspace(workspaceRaw)
  const found: Array<{
    path: string
    sizeBytes: number
    updatedAt: string
    widthPt: number
    heightPt: number
    status: 'pass' | 'warn' | 'fail'
    score: number
    errorCount: number
    warnCount: number
  }> = []

  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 3 || found.length >= 50) return
    let entries
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (found.length >= 50) return
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        await walk(full, depth + 1)
        continue
      }
      if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.svg') continue
      try {
        const info = await stat(full)
        if (info.size > 10 * 1024 * 1024) continue
        const cacheKey = `${full}|${info.mtimeMs}|${info.size}|${cacheTag}`
        let audit = auditCache.get(cacheKey)
        if (audit === undefined) {
          const raw = await readFile(full, 'utf8')
          audit = auditSvg(raw, auditOpts)
          setBoundedCache(auditCache, cacheKey, audit)
        }
        found.push({
          path: relative(root, full).split(sep).join('/'),
          sizeBytes: info.size,
          updatedAt: new Date(info.mtimeMs).toISOString().slice(0, 10),
          widthPt: audit.widthPt,
          heightPt: audit.heightPt,
          status: audit.status,
          score: audit.score,
          errorCount: audit.errorCount,
          warnCount: audit.warnCount,
        })
      } catch {
        // Ignore unreadable or non-SVG files.
      }
    }
  }

  await walk(root, 0)
  return found.sort((left, right) => left.path.localeCompare(right.path))
}

export function registerHttp(ctx: HttpContext, connection: ConnectionLike | undefined): boolean {
  const register = connection?.fetch?.register
  if (typeof register !== 'function') return false

  const datasetCache = new Map<string, DatasetProfile>()
  const auditCache = new Map<string, SvgAuditResult>()
  const writeChains = new Map<string, Promise<unknown>>()
  const localWriteLock = async <T>(key: string, task: () => Promise<T>): Promise<T> => {
    const previous = writeChains.get(key) ?? Promise.resolve()
    const run = previous.then(task, task)
    const chained = run.then(() => undefined, () => undefined)
    writeChains.set(key, chained)
    try {
      return await run
    } finally {
      if (writeChains.get(key) === chained) writeChains.delete(key)
    }
  }
  const writeLock = <T>(key: string, task: () => Promise<T>): Promise<T> =>
    ctx.withWrite !== undefined ? ctx.withWrite(key, task) : localWriteLock(key, task)

  const guard = (handler: (request: Request) => Promise<Response>) => async (request: Request): Promise<Response> => {
    try {
      return await handler(request)
    } catch (error) {
      const message = error instanceof SciFigError
        ? `${error.code}: ${error.message}`
        : error instanceof Error ? error.message : String(error)
      ctx.log?.(`scifig panel route failed: ${message}`)
      return json({ error: message }, 500)
    }
  }

  const requireWorkspace = (request: Request): { readonly ws: string } | { readonly response: Response } => {
    const ws = ctx.workspace(request)
    if (typeof ws !== 'string' || ws.trim().length === 0) {
      return { response: json({ error: '未检测到可用工作区，请先在左侧栏打开或选择工作区' }, 400) }
    }
    return { ws }
  }

  const readJsonBody = async (request: Request): Promise<{ body: Record<string, unknown> } | { error: string }> => {
    try {
      const parsed: unknown = await request.json()
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return { error: 'request body must be a JSON object' }
      }
      return { body: parsed as Record<string, unknown> }
    } catch (error) {
      return { error: `request body is not valid JSON: ${error instanceof Error ? error.message : String(error)}` }
    }
  }

  // 0. Registered workspaces list
  register({
    path: '/api/scifig/workspaces',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const list = ctx.workspaces?.()
      if (list !== undefined) {
        return json({ workspaces: list })
      }
      const single = ctx.workspace(request)
      return json({
        workspaces: typeof single === 'string' && single.length > 0
          ? [{ id: 'default', path: single, name: basename(single) || single }]
          : [],
      })
    }),
  })

  // 1. Environment probe
  register({
    path: '/api/scifig/env',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const py = ctx.resolvePythonExecutable?.()
      const summary = await probeSciFigEnvironment(py !== undefined ? { pythonExecutable: py } : {})
      const ws = ctx.workspace(request)
      return json({
        rows: summary.rows,
        ready: summary.ready,
        total: summary.total,
        plottingReady: summary.plottingReady,
        vectorToolsReady: summary.vectorToolsReady,
        workspace: ws ?? '',
      })
    }),
  })

  // 2. Workspace dataset list
  register({
    path: '/api/scifig/datasets',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const resolved = requireWorkspace(request)
      if ('response' in resolved) return resolved.response
      return json({
        datasets: await findDatasets(resolved.ws),
      })
    }),
  })

  // 3. Profile one workspace dataset (cached by path, mtimeMs, size)
  register({
    path: '/api/scifig/dataset',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const resolved = requireWorkspace(request)
      if ('response' in resolved) return resolved.response
      const url = safeUrl(request)
      if (url === undefined) return json({ error: 'invalid request url' }, 400)
      const rel = url.searchParams.get('path') ?? ''
      const absolute = await withinWorkspace(resolved.ws, rel)
      if (absolute === undefined) return json({ error: 'path escapes the workspace' }, 400)
      let info
      try {
        info = await stat(absolute)
      } catch (error) {
        return json({ error: `cannot read dataset: ${error instanceof Error ? error.message : String(error)}` }, 404)
      }
      const cacheKey = `${absolute}|${info.mtimeMs}|${info.size}`
      const cached = datasetCache.get(cacheKey)
      if (cached !== undefined) {
        return json({ path: rel, ...cached })
      }
      let raw: string
      try {
        raw = await readFile(absolute, 'utf8')
      } catch (error) {
        return json({ error: `cannot read dataset: ${error instanceof Error ? error.message : String(error)}` }, 404)
      }
      try {
        const profile = profileDatasetContent(raw, { filePath: absolute, previewLimit: 15 })
        setBoundedCache(datasetCache, cacheKey, profile)
        return json({ path: rel, ...profile })
      } catch (error) {
        return json({ error: `invalid dataset: ${error instanceof Error ? error.message : String(error)}` }, 400)
      }
    }),
  })

  // 4. Workspace SVG gallery (honors preset minFontPt / minStrokePt)
  register({
    path: '/api/scifig/figures',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const resolved = requireWorkspace(request)
      if ('response' in resolved) return resolved.response
      const { auditOpts, cacheTag } = parseAuditQueryOptions(safeUrl(request))
      return json({
        figures: await findFigures(resolved.ws, auditOpts, cacheTag, auditCache),
      })
    }),
  })

  // 5. Full interactive audit for one workspace SVG (honors preset minFontPt / minStrokePt / targetWidthMm, cached)
  register({
    path: '/api/scifig/audit',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const resolved = requireWorkspace(request)
      if ('response' in resolved) return resolved.response
      const url = safeUrl(request)
      if (url === undefined) return json({ error: 'invalid request url' }, 400)
      const rel = url.searchParams.get('path') ?? ''
      const absolute = await withinWorkspace(resolved.ws, rel)
      if (absolute === undefined) return json({ error: 'path escapes the workspace' }, 400)
      const { auditOpts, cacheTag, targetWidthMm } = parseAuditQueryOptions(url)
      let info
      try {
        info = await stat(absolute)
      } catch (error) {
        return json({ error: `cannot read SVG: ${error instanceof Error ? error.message : String(error)}` }, 404)
      }
      const cacheKey = `${absolute}|${info.mtimeMs}|${info.size}|${cacheTag}`
      const cached = auditCache.get(cacheKey)
      if (cached !== undefined) {
        return json({
          path: rel,
          ...(targetWidthMm !== undefined ? { targetWidthMm } : {}),
          ...cached,
        })
      }
      let raw: string
      try {
        raw = await readFile(absolute, 'utf8')
      } catch (error) {
        return json({ error: `cannot read SVG: ${error instanceof Error ? error.message : String(error)}` }, 404)
      }
      try {
        const audit = auditSvg(raw, auditOpts)
        setBoundedCache(auditCache, cacheKey, audit)
        return json({
          path: rel,
          ...(targetWidthMm !== undefined ? { targetWidthMm } : {}),
          ...audit,
        })
      } catch (error) {
        return json({ error: `invalid SVG: ${error instanceof Error ? error.message : String(error)}` }, 400)
      }
    }),
  })

  // 6. Safe sandboxed SVG asset delivery for <img> preview
  register({
    path: '/api/scifig/figure-raw',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const resolved = requireWorkspace(request)
      if ('response' in resolved) return resolved.response
      const url = safeUrl(request)
      if (url === undefined) return json({ error: 'invalid request url' }, 400)
      const rel = url.searchParams.get('path') ?? ''
      const absolute = await withinWorkspace(resolved.ws, rel)
      if (absolute === undefined) return json({ error: 'path escapes the workspace' }, 400)
      if (extname(absolute).toLowerCase() !== '.svg') {
        return json({ error: 'only .svg files may be previewed through figure-raw' }, 400)
      }
      let raw: string
      try {
        raw = await readFile(absolute, 'utf8')
      } catch (error) {
        return json({ error: `cannot read SVG: ${error instanceof Error ? error.message : String(error)}` }, 404)
      }
      return new Response(raw, {
        status: 200,
        headers: {
          'content-type': 'image/svg+xml; charset=utf-8',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          'cache-control': 'no-store',
        },
      })
    }),
  })

  // 7. One-click multi-panel composition from the panel
  register({
    path: '/api/scifig/compose',
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const resolved = requireWorkspace(request)
      if ('response' in resolved) return resolved.response
      const parsed = await readJsonBody(request)
      if ('error' in parsed) return json({ error: parsed.error }, 400)
      const body = parsed.body
      const panelPaths = Array.isArray(body.panels) ? body.panels.filter((p): p is string => typeof p === 'string') : []
      const outputRel = typeof body.output === 'string' ? body.output.trim() : ''
      if (panelPaths.length < 2 || panelPaths.length > 6) {
        return json({ error: 'panels must contain 2 to 6 SVG paths' }, 400)
      }
      if (outputRel.length === 0 || !outputRel.toLowerCase().endsWith('.svg')) {
        return json({ error: 'output must be a workspace .svg path' }, 400)
      }

      const ws = resolved.ws
      const resolvedPanels: Array<{ canonical: string; rel: string }> = []
      for (const rel of panelPaths) {
        const canonical = await withinWorkspace(ws, rel)
        if (canonical === undefined) return json({ error: `panel path escapes workspace: ${rel}` }, 400)
        resolvedPanels.push({ canonical, rel })
      }
      const outputCanonical = await withinWorkspace(ws, outputRel)
      if (outputCanonical === undefined) return json({ error: 'output path escapes the workspace' }, 400)

      const labelStyle: PanelLabelStyle =
        body.labelStyle === 'uppercase-bold' || body.labelStyle === 'paren-lower' || body.labelStyle === 'none'
          ? body.labelStyle
          : 'lowercase-bold'
      const layout = typeof body.layout === 'string' ? body.layout : undefined
      const targetWidthMm = typeof body.targetWidthMm === 'number' ? body.targetWidthMm : undefined

      return await writeLock(outputCanonical, async () => {
        let inputs
        try {
          inputs = await Promise.all(resolvedPanels.map(async (item) => ({
            svgContent: await readFile(item.canonical, 'utf8'),
            sourcePath: item.rel,
          })))
        } catch (error) {
          return json({ error: `failed to read panel SVG: ${error instanceof Error ? error.message : String(error)}` }, 404)
        }
        let composed
        try {
          composed = composeSvgPanels(inputs, {
            ...(layout !== undefined ? { layout } : {}),
            ...(targetWidthMm !== undefined ? { targetWidthMm } : {}),
            labelStyle,
          })
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : String(error) }, 400)
        }
        await writeTextAtomic(outputCanonical, composed.svg)
        for (const key of auditCache.keys()) {
          if (key.startsWith(`${outputCanonical}|`)) auditCache.delete(key)
        }
        const audit = auditSvg(composed.svg)
        return json({
          output: outputRel,
          widthMm: composed.widthMm,
          heightMm: composed.heightMm,
          layout: composed.layout,
          panels: composed.panels,
          audit,
        })
      })
    }),
  })

  // 8. Journal specs and colorblind-safe palettes reference
  register({
    path: '/api/scifig/palettes',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async (request) => {
      const url = safeUrl(request)
      const journal = url?.searchParams.get('journal') ?? 'nature'
      const palette = url?.searchParams.get('palette') ?? 'okabe-ito'
      const modeParam = url?.searchParams.get('columnMode')
      const columnMode = modeParam === 'double' || modeParam === 'one_half' ? modeParam : 'single'
      const selected = lookupSciFigSpecs({ journal, palette, columnMode })
      return json({
        selected,
        journals: listJournals(),
        palettes: listPalettes(),
      })
    }),
  })

  // 9. Bundled skill catalog
  register({
    path: '/api/scifig/skills',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: guard(async () => {
      const moduleDir = fileURLToPath(new URL('.', import.meta.url))
      const skillsDir = resolve(moduleDir, '..', 'skills')
      const result: Array<{ name: string; description: string; whenToUse?: string; files: number }> = []
      let entries
      try {
        entries = await readdir(skillsDir, { withFileTypes: true })
      } catch {
        return json({ skills: [], error: 'skills directory not found in the package' })
      }
      for (const entry of entries) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue
        try {
          const raw = await readFile(join(skillsDir, entry.name, 'SKILL.md'), 'utf8')
          const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)
          const front = match?.[1] ?? ''
          const name = /^name:\s*(.+)$/m.exec(front)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? entry.name
          const description = /^description:\s*(.+)$/m.exec(front)?.[1]?.trim().replace(/^["']|["']$/g, '') ?? ''
          const whenToUse = /^whenToUse:\s*(.+)$/m.exec(front)?.[1]?.trim().replace(/^["']|["']$/g, '')
          const files = (await readdir(join(skillsDir, entry.name), { withFileTypes: true })).length
          result.push({
            name,
            description,
            ...(whenToUse !== undefined && whenToUse.length > 0 ? { whenToUse } : {}),
            files,
          })
        } catch {
          // Directory without SKILL.md is not a skill.
        }
      }
      result.sort((left, right) => left.name.localeCompare(right.name))
      return json({ skills: result })
    }),
  })

  return true
}

export { withinWorkspace }
