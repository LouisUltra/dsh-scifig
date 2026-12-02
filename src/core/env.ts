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
  /** Single-line shell-executable command for the current OS (PEP 668 venv-safe for pip). */
  readonly copyCommand?: string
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
  readonly platform?: NodeJS.Platform
}

function platformInstallCommand(
  toolId: 'python' | 'matplotlib' | 'numpy' | 'scipy' | 'pymupdf' | 'rsvg-convert' | 'inkscape',
  platform: NodeJS.Platform,
): { readonly hint: string; readonly copyCommand: string } {
  const isWin = platform === 'win32'
  const isMac = platform === 'darwin'
  const venvPip = (pkgs: string): string =>
    isWin
      ? `python -m venv .venv && .venv\\Scripts\\pip install ${pkgs}`
      : `python3 -m venv .venv && .venv/bin/pip install ${pkgs}`

  switch (toolId) {
    case 'python': {
      const copyCommand = isMac
        ? 'brew install python3'
        : isWin
          ? 'winget install -e --id Python.Python.3.12'
          : 'sudo apt install -y python3 python3-venv'
      return { hint: copyCommand, copyCommand }
    }
    case 'matplotlib': {
      const copyCommand = venvPip('matplotlib numpy scipy')
      return { hint: copyCommand, copyCommand }
    }
    case 'numpy': {
      const copyCommand = venvPip('numpy')
      return { hint: copyCommand, copyCommand }
    }
    case 'scipy': {
      const copyCommand = venvPip('scipy')
      return { hint: copyCommand, copyCommand }
    }
    case 'pymupdf': {
      const copyCommand = venvPip('pymupdf')
      return { hint: copyCommand, copyCommand }
    }
    case 'rsvg-convert': {
      const copyCommand = isMac
        ? 'brew install librsvg'
        : isWin
          ? 'choco install rsvg-convert'
          : 'sudo apt install -y librsvg2-bin'
      return { hint: copyCommand, copyCommand }
    }
    case 'inkscape': {
      const copyCommand = isMac
        ? 'brew install --cask inkscape'
        : isWin
          ? 'winget install -e --id Inkscape.Inkscape'
          : 'sudo apt install -y inkscape'
      return { hint: copyCommand, copyCommand }
    }
  }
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
  const platform = options.platform ?? process.platform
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
      ...(pythonReady ? {} : platformInstallCommand('python', platform)),
    },
    {
      id: 'matplotlib',
      label: 'matplotlib',
      category: 'python_pkg',
      enables: '生成矢量 SVG/PDF 出版级科研图表',
      state: matplotlib?.ok === true ? 'ready' : 'missing',
      ...(matplotlib?.ok === true ? { detail: `matplotlib ${firstLine(matplotlib.stdout)}` } : {}),
      ...(matplotlib?.ok === true ? {} : platformInstallCommand('matplotlib', platform)),
    },
    {
      id: 'numpy',
      label: 'numpy',
      category: 'python_pkg',
      enables: '数值数组计算与统计误差线',
      state: numpy?.ok === true ? 'ready' : 'missing',
      ...(numpy?.ok === true ? { detail: `numpy ${firstLine(numpy.stdout)}` } : {}),
      ...(numpy?.ok === true ? {} : platformInstallCommand('numpy', platform)),
    },
    {
      id: 'scipy',
      label: 'scipy',
      category: 'python_pkg',
      enables: '显著性检验（t-test / Mann-Whitney / Wilcoxon）与曲线拟合',
      state: scipy?.ok === true ? 'ready' : 'missing',
      ...(scipy?.ok === true ? { detail: `scipy ${firstLine(scipy.stdout)}` } : {}),
      ...(scipy?.ok === true ? {} : platformInstallCommand('scipy', platform)),
    },
    {
      id: 'pymupdf',
      label: 'PyMuPDF (fitz)',
      category: 'python_pkg',
      enables: '将 PDF 图件转为高 DPI PNG 用于视觉核验',
      state: pymupdf?.ok === true ? 'ready' : 'missing',
      ...(pymupdf?.ok === true ? { detail: `PyMuPDF ${firstLine(pymupdf.stdout)}` } : {}),
      ...(pymupdf?.ok === true ? {} : platformInstallCommand('pymupdf', platform)),
    },
    {
      id: 'rsvg-convert',
      label: 'rsvg-convert',
      category: 'vector_tool',
      enables: 'SVG 无损转高分辨率 PNG/PDF（librsvg）',
      state: rsvg.ok && rsvgExecutable !== undefined ? 'ready' : 'missing',
      ...(rsvg.ok && rsvgExecutable !== undefined ? { detail: firstLine(rsvg.stdout || rsvg.stderr), executable: rsvgExecutable } : {}),
      ...(rsvg.ok && rsvgExecutable !== undefined ? {} : platformInstallCommand('rsvg-convert', platform)),
    },
    {
      id: 'inkscape',
      label: 'Inkscape',
      category: 'vector_tool',
      enables: 'SVG/PDF/EPS 矢量格式转换与字体转曲',
      state: inkscape.ok && inkscapeExecutable !== undefined ? 'ready' : 'missing',
      ...(inkscape.ok && inkscapeExecutable !== undefined ? { detail: firstLine(inkscape.stdout || inkscape.stderr), executable: inkscapeExecutable } : {}),
      ...(inkscape.ok && inkscapeExecutable !== undefined ? {} : platformInstallCommand('inkscape', platform)),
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
