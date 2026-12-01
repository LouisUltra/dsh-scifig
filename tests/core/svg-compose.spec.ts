import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { auditSvg, composeSvgPanels, namespaceSvgIds, SciFigError } from '../../src/core/index.ts'

const PANEL_A = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'panel_a.svg'), 'utf8')
const PANEL_B = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'panel_b.svg'), 'utf8')

describe('namespaceSvgIds', () => {
  it('rewrites id, url(#...), and href="#..." references without colliding prefixes', () => {
    const inner = `<defs><clipPath id="clip"><rect width="10" height="10"/></clipPath><linearGradient id="clip-ext"/></defs><g clip-path="url(#clip)"><use href="#clip-ext" xlink:href="#clip"/></g>`
    const out = namespaceSvgIds(inner, 'scifig-p0-')
    expect(out).toContain('id="scifig-p0-clip"')
    expect(out).toContain('id="scifig-p0-clip-ext"')
    expect(out).toContain('url(#scifig-p0-clip)')
    expect(out).toContain('href="#scifig-p0-clip-ext"')
    expect(out).toContain('xlink:href="#scifig-p0-clip"')
  })
})

describe('composeSvgPanels', () => {
  it('composes 2 panels in 1x2 layout, namespaces duplicate clipPath IDs, and passes auditSvg', () => {
    const composed = composeSvgPanels(
      [
        { svgContent: PANEL_A, sourcePath: 'panel_a.svg' },
        { svgContent: PANEL_B, sourcePath: 'panel_b.svg' },
      ],
      { layout: '1x2', targetWidthMm: 180, labelStyle: 'lowercase-bold' },
    )
    expect(composed.layout).toEqual({ rows: 1, cols: 2 })
    expect(composed.widthMm).toBeCloseTo(180, 0)
    expect(composed.panels).toHaveLength(2)
    expect(composed.panels.map(p => p.label)).toEqual(['a', 'b'])
    // Both input SVGs define id="plot-area"; composed SVG must namespace both cleanly.
    expect(composed.svg).toContain('id="scifig-p0-plot-area"')
    expect(composed.svg).toContain('id="scifig-p1-plot-area"')
    expect(composed.svg).toContain('url(#scifig-p0-plot-area)')
    expect(composed.svg).toContain('url(#scifig-p1-plot-area)')

    const audit = auditSvg(composed.svg)
    expect(audit.status).toBe('pass')
    expect(audit.errorCount).toBe(0)
  })

  it('supports 2x2 grid, uppercase-bold, paren-lower, and custom labels', () => {
    const four = composeSvgPanels(
      [{ svgContent: PANEL_A }, { svgContent: PANEL_B }, { svgContent: PANEL_A }, { svgContent: PANEL_B }],
      { layout: '2x2', labelStyle: 'uppercase-bold', targetWidthMm: 183 },
    )
    expect(four.layout).toEqual({ rows: 2, cols: 2 })
    expect(four.panels.map(p => p.label)).toEqual(['A', 'B', 'C', 'D'])
    expect(four.panels[2]!.y).toBeGreaterThan(four.panels[0]!.y + four.panels[0]!.height)

    const paren = composeSvgPanels(
      [{ svgContent: PANEL_A }, { svgContent: PANEL_B }, { svgContent: PANEL_A }],
      { layout: '1x3', labelStyle: 'paren-lower' },
    )
    expect(paren.panels.map(p => p.label)).toEqual(['(a)', '(b)', '(c)'])

    const custom = composeSvgPanels(
      [{ svgContent: PANEL_A, label: 'i' }, { svgContent: PANEL_B, label: 'ii' }],
    )
    expect(custom.panels.map(p => p.label)).toEqual(['i', 'ii'])
  })

  it('supports transparent background and labelStyle none', () => {
    const composed = composeSvgPanels(
      [{ svgContent: PANEL_A }, { svgContent: PANEL_B }],
      { background: 'transparent', labelStyle: 'none' },
    )
    expect(composed.panels.map(p => p.label)).toEqual(['', ''])
    expect(composed.svg).not.toContain('rect x="0" y="0" width="510.24"')
  })

  it('rejects <2 panels, >6 panels, invalid layout, undersized grid, or bad targetWidthMm', () => {
    expect(() => composeSvgPanels([{ svgContent: PANEL_A }])).toThrowError(SciFigError)
    expect(() => composeSvgPanels(Array.from({ length: 7 }, () => ({ svgContent: PANEL_A })))).toThrowError(SciFigError)
    expect(() => composeSvgPanels([{ svgContent: PANEL_A }, { svgContent: PANEL_B }], { layout: 'wide' })).toThrowError(SciFigError)
    expect(() => composeSvgPanels(
      [{ svgContent: PANEL_A }, { svgContent: PANEL_B }, { svgContent: PANEL_A }],
      { layout: '1x2' },
    )).toThrowError(SciFigError)
    expect(() => composeSvgPanels(
      [{ svgContent: PANEL_A }, { svgContent: PANEL_B }],
      { targetWidthMm: 10 },
    )).toThrowError(SciFigError)
  })
})
