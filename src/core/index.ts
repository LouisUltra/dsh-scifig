/**
 * Service definition for the SciFig capability seam (`ctx.scifig`).
 *
 * Owns Python interpreter resolution, environment probing, workspace-confined
 * plotting script execution (`PYTHONDONTWRITEBYTECODE=1`, `MPLBACKEND=Agg`),
 * serialized document writes, and bundled-skill registration into DSH.
 *
 * @module @louisultra/dsh-scifig/core
 */
import { Context, Service } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { SciFigError } from './error.ts'
import { probeSciFigEnvironment, type EnvProbeSummary } from './env.ts'
import { resolvePythonExecutable, spawnBuffered, type SubprocessResult } from './exec.ts'
import { SciFigSkillProvider } from './skills.ts'

export { SciFigError, isSciFigError, isErrnoCode, type SciFigErrorCode } from './error.ts'
export { bundledSkillsDir, isStrictlyInsideWorkspace, withinWorkspace, toWorkspaceRelative } from './paths.ts'
export {
  executableSearchDirs,
  resolveExecutable,
  resolvePythonExecutable,
  spawnBuffered,
  type SubprocessResult,
  type SpawnBufferedOptions,
} from './exec.ts'
export {
  probeSciFigEnvironment,
  type EnvCategory,
  type EnvProbeRow,
  type EnvProbeSummary,
  type ProbeEnvironmentOptions,
} from './env.ts'
export {
  parseDelimitedText,
  profileDatasetContent,
  type DatasetFormat,
  type ColumnType,
  type NumericStats,
  type CategoricalLevel,
  type GroupSummaryEntry,
  type GroupSummary,
  type ColumnProfile,
  type DatasetProfile,
  type ProfileOptions,
} from './dataset.ts'
export {
  PALETTES,
  JOURNALS,
  mmToInches,
  listPalettes,
  listJournals,
  buildMatplotlibRcSnippet,
  lookupSciFigSpecs,
  type PaletteColor,
  type PaletteSpec,
  type JournalSpec,
  type ColumnMode,
  type SciFigSpecResult,
} from './palettes.ts'
export {
  parseTransform,
  parseLengthToPt,
  parseSvgDimensions,
  auditSvg,
  type RectBox,
  type AuditedTextBox,
  type AuditRule,
  type AuditSeverity,
  type AuditFinding,
  type SvgAuditOptions,
  type SvgAuditResult,
} from './svg-audit.ts'
export {
  namespaceSvgIds,
  composeSvgPanels,
  type PanelLabelStyle,
  type PanelInput,
  type ComposePanelsOptions,
  type ComposedPanelPlacement,
  type ComposePanelsResult,
} from './svg-compose.ts'
export { SciFigSkillProvider } from './skills.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    scifig: SciFigRuntime
  }
}

export interface SciFigRuntimeConfig {
  /** Explicit Python executable override; falls back to SCIFIG_PYTHON, DSH_OFFICE_PYTHON, PATH, conda. */
  readonly pythonExecutable?: string
  /** Default timeout in milliseconds for plotting scripts (default 30000 ms). */
  readonly defaultTimeoutMs?: number
  /** Default minimum font size threshold in pt for SVG audits (default 6 pt). */
  readonly minFontPt?: number
  /** Default minimum stroke width threshold in pt for SVG audits (default 0.4 pt). */
  readonly minStrokePt?: number
}

export class SciFigRuntime extends Service {
  static inject = ['skills']
  static Config: z<SciFigRuntimeConfig> = z.object({
    pythonExecutable: z.string(),
    defaultTimeoutMs: z.number(),
    minFontPt: z.number(),
    minStrokePt: z.number(),
  })

  readonly config: {
    readonly pythonExecutable: string | undefined
    readonly defaultTimeoutMs: number
    readonly minFontPt: number
    readonly minStrokePt: number
  }

  private readonly writeLocks = new Map<string, Promise<unknown>>()

  constructor(ctx: Context, config: SciFigRuntimeConfig = {}) {
    super(ctx, 'scifig')
    this.config = {
      pythonExecutable: config.pythonExecutable,
      defaultTimeoutMs: config.defaultTimeoutMs ?? 30_000,
      minFontPt: config.minFontPt ?? 6,
      minStrokePt: config.minStrokePt ?? 0.4,
    }
    this.registerBundledSkills(ctx)
  }

  private registerBundledSkills(ctx: Context): void {
    const skills = ctx.get('skills')
    if (skills === undefined) {
      this.ctx.logger?.warn?.('scifig: skills service unavailable; bundled skills not registered')
      return
    }
    const dispose = skills.registerProvider(() => new SciFigSkillProvider())
    this.ctx.effect(() => dispose, 'scifig bundled skills')
  }

  /**
   * Resolve the Python interpreter using runtime config and platform search
   * paths. Does not cache `undefined`, so installing Python mid-session is
   * picked up without restarting the host.
   */
  resolvePythonExecutable(): string | undefined {
    return resolvePythonExecutable(this.config.pythonExecutable)
  }

  /** Concurrently probe Python, plotting libraries, and vector conversion tools. */
  probeEnvironment(signal?: AbortSignal): Promise<EnvProbeSummary> {
    const pythonExecutable = this.resolvePythonExecutable()
    return probeSciFigEnvironment({
      ...(pythonExecutable !== undefined ? { pythonExecutable } : {}),
      ...(signal !== undefined ? { signal } : {}),
    })
  }

  /** Serialize concurrent file writes targeting the same canonical path. */
  async withFileWrite<T>(canonicalPath: string, task: () => Promise<T>): Promise<T> {
    const previous = this.writeLocks.get(canonicalPath) ?? Promise.resolve()
    const run = previous.then(task, task)
    const chained = run.then(() => undefined, () => undefined)
    this.writeLocks.set(canonicalPath, chained)
    try {
      return await run
    } finally {
      if (this.writeLocks.get(canonicalPath) === chained) this.writeLocks.delete(canonicalPath)
    }
  }

  /**
   * Run a workspace Python plotting script with `PYTHONDONTWRITEBYTECODE=1`,
   * headless `MPLBACKEND=Agg`, explicit cwd, timeout, and AbortSignal.
   */
  async runPythonScript(
    scriptAbsolutePath: string,
    args: readonly string[],
    options: { readonly cwd: string; readonly timeoutMs?: number; readonly signal?: AbortSignal },
  ): Promise<{ readonly executable: string; readonly result: SubprocessResult }> {
    const executable = this.resolvePythonExecutable()
    if (executable === undefined) {
      throw new SciFigError(
        'no Python 3 interpreter found; install Python 3 or configure scifig.pythonExecutable / SCIFIG_PYTHON',
        'SCIFIG_PYTHON_UNAVAILABLE',
      )
    }
    const timeoutMs = Math.max(1_000, Math.min(options.timeoutMs ?? this.config.defaultTimeoutMs, 120_000))
    const result = await spawnBuffered(executable, [scriptAbsolutePath, ...args], {
      cwd: options.cwd,
      timeoutMs,
      ...(options.signal !== undefined ? { signal: options.signal } : {}),
      env: {
        MPLBACKEND: 'Agg',
        PYTHONDONTWRITEBYTECODE: '1',
      },
    })
    return { executable, result }
  }
}

export default SciFigRuntime
