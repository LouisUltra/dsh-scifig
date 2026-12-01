/**
 * Pure TypeScript multi-panel SVG publication composer.
 *
 * Combines 2–6 standalone SVGs into a grid (`1x2`, `2x2`, `1x3`, `2x3`, `3x2`,
 * etc.), namespaces internal XML IDs / `url(#...)` / `href="#..."` references
 * per panel so `<clipPath>` and gradients never collide, aligns cell scales
 * and margins, and places bold panel labels (`a`, `b`, `c` / `A`, `B`, `C` /
 * `(a)`, `(b)`) inside a reserved top-left header strip so labels never overlap
 * figure content.
 *
 * @module @louisultra/dsh-scifig/core
 */
import { SciFigError } from './error.ts'
import { parseSvgDimensions, type RectBox } from './svg-audit.ts'

export type PanelLabelStyle = 'lowercase-bold' | 'uppercase-bold' | 'paren-lower' | 'none'

export interface PanelInput {
  readonly svgContent: string
  readonly label?: string
  readonly sourcePath?: string
}

export interface ComposePanelsOptions {
  /** Grid layout such as `"1x2"`, `"2x2"`, `"1x3"`, `"2x3"`; auto-derived when omitted. */
  readonly layout?: string
  /** Target total width in millimeters (default 180 mm double-column). */
  readonly targetWidthMm?: number
  /** Horizontal/vertical gutter between cells in pt (default 12 pt). */
  readonly gapPt?: number
  /** Outer figure margin in pt (default 10 pt). */
  readonly marginPt?: number
  /** Panel label format (default `'lowercase-bold'` → a, b, c). */
  readonly labelStyle?: PanelLabelStyle
  /** Panel label font size in pt (default 9 pt). */
  readonly labelFontPt?: number
  /** Background color (`'white'` or `'transparent'`, default `'white'`). */
  readonly background?: 'white' | 'transparent'
}

export interface ComposedPanelPlacement {
  readonly index: number
  readonly label: string
  readonly row: number
  readonly col: number
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly sourcePath?: string
}

export interface ComposePanelsResult {
  readonly svg: string
  readonly widthPt: number
  readonly heightPt: number
  readonly widthMm: number
  readonly heightMm: number
  readonly viewBox: RectBox
  readonly layout: { readonly rows: number; readonly cols: number }
  readonly panels: readonly ComposedPanelPlacement[]
}

const PT_PER_MM = 72 / 25.4

function parseGridLayout(layout: string | undefined, count: number): { rows: number; cols: number } {
  if (layout === undefined || layout.trim().length === 0) {
    if (count <= 3) return { rows: 1, cols: count }
    if (count === 4) return { rows: 2, cols: 2 }
    return { rows: 2, cols: Math.ceil(count / 2) }
  }
  const match = /^\s*(\d+)\s*[xX×]\s*(\d+)\s*$/.exec(layout)
  if (match === null) {
    throw new SciFigError(`invalid layout ${JSON.stringify(layout)}; expected "<rows>x<cols>" such as "1x2" or "2x2"`, 'SCIFIG_COMPOSE_INVALID')
  }
  const rows = Number(match[1])
  const cols = Number(match[2])
  if (rows < 1 || cols < 1 || rows > 6 || cols > 6) {
    throw new SciFigError(`layout ${layout} out of bounds (1..6 rows and cols)`, 'SCIFIG_COMPOSE_INVALID')
  }
  if (rows * cols < count) {
    throw new SciFigError(`layout ${rows}x${cols} holds ${rows * cols} panels, but ${count} were provided`, 'SCIFIG_COMPOSE_INVALID')
  }
  return { rows, cols }
}

