/**
 * Concurrent cross-platform toolchain probe for SciFig.
 *
 * Probes Python 3, matplotlib, numpy, scipy, PyMuPDF (fitz/pymupdf),
 * rsvg-convert, and inkscape without installing or bundling binaries.
 * Always passes `PYTHONDONTWRITEBYTECODE=1`.
 *
 * @module @louisultra/dsh-scifig/core
 */
import { resolveExecutable, resolvePythonExecutable, spawnBuffered } from './exec.ts'

export type EnvCategory = 'runtime' | 'python_pkg' | 'vector_tool'

export interface EnvProbeRow {
  readonly id: string
  readonly label: string
  readonly category: EnvCategory
  readonly enables: string
  readonly state: 'ready' | 'missing'
  readonly detail?: string
  readonly executable?: string
  readonly hint?: string
}

export interface EnvProbeSummary {
  readonly rows: readonly EnvProbeRow[]
  readonly ready: number
  readonly total: number
  readonly pythonExecutable?: string
  readonly plottingReady: boolean
  readonly vectorToolsReady: boolean
}

export interface ProbeEnvironmentOptions {
  readonly pythonExecutable?: string
  readonly signal?: AbortSignal
  readonly timeoutMs?: number
}

function firstLine(text: string, max = 96): string {
  const line = text.trim().split(/\r?\n/)[0] ?? ''
  return line.slice(0, max)
}

function pythonImportSnippet(moduleName: string): string {
  if (moduleName === 'pymupdf') {
    return [
      'import sys',
      'try:',
      '    import pymupdf as m',
      '    v = getattr(m, "__version__", None) or getattr(m, "version", ("",))[0]',
      '    sys.stdout.write(str(v))',
      'except Exception:',
      '    import warnings',
      '    warnings.filterwarnings("ignore")',
      '    import fitz as m',
      '    v = getattr(m, "__version__", None) or getattr(m, "version", ("",))[0]',
      '    sys.stdout.write(str(v))',
    ].join('\n')
  }
  return `import ${moduleName}, sys; sys.stdout.write(str(getattr(${moduleName}, "__version__", "installed")))`
}

/**
 * Concurrently probe the local scientific plotting and vector export toolchain.
 * Never throws; missing tools return `state: 'missing'` with concrete install hints.
 */
