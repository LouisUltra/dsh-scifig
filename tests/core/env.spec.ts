import { afterEach, describe, expect, it } from 'vitest'
import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  probeSciFigEnvironment,
  resolveExecutable,
  resolvePythonExecutable,
  spawnBuffered,
} from '../../src/core/index.ts'

const dirs: string[] = []

async function makeTempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'scifig-env-test-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
})

describe('executable discovery and subprocess helper', () => {
  it('ignores directories with matching names to prevent ENOTDIR', async () => {
    const dir = await makeTempDir()
    await mkdir(join(dir, 'python3'))
    expect(resolveExecutable('python3', [dir])).toBeUndefined()
  })

  it('finds a regular executable file in custom searchDirs', async () => {
    const dir = await makeTempDir()
    const bin = join(dir, 'fake-tool')
    await writeFile(bin, '#!/bin/sh\necho ok\n', 'utf8')
    await chmod(bin, 0o755)
    expect(resolveExecutable('fake-tool', [dir])).toBe(bin)
  })

  it('prefers explicit configured interpreter over fallback candidates', async () => {
    const dir = await makeTempDir()
    const customPy = join(dir, 'custom-python')
    await writeFile(customPy, '#!/bin/sh\necho Python 3.99.0\n', 'utf8')
    await chmod(customPy, 0o755)
    expect(resolvePythonExecutable(customPy, [dir])).toBe(customPy)
  })

  it('always injects PYTHONDONTWRITEBYTECODE=1 into spawned processes', async () => {
    const res = await spawnBuffered(process.execPath, ['-e', 'process.stdout.write(process.env.PYTHONDONTWRITEBYTECODE || "")'], {
      timeoutMs: 5_000,
    })
    expect(res.exitCode).toBe(0)
    expect(res.stdout).toBe('1')
    expect(res.timedOut).toBe(false)
  })

  it('enforces hard timeout and reports timedOut=true', async () => {
    const res = await spawnBuffered(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'], {
      timeoutMs: 120,
    })
    expect(res.timedOut).toBe(true)
    expect(res.exitCode).toBe(-1)
  })

  it('honors AbortSignal cancellation immediately', async () => {
    const controller = new AbortController()
    controller.abort()
    const res = await spawnBuffered(process.execPath, ['-e', 'console.log("hi")'], {
      signal: controller.signal,
    })
    expect(res.aborted).toBe(true)
    expect(res.exitCode).toBe(-1)
  })
})

describe('probeSciFigEnvironment', () => {
  it('returns all 7 expected toolchain rows with actionable hints for missing items', async () => {
    const summary = await probeSciFigEnvironment()
    expect(summary.total).toBe(7)
    expect(summary.rows.map(r => r.id)).toEqual([
      'python',
      'matplotlib',
      'numpy',
      'scipy',
      'pymupdf',
      'rsvg-convert',
      'inkscape',
    ])
    expect(summary.ready).toBe(summary.rows.filter(r => r.state === 'ready').length)
    for (const row of summary.rows) {
      expect(row.enables.length).toBeGreaterThan(0)
      if (row.state === 'missing') {
        expect(typeof row.hint).toBe('string')
        expect(row.hint!.length).toBeGreaterThan(0)
      }
    }
  }, 30_000)

  it('marks python packages missing when given a nonexistent python executable and emits OS-executable copyCommands', async () => {
    const mac = await probeSciFigEnvironment({ pythonExecutable: '/nonexistent/scifig-missing-python', platform: 'darwin' })
    expect(mac.plottingReady).toBe(false)
    for (const id of ['python', 'matplotlib', 'numpy', 'scipy', 'pymupdf']) {
      const row = mac.rows.find(r => r.id === id)!
      expect(row.state).toBe('missing')
      expect(row.copyCommand).toBeTruthy()
      expect(row.copyCommand).not.toMatch(/macOS:|Linux:|Windows:|；/)
    }
    expect(mac.rows.find(r => r.id === 'python')?.copyCommand).toBe('brew install python3')
    expect(mac.rows.find(r => r.id === 'matplotlib')?.copyCommand).toContain('.venv/bin/pip install')

    const win = await probeSciFigEnvironment({ pythonExecutable: '/nonexistent/scifig-missing-python', platform: 'win32' })
    expect(win.rows.find(r => r.id === 'matplotlib')?.copyCommand).toContain('.venv\\Scripts\\pip install')
  }, 20_000)
})
