/**
 * Deterministic journal figure specifications and colorblind-safe palettes.
 *
 * Supplies verified column widths (mm and inches), typography and stroke rules,
 * colorblind-safe palettes (Okabe-Ito, Paul Tol, Bang Wong, Viridis, diverging),
 * and ready-to-paste matplotlib `rcParams` Python snippets.
 *
 * @module @louisultra/dsh-scifig/core
 */

export interface PaletteColor {
  readonly name: string
  readonly hex: string
}

export interface PaletteSpec {
  readonly id: string
  readonly name: string
  readonly kind: 'qualitative' | 'sequential' | 'diverging'
  readonly cvdSafe: boolean
  readonly source: string
  readonly usage: string
  readonly colors: readonly PaletteColor[]
}

export interface JournalSpec {
  readonly id: string
  readonly name: string
  readonly singleColumnMm: number
  readonly oneHalfColumnMm?: number
  readonly doubleColumnMm: number
  readonly maxHeightMm: number
  readonly fontFamilies: readonly string[]
  readonly minFontPt: number
  readonly axisLabelPt: number
  readonly tickLabelPt: number
  readonly panelLabelPt: number
  readonly panelLabelFormat: 'lowercase-bold' | 'uppercase-bold' | 'paren-lower'
  readonly minStrokePt: number
  readonly axesLineWidthPt: number
  readonly dataLineWidthPt: number
  readonly rasterDpi: number
  readonly preferredFormats: readonly string[]
  readonly notes: string
}

const MM_PER_INCH = 25.4

export function mmToInches(mm: number): number {
  return Number((mm / MM_PER_INCH).toFixed(4))
}

export const PALETTES: readonly PaletteSpec[] = [
  {
    id: 'okabe-ito',
    name: 'Okabe-Ito (8-color)',
    kind: 'qualitative',
    cvdSafe: true,
    source: 'Okabe & Ito (2008), Color Universal Design',
    usage: 'Default qualitative palette for up to 7–8 experimental groups; safe for deuteranopia, protanopia, and tritanopia.',
    colors: [
      { name: 'blue', hex: '#0072B2' },
      { name: 'vermilion', hex: '#D55E00' },
      { name: 'bluish_green', hex: '#009E73' },
      { name: 'orange', hex: '#E69F00' },
      { name: 'sky_blue', hex: '#56B4E9' },
      { name: 'reddish_purple', hex: '#CC79A7' },
      { name: 'yellow', hex: '#F0E442' },
      { name: 'black', hex: '#000000' },
    ],
  },
  {
    id: 'tol-bright',
    name: 'Paul Tol Bright (7-color)',
    kind: 'qualitative',
    cvdSafe: true,
    source: 'Paul Tol (2021), Colour Schemes SRON/EPS/TN/09-002',
    usage: 'High-contrast qualitative palette for line plots, scatter series, and bars (reserve grey for control/baseline).',
    colors: [
      { name: 'blue', hex: '#4477AA' },
      { name: 'red', hex: '#EE6677' },
      { name: 'green', hex: '#228833' },
      { name: 'yellow', hex: '#CCBB44' },
      { name: 'cyan', hex: '#66CCEE' },
      { name: 'purple', hex: '#AA3377' },
      { name: 'grey', hex: '#BBBBBB' },
    ],
  },
  {
    id: 'tol-muted',
    name: 'Paul Tol Muted (9-color)',
    kind: 'qualitative',
    cvdSafe: true,
    source: 'Paul Tol (2021), Colour Schemes SRON/EPS/TN/09-002',
    usage: 'Subtle print-friendly qualitative palette supporting up to 9 categories without harsh saturation.',
    colors: [
      { name: 'indigo', hex: '#332288' },
      { name: 'cyan', hex: '#88CCEE' },
      { name: 'teal', hex: '#44AA99' },
      { name: 'green', hex: '#117733' },
      { name: 'olive', hex: '#999933' },
      { name: 'sand', hex: '#DDCC77' },
      { name: 'rose', hex: '#CC6677' },
      { name: 'wine', hex: '#882255' },
      { name: 'purple', hex: '#AA4499' },
    ],
  },
  {
    id: 'wong',
    name: 'Nature Methods / Wong (7-color)',
    kind: 'qualitative',
    cvdSafe: true,
    source: 'Bang Wong (2011), Nature Methods 8:441',
    usage: 'Nature Methods reference categorical set tuned for white-background biological and physical science figures.',
    colors: [
      { name: 'blue', hex: '#0072B2' },
      { name: 'orange', hex: '#E69F00' },
      { name: 'bluish_green', hex: '#009E73' },
      { name: 'reddish_purple', hex: '#CC79A7' },
      { name: 'sky_blue', hex: '#56B4E9' },
      { name: 'vermilion', hex: '#D55E00' },
      { name: 'black', hex: '#000000' },
    ],
  },
  {
    id: 'viridis-discrete',
    name: 'Viridis Discrete (6-stop)',
    kind: 'sequential',
    cvdSafe: true,
    source: 'Smith & van der Walt (2015), matplotlib colormaps',
    usage: 'Perceptually uniform ordered levels (dose, concentration, epoch) that preserve luminance order in grayscale print.',
    colors: [
      { name: 'v1', hex: '#440154' },
      { name: 'v2', hex: '#414487' },
      { name: 'v3', hex: '#2A788E' },
      { name: 'v4', hex: '#22A884' },
      { name: 'v5', hex: '#7AD151' },
      { name: 'v6', hex: '#FDE725' },
    ],
  },
  {
    id: 'blue-orange-diverging',
    name: 'Blue-White-Orange Diverging (7-stop)',
    kind: 'diverging',
    cvdSafe: true,
    source: 'ColorBrewer / Tol Sunset-Blue adapted diverging ramp',
    usage: 'Signed quantities centered at zero (log2 fold change, correlation, residuals); avoids red-green confusion.',
    colors: [
      { name: 'neg_strong', hex: '#2166AC' },
      { name: 'neg_mid', hex: '#67A9CF' },
      { name: 'neg_light', hex: '#D1E5F0' },
      { name: 'zero', hex: '#F7F7F7' },
      { name: 'pos_light', hex: '#FDDBC7' },
      { name: 'pos_mid', hex: '#EF8A62' },
      { name: 'pos_strong', hex: '#B2182B' },
    ],
  },
]