function defaultLabel(index: number, style: PanelLabelStyle): string {
  if (style === 'none') return ''
  const letter = String.fromCharCode(97 + index)
  if (style === 'uppercase-bold') return letter.toUpperCase()
  if (style === 'paren-lower') return `(${letter})`
  return letter
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** Extract the inner body of an `<svg>...</svg>` element, stripping XML prolog/DOCTYPE. */
function extractInnerSvg(svgContent: string): string {
  const withoutProlog = svgContent
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .trim()
  const open = /<svg\b[^>]*>/i.exec(withoutProlog)
  const closeIdx = withoutProlog.toLowerCase().lastIndexOf('</svg>')
  if (open === null || closeIdx === -1) {
    throw new SciFigError('panel input is missing a complete <svg>...</svg> element', 'SCIFIG_SVG_INVALID')
  }
  return withoutProlog.slice(open.index + open[0].length, closeIdx).trim()
}

/**
 * Namespace all internal XML IDs and references (`id="..."`, `url(#...)`,
 * `href="#..."`, `xlink:href="#..."`) so combined matplotlib/Inkscape SVGs
 * never overwrite each other's `<clipPath>` or `<defs>` entries.
 */
export function namespaceSvgIds(innerSvg: string, prefix: string): string {
  const ids = new Set<string>()
  const idRe = /\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/g
  let m: RegExpExecArray | null
  while ((m = idRe.exec(innerSvg)) !== null) {
    const id = m[1] ?? m[2]
    if (id !== undefined && id.length > 0) ids.add(id)
  }
  if (ids.size === 0) return innerSvg

  let out = innerSvg
  // Sort longest first so a shorter ID cannot partially replace a longer ID prefix.
  const sortedIds = [...ids].sort((a, b) => b.length - a.length)
  for (const id of sortedIds) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const renamed = `${prefix}${id}`
    out = out
      .replace(new RegExp(`(\\bid\\s*=\\s*)(["'])${escaped}\\2`, 'g'), `$1$2${renamed}$2`)
      .replace(new RegExp(`url\\(\\s*(["']?)#${escaped}\\1\\s*\\)`, 'g'), `url(#${renamed})`)
      .replace(new RegExp(`((?:xlink:)?href\\s*=\\s*)(["'])#${escaped}\\2`, 'g'), `$1$2#${renamed}$2`)
  }
  return out
}

/**
 * Compose 2–6 standalone SVGs into one aligned publication multi-panel SVG.
 */
