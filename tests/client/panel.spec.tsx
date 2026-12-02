// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import * as React from 'react'

const BUNDLE = join(__dirname, '..', '..', 'client', 'scifig.js')

interface Registration {
  readonly slot: string
  readonly component: (props?: Record<string, unknown>) => unknown
}

function loadPanel(): (props?: Record<string, unknown>) => unknown {
  const code = readFileSync(BUNDLE, 'utf8')
  let entry: { id: string; factory: (req: (name: string) => unknown) => Record<string, unknown> } | undefined
  const fakeWindow = { __ModuleLoader__: { load: (loaded: typeof entry) => { entry = loaded } } }
  new Function('window', code)(fakeWindow)
  if (entry === undefined) throw new Error('bundle did not call window.__ModuleLoader__.load')
  const exports = entry.factory((name: string) => {
    if (name === 'react') return React
    throw new Error(`unexpected require(${name})`)
  })
  const registrations: Registration[] = []
  const ctx = {
    slots: {
      inject: (_slot: string, callback: () => unknown) => { callback(); return () => undefined },
      register: (options: Record<string, unknown>, component: Registration['component']) => {
        registrations.push({ slot: String(options.name), component })
        return () => undefined
      },
    },
    effect: (callback: () => unknown) => { callback(); return () => undefined },
  }
  ;(exports.apply as (ctx: unknown) => void)(ctx)
  const panel = registrations.find(item => item.slot === 'main')
  if (panel === undefined) throw new Error('bundle did not register the main panel')
  return panel.component
}

const ENV_BODY = {
  ready: 4,
  total: 7,
  plottingReady: false,
  vectorToolsReady: true,
  workspace: '/tmp/scifig-demo',
  rows: [
    { id: 'python', label: 'Python 3', category: 'runtime', enables: '运行可复现绘图脚本', state: 'ready', detail: 'Python 3.14.7' },
    { id: 'matplotlib', label: 'matplotlib', category: 'python_pkg', enables: '生成矢量 SVG/PDF 图表', state: 'missing', hint: 'python3 -m venv .venv && .venv/bin/pip install matplotlib numpy scipy', copyCommand: 'python3 -m venv .venv && .venv/bin/pip install matplotlib numpy scipy' },
  ],
}

const DATASET_BODY = {
  path: 'gene_expression.csv',
  format: 'csv',
  rowCount: 27,
  columnCount: 3,
  totalMissingCells: 0,
  candidateGroups: ['group'],
  candidateX: ['time_h'],
  candidateY: ['expression_fold'],
  recommendedCharts: ['line plot with shaded SD ribbon'],
  groupSummary: {
    groupColumn: 'group',
    valueColumn: 'expression_fold',
    entries: [
      { group: 'Control', count: 9, mean: 1.04, sd: 0.05 },
      { group: 'DrugA', count: 9, mean: 2.15, sd: 0.92 },
      { group: 'DrugB', count: 9, mean: 3.74, sd: 1.81 },
    ],
  },
  columns: [
    { name: 'group', type: 'categorical', nonNullCount: 27, missingCount: 0, uniqueCount: 3, levels: [{ value: 'Control', count: 9 }] },
    { name: 'expression_fold', type: 'numeric', nonNullCount: 27, missingCount: 0, uniqueCount: 25, numeric: { min: 0.97, max: 5.61, mean: 2.31, median: 1.11, sd: 1.54 } },
  ],
  previewRows: [
    { group: 'Control', time_h: '0', expression_fold: '1.02' },
    { group: 'DrugB', time_h: '24', expression_fold: '5.42' },
  ],
}

const AUDIT_BODY = {
  path: 'fig1_draft.svg',
  status: 'fail',
  score: 60,
  viewBox: { x: 0, y: 0, width: 260, height: 190 },
  widthPt: 260,
  heightPt: 190,
  textCount: 6,
  strokeCount: 4,
  minFontPtObserved: 4.5,
  minStrokePtObserved: 0.6,
  errorCount: 1,
  warnCount: 1,
  findings: [
    {
      id: 'overlap-1',
      rule: 'text-overlap',
      severity: 'error',
      message: 'Text "DrugA (p=0.002)" overlaps "Control" (42% of smaller label area).',
      bbox: { x: 60, y: 40, width: 70, height: 11 },
      relatedBbox: { x: 75, y: 42, width: 50, height: 11 },
    },
    {
      id: 'font-2',
      rule: 'font-size-too-small',
      severity: 'warn',
      message: 'Text "n=3" renders at 4.5pt (< 6pt minimum).',
      bbox: { x: 20, y: 170, width: 20, height: 6 },
    },
  ],
}

