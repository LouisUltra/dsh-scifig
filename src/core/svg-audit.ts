/**
 * Pure TypeScript SVG publication quality auditor.
 *
 * Parses SVG `viewBox` / physical dimensions, recursive `<g>` transforms,
 * inline and `<style>` CSS declarations, `<text>`/`<tspan>` bounding boxes,
 * and stroked geometric primitives (`<line>`, `<path>`, `<rect>`, `<circle>`,
 * `<polyline>`, `<polygon>`).
 *
 * Detects five publication defects deterministically:
 *   1. `text-overlap`: pairwise colliding text labels
 *   2. `text-overflow`: text extending outside the SVG `viewBox`
 *   3. `font-size-too-small`: rendered text smaller than `minFontPt` (default 6 pt)
 *   4. `missing-axis-or-title`: absent descriptive labels (no text or ticks only)
 *   5. `hairline-stroke`: stroked lines/paths thinner than `minStrokePt` (default 0.4 pt)
 *
 * @module @louisultra/dsh-scifig/core
 */
import { SciFigError } from './error.ts'

export interface RectBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface AuditedTextBox {
  readonly index: number
  readonly text: string
  readonly fontSizePt: number
  readonly fontSizeUser: number
  readonly bbox: RectBox
  readonly rotated: boolean
}

export type AuditRule =
  | 'text-overlap'
  | 'text-overflow'
  | 'font-size-too-small'
  | 'missing-axis-or-title'
  | 'hairline-stroke'
  | 'element-overflow'

export type AuditSeverity = 'error' | 'warn'

export interface AuditFinding {
  readonly id: string
  readonly rule: AuditRule
  readonly severity: AuditSeverity
  readonly message: string
  readonly text?: string
  readonly relatedText?: string
  readonly bbox?: RectBox
  readonly relatedBbox?: RectBox
  readonly metric?: number
  readonly threshold?: number
}

export interface SvgAuditOptions {
  /** Minimum acceptable font size in typographic points (default 6 pt). */
  readonly minFontPt?: number
  /** Minimum acceptable stroke width in typographic points (default 0.4 pt). */
  readonly minStrokePt?: number
  /** Tolerance margin in user units when checking viewBox overflow (default 1.5). */
  readonly overflowTolerance?: number
}

export interface SvgAuditResult {
  readonly status: 'pass' | 'warn' | 'fail'
  readonly score: number
  readonly viewBox: RectBox
  readonly widthPt: number
  readonly heightPt: number
  readonly ptPerUserUnit: number
  readonly textCount: number
  readonly strokeCount: number
  readonly minFontPtObserved?: number
  readonly minStrokePtObserved?: number
  readonly errorCount: number
  readonly warnCount: number
  readonly findings: readonly AuditFinding[]
  readonly textBoxes: readonly AuditedTextBox[]
}

/** 2D affine transform matrix [a, b, c, d, e, f]: x' = ax + cy + e, y' = bx + dy + f. */
type Matrix = readonly [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

function mulMatrix(m1: Matrix, m2: Matrix): Matrix {
  const [a1, b1, c1, d1, e1, f1] = m1
  const [a2, b2, c2, d2, e2, f2] = m2
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ]
}

function applyPoint(m: Matrix, x: number, y: number): { x: number; y: number } {
  return {
    x: m[0] * x + m[2] * y + m[4],
    y: m[1] * x + m[3] * y + m[5],
  }
}

function matrixScale(m: Matrix): number {
  const sx = Math.hypot(m[0], m[1])
  const sy = Math.hypot(m[2], m[3])
  return Math.sqrt(sx * sy)
}

function matrixHasRotation(m: Matrix): boolean {
  return Math.abs(m[1]) > 1e-4 || Math.abs(m[2]) > 1e-4
}