export async function probeSciFigEnvironment(options: ProbeEnvironmentOptions = {}): Promise<EnvProbeSummary> {
  const timeoutMs = options.timeoutMs ?? 8_000
  const pythonExecutable = options.pythonExecutable ?? resolvePythonExecutable()
  const rsvgExecutable = resolveExecutable('rsvg-convert')
  const inkscapeExecutable = resolveExecutable('inkscape')

  const runProbe = async (executable: string | undefined, args: readonly string[]) => {
    if (executable === undefined) {
      return { ok: false, stdout: '', stderr: 'not found' }
    }
    const res = await spawnBuffered(executable, args, {
      timeoutMs,
      ...(options.signal !== undefined ? { signal: options.signal } : {}),
    })
    return { ok: res.exitCode === 0 && !res.timedOut && !res.aborted, stdout: res.stdout, stderr: res.stderr }
  }

  const [python, rsvg, inkscape] = await Promise.all([
    runProbe(pythonExecutable, ['--version']),
    runProbe(rsvgExecutable, ['--version']),
    runProbe(inkscapeExecutable, ['--version']),
  ])

  const pythonReady = python.ok && pythonExecutable !== undefined
  const [matplotlib, numpy, scipy, pymupdf] = pythonReady
    ? await Promise.all([
        runProbe(pythonExecutable, ['-c', pythonImportSnippet('matplotlib')]),
        runProbe(pythonExecutable, ['-c', pythonImportSnippet('numpy')]),
        runProbe(pythonExecutable, ['-c', pythonImportSnippet('scipy')]),
        runProbe(pythonExecutable, ['-c', pythonImportSnippet('pymupdf')]),
      ])
    : [undefined, undefined, undefined, undefined]

  const rows: EnvProbeRow[] = [
    {
      id: 'python',
      label: 'Python 3',
      category: 'runtime',
      enables: '运行可复现绘图脚本（scifig_render）',
      state: pythonReady ? 'ready' : 'missing',
      ...(pythonReady ? { detail: firstLine(python.stdout || python.stderr), executable: pythonExecutable } : {}),
      ...(pythonReady ? {} : { hint: 'macOS: brew install python3；Windows: python.org 安装包或 conda' }),
    },
    {
      id: 'matplotlib',
      label: 'matplotlib',
      category: 'python_pkg',
      enables: '生成矢量 SVG/PDF 出版级科研图表',
      state: matplotlib?.ok === true ? 'ready' : 'missing',
      ...(matplotlib?.ok === true ? { detail: `matplotlib ${firstLine(matplotlib.stdout)}` } : {}),
      ...(matplotlib?.ok === true ? {} : { hint: 'python3 -m pip install matplotlib numpy scipy' }),
    },
    {
      id: 'numpy',
      label: 'numpy',
      category: 'python_pkg',
      enables: '数值数组计算与统计误差线',
      state: numpy?.ok === true ? 'ready' : 'missing',
      ...(numpy?.ok === true ? { detail: `numpy ${firstLine(numpy.stdout)}` } : {}),
      ...(numpy?.ok === true ? {} : { hint: 'python3 -m pip install numpy' }),
    },
    {
      id: 'scipy',
      label: 'scipy',
      category: 'python_pkg',
      enables: '显著性检验（t-test / Mann-Whitney / Wilcoxon）与曲线拟合',
      state: scipy?.ok === true ? 'ready' : 'missing',
      ...(scipy?.ok === true ? { detail: `scipy ${firstLine(scipy.stdout)}` } : {}),
      ...(scipy?.ok === true ? {} : { hint: 'python3 -m pip install scipy' }),
    },
    {
      id: 'pymupdf',
      label: 'PyMuPDF (fitz)',
      category: 'python_pkg',
      enables: '将 PDF 图件转为高 DPI PNG 用于视觉核验',
      state: pymupdf?.ok === true ? 'ready' : 'missing',
      ...(pymupdf?.ok === true ? { detail: `PyMuPDF ${firstLine(pymupdf.stdout)}` } : {}),
      ...(pymupdf?.ok === true ? {} : { hint: 'python3 -m pip install pymupdf' }),
    },
    {
      id: 'rsvg-convert',
      label: 'rsvg-convert',
      category: 'vector_tool',
      enables: 'SVG 无损转高分辨率 PNG/PDF（librsvg）',
      state: rsvg.ok && rsvgExecutable !== undefined ? 'ready' : 'missing',
      ...(rsvg.ok && rsvgExecutable !== undefined ? { detail: firstLine(rsvg.stdout || rsvg.stderr), executable: rsvgExecutable } : {}),
      ...(rsvg.ok && rsvgExecutable !== undefined ? {} : { hint: 'macOS: brew install librsvg；Ubuntu: sudo apt install librsvg2-bin' }),
    },
    {
      id: 'inkscape',
      label: 'Inkscape',
      category: 'vector_tool',
      enables: 'SVG/PDF/EPS 矢量格式转换与字体转曲',
      state: inkscape.ok && inkscapeExecutable !== undefined ? 'ready' : 'missing',
      ...(inkscape.ok && inkscapeExecutable !== undefined ? { detail: firstLine(inkscape.stdout || inkscape.stderr), executable: inkscapeExecutable } : {}),
      ...(inkscape.ok && inkscapeExecutable !== undefined ? {} : { hint: 'macOS: brew install --cask inkscape；Linux: sudo apt install inkscape' }),
    },
  ]

  const ready = rows.filter(row => row.state === 'ready').length
  return {
    rows,
    ready,
    total: rows.length,
    ...(pythonReady ? { pythonExecutable } : {}),
    plottingReady: pythonReady && matplotlib?.ok === true && numpy?.ok === true,
    vectorToolsReady: rsvg.ok || inkscape.ok || pymupdf?.ok === true,
  }
}
