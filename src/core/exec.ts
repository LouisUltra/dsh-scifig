/**
 * Cross-platform executable discovery and subprocess helper.
 *
 * Shared by `scifig_env_check`, `scifig_render`, and `/api/scifig/env` so the
 * tools and browser panel always agree on which binaries are installed.
 *
 * @module @louisultra/dsh-scifig/core
 */
import { accessSync, constants, statSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'

function platformFallbackDirs(): string[] {
  if (process.platform === 'darwin') {
    return ['/opt/homebrew/bin', '/usr/local/bin', '/Applications/Inkscape.app/Contents/MacOS']
  }
  if (process.platform === 'linux') {
    return ['/usr/local/bin', '/usr/bin']
  }
  return []
}

function condaBinDirsForRoot(root: string): string[] {
  return process.platform === 'win32'
    ? [root, join(root, 'Scripts'), join(root, 'Library', 'bin'), join(root, 'bin')]
    : [join(root, 'bin')]
}

function condaBinFallbackDirs(): string[] {
  const home = homedir()
  return ['miniforge3', 'mambaforge', 'miniconda3', 'anaconda3', 'micromamba']
    .flatMap(name => condaBinDirsForRoot(join(home, name)))
}

/** Executable search path: inherited PATH first, then platform & conda fallbacks. */
export function executableSearchDirs(): string[] {
  const fromEnv = (process.env.PATH ?? '').split(delimiter).filter(dir => dir.length > 0)
  return [...new Set([...fromEnv, ...platformFallbackDirs(), ...condaBinFallbackDirs()])]
}

/** Whether `candidate` is a regular executable file (rejects directories to prevent ENOTDIR). */
function isExecutableFile(candidate: string): boolean {
  try {
    if (!statSync(candidate).isFile()) return false
    accessSync(candidate, constants.X_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Resolve an executable name in-process without shelling out to `which`/`where`.
 * Handles Windows `PATHEXT` and platform fallback directories.
 */
export function resolveExecutable(name: string, searchDirs: readonly string[] = executableSearchDirs()): string | undefined {
  if (isAbsolute(name) || name.includes('/') || name.includes('\\')) {
    return isExecutableFile(name) ? name : undefined
  }
  const extensions = process.platform === 'win32'
    ? ['', ...(process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(ext => ext.length > 0)]
    : ['']
  for (const dir of searchDirs) {
    for (const extension of extensions) {
      const candidate = join(dir, name + extension)
      if (isExecutableFile(candidate)) return candidate
    }
  }
  return undefined
}

/**
 * Resolve a Python interpreter: explicit config, `SCIFIG_PYTHON`,
 * `DSH_OFFICE_PYTHON`, then `python3` and `python`.
 */
export function resolvePythonExecutable(configured?: string, searchDirs?: readonly string[]): string | undefined {
  const candidates = [
    ...new Set(
      [configured, process.env.SCIFIG_PYTHON, process.env.DSH_OFFICE_PYTHON, 'python3', 'python']
        .filter((name): name is string => name !== undefined && name.trim().length > 0)
        .map(name => name.trim()),
    ),
  ]
  for (const candidate of candidates) {
    const resolved = resolveExecutable(candidate, searchDirs)
    if (resolved !== undefined) return resolved
  }
  return undefined
}

export interface SubprocessResult {
  readonly exitCode: number
  readonly stdout: string
  readonly stderr: string
  readonly timedOut: boolean
  readonly aborted: boolean
}

export interface SpawnBufferedOptions {
  readonly cwd?: string
  readonly timeoutMs?: number
  readonly signal?: AbortSignal
  readonly env?: Record<string, string | undefined>
  readonly maxOutputBytes?: number
}

/**
 * Spawn a command with buffered stdout/stderr capture, hard timeout cleanup,
 * AbortSignal cancellation, and `PYTHONDONTWRITEBYTECODE=1` always injected.
 */
export function spawnBuffered(
  executable: string,
  args: readonly string[],
  options: SpawnBufferedOptions = {},
): Promise<SubprocessResult> {
  const timeoutMs = options.timeoutMs ?? 10_000
  const maxBytes = options.maxOutputBytes ?? 1_048_576
  return new Promise((resolvePromise) => {
    if (options.signal?.aborted === true) {
      resolvePromise({ exitCode: -1, stdout: '', stderr: 'aborted', timedOut: false, aborted: true })
      return
    }
    let child: ReturnType<typeof spawn>
    let settled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    const outChunks: Buffer[] = []
    const errChunks: Buffer[] = []
    let outBytes = 0
    let errBytes = 0

    const onAbort = () => {
      child?.kill('SIGKILL')
      settle({
        exitCode: -1,
        stdout: Buffer.concat(outChunks).toString('utf8'),
        stderr: Buffer.concat(errChunks).toString('utf8') || 'aborted',
        timedOut: false,
        aborted: true,
      })
    }

    const settle = (value: SubprocessResult) => {
      if (settled) return
      settled = true
      if (timer !== undefined) clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
      resolvePromise(value)
    }

    try {
      child = spawn(executable, [...args], {
        ...(options.cwd !== undefined ? { cwd: options.cwd } : {}),
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          ...(options.env ?? {}),
          PYTHONDONTWRITEBYTECODE: '1',
        },
      })
    } catch (error) {
      settle({
        exitCode: -1,
        stdout: '',
        stderr: error instanceof Error ? error.message : String(error),
        timedOut: false,
        aborted: false,
      })
      return
    }

    options.signal?.addEventListener('abort', onAbort, { once: true })

    child.stdout?.on('data', (chunk: Buffer) => {
      if (outBytes >= maxBytes) return
      const slice = chunk.length + outBytes > maxBytes ? chunk.subarray(0, maxBytes - outBytes) : chunk
      outBytes += slice.length
      outChunks.push(slice)
    })
    child.stderr?.on('data', (chunk: Buffer) => {
      if (errBytes >= maxBytes) return
      const slice = chunk.length + errBytes > maxBytes ? chunk.subarray(0, maxBytes - errBytes) : chunk
      errBytes += slice.length
      errChunks.push(slice)
    })
    child.on('error', (error) => {
      settle({
        exitCode: -1,
        stdout: Buffer.concat(outChunks).toString('utf8'),
        stderr: error.message,
        timedOut: false,
        aborted: false,
      })
    })
    child.on('close', (code) => {
      settle({
        exitCode: code ?? -1,
        stdout: Buffer.concat(outChunks).toString('utf8'),
        stderr: Buffer.concat(errChunks).toString('utf8'),
        timedOut: false,
        aborted: false,
      })
    })
    timer = setTimeout(() => {
      child.kill('SIGKILL')
      settle({
        exitCode: -1,
        stdout: Buffer.concat(outChunks).toString('utf8'),
        stderr: Buffer.concat(errChunks).toString('utf8') || `timed out after ${timeoutMs}ms`,
        timedOut: true,
        aborted: false,
      })
    }, timeoutMs)
  })
}