export function parseTransform(raw: string | undefined): Matrix {
  if (raw === undefined || raw.trim().length === 0) return IDENTITY
  let acc: Matrix = IDENTITY
  const fnRe = /([a-zA-Z]+)\s*\(([^)]*)\)/g
  let match: RegExpExecArray | null
  while ((match = fnRe.exec(raw)) !== null) {
    const fn = match[1]!.toLowerCase()
    const nums = (match[2] ?? '')
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
      .filter(Number.isFinite)
    let next: Matrix = IDENTITY
    if (fn === 'translate' && nums.length >= 1) {
      next = [1, 0, 0, 1, nums[0]!, nums[1] ?? 0]
    } else if (fn === 'scale' && nums.length >= 1) {
      const sx = nums[0]!
      const sy = nums[1] ?? sx
      next = [sx, 0, 0, sy, 0, 0]
    } else if (fn === 'rotate' && nums.length >= 1) {
      const rad = (nums[0]! * Math.PI) / 180
      const cos = Math.cos(rad)
      const sin = Math.sin(rad)
      if (nums.length >= 3) {
        const cx = nums[1]!
        const cy = nums[2]!
        next = mulMatrix(mulMatrix([1, 0, 0, 1, cx, cy], [cos, sin, -sin, cos, 0, 0]), [1, 0, 0, 1, -cx, -cy])
      } else {
        next = [cos, sin, -sin, cos, 0, 0]
      }
    } else if (fn === 'matrix' && nums.length >= 6) {
      next = [nums[0]!, nums[1]!, nums[2]!, nums[3]!, nums[4]!, nums[5]!]
    } else if (fn === 'skewx' && nums.length >= 1) {
      next = [1, 0, Math.tan((nums[0]! * Math.PI) / 180), 1, 0, 0]
    } else if (fn === 'skewy' && nums.length >= 1) {
      next = [1, Math.tan((nums[0]! * Math.PI) / 180), 0, 1, 0, 0]
    }
    acc = mulMatrix(acc, next)
  }
  return acc
}

/** Convert an SVG length (pt, px, mm, cm, in, or unitless px) to typographic points (1 in = 72 pt, 1 px = 0.75 pt). */
export function parseLengthToPt(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(pt|px|mm|cm|in|pc|%)?\s*$/i.exec(raw)
  if (m === null) return undefined
  const value = Number(m[1])
  if (!Number.isFinite(value)) return undefined
  const unit = (m[2] ?? 'px').toLowerCase()
  switch (unit) {
    case 'pt': return value
    case 'px': return value * 0.75
    case 'in': return value * 72
    case 'cm': return (value / 2.54) * 72
    case 'mm': return (value / 25.4) * 72
    case 'pc': return value * 12
    default: return undefined
  }
}

/** Convert an SVG length into user units given `ptPerUserUnit`. */
function parseLengthToUser(raw: string | undefined, ptPerUserUnit: number): number | undefined {
  if (raw === undefined) return undefined
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*(pt|px|mm|cm|in|pc)?\s*$/i.exec(raw)
  if (m === null) return undefined
  const value = Number(m[1])
  if (!Number.isFinite(value)) return undefined
  const unit = m[2]?.toLowerCase()
  if (unit === undefined || unit === 'px') return value
  const pt = parseLengthToPt(raw)
  return pt !== undefined && ptPerUserUnit > 0 ? pt / ptPerUserUnit : value
}

function decodeXmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_all, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_all, hex) => String.fromCodePoint(parseInt(hex, 16)))
}

function parseAttributes(attrText: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const re = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let m: RegExpExecArray | null
  while ((m = re.exec(attrText)) !== null) {
    const key = m[1]!
    const value = decodeXmlEntities(m[2] ?? m[3] ?? '')
    attrs[key] = value
  }
  return attrs
}

function parseStyleDeclarations(styleText: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  if (styleText === undefined) return out
  for (const decl of styleText.split(';')) {
    const colon = decl.indexOf(':')
    if (colon <= 0) continue
    const prop = decl.slice(0, colon).trim().toLowerCase()
    const value = decl.slice(colon + 1).replace(/!important/i, '').trim()
    if (prop.length > 0 && value.length > 0) out[prop] = value
  }
  return out
}

