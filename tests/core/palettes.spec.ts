import { describe, expect, it } from 'vitest'
import {
  buildMatplotlibRcSnippet,
  listJournals,
  listPalettes,
  lookupSciFigSpecs,
  mmToInches,
} from '../../src/core/index.ts'

describe('journal specs and colorblind-safe palettes', () => {
  it('ships 6 CVD-safe palettes with valid 6-digit hex colors', () => {
    const palettes = listPalettes()
    expect(palettes.length).toBe(6)
    expect(palettes.map(p => p.id)).toEqual([
      'okabe-ito',
      'tol-bright',
      'tol-muted',
      'wong',
      'viridis-discrete',
      'blue-orange-diverging',
    ])
    for (const palette of palettes) {
      expect(palette.cvdSafe).toBe(true)
      expect(palette.colors.length).toBeGreaterThanOrEqual(6)
      for (const color of palette.colors) {
        expect(color.hex).toMatch(/^#[0-9A-Fa-f]{6}$/)
      }
    }
  })

  it('ships 6 major scientific journal specs with consistent physical constraints', () => {
    const journals = listJournals()
    expect(journals.map(j => j.id)).toEqual(['nature', 'science', 'ieee', 'cell', 'pnas', 'acs'])
    for (const j of journals) {
      expect(j.singleColumnMm).toBeGreaterThan(50)
      expect(j.doubleColumnMm).toBeGreaterThan(j.singleColumnMm)
      expect(j.minFontPt).toBeGreaterThanOrEqual(5)
      expect(j.minStrokePt).toBeGreaterThanOrEqual(0.4)
    }
  })

  it('converts millimeters to inches accurately', () => {
    expect(mmToInches(25.4)).toBe(1)
    expect(mmToInches(89)).toBeCloseTo(3.5039, 4)
    expect(mmToInches(183)).toBeCloseTo(7.2047, 4)
  })

  it('selects single, one_half, and double column widths and builds rcParams snippet', () => {
    const single = lookupSciFigSpecs({ journal: 'nature', palette: 'okabe-ito', columnMode: 'single' })
    expect(single.journal.selectedWidthMm).toBe(89)
    expect(single.matplotlibSnippet).toContain('"pdf.fonttype": 42')
    expect(single.matplotlibSnippet).toContain('"svg.fonttype": "none"')
    expect(single.matplotlibSnippet).toContain('#0072B2')

    const doubleCol = lookupSciFigSpecs({ journal: 'ieee', palette: 'tol-bright', columnMode: 'double' })
    expect(doubleCol.journal.selectedWidthMm).toBe(181.8)
    expect(doubleCol.journal.panelLabelFormat).toBe('paren-lower')
    expect(doubleCol.matplotlibSnippet).toContain('#4477AA')

    const halfCol = lookupSciFigSpecs({ journal: 'science', palette: 'tol-muted', columnMode: 'one_half' })
    expect(halfCol.journal.selectedWidthMm).toBe(121)
    expect(halfCol.journal.panelLabelFormat).toBe('uppercase-bold')
  })

  it('falls back deterministically when unknown keys are supplied', () => {
    const fallback = lookupSciFigSpecs({ journal: 'unknown-journal', palette: 'unknown-palette' })
    expect(fallback.journal.id).toBe('nature')
    expect(fallback.palette.id).toBe('okabe-ito')
  })

  it('buildMatplotlibRcSnippet encodes exact axes and font sizing rules', () => {
    const [nature] = listJournals()
    const [okabe] = listPalettes()
    const snippet = buildMatplotlibRcSnippet(nature!, okabe!, 'double')
    expect(snippet).toContain('FIG_WIDTH_IN = 7.2047')
    expect(snippet).toContain('"axes.spines.top": False')
    expect(snippet).toContain('"axes.spines.right": False')
  })
})
