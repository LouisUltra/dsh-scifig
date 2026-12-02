/**
 * SciFig capability plugin for DSH — bare package-name entry.
 *
 * `cordis.patch.yml` mounts three entries: `./core` (`ctx.scifig` service +
 * bundled skills), `./tool` (6 deterministic model tools), and this bare root
 * entry (`scifig-client`) so the host resolves `package.json`, serves
 * `dsh.client`, and mounts `/api/scifig/*` routes sharing the runtime's
 * Python resolver and write lock.
 *
 * @module @louisultra/dsh-scifig
 */
import { basename } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { registerHttp, type ConnectionLike, type WorkspaceEntry } from './http.ts'

export * as core from './core/index.ts'
export * as tool from './tool/index.ts'

export const name = 'scifig-client'
export const inject: string[] = []

interface WorkspaceRegistryLike {
  readonly entities?: Map<string, { readonly path?: unknown }>
}

interface SciFigServiceLike {
  readonly withFileWrite?: <T>(path: string, task: () => Promise<T>) => Promise<T>
  readonly resolvePythonExecutable?: () => string | undefined
}

function optionalService<T>(ctx: Context, service: string): T | undefined {
  return (ctx as unknown as { get: (name: string) => unknown }).get(service) as T | undefined
}

export function registeredWorkspaces(ctx: Context): WorkspaceEntry[] {
  const entities = optionalService<WorkspaceRegistryLike>(ctx, 'workspaceRegistry')?.entities
  if (!(entities instanceof Map) || entities.size === 0) return []
  const rows: WorkspaceEntry[] = []
  for (const [id, entity] of entities.entries()) {
    if (typeof entity?.path === 'string' && entity.path.length > 0) {
      rows.push({ id, path: entity.path, name: basename(entity.path) || entity.path })
    }
  }
  return rows
}

function resolveWorkspace(ctx: Context, request?: Request): string | undefined {
  const rows = registeredWorkspaces(ctx)
  if (rows.length === 0) return undefined
  const requestedId = request !== undefined ? (() => {
    try {
      return new URL(request.url).searchParams.get('workspace')
    } catch {
      return null
    }
  })() : null
  if (requestedId !== null && requestedId.length > 0) {
    const match = rows.find(row => row.id === requestedId)
    return match?.path
  }
  return rows[0]?.path
}

export const apply = (ctx: Context): void => {
  ctx.inject(['connection', 'scifig'], (inner) => {
    const connection = optionalService<ConnectionLike>(inner, 'connection')
    const service = optionalService<SciFigServiceLike>(inner, 'scifig')
    registerHttp({
      workspace: (request?: Request) => resolveWorkspace(inner, request),
      workspaces: () => registeredWorkspaces(inner),
      log: (message: string) => inner.logger?.warn?.(message),
      ...(service?.withFileWrite !== undefined ? { withWrite: service.withFileWrite.bind(service) } : {}),
      ...(service?.resolvePythonExecutable !== undefined
        ? { resolvePythonExecutable: service.resolvePythonExecutable.bind(service) }
        : {}),
    }, connection)
  })
}