function parseCssRules(svgContent: string): Map<string, Record<string, string>> {
  const rules = new Map<string, Record<string, string>>()
  const styleBlockRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi
  let block: RegExpExecArray | null
  while ((block = styleBlockRe.exec(svgContent)) !== null) {
    const css = (block[1] ?? '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!\[CDATA\[|\]\]>/g, '')
    const ruleRe = /([^{]+)\{([^}]*)\}/g
    let ruleMatch: RegExpExecArray | null
    while ((ruleMatch = ruleRe.exec(css)) !== null) {
      const selectors = ruleMatch[1]!.split(',').map(s => s.trim()).filter(Boolean)
      const decls = parseStyleDeclarations(ruleMatch[2])
      for (const selector of selectors) {
        rules.set(selector, { ...(rules.get(selector) ?? {}), ...decls })
      }
    }
  }
  return rules
}

interface InheritedStyle {
  readonly fontSize: string
  readonly stroke: string
  readonly strokeWidth: string
  readonly textAnchor: string
  readonly dominantBaseline: string
  readonly hidden: boolean
  readonly inDefs: boolean
  readonly clipped: boolean
}

function resolveStyle(
  tagName: string,
  attrs: Record<string, string>,
  parent: InheritedStyle,
  cssRules: Map<string, Record<string, string>>,
): InheritedStyle {
  const merged: Record<string, string> = {}
  const tagRule = cssRules.get(tagName)
  if (tagRule !== undefined) Object.assign(merged, tagRule)
  if (attrs.class !== undefined) {
    for (const cls of attrs.class.split(/\s+/).filter(Boolean)) {
      const clsRule = cssRules.get(`.${cls}`)
      if (clsRule !== undefined) Object.assign(merged, clsRule)
    }
  }
  if (attrs.id !== undefined) {
    const idRule = cssRules.get(`#${attrs.id}`)
    if (idRule !== undefined) Object.assign(merged, idRule)
  }

  for (const prop of ['font-size', 'stroke', 'stroke-width', 'text-anchor', 'dominant-baseline', 'display', 'visibility', 'opacity']) {
    if (attrs[prop] !== undefined) merged[prop] = attrs[prop]!
  }
  Object.assign(merged, parseStyleDeclarations(attrs.style))

  const hidden = parent.hidden ||
    merged.display === 'none' ||
    merged.visibility === 'hidden' ||
    merged.opacity === '0'
  const inDefs = parent.inDefs || tagName === 'defs' || tagName === 'clippath' || tagName === 'mask' || tagName === 'symbol' || tagName === 'marker'
  const clipped = parent.clipped || attrs['clip-path'] !== undefined || merged['clip-path'] !== undefined

  return {
    fontSize: merged['font-size'] ?? parent.fontSize,
    stroke: merged.stroke ?? parent.stroke,
    strokeWidth: merged['stroke-width'] ?? parent.strokeWidth,
    textAnchor: merged['text-anchor'] ?? parent.textAnchor,
    dominantBaseline: merged['dominant-baseline'] ?? parent.dominantBaseline,
    hidden,
    inDefs,
    clipped,
  }
}

/** Estimate horizontal advance width in user units for a string at a given font size. */
function estimateTextWidth(text: string, fontSize: number): number {
  let width = 0
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 32
    if (
      (code >= 0x4e00 && code <= 0x9fff) ||
      (code >= 0x3000 && code <= 0x30ff) ||
      (code >= 0xff00 && code <= 0xffef)
    ) {
      width += fontSize * 1.0
    } else if ('ilI1.,:;|!()[]{}\'` '.includes(ch)) {
      width += fontSize * 0.38
    } else if ('MW@#%&'.includes(ch)) {
      width += fontSize * 0.88
    } else if (code >= 65 && code <= 90) {
      width += fontSize * 0.72
    } else {
      width += fontSize * 0.62
    }
  }
  return Math.max(width, fontSize * 0.4)
}

function transformRect(m: Matrix, x: number, y: number, w: number, h: number): RectBox {
  const pts = [
    applyPoint(m, x, y),
    applyPoint(m, x + w, y),
    applyPoint(m, x, y + h),
    applyPoint(m, x + w, y + h),
  ]
  const xs = pts.map(p => p.x)
  const ys = pts.map(p => p.y)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  return {
    x: Number(minX.toFixed(2)),
    y: Number(minY.toFixed(2)),
    width: Number((maxX - minX).toFixed(2)),
    height: Number((maxY - minY).toFixed(2)),
  }
}