const PALETTES_BODY = {
  selected: {
    journal: { id: 'nature', name: 'Nature / Nature Portfolio', selectedWidthMm: 89, selectedWidthIn: 3.5039, minFontPt: 5, axesLineWidthPt: 0.6, panelLabelFormat: 'lowercase-bold' },
    palette: { id: 'okabe-ito', name: 'Okabe-Ito (8-color)', colors: [{ name: 'blue', hex: '#0072B2' }, { name: 'vermilion', hex: '#D55E00' }] },
    matplotlibSnippet: 'import matplotlib as mpl\nPALETTE = ["#0072B2"]',
  },
  journals: [{ id: 'nature', name: 'Nature / Nature Portfolio' }],
  palettes: [{ id: 'okabe-ito', name: 'Okabe-Ito (8-color)' }],
}

const SKILLS_BODY = {
  skills: [
    { name: 'publication-figure', description: 'End-to-end CSV to audited SVG workflow', whenToUse: 'Publication figures', files: 1 },
    { name: 'statistical-comparison', description: 'Small-n honest error bar plotting', whenToUse: 'Group comparisons', files: 1 },
  ],
}

function mockFetch(overrides: Record<string, unknown> = {}): ReturnType<typeof vi.fn> {
  const table: Record<string, unknown> = {
    '/api/scifig/workspaces': { workspaces: [{ id: 'ws-1', path: '/tmp/scifig-demo', name: 'scifig-demo' }] },
    '/api/scifig/env': ENV_BODY,
    '/api/scifig/datasets': { datasets: [{ path: 'gene_expression.csv', format: 'csv', sizeBytes: 800, updatedAt: '2026-12-01' }] },
    '/api/scifig/dataset': DATASET_BODY,
    '/api/scifig/figures': {
      figures: [
        { path: 'fig1_draft.svg', sizeBytes: 1200, updatedAt: '2026-12-01', widthPt: 260, heightPt: 190, status: 'fail', score: 60, errorCount: 1, warnCount: 1 },
        { path: 'panel_b.svg', sizeBytes: 1100, updatedAt: '2026-12-01', widthPt: 260, heightPt: 190, status: 'pass', score: 100, errorCount: 0, warnCount: 0 },
      ],
    },
    '/api/scifig/audit': AUDIT_BODY,
    '/api/scifig/palettes': PALETTES_BODY,
    '/api/scifig/skills': SKILLS_BODY,
    ...overrides,
  }
  const fetchMock = vi.fn(async (input: unknown, init?: unknown) => {
    const url = String(input)
    const base = url.split('?')[0] ?? url
    if (init !== undefined && base === '/api/scifig/compose') {
      return new Response(JSON.stringify({
        output: 'composed_figure.svg',
        widthMm: 180,
        heightMm: 135,
        layout: { rows: 1, cols: 2 },
        audit: { status: 'pass', score: 100, errorCount: 0, warnCount: 0 },
      }), { status: 200 })
    }
    const body = table[base]
    if (body === undefined) return new Response(JSON.stringify({ error: `no mock for ${base}` }), { status: 404 })
    return new Response(JSON.stringify(body), { status: 200 })
  })
  globalThis.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

beforeEach(() => {
  window.location.hash = ''
  mockFetch()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('SciFig 4-tab panel UI', () => {
  it('renders ARIA tablist, toolchain hero bar, cached env probe, and OS-executable copy command', async () => {
    const fetchMock = mockFetch()
    const Panel = loadPanel()
    render(React.createElement(Panel))

    expect(screen.getByText('SciFig 科研绘图')).toBeTruthy()
    expect(screen.getByRole('tablist')).toBeTruthy()
    for (const label of ['环境', '数据', '图件质检', '技能']) {
      expect(screen.getByRole('tab', { name: label })).toBeTruthy()
    }
    await waitFor(() => expect(screen.getByText('4/7')).toBeTruthy())
    expect(screen.getByText('Python 3.14.7')).toBeTruthy()
    expect(screen.getByText('python3 -m venv .venv && .venv/bin/pip install matplotlib numpy scipy')).toBeTruthy()
    expect(screen.getByLabelText('工具链分段就绪进度条')).toBeTruthy()
    expect(screen.getByRole('button', { name: '复制全部缺失安装命令' })).toBeTruthy()

    // Single workspace should hide workspace picker
    expect(screen.queryByLabelText('切换工作区')).toBeNull()

    // Switching away and back to 环境 reuses cached env probe without extra /api/scifig/env call
    const envCallsBefore = fetchMock.mock.calls.filter(c => String(c[0]).startsWith('/api/scifig/env')).length
    fireEvent.click(screen.getByRole('tab', { name: '技能' }))
    fireEvent.click(screen.getByRole('tab', { name: '环境' }))
    expect(fetchMock.mock.calls.filter(c => String(c[0]).startsWith('/api/scifig/env')).length).toBe(envCallsBefore)
  })

  it('switches to the data tab and renders backend full-dataset means + orig->sim CVD transformation', async () => {
    const Panel = loadPanel()
    render(React.createElement(Panel))
    fireEvent.click(screen.getByRole('tab', { name: '数据' }))

    await waitFor(() => expect(screen.getByText('27')).toBeTruthy())
    expect(screen.getByText(/min 0\.97/)).toBeTruthy()
    expect(screen.getByText('5.42')).toBeTruthy()
    // Full-dataset mean shown on bars
    expect(screen.getByText(/3\.74 ± 1\.81/)).toBeTruthy()

    const barsBefore = screen.getAllByTestId('scifig-cvd-bar')
    expect(barsBefore.length).toBe(3)
    const normalHex = barsBefore[0]!.getAttribute('data-sim-hex')

    fireEvent.click(screen.getByRole('button', { name: '红绿色弱 Deuteranopia' }))
    const deutHex = screen.getAllByTestId('scifig-cvd-bar')[0]!.getAttribute('data-sim-hex')
    expect(deutHex).not.toBe(normalHex)
    // Original hex shown alongside simulated hex (`#0072B2 → #3B67B1`)
    expect(screen.getByText(/#0072B2 → #/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '灰度打印' }))
    const grayHex = screen.getAllByTestId('scifig-cvd-bar')[0]!.getAttribute('data-sim-hex')
    expect(grayHex).toMatch(/^#([0-9A-F]{2})\1\1$/)
  })

  it('switches to figure audit tab, passes preset thresholds on re-audit, spotlights numbered pins, and composes', async () => {
    const fetchMock = mockFetch()
    const Panel = loadPanel()
    render(React.createElement(Panel))
    fireEvent.click(screen.getByRole('tab', { name: '图件质检' }))

    await waitFor(() => expect(screen.getByText('FAIL · 60/100')).toBeTruthy())
    const overlay = screen.getByTestId('scifig-audit-overlay')
    expect(overlay.querySelectorAll('rect').length).toBeGreaterThanOrEqual(3)
    expect(overlay.querySelector('[data-finding-pin="1"]')).toBeTruthy()
    expect(overlay.querySelector('[data-finding-pin="2"]')).toBeTruthy()

    fireEvent.click(screen.getByText(/DrugA \(p=0\.002\)/))
    expect(screen.getByText(/修复建议：/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '150%' }))
    fireEvent.click(screen.getByRole('button', { name: '网格' }))
    fireEvent.click(screen.getByRole('button', { name: '中文学报' }))
    expect(screen.getByText('当前对标：中文学报')).toBeTruthy()
    await waitFor(() => {
      expect(fetchMock.mock.calls.some(call => String(call[0]).includes('/api/scifig/audit') && String(call[0]).includes('minFontPt=6.5'))).toBe(true)
    })

    fireEvent.click(screen.getByRole('button', { name: '多面板拼图' }))
    fireEvent.click(screen.getByRole('button', { name: '生成拼图' }))

    await waitFor(() => expect(screen.getByText(/已生成 composed_figure\.svg/)).toBeTruthy())
    expect(fetchMock.mock.calls.some(call => String(call[0]).startsWith('/api/scifig/compose'))).toBe(true)
  })

  it('switches to skills tab and renders bundled skills plus journal/palette reference', async () => {
    const Panel = loadPanel()
    render(React.createElement(Panel))
    fireEvent.click(screen.getByRole('tab', { name: '技能' }))

    await waitFor(() => expect(screen.getByText('publication-figure')).toBeTruthy())
    expect(screen.getByText('statistical-comparison')).toBeTruthy()
    expect(screen.getByText('#0072B2')).toBeTruthy()
    expect(screen.getByRole('button', { name: '复制 rcParams' })).toBeTruthy()
  })

  it('displays structured error box with retry button when an endpoint fails', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ error: 'simulated route failure' }), { status: 500 })) as unknown as typeof fetch
    const Panel = loadPanel()
    render(React.createElement(Panel))

    await waitFor(() => expect(screen.getByText('读取失败')).toBeTruthy())
    expect(screen.getByText('simulated route failure')).toBeTruthy()
    expect(screen.getByRole('button', { name: '重试' })).toBeTruthy()
  })

  it('uses native EduWork --dsw-alias brand & surface tokens without hardcoded dark-on-dark text or legacy chrome colors', () => {
    const source = readFileSync(BUNDLE, 'utf8')
    expect(source).toContain('var(--dsw-alias-label-primary, inherit)')
    expect(source).toContain('var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #9b1c31))')
    expect(source).toContain('var(--dsw-alias-bg-layer-1, transparent)')
    expect(source).toContain('var(--dsw-alias-bg-layer-2, rgba(128,128,128,.18))')
    expect(source).not.toMatch(/--dsh-text-primary|--dsh-surface|--dsh-border|#111827|#4b5563|#6b7280|#1d4ed8|#0f766e/)
  })
})