export const JOURNALS: readonly JournalSpec[] = [
  {
    id: 'nature',
    name: 'Nature / Nature Portfolio',
    singleColumnMm: 89,
    oneHalfColumnMm: 120,
    doubleColumnMm: 183,
    maxHeightMm: 247,
    fontFamilies: ['Arial', 'Helvetica', 'DejaVu Sans'],
    minFontPt: 5,
    axisLabelPt: 7,
    tickLabelPt: 6,
    panelLabelPt: 8,
    panelLabelFormat: 'lowercase-bold',
    minStrokePt: 0.4,
    axesLineWidthPt: 0.6,
    dataLineWidthPt: 1.2,
    rasterDpi: 300,
    preferredFormats: ['PDF', 'EPS', 'SVG'],
    notes: 'Sans-serif only; lowercase bold panel labels (a, b, c) at 8pt; keep editable text (pdf.fonttype=42, svg.fonttype=none).',
  },
  {
    id: 'science',
    name: 'Science / AAAS',
    singleColumnMm: 57,
    oneHalfColumnMm: 121,
    doubleColumnMm: 184,
    maxHeightMm: 225,
    fontFamilies: ['Helvetica', 'Arial', 'DejaVu Sans'],
    minFontPt: 6,
    axisLabelPt: 7,
    tickLabelPt: 6,
    panelLabelPt: 9,
    panelLabelFormat: 'uppercase-bold',
    minStrokePt: 0.5,
    axesLineWidthPt: 0.6,
    dataLineWidthPt: 1.2,
    rasterDpi: 300,
    preferredFormats: ['PDF', 'EPS', 'SVG'],
    notes: 'Uppercase bold panel labels (A, B, C); narrow 57mm single column requires concise tick labels.',
  },
  {
    id: 'ieee',
    name: 'IEEE Transactions / Conferences',
    singleColumnMm: 88.9,
    doubleColumnMm: 181.8,
    maxHeightMm: 228.6,
    fontFamilies: ['Times New Roman', 'Helvetica', 'DejaVu Sans'],
    minFontPt: 6,
    axisLabelPt: 8,
    tickLabelPt: 7,
    panelLabelPt: 8,
    panelLabelFormat: 'paren-lower',
    minStrokePt: 0.5,
    axesLineWidthPt: 0.7,
    dataLineWidthPt: 1.3,
    rasterDpi: 600,
    preferredFormats: ['PDF', 'EPS', 'SVG'],
    notes: '3.5 in single column / 7.16 in double column; subfigure labels typically (a), (b); embed Type 42 fonts for IEEE PDF eXpress.',
  },
  {
    id: 'cell',
    name: 'Cell Press',
    singleColumnMm: 85,
    oneHalfColumnMm: 114,
    doubleColumnMm: 174,
    maxHeightMm: 230,
    fontFamilies: ['Arial', 'Helvetica', 'DejaVu Sans'],
    minFontPt: 6,
    axisLabelPt: 7.5,
    tickLabelPt: 6.5,
    panelLabelPt: 9,
    panelLabelFormat: 'uppercase-bold',
    minStrokePt: 0.5,
    axesLineWidthPt: 0.65,
    dataLineWidthPt: 1.2,
    rasterDpi: 300,
    preferredFormats: ['PDF', 'EPS', 'SVG'],
    notes: 'Uppercase bold panel letters (A, B, C); avoid red-green fluorescence pairings without magenta-green/cyan-yellow alternatives.',
  },
  {
    id: 'pnas',
    name: 'PNAS',
    singleColumnMm: 87,
    oneHalfColumnMm: 114,
    doubleColumnMm: 178,
    maxHeightMm: 225,
    fontFamilies: ['Helvetica', 'Arial', 'DejaVu Sans'],
    minFontPt: 6,
    axisLabelPt: 8,
    tickLabelPt: 7,
    panelLabelPt: 9,
    panelLabelFormat: 'uppercase-bold',
    minStrokePt: 0.5,
    axesLineWidthPt: 0.65,
    dataLineWidthPt: 1.2,
    rasterDpi: 300,
    preferredFormats: ['PDF', 'EPS', 'SVG'],
    notes: 'Uppercase bold panel labels (A, B, C); 8.7 cm / 11.4 cm / 17.8 cm widths.',
  },
  {
    id: 'acs',
    name: 'ACS Publications',
    singleColumnMm: 82.5,
    doubleColumnMm: 177.8,
    maxHeightMm: 240,
    fontFamilies: ['Helvetica', 'Arial', 'DejaVu Sans'],
    minFontPt: 5,
    axisLabelPt: 7,
    tickLabelPt: 6,
    panelLabelPt: 8,
    panelLabelFormat: 'lowercase-bold',
    minStrokePt: 0.5,
    axesLineWidthPt: 0.65,
    dataLineWidthPt: 1.2,
    rasterDpi: 600,
    preferredFormats: ['PDF', 'EPS', 'SVG'],
    notes: '3.25 in single column / 7.0 in double column; 600 DPI minimum for line art if rasterized.',
  },
]