function rectIntersectionArea(a: RectBox, b: RectBox, inset = 0.6): number {
  const ax1 = a.x + inset
  const ay1 = a.y + inset
  const ax2 = a.x + a.width - inset
  const ay2 = a.y + a.height - inset
  const bx1 = b.x + inset
  const by1 = b.y + inset
  const bx2 = b.x + b.width - inset
  const by2 = b.y + b.height - inset
  if (ax2 <= ax1 || ay2 <= ay1 || bx2 <= bx1 || by2 <= by1) return 0
  const ix = Math.min(ax2, bx2) - Math.max(ax1, bx1)
  const iy = Math.min(ay2, by2) - Math.max(ay1, by1)
  return ix > 0 && iy > 0 ? ix * iy : 0
}

/** Extract rough bounding box for an SVG path `d` attribute (handles M/m/L/l/H/h/V/v/C/c/Q/q/Z). */
function estimatePathBounds(d: string): RectBox | undefined {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/g)
  if (tokens === null || tokens.length === 0) return undefined
  let cx = 0
  let cy = 0
  let startX = 0
  let startY = 0
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  const record = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }

  let cmd = ''
  let i = 0
  const nextNum = (): number => Number(tokens[i++] ?? 0)
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i]!)) {
      cmd = tokens[i++]!
    }
    if (cmd === 'Z' || cmd === 'z') {
      cx = startX
      cy = startY
      record(cx, cy)
      cmd = ''
      continue
    }
    if (cmd === 'M' || cmd === 'L' || cmd === 'T') {
      cx = nextNum()
      cy = nextNum()
      if (cmd === 'M') { startX = cx; startY = cy; cmd = 'L' }
      record(cx, cy)
    } else if (cmd === 'm' || cmd === 'l' || cmd === 't') {
      cx += nextNum()
      cy += nextNum()
      if (cmd === 'm') { startX = cx; startY = cy; cmd = 'l' }
      record(cx, cy)
    } else if (cmd === 'H') {
      cx = nextNum()
      record(cx, cy)
    } else if (cmd === 'h') {
      cx += nextNum()
      record(cx, cy)
    } else if (cmd === 'V') {
      cy = nextNum()
      record(cx, cy)
    } else if (cmd === 'v') {
      cy += nextNum()
      record(cx, cy)
    } else if (cmd === 'C') {
      const x1 = nextNum(); const y1 = nextNum()
      const x2 = nextNum(); const y2 = nextNum()
      cx = nextNum(); cy = nextNum()
      record(x1, y1); record(x2, y2); record(cx, cy)
    } else if (cmd === 'c') {
      const x1 = cx + nextNum(); const y1 = cy + nextNum()
      const x2 = cx + nextNum(); const y2 = cy + nextNum()
      cx += nextNum(); cy += nextNum()
      record(x1, y1); record(x2, y2); record(cx, cy)
    } else if (cmd === 'S' || cmd === 'Q') {
      const x1 = nextNum(); const y1 = nextNum()
      cx = nextNum(); cy = nextNum()
      record(x1, y1); record(cx, cy)
    } else if (cmd === 's' || cmd === 'q') {
      const x1 = cx + nextNum(); const y1 = cy + nextNum()
      cx += nextNum(); cy += nextNum()
      record(x1, y1); record(cx, cy)
    } else if (cmd === 'A' || cmd === 'a') {
      // rx, ry, rot, large-arc, sweep, x, y
      nextNum(); nextNum(); nextNum(); nextNum(); nextNum()
      if (cmd === 'A') { cx = nextNum(); cy = nextNum() }
      else { cx += nextNum(); cy += nextNum() }
      record(cx, cy)
    } else {
      i += 1
    }
  }
  if (!Number.isFinite(minX)) return undefined
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

