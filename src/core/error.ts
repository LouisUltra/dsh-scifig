/**
 * Structured error type for the SciFig capability seam.
 * @module @louisultra/dsh-scifig/core
 */

export type SciFigErrorCode =
  | 'SCIFIG_IO'
  | 'SCIFIG_WORKSPACE_ESCAPE'
  | 'SCIFIG_DATASET_INVALID'
  | 'SCIFIG_SVG_INVALID'
  | 'SCIFIG_COMPOSE_INVALID'
  | 'SCIFIG_PYTHON_UNAVAILABLE'
  | 'SCIFIG_RENDER_FAILED'
  | 'SCIFIG_RENDER_TIMEOUT'

export class SciFigError extends Error {
  readonly code: SciFigErrorCode

  constructor(message: string, code: SciFigErrorCode, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'SciFigError'
    this.code = code
  }
}

export function isSciFigError(error: unknown): error is SciFigError {
  return error instanceof SciFigError || (
    typeof error === 'object' &&
    error !== null &&
    (error as { name?: unknown }).name === 'SciFigError' &&
    typeof (error as { code?: unknown }).code === 'string'
  )
}

export function isErrnoCode(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === code
}