export type ColumnMode = 'single' | 'one_half' | 'double'

export interface SciFigSpecResult {
  readonly journal: JournalSpec & {
    readonly singleColumnIn: number
    readonly oneHalfColumnIn?: number
    readonly doubleColumnIn: number
    readonly maxHeightIn: number
    readonly selectedWidthMm: number
    readonly selectedWidthIn: number
    readonly columnMode: ColumnMode
  }
  readonly palette: PaletteSpec
  readonly availableJournals: readonly string[]
  readonly availablePalettes: readonly string[]
  readonly matplotlibSnippet: string
}

export function listPalettes(): readonly PaletteSpec[] {
  return PALETTES
}

export function listJournals(): readonly JournalSpec[] {
  return JOURNALS
}

export function buildMatplotlibRcSnippet(
  journal: JournalSpec,
  palette: PaletteSpec,
  columnMode: ColumnMode = 'single',
): string {
  const widthMm = columnMode === 'double'
    ? journal.doubleColumnMm
    : columnMode === 'one_half' && journal.oneHalfColumnMm !== undefined
      ? journal.oneHalfColumnMm
      : journal.singleColumnMm
  const widthIn = mmToInches(widthMm)
  const heightIn = Number((widthIn * 0.72).toFixed(4))
  const hexList = palette.colors.map(c => `'${c.hex}'`).join(', ')
  const fonts = journal.fontFamilies.map(f => `'${f}'`).join(', ')

  return [
    'import matplotlib as mpl',
    'import matplotlib.pyplot as plt',
    'from cycler import cycler',
    '',
    `# ${journal.name} (${columnMode} column: ${widthMm} mm = ${widthIn} in) + ${palette.name}`,
    `PALETTE = [${hexList}]`,
    `FIG_WIDTH_IN = ${widthIn}   # ${widthMm} mm`,
    `FIG_HEIGHT_IN = ${heightIn}`,
    '',
    'mpl.rcParams.update({',
    '    "figure.figsize": (FIG_WIDTH_IN, FIG_HEIGHT_IN),',
    `    "figure.dpi": ${journal.rasterDpi},`,
    `    "savefig.dpi": ${journal.rasterDpi},`,
    '    "savefig.bbox": "tight",',
    '    "savefig.pad_inches": 0.04,',
    '    "pdf.fonttype": 42,',
    '    "ps.fonttype": 42,',
    '    "svg.fonttype": "none",',
    '    "font.family": "sans-serif",',
    `    "font.sans-serif": [${fonts}],`,
    `    "font.size": ${journal.axisLabelPt},`,
    `    "axes.labelsize": ${journal.axisLabelPt},`,
    `    "axes.titlesize": ${journal.axisLabelPt + 1},`,
    `    "xtick.labelsize": ${journal.tickLabelPt},`,
    `    "ytick.labelsize": ${journal.tickLabelPt},`,
    `    "legend.fontsize": ${journal.tickLabelPt},`,
    `    "axes.linewidth": ${journal.axesLineWidthPt},`,
    `    "lines.linewidth": ${journal.dataLineWidthPt},`,
    `    "xtick.major.width": ${journal.axesLineWidthPt},`,
    `    "ytick.major.width": ${journal.axesLineWidthPt},`,
    '    "axes.spines.top": False,',
    '    "axes.spines.right": False,',
    '    "axes.prop_cycle": cycler(color=PALETTE),',
    '})',
  ].join('\n')
}

