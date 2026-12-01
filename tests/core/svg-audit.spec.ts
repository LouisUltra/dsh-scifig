import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { auditSvg, parseLengthToPt, parseTransform, SciFigError } from '../../src/core/index.ts'

describe('SVG length and transform helpers', () => {
  it('converts pt, px, mm, cm, and in lengths to typographic points', () => {
    expect(parseLengthToPt('10pt')).toBe(10)
    expect(parseLengthToPt('16px')).toBe(12)
    expect(parseLengthToPt('1in')).toBe(72)
    expect(parseLengthToPt('25.4mm')).toBeCloseTo(72, 4)
    expect(parseLengthToPt('2.54cm')).toBeCloseTo(72, 4)
  })

  it('composes translate, scale, and rotate transform matrices', () => {
    const m = parseTransform('translate(10, 20) scale(2, 3)')
    expect(m[0]).toBe(2)
    expect(m[3]).toBe(3)
    expect(m[4]).toBe(10)
    expect(m[5]).toBe(20)
  })
})

describe('auditSvg', () => {
  it('passes cleanly on the bundled example SVGs', () => {
    for (const file of ['panel_a.svg', 'panel_b.svg']) {
      const svg = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', file), 'utf8')
      const res = auditSvg(svg)
      expect(res.status, file).toBe('pass')
      expect(res.score, file).toBe(100)
      expect(res.errorCount, file).toBe(0)
      expect(res.warnCount, file).toBe(0)
      expect(res.textCount, file).toBeGreaterThanOrEqual(8)
    }
  })

  it('detects text-to-text overlaps with exact bounding boxes', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="240pt" height="160pt" viewBox="0 0 240 160">
        <text x="60" y="50" font-size="10pt">Treatment A (p=0.002)</text>
        <text x="72" y="52" font-size="10pt">Control Baseline</text>
        <text x="120" y="145" text-anchor="middle" font-size="8pt">Time (h)</text>
      </svg>`
    const res = auditSvg(svg)
    expect(res.status).toBe('fail')
    const overlap = res.findings.find(f => f.rule === 'text-overlap')
    expect(overlap).toBeDefined()
    expect(overlap?.severity).toBe('error')
    expect(overlap?.bbox).toBeDefined()
    expect(overlap?.relatedBbox).toBeDefined()
  })

  it('detects text overflowing the viewBox edges', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">
        <text x="180" y="40" font-size="9pt">Very Long Label Clipping Right Edge</text>
        <text x="100" y="110" text-anchor="middle" font-size="8pt">Axis Title</text>
      </svg>`
    const res = auditSvg(svg)
    expect(res.status).toBe('fail')
    const overflow = res.findings.find(f => f.rule === 'text-overflow')
    expect(overflow).toBeDefined()
    expect(overflow?.message).toContain('right')
  })

  it('detects font size below 6pt including inherited <style> and transform scaling', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="140pt" viewBox="0 0 200 140">
        <style>.tiny { font-size: 4.2pt; }</style>
        <text x="20" y="30" class="tiny">Microscopic footnote</text>
        <g transform="translate(20, 70) scale(0.5)">
          <text x="0" y="0" font-size="10pt">Scaled down to 5pt</text>
        </g>
        <text x="100" y="125" text-anchor="middle" font-size="8pt">Readable Axis</text>
      </svg>`
    const res = auditSvg(svg)
    const smallFonts = res.findings.filter(f => f.rule === 'font-size-too-small')
    expect(smallFonts.length).toBe(2)
    expect(res.minFontPtObserved).toBeCloseTo(4.2, 1)
  })

  it('flags missing axis/title text when no text or only numeric ticks exist', () => {
    const noText = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">
        <line x1="20" y1="100" x2="180" y2="100" stroke="#000" stroke-width="1"/>
      </svg>`
    const r1 = auditSvg(noText)
    expect(r1.status).toBe('fail')
    expect(r1.findings.some(f => f.rule === 'missing-axis-or-title' && f.severity === 'error')).toBe(true)

    const ticksOnly = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">
        <text x="40" y="105" font-size="7pt">0</text>
        <text x="100" y="105" font-size="7pt">50</text>
        <text x="160" y="105" font-size="7pt">100</text>
      </svg>`
    const r2 = auditSvg(ticksOnly)
    expect(r2.status).toBe('warn')
    expect(r2.findings.some(f => f.rule === 'missing-axis-or-title' && f.severity === 'warn')).toBe(true)
  })

  it('detects hairline strokes thinner than 0.4pt', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">
        <line x1="20" y1="90" x2="180" y2="90" stroke="#111" stroke-width="0.2"/>
        <text x="100" y="110" text-anchor="middle" font-size="8pt">Wavelength (nm)</text>
      </svg>`
    const res = auditSvg(svg)
    expect(res.findings.some(f => f.rule === 'hairline-stroke')).toBe(true)
    expect(res.minStrokePtObserved).toBeCloseTo(0.2, 2)
  })

  it('flags unclipped out-of-bounds paths while allowing clipped geometry', () => {
    const unclipped = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">
        <path d="M 10 50 L 260 50" stroke="#0072B2" stroke-width="1" fill="none"/>
        <text x="100" y="110" text-anchor="middle" font-size="8pt">Signal</text>
      </svg>`
    expect(auditSvg(unclipped).findings.some(f => f.rule === 'element-overflow')).toBe(true)

    const clipped = `
      <svg xmlns="http://www.w3.org/2000/svg" width="200pt" height="120pt" viewBox="0 0 200 120">
        <defs><clipPath id="c1"><rect x="10" y="10" width="180" height="80"/></clipPath></defs>
        <g clip-path="url(#c1)">
          <path d="M 10 50 L 260 50" stroke="#0072B2" stroke-width="1" fill="none"/>
        </g>
        <text x="100" y="110" text-anchor="middle" font-size="8pt">Signal</text>
      </svg>`
    expect(auditSvg(clipped).findings.some(f => f.rule === 'element-overflow')).toBe(false)
  })

  it('handles tspan multi-line blocks and ignores hidden/defs text', () => {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="240pt" height="140pt" viewBox="0 0 240 140">
        <defs><text x="10" y="10" font-size="2pt">Ignored Def</text></defs>
        <text x="10" y="10" display="none" font-size="2pt">Hidden</text>
        <text x="120" y="50" text-anchor="middle" font-size="8pt">
          <tspan x="120" dy="0">Line One</tspan>
          <tspan x="120" dy="12">Line Two</tspan>
        </text>
      </svg>`
    const res = auditSvg(svg)
    expect(res.status).toBe('pass')
    expect(res.textCount).toBe(2)
  })

  it('throws SCIFIG_SVG_INVALID on non-SVG content or missing viewBox/dimensions', () => {
    expect(() => auditSvg('<html><body>not svg</body></html>')).toThrowError(SciFigError)
    expect(() => auditSvg('<svg></svg>')).toThrowError(SciFigError)
  })
})