/** Parse root `<svg>` dimensions and `viewBox` cleanly. */
export function parseSvgDimensions(svgContent: string): {
  readonly viewBox: RectBox
  readonly widthPt: number
  readonly heightPt: number
  readonly ptPerUserUnit: number
} {
  const openMatch = /<svg\b([^>]*)>/i.exec(svgContent)
  if (openMatch === null) {
    throw new SciFigError('input does not contain a root <svg> element', 'SCIFIG_SVG_INVALID')
  }
  const attrs = parseAttributes(openMatch[1] ?? '')
  const widthPtAttr = parseLengthToPt(attrs.width)
  const heightPtAttr = parseLengthToPt(attrs.height)

  let viewBox: RectBox | undefined
  if (attrs.viewBox !== undefined) {
    const parts = attrs.viewBox.trim().split(/[\s,]+/).map(Number)
    if (parts.length === 4 && parts.every(Number.isFinite) && parts[2]! > 0 && parts[3]! > 0) {
      viewBox = { x: parts[0]!, y: parts[1]!, width: parts[2]!, height: parts[3]! }
    }
  }

  if (viewBox === undefined) {
    const rawW = attrs.width !== undefined ? parseFloat(attrs.width) : NaN
    const rawH = attrs.height !== undefined ? parseFloat(attrs.height) : NaN
    if (Number.isFinite(rawW) && rawW > 0 && Number.isFinite(rawH) && rawH > 0) {
      viewBox = { x: 0, y: 0, width: rawW, height: rawH }
    } else {
      throw new SciFigError('SVG root <svg> must specify a valid viewBox or positive width/height', 'SCIFIG_SVG_INVALID')
    }
  }

  // If physical width/height are specified (e.g. `252pt` or `89mm` or `400px`), derive ptPerUserUnit.
  const widthPt = widthPtAttr ?? viewBox.width * 0.75
  const heightPt = heightPtAttr ?? viewBox.height * 0.75
  const ptPerUserUnit = viewBox.width > 0 ? widthPt / viewBox.width : 0.75

  return { viewBox, widthPt: Number(widthPt.toFixed(2)), heightPt: Number(heightPt.toFixed(2)), ptPerUserUnit }
}

function isPureNumericTick(text: string): boolean {
  return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?%?$/.test(text.trim())
}

/**
 * Audit an SVG string against scientific publication layout standards.
 */