export function lookupSciFigSpecs(options: {
  readonly journal?: string
  readonly palette?: string
  readonly columnMode?: ColumnMode
} = {}): SciFigSpecResult {
  const journalKey = (options.journal ?? 'nature').trim().toLowerCase()
  const paletteKey = (options.palette ?? 'okabe-ito').trim().toLowerCase()
  const columnMode: ColumnMode = options.columnMode ?? 'single'

  const journal = JOURNALS.find(j => j.id === journalKey || j.name.toLowerCase().includes(journalKey)) ?? JOURNALS[0]!
  const palette = PALETTES.find(p => p.id === paletteKey || p.name.toLowerCase().includes(paletteKey)) ?? PALETTES[0]!

  const selectedWidthMm = columnMode === 'double'
    ? journal.doubleColumnMm
    : columnMode === 'one_half' && journal.oneHalfColumnMm !== undefined
      ? journal.oneHalfColumnMm
      : journal.singleColumnMm

  return {
    journal: {
      ...journal,
      singleColumnIn: mmToInches(journal.singleColumnMm),
      ...(journal.oneHalfColumnMm !== undefined ? { oneHalfColumnIn: mmToInches(journal.oneHalfColumnMm) } : {}),
      doubleColumnIn: mmToInches(journal.doubleColumnMm),
      maxHeightIn: mmToInches(journal.maxHeightMm),
      selectedWidthMm,
      selectedWidthIn: mmToInches(selectedWidthMm),
      columnMode,
    },
    palette,
    availableJournals: JOURNALS.map(j => j.id),
    availablePalettes: PALETTES.map(p => p.id),
    matplotlibSnippet: buildMatplotlibRcSnippet(journal, palette, columnMode),
  }
}