export function composeSvgPanels(
  panels: readonly PanelInput[],
  options: ComposePanelsOptions = {},
): ComposePanelsResult {
  if (panels.length < 2 || panels.length > 6) {
    throw new SciFigError(
      `scifig_compose_panels requires between 2 and 6 SVG panels (received ${panels.length})`,
      'SCIFIG_COMPOSE_INVALID',
    )
  }

  const grid = parseGridLayout(options.layout, panels.length)
  const targetWidthMm = options.targetWidthMm ?? 180
  if (!Number.isFinite(targetWidthMm) || targetWidthMm < 40 || targetWidthMm > 500) {
    throw new SciFigError('targetWidthMm must be between 40 and 500 mm', 'SCIFIG_COMPOSE_INVALID')
  }
  const gapPt = options.gapPt ?? 12
  const marginPt = options.marginPt ?? 10
  const labelStyle: PanelLabelStyle = options.labelStyle ?? 'lowercase-bold'
  const labelFontPt = Math.max(6, options.labelFontPt ?? 9)
  const labelBandPt = labelStyle === 'none' ? 0 : Math.ceil(labelFontPt * 1.45)
  const background = options.background ?? 'white'

  const parsedPanels = panels.map((panel, index) => {
    const dims = parseSvgDimensions(panel.svgContent)
    const inner = namespaceSvgIds(extractInnerSvg(panel.svgContent), `scifig-p${index}-`)
    const aspect = dims.viewBox.height / dims.viewBox.width
    const label = panel.label !== undefined ? panel.label.trim() : defaultLabel(index, labelStyle)
    return {
      index,
      label,
      dims,
      inner,
      aspect,
      ...(panel.sourcePath !== undefined ? { sourcePath: panel.sourcePath } : {}),
    }
  })

  const totalWidthPt = Number((targetWidthMm * PT_PER_MM).toFixed(2))
  const cellWidthPt = Number(((totalWidthPt - 2 * marginPt - (grid.cols - 1) * gapPt) / grid.cols).toFixed(2))
  if (cellWidthPt <= 20) {
    throw new SciFigError('targetWidthMm is too narrow for the requested number of columns and margins', 'SCIFIG_COMPOSE_INVALID')
  }

  // Compute uniform row heights from the tallest panel aspect ratio in each row.
  const rowContentHeights: number[] = []
  for (let r = 0; r < grid.rows; r += 1) {
    let maxH = 0
    for (let c = 0; c < grid.cols; c += 1) {
      const idx = r * grid.cols + c
      const p = parsedPanels[idx]
      if (p === undefined) continue
      const h = cellWidthPt * p.aspect
      if (h > maxH) maxH = h
    }
    rowContentHeights.push(Number(Math.max(maxH, 40).toFixed(2)))
  }

  const totalHeightPt = Number(
    (
      2 * marginPt +
      rowContentHeights.reduce((acc, h) => acc + h + labelBandPt, 0) +
      (grid.rows - 1) * gapPt
    ).toFixed(2),
  )

  const placements: ComposedPanelPlacement[] = []
  const svgChunks: string[] = []

  svgChunks.push(
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${totalWidthPt}pt" height="${totalHeightPt}pt" viewBox="0 0 ${totalWidthPt} ${totalHeightPt}">`,
  )
  if (background === 'white') {
    svgChunks.push(`  <rect x="0" y="0" width="${totalWidthPt}" height="${totalHeightPt}" fill="#ffffff"/>`)
  }

  let cursorY = marginPt
  for (let r = 0; r < grid.rows; r += 1) {
    const contentH = rowContentHeights[r]!
    for (let c = 0; c < grid.cols; c += 1) {
      const idx = r * grid.cols + c
      const p = parsedPanels[idx]
      if (p === undefined) continue
      const cellX = Number((marginPt + c * (cellWidthPt + gapPt)).toFixed(2))
      const cellY = Number(cursorY.toFixed(2))
      const panelTopY = Number((cellY + labelBandPt).toFixed(2))

      // Fit child SVG preserving exact aspect ratio, centered vertically inside the row's content box.
      const scale = Math.min(cellWidthPt / p.dims.viewBox.width, contentH / p.dims.viewBox.height)
      const drawW = Number((p.dims.viewBox.width * scale).toFixed(2))
      const drawH = Number((p.dims.viewBox.height * scale).toFixed(2))
      const offsetX = Number((cellX + (cellWidthPt - drawW) / 2).toFixed(2))
      const offsetY = Number((panelTopY + (contentH - drawH) / 2).toFixed(2))

      placements.push({
        index: idx,
        label: p.label,
        row: r,
        col: c,
        x: offsetX,
        y: offsetY,
        width: drawW,
        height: drawH,
        ...(p.sourcePath !== undefined ? { sourcePath: p.sourcePath } : {}),
      })

      svgChunks.push(`  <g data-scifig-panel="${idx}">`)
      if (p.label.length > 0) {
        const labelX = Number((cellX + 2).toFixed(2))
        const labelY = Number((cellY + labelFontPt).toFixed(2))
        svgChunks.push(
          `    <text x="${labelX}" y="${labelY}" font-family="Arial, Helvetica, DejaVu Sans, sans-serif" font-size="${labelFontPt}pt" font-weight="700" fill="#111111">${escapeXml(p.label)}</text>`,
        )
      }
      const vb = p.dims.viewBox
      svgChunks.push(
        `    <svg x="${offsetX}" y="${offsetY}" width="${drawW}" height="${drawH}" viewBox="${vb.x} ${vb.y} ${vb.width} ${vb.height}">`,
      )
      svgChunks.push(p.inner)
      svgChunks.push('    </svg>')
      svgChunks.push('  </g>')
    }
    cursorY += labelBandPt + contentH + gapPt
  }

  svgChunks.push('</svg>')

  return {
    svg: svgChunks.join('\n') + '\n',
    widthPt: totalWidthPt,
    heightPt: totalHeightPt,
    widthMm: Number((totalWidthPt / PT_PER_MM).toFixed(2)),
    heightMm: Number((totalHeightPt / PT_PER_MM).toFixed(2)),
    viewBox: { x: 0, y: 0, width: totalWidthPt, height: totalHeightPt },
    layout: grid,
    panels: placements,
  }
}