export function auditSvg(svgContent: string, options: SvgAuditOptions = {}): SvgAuditResult {
  const minFontPt = options.minFontPt ?? 6
  const minStrokePt = options.minStrokePt ?? 0.4
  const overflowTolerance = options.overflowTolerance ?? 1.5

  const cleaned = svgContent.replace(/<!--[\s\S]*?-->/g, '')
  const { viewBox, widthPt, heightPt, ptPerUserUnit } = parseSvgDimensions(cleaned)
  const cssRules = parseCssRules(cleaned)

  interface Frame {
    readonly tag: string
    readonly matrix: Matrix
    readonly style: InheritedStyle
  }

  const rootStyle: InheritedStyle = {
    fontSize: '12',
    stroke: 'none',
    strokeWidth: '1',
    textAnchor: 'start',
    dominantBaseline: 'alphabetic',
    hidden: false,
    inDefs: false,
    clipped: false,
  }

  const stack: Frame[] = []
  const textBoxes: AuditedTextBox[] = []
  const findings: AuditFinding[] = []
  let findingSeq = 0
  const nextId = (prefix: string) => `${prefix}-${++findingSeq}`

  let strokeCount = 0
  let minFontPtObserved: number | undefined
  let minStrokePtObserved: number | undefined
  let hairlineCount = 0
  let elementOverflowCount = 0

  const tagRe = /<(\/?)([A-Za-z_][\w:-]*)([^>]*?)(\/?)>/g
  let match: RegExpExecArray | null

  while ((match = tagRe.exec(cleaned)) !== null) {
    const isClosing = match[1] === '/'
    const tag = match[2]!.toLowerCase()
    const attrStr = match[3] ?? ''
    const isSelfClosing = match[4] === '/'

    if (isClosing) {
      for (let idx = stack.length - 1; idx >= 0; idx -= 1) {
        if (stack[idx]!.tag === tag) {
          stack.splice(idx)
          break
        }
      }
      continue
    }

    const parent = stack[stack.length - 1]
    const parentMatrix = parent?.matrix ?? IDENTITY
    const parentStyle = parent?.style ?? rootStyle
    const attrs = parseAttributes(attrStr)
    let localMatrix = parseTransform(attrs.transform)

    // Nested `<svg x=... y=... width=... height=... viewBox=...>` shifts and scales coordinates.
    if (tag === 'svg' && stack.length > 0) {
      const nx = parseFloat(attrs.x ?? '0') || 0
      const ny = parseFloat(attrs.y ?? '0') || 0
      localMatrix = mulMatrix(localMatrix, [1, 0, 0, 1, nx, ny])
      if (attrs.viewBox !== undefined && attrs.width !== undefined && attrs.height !== undefined) {
        const vb = attrs.viewBox.trim().split(/[\s,]+/).map(Number)
        const nw = parseFloat(attrs.width)
        const nh = parseFloat(attrs.height)
        if (vb.length === 4 && vb.every(Number.isFinite) && vb[2]! > 0 && vb[3]! > 0 && Number.isFinite(nw) && Number.isFinite(nh)) {
          const sx = nw / vb[2]!
          const sy = nh / vb[3]!
          localMatrix = mulMatrix(localMatrix, [sx, 0, 0, sy, -vb[0]! * sx, -vb[1]! * sy])
        }
      }
    }

    const matrix = mulMatrix(parentMatrix, localMatrix)
    const style = resolveStyle(tag, attrs, parentStyle, cssRules)

    if (tag === 'text' && !isSelfClosing) {
      // Extract the complete `<text>...</text>` body including `<tspan>` children.
      const closeIdx = cleaned.indexOf('</text>', tagRe.lastIndex)
      if (closeIdx !== -1) {
        const innerRaw = cleaned.slice(tagRe.lastIndex, closeIdx)
        tagRe.lastIndex = closeIdx + '</text>'.length

        if (!style.hidden && !style.inDefs) {
          const baseX = parseFloat((attrs.x ?? '0').split(/[\s,]+/)[0] ?? '0') || 0
          const baseY = parseFloat((attrs.y ?? '0').split(/[\s,]+/)[0] ?? '0') || 0
          const baseDx = parseFloat(attrs.dx ?? '0') || 0
          const baseDy = parseFloat(attrs.dy ?? '0') || 0

          // Collect visible text segments (preserving multi-line tspan offsets when present).
          const tspanMatches = [...innerRaw.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>/gi)]
          const segments: Array<{ text: string; x: number; y: number; fontSizeStr: string }> = []
          if (tspanMatches.length > 0) {
            let curY = baseY + baseDy
            for (const tm of tspanMatches) {
              const tAttrs = parseAttributes(tm[1] ?? '')
              const tStyle = resolveStyle('tspan', tAttrs, style, cssRules)
              const tText = decodeXmlEntities((tm[2] ?? '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
              if (tText.length === 0 || tStyle.hidden) continue
              const tx = tAttrs.x !== undefined ? (parseFloat(tAttrs.x) || baseX) : baseX + baseDx
              if (tAttrs.y !== undefined) {
                curY = parseFloat(tAttrs.y) || curY
              } else if (tAttrs.dy !== undefined) {
                const rawDy = tAttrs.dy.trim()
                const fsNum = parseLengthToUser(tStyle.fontSize, ptPerUserUnit) ?? 12
                const dyVal = rawDy.endsWith('em') ? parseFloat(rawDy) * fsNum : parseFloat(rawDy)
                if (Number.isFinite(dyVal)) curY += dyVal
              }
              segments.push({ text: tText, x: tx, y: curY, fontSizeStr: tStyle.fontSize })
            }
          } else {
            const plain = decodeXmlEntities(innerRaw.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim()
            if (plain.length > 0) {
              segments.push({ text: plain, x: baseX + baseDx, y: baseY + baseDy, fontSizeStr: style.fontSize })
            }
          }

          for (const seg of segments) {
            const fsUser = parseLengthToUser(seg.fontSizeStr, ptPerUserUnit) ?? 12
            const scale = matrixScale(matrix)
            const effectiveFsUser = fsUser * scale
            const effectiveFsPt = Number((effectiveFsUser * ptPerUserUnit).toFixed(2))
            if (minFontPtObserved === undefined || effectiveFsPt < minFontPtObserved) {
              minFontPtObserved = effectiveFsPt
            }

            const w = estimateTextWidth(seg.text, fsUser)
            const h = fsUser * 1.15
            let localX = seg.x
            if (style.textAnchor === 'middle') localX -= w / 2
            else if (style.textAnchor === 'end') localX -= w

            let localY = seg.y - fsUser * 0.85
            if (style.dominantBaseline === 'hanging' || style.dominantBaseline === 'text-before-edge') {
              localY = seg.y
            } else if (style.dominantBaseline === 'middle' || style.dominantBaseline === 'central') {
              localY = seg.y - h / 2
            }

            const bbox = transformRect(matrix, localX, localY, w, h)
            textBoxes.push({
              index: textBoxes.length,
              text: seg.text,
              fontSizePt: effectiveFsPt,
              fontSizeUser: Number(effectiveFsUser.toFixed(2)),
              bbox,
              rotated: matrixHasRotation(matrix),
            })

            if (effectiveFsPt < minFontPt) {
              findings.push({
                id: nextId('font'),
                rule: 'font-size-too-small',
                severity: effectiveFsPt < Math.max(4, minFontPt - 1.5) ? 'error' : 'warn',
                message: `Text "${seg.text.slice(0, 32)}" renders at ${effectiveFsPt}pt (< ${minFontPt}pt minimum).`,
                text: seg.text,
                bbox,
                metric: effectiveFsPt,
                threshold: minFontPt,
              })
            }

            const overflowsLeft = bbox.x < viewBox.x - overflowTolerance
            const overflowsTop = bbox.y < viewBox.y - overflowTolerance
            const overflowsRight = bbox.x + bbox.width > viewBox.x + viewBox.width + overflowTolerance
            const overflowsBottom = bbox.y + bbox.height > viewBox.y + viewBox.height + overflowTolerance
            if (overflowsLeft || overflowsTop || overflowsRight || overflowsBottom) {
              const sides = [
                overflowsLeft ? 'left' : '',
                overflowsTop ? 'top' : '',
                overflowsRight ? 'right' : '',
                overflowsBottom ? 'bottom' : '',
              ].filter(Boolean).join('/')
              findings.push({
                id: nextId('overflow'),
                rule: 'text-overflow',
                severity: 'error',
                message: `Text "${seg.text.slice(0, 32)}" overflows the viewBox on ${sides} edge.`,
                text: seg.text,
                bbox,
              })
            }
          }
        }
        continue
      }
    }

    if (!style.hidden && !style.inDefs && ['line', 'path', 'rect', 'circle', 'ellipse', 'polyline', 'polygon'].includes(tag)) {
      const hasStroke = style.stroke !== 'none' && style.stroke !== 'transparent' && style.stroke.length > 0
      if (hasStroke) {
        const swUser = parseLengthToUser(style.strokeWidth, ptPerUserUnit) ?? 1
        if (swUser > 0) {
          strokeCount += 1
          const effectiveSwPt = Number((swUser * matrixScale(matrix) * ptPerUserUnit).toFixed(3))
          if (minStrokePtObserved === undefined || effectiveSwPt < minStrokePtObserved) {
            minStrokePtObserved = effectiveSwPt
          }
          if (effectiveSwPt < minStrokePt && hairlineCount < 10) {
            hairlineCount += 1
            let elBbox: RectBox | undefined
            if (tag === 'line') {
              const x1 = parseFloat(attrs.x1 ?? '0') || 0
              const y1 = parseFloat(attrs.y1 ?? '0') || 0
              const x2 = parseFloat(attrs.x2 ?? '0') || 0
              const y2 = parseFloat(attrs.y2 ?? '0') || 0
              elBbox = transformRect(matrix, Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
            } else if (tag === 'path' && attrs.d !== undefined) {
              const pb = estimatePathBounds(attrs.d)
              if (pb !== undefined) elBbox = transformRect(matrix, pb.x, pb.y, pb.width, pb.height)
            } else if (tag === 'rect') {
              const rx = parseFloat(attrs.x ?? '0') || 0
              const ry = parseFloat(attrs.y ?? '0') || 0
              const rw = parseFloat(attrs.width ?? '0') || 0
              const rh = parseFloat(attrs.height ?? '0') || 0
              elBbox = transformRect(matrix, rx, ry, rw, rh)
            }
            findings.push({
              id: nextId('hairline'),
              rule: 'hairline-stroke',
              severity: 'warn',
              message: `<${tag}> stroke width is ${effectiveSwPt}pt (< ${minStrokePt}pt hairline threshold).`,
              ...(elBbox !== undefined ? { bbox: elBbox } : {}),
              metric: effectiveSwPt,
              threshold: minStrokePt,
            })
          }
        }
      }

      // Check unclipped `<line>` / `<path>` extending far outside viewBox.
      if (!style.clipped && (tag === 'line' || tag === 'path') && elementOverflowCount < 6) {
        let localBounds: RectBox | undefined
        if (tag === 'line') {
          const x1 = parseFloat(attrs.x1 ?? '0') || 0
          const y1 = parseFloat(attrs.y1 ?? '0') || 0
          const x2 = parseFloat(attrs.x2 ?? '0') || 0
          const y2 = parseFloat(attrs.y2 ?? '0') || 0
          localBounds = { x: Math.min(x1, x2), y: Math.min(y1, y2), width: Math.abs(x2 - x1), height: Math.abs(y2 - y1) }
        } else if (attrs.d !== undefined) {
          localBounds = estimatePathBounds(attrs.d)
        }
        if (localBounds !== undefined) {
          const worldBounds = transformRect(matrix, localBounds.x, localBounds.y, localBounds.width, localBounds.height)
          const pad = Math.max(overflowTolerance * 2, 4)
          if (
            worldBounds.x < viewBox.x - pad ||
            worldBounds.y < viewBox.y - pad ||
            worldBounds.x + worldBounds.width > viewBox.x + viewBox.width + pad ||
            worldBounds.y + worldBounds.height > viewBox.y + viewBox.height + pad
          ) {
            elementOverflowCount += 1
            findings.push({
              id: nextId('clip'),
              rule: 'element-overflow',
              severity: 'warn',
              message: `Unclipped <${tag}> geometry extends outside viewBox (${worldBounds.x},${worldBounds.y} ${worldBounds.width}x${worldBounds.height}).`,
              bbox: worldBounds,
            })
          }
        }
      }
    }

    if (!isSelfClosing) {
      stack.push({ tag, matrix, style })
    }
  }

  // Pairwise text-to-text overlap detection.
  for (let i = 0; i < textBoxes.length; i += 1) {
    const a = textBoxes[i]!
    const areaA = Math.max(1e-3, a.bbox.width * a.bbox.height)
    for (let j = i + 1; j < textBoxes.length; j += 1) {
      const b = textBoxes[j]!
      const areaB = Math.max(1e-3, b.bbox.width * b.bbox.height)
      const inter = rectIntersectionArea(a.bbox, b.bbox, 0.5)
      if (inter <= 0) continue
      const minArea = Math.min(areaA, areaB)
      const overlapRatio = inter / minArea
      if (overlapRatio >= 0.12) {
        findings.push({
          id: nextId('overlap'),
          rule: 'text-overlap',
          severity: 'error',
          message: `Text "${a.text.slice(0, 28)}" overlaps "${b.text.slice(0, 28)}" (${Math.round(overlapRatio * 100)}% of smaller label area).`,
          text: a.text,
          relatedText: b.text,
          bbox: a.bbox,
          relatedBbox: b.bbox,
          metric: Number((overlapRatio * 100).toFixed(1)),
          threshold: 12,
        })
      }
    }
  }

  // Missing axis labels or title check.
  const descriptiveLabels = textBoxes.filter(box => !isPureNumericTick(box.text) && box.text.length >= 2)
  if (textBoxes.length === 0) {
    findings.push({
      id: nextId('missing-text'),
      rule: 'missing-axis-or-title',
      severity: 'error',
      message: 'Figure contains no <text> labels (missing axis titles, tick labels, or annotations; verify svg.fonttype="none").',
    })
  } else if (descriptiveLabels.length === 0) {
    findings.push({
      id: nextId('missing-axis'),
      rule: 'missing-axis-or-title',
      severity: 'warn',
      message: `Figure has ${textBoxes.length} numeric tick label(s) but no descriptive axis label or title.`,
    })
  }

  const errorCount = findings.filter(f => f.severity === 'error').length
  const warnCount = findings.filter(f => f.severity === 'warn').length
  const score = Math.max(0, Math.min(100, 100 - errorCount * 20 - warnCount * 7))
  const status: SvgAuditResult['status'] = errorCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass'

  return {
    status,
    score,
    viewBox,
    widthPt,
    heightPt,
    ptPerUserUnit: Number(ptPerUserUnit.toFixed(4)),
    textCount: textBoxes.length,
    strokeCount,
    ...(minFontPtObserved !== undefined ? { minFontPtObserved } : {}),
    ...(minStrokePtObserved !== undefined ? { minStrokePtObserved } : {}),
    errorCount,
    warnCount,
    findings,
    textBoxes,
  }
}
