/**
 * SciFig (科绘) 4-tab browser panel mounted in DSH left sidebar.
 *
 * Plain CJS bundle loaded via `window.__ModuleLoader__.load({ id, factory })`
 * using platform `react` (`React.createElement`) with zero build-chain lock-in.
 * Registers on `sidebar.panellist` (`id: 'scifig'`) and `main` (`key: 'scifig'`).
 *
 * Design system: Editorial Academic Workbench (书院学术工作台), adapting natively
 * to EduWork `--dsw-*` tokens in ECNU Liwa Crimson / DSH Blue across Light & Dark.
 *
 * Tabs:
 *   - 环境: cached toolchain readiness hero bar + 2-col diagnostic grid + OS-executable copy commands
 *   - 数据: workspace CSV/TSV/JSON profiler (exact full-dataset group means, right-aligned numeric columns)
 *           + 6-swatch journal palette strips + live CVD simulation (`orig → sim`)
 *   - 图件质检: journal preset bar driving live re-audit thresholds, zoom/backdrop controls,
 *               padded-bleed numbered SVG callout pins outside text BBoxes with leader lines,
 *               bidirectional spotlight, fix suggestions, and multi-panel SVG composition
 *   - 技能: bundled skills catalog + journal spec & colorblind palette reference
 */
window.__ModuleLoader__.load({
  id: '@louisultra/dsh-scifig',
  factory: (platformRequire) => {
    const module = { exports: {} }
    const exports = module.exports
    const react = platformRequire('react')
    const h = react.createElement
    const useState = react.useState
    const useEffect = react.useEffect
    const useCallback = react.useCallback
    const useMemo = react.useMemo
    const useRef = react.useRef

    const PANEL_ID = 'scifig'

    // ------------------------------------------------------------ HTTP & formatting helpers

    async function request(path, init) {
      const response = await fetch(path, init)
      const text = await response.text()
      let body
      try {
        body = text.length > 0 ? JSON.parse(text) : {}
      } catch {
        throw new Error(`接口返回的不是 JSON（HTTP ${response.status}）：${text.slice(0, 120)}`)
      }
      if (!response.ok || body.error) throw new Error(body.error || `HTTP ${response.status}`)
      return body
    }

    const api = (path) => request(path)
    const postJson = (path, payload) => request(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })

    function withWorkspace(url, workspaceId) {
      if (!url || !workspaceId) return url
      const sep = url.includes('?') ? '&' : '?'
      return `${url}${sep}workspace=${encodeURIComponent(workspaceId)}`
    }

    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        return false
      }
    }

    function fmtNum(value, decimals = 2) {
      if (value === null || value === undefined || value === '') return '—'
      const n = Number(value)
      if (!Number.isFinite(n)) return String(value)
      if (Number.isInteger(n)) return String(n)
      const abs = Math.abs(n)
      if (abs > 0 && abs < 0.01) return n.toPrecision(3)
      const fixed = n.toFixed(abs < 10 ? Math.min(3, decimals) : decimals)
      return fixed.replace(/\.?0+$/, '')
    }

    function useFlashState(ms = 1600) {
      const [flashKey, setFlashKey] = useState('')
      const timerRef = useRef(null)
      useEffect(() => () => {
        if (timerRef.current !== null) clearTimeout(timerRef.current)
      }, [])
      const trigger = useCallback((key) => {
        if (timerRef.current !== null) clearTimeout(timerRef.current)
        setFlashKey(key)
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          setFlashKey('')
        }, ms)
      }, [ms])
      return [flashKey, trigger]
    }

    // ------------------------------------------------------------ Design Tokens & Scoped CSS

    const BRAND = 'var(--dsw-alias-button-primary-fill, var(--dsw-alias-brand-primary, #9b1c31))'
    const BRAND_HOVER = 'var(--dsw-alias-button-primary-hover, #831628)'
    const BRAND_FG = 'var(--dsw-alias-label-primary-inverted, #ffffff)'
    const GHOST_ACTIVE_BG = 'var(--dsw-alias-button-ghost-active-fill, color-mix(in srgb, var(--dsw-alias-brand-primary, #9b1c31) 10%, transparent))'
    const GHOST_ACTIVE_BORDER = 'var(--dsw-alias-button-ghost-active-border, var(--dsw-alias-brand-primary, #9b1c31))'
    const FONT_SANS = 'var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Helvetica Neue", sans-serif)'
    const FONT_MONO = 'var(--dsw-font-markdown-code-font-family, var(--ds-font-family-code, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace))'

    const SCOPED_CSS = `
@keyframes scifig-spin { to { transform: rotate(360deg); } }
.scifig-root { font-family: ${FONT_SANS}; color: var(--dsw-alias-label-primary, inherit); }
.scifig-btn { transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease, box-shadow 140ms ease; }
.scifig-btn:hover:not(:disabled) { border-color: var(--dsw-alias-border-l2, rgba(128,128,128,.38)); background: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.1)); }
.scifig-btn:focus-visible, .scifig-input:focus-visible, .scifig-select:focus-visible, .scifig-card-interactive:focus-visible {
  outline: 2px solid ${GHOST_ACTIVE_BORDER}; outline-offset: 1px;
}
.scifig-btn-primary { transition: background-color 140ms ease, opacity 140ms ease, transform 120ms ease; }
.scifig-btn-primary:hover:not(:disabled) { background: ${BRAND_HOVER} !important; }
.scifig-card-interactive { transition: border-color 150ms ease, background-color 150ms ease, box-shadow 150ms ease, opacity 150ms ease; }
.scifig-card-interactive:hover { border-color: var(--dsw-alias-border-l2, rgba(128,128,128,.38)); }
.scifig-env-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 10px; }
.scifig-audit-layout { display: grid; grid-template-columns: minmax(300px, 1.42fr) minmax(250px, 1fr); gap: 16px; align-items: start; }
@media (max-width: 780px) { .scifig-audit-layout { grid-template-columns: 1fr; } }
.scifig-paper-grid {
  background-color: #ffffff;
  background-image:
    linear-gradient(to right, rgba(148, 163, 184, 0.22) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(148, 163, 184, 0.22) 1px, transparent 1px);
  background-size: 16px 16px;
}
.scifig-pin { cursor: pointer; transition: opacity 150ms ease, transform 150ms ease; }
.scifig-pin:hover { filter: brightness(1.06); }
.scifig-tabular { font-variant-numeric: tabular-nums; }
`

    const S = {
      wrap: {
        display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0,
        fontSize: 13, color: 'var(--dsw-alias-label-primary, inherit)',
        background: 'var(--dsw-alias-bg-base, transparent)',
        fontFamily: FONT_SANS,
      },
      head: {
        display: 'flex', alignItems: 'center', gap: 10, padding: '11px 18px', flexWrap: 'wrap',
        borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2))', flexShrink: 0,
      },
      title: { fontSize: 14, fontWeight: 650, letterSpacing: '.01em', display: 'flex', alignItems: 'center', gap: 8 },
      badgeMuted: {
        fontSize: 11, fontWeight: 500, padding: '2px 8px', borderRadius: 99,
        background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))',
        color: 'var(--dsw-alias-label-secondary, inherit)',
        border: '1px solid var(--dsw-alias-border-l1, transparent)',
      },
      tabs: {
        display: 'flex', gap: 2, marginLeft: 'auto',
        background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.1))',
        border: '1px solid var(--dsw-alias-border-l1, transparent)',
        padding: 3, borderRadius: 'var(--dsw-radius-md, 10px)',
      },
      tab: {
        border: '1px solid transparent', background: 'transparent', cursor: 'pointer', fontSize: 12.5,
        padding: '5px 12px', borderRadius: 7, color: 'var(--dsw-alias-label-secondary, inherit)',
        fontWeight: 500,
      },
      tabOn: {
        background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.18))',
        color: 'var(--dsw-alias-label-primary, inherit)',
        border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.2))',
        fontWeight: 600, boxShadow: 'var(--dsw-elevation-soft, 0 1px 2px rgba(0,0,0,.1))',
      },
      segTrack: {
        display: 'inline-flex', gap: 2, padding: 2, borderRadius: 8,
        background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))',
        border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.16))',
      },
      segBtn: (active) => ({
        border: active ? '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))' : '1px solid transparent',
        background: active ? 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.2))' : 'transparent',
        color: active ? 'var(--dsw-alias-label-primary, inherit)' : 'var(--dsw-alias-label-secondary, inherit)',
        boxShadow: active ? 'var(--dsw-elevation-soft, 0 1px 2px rgba(0,0,0,.08))' : 'none',
        cursor: 'pointer', fontSize: 11.5, fontWeight: active ? 600 : 500,
        padding: '3px 9px', borderRadius: 6, whiteSpace: 'nowrap',
      }),
      body: { overflow: 'auto', padding: '16px 20px 30px', minHeight: 0, flex: 1 },
      toolbar: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 },
      btn: {
        border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.26))',
        background: 'var(--dsw-alias-bg-layer-1, transparent)',
        cursor: 'pointer', fontSize: 12, fontWeight: 500, padding: '5px 11px',
        borderRadius: 'var(--dsw-radius-md, 8px)', color: 'var(--dsw-alias-label-primary, inherit)',
      },
      btnPrimary: {
        border: '1px solid transparent', background: BRAND, color: BRAND_FG,
        cursor: 'pointer', fontSize: 12, fontWeight: 600, padding: '5px 12px',
        borderRadius: 'var(--dsw-radius-md, 8px)',
      },
      btnGhostActive: {
        border: `1px solid ${GHOST_ACTIVE_BORDER}`,
        background: GHOST_ACTIVE_BG,
        color: 'var(--dsw-alias-label-primary, inherit)',
        cursor: 'pointer', fontSize: 12, fontWeight: 600, padding: '5px 11px',
        borderRadius: 'var(--dsw-radius-md, 8px)',
      },
      hint: { color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, inherit))', fontSize: 12, lineHeight: 1.6 },
      card: {
        borderTop: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))',
        borderRight: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))',
        borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))',
        borderLeft: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))',
        borderRadius: 'var(--dsw-radius-md, 10px)', padding: '12px 14px', marginBottom: 10,
        background: 'var(--dsw-alias-bg-layer-1, transparent)',
        boxShadow: 'var(--dsw-elevation-soft, 0 1px 2px rgba(0,0,0,.04))',
      },
      well: {
        border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.18))',
        borderRadius: 'var(--dsw-radius-md, 10px)', padding: '12px 14px', marginBottom: 12,
        background: 'var(--dsw-alias-card-fill, var(--dsw-alias-bg-layer-2, rgba(128,128,128,.06)))',
      },
      code: {
        fontFamily: FONT_MONO, fontSize: 11.5, fontVariantNumeric: 'tabular-nums',
        color: 'var(--dsw-alias-label-secondary, inherit)',
      },
      select: {
        fontSize: 12, padding: '5px 9px', borderRadius: 8, maxWidth: 420,
        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.3))',
        background: 'var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, transparent))',
        color: 'var(--dsw-alias-label-primary, inherit)',
      },
      input: {
        fontSize: 12, padding: '5px 9px', borderRadius: 8, boxSizing: 'border-box',
        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.3))',
        background: 'var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-1, transparent))',
        color: 'var(--dsw-alias-label-primary, inherit)', outline: 'none',
      },
      stat: { display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 12, alignItems: 'flex-start' },
      statNum: { fontSize: 18, fontWeight: 650, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' },
      statLabel: { color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, inherit))', fontSize: 11.5, marginTop: 2 },
      dot: (state) => ({
        width: 8, height: 8, borderRadius: 4, flexShrink: 0, marginTop: 5,
        background: state === 'ready' || state === 'pass'
          ? 'var(--dsw-alias-state-success-primary, #10b981)'
          : state === 'warn'
            ? 'var(--dsw-alias-state-warn-primary, #d97706)'
            : 'var(--dsw-alias-state-error-primary, #dc2626)',
      }),
      pill: (tone) => {
        const map = {
          pass: { bg: 'rgba(16,185,129,.12)', fg: 'var(--dsw-alias-state-success-primary, #059669)', border: 'rgba(16,185,129,.34)' },
          warn: { bg: 'rgba(217,119,6,.12)', fg: 'var(--dsw-alias-state-warn-primary, #d97706)', border: 'rgba(217,119,6,.34)' },
          fail: { bg: 'rgba(220,38,38,.12)', fg: 'var(--dsw-alias-state-error-primary, #dc2626)', border: 'rgba(220,38,38,.36)' },
          info: { bg: GHOST_ACTIVE_BG, fg: 'var(--dsw-alias-label-primary, inherit)', border: 'var(--dsw-alias-border-l2, rgba(128,128,128,.28))' },
        }
        const c = map[tone] || map.info
        return {
          display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, fontWeight: 600,
          padding: '2px 8px', borderRadius: 99, background: c.bg, color: c.fg,
          border: `1px solid ${c.border}`, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap',
        }
      },
    }

    function Loading(props) {
      return h('div', { style: { ...S.hint, display: 'flex', alignItems: 'center', gap: 8, padding: '12px 0' } },
        h('span', {
          style: {
            width: 12, height: 12, borderRadius: 6, border: '1.5px solid var(--dsw-alias-border-l2, rgba(128,128,128,.35))',
            borderTopColor: BRAND, animation: 'scifig-spin .7s linear infinite', display: 'inline-block',
          },
        }),
        props.label || '读取中…')
    }

    function Failure(props) {
      return h('div', {
        style: {
          ...S.card,
          borderTop: '1px solid rgba(220,38,38,.42)',
          borderRight: '1px solid rgba(220,38,38,.42)',
          borderBottom: '1px solid rgba(220,38,38,.42)',
          borderLeft: '3.5px solid rgba(220,38,38,.72)',
          background: 'rgba(220,38,38,.06)',
        },
      },
        h('div', { style: { fontWeight: 600, marginBottom: 3 } }, '读取失败'),
        h('div', { style: { ...S.hint, color: 'inherit' } }, props.message),
        props.onRetry ? h('button', { className: 'scifig-btn', onClick: props.onRetry, style: { ...S.btn, marginTop: 8 } }, '重试') : null)
    }

    function Empty(props) {
      return h('div', { style: { padding: '20px 0', ...S.hint } }, props.children)
    }

    function Stat(props) {
      return h('div', { style: { minWidth: 68 } },
        h('div', { className: 'scifig-tabular', style: { ...S.statNum, ...(props.color ? { color: props.color } : {}) } }, String(props.value)),
        h('div', { style: S.statLabel }, props.label))
    }

    function useEndpoint(path) {
      const [state, setState] = useState({ status: 'loading', data: undefined, error: '', tick: 0 })
      const reload = useCallback(() => setState((prev) => ({ ...prev, tick: prev.tick + 1 })), [])
      useEffect(() => {
        if (path === undefined || path === null || path === '') return undefined
        let alive = true
        setState((prev) => ({ ...prev, status: 'loading' }))
        api(path)
          .then((data) => { if (alive) setState((prev) => ({ ...prev, status: 'ready', data, error: '' })) })
          .catch((error) => { if (alive) setState((prev) => ({ ...prev, status: 'failed', error: String(error && error.message ? error.message : error) })) })
        return () => { alive = false }
      }, [path, state.tick])
      return { ...state, reload }
    }

    // ------------------------------------------------------------ Colorblindness Simulation (Machado 2009 / BT.709)

    const CVD_MODES = [
      { id: 'normal', label: '正常视觉', short: 'Normal' },
      { id: 'deuteranopia', label: '红绿色弱 Deuteranopia', short: 'Deuteranopia' },
      { id: 'protanopia', label: '红色盲 Protanopia', short: 'Protanopia' },
      { id: 'grayscale', label: '灰度打印', short: 'Grayscale' },
    ]

    const CVD_MATRICES = {
      deuteranopia: [
        [0.367322, 0.860646, -0.227968],
        [0.280085, 0.672501, 0.047413],
        [-0.011820, 0.042940, 0.968881],
      ],
      protanopia: [
        [0.152286, 1.052583, -0.204868],
        [0.114503, 0.786281, 0.099216],
        [-0.003882, -0.048116, 1.051998],
      ],
      grayscale: [
        [0.2126, 0.7152, 0.0722],
        [0.2126, 0.7152, 0.0722],
        [0.2126, 0.7152, 0.0722],
      ],
    }

    function srgbToLinear(v) {
      const c = v / 255
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    }

    function linearToSrgb(c) {
      const clamped = Math.max(0, Math.min(1, c))
      const out = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055
      return Math.round(Math.max(0, Math.min(255, out * 255)))
    }

    function simulateHexColor(hex, mode) {
      if (!mode || mode === 'normal') return hex
      const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
      if (!m) return hex
      const mat = CVD_MATRICES[mode]
      if (!mat) return hex
      const n = parseInt(m[1], 16)
      const r = srgbToLinear((n >> 16) & 255)
      const g = srgbToLinear((n >> 8) & 255)
      const b = srgbToLinear(n & 255)
      const nr = linearToSrgb(mat[0][0] * r + mat[0][1] * g + mat[0][2] * b)
      const ng = linearToSrgb(mat[1][0] * r + mat[1][1] * g + mat[1][2] * b)
      const nb = linearToSrgb(mat[2][0] * r + mat[2][1] * g + mat[2][2] * b)
      const toHex = (x) => x.toString(16).padStart(2, '0').toUpperCase()
      return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`
    }

    const BUILTIN_PALETTE_STRIPS = [
      {
        id: 'okabe-ito',
        name: 'Okabe-Ito',
        tag: 'Nature / 通用首选',
        colors: [
          { name: 'blue', hex: '#0072B2' },
          { name: 'vermilion', hex: '#D55E00' },
          { name: 'bluish_green', hex: '#009E73' },
          { name: 'orange', hex: '#E69F00' },
          { name: 'sky_blue', hex: '#56B4E9' },
          { name: 'reddish_purple', hex: '#CC79A7' },
        ],
      },
      {
        id: 'tol-bright',
        name: 'Paul Tol Bright',
        tag: '高对比折线/柱图',
        colors: [
          { name: 'blue', hex: '#4477AA' },
          { name: 'red', hex: '#EE6677' },
          { name: 'green', hex: '#228833' },
          { name: 'yellow', hex: '#CCBB44' },
          { name: 'cyan', hex: '#66CCEE' },
          { name: 'purple', hex: '#AA3377' },
        ],
      },
      {
        id: 'tol-muted',
        name: 'Paul Tol Muted',
        tag: '多组柔和印刷',
        colors: [
          { name: 'indigo', hex: '#332288' },
          { name: 'teal', hex: '#44AA99' },
          { name: 'green', hex: '#117733' },
          { name: 'sand', hex: '#DDCC77' },
          { name: 'rose', hex: '#CC6677' },
          { name: 'wine', hex: '#882255' },
        ],
      },
      {
        id: 'viridis-discrete',
        name: 'Viridis Discrete',
        tag: '连续梯度 / 灰度单调',
        colors: [
          { name: 'v1', hex: '#440154' },
          { name: 'v2', hex: '#414487' },
          { name: 'v3', hex: '#2A788E' },
          { name: 'v4', hex: '#22A884' },
          { name: 'v5', hex: '#7AD151' },
          { name: 'v6', hex: '#FDE725' },
        ],
      },
    ]

    // ------------------------------------------------------------ Journal Presets (Audit Tab)

    const JOURNAL_PRESETS = [
      { id: 'nature', label: 'Nature 89mm', singleMm: 89, doubleMm: 183, minFontPt: 5, minStrokePt: 0.4, labelStyle: 'lowercase-bold', panelTag: 'a, b' },
      { id: 'science', label: 'Science', singleMm: 57, doubleMm: 184, minFontPt: 6, minStrokePt: 0.5, labelStyle: 'uppercase-bold', panelTag: 'A, B' },
      { id: 'ieee', label: 'IEEE', singleMm: 88.9, doubleMm: 181.8, minFontPt: 6, minStrokePt: 0.5, labelStyle: 'paren-lower', panelTag: '(a), (b)' },
      { id: 'cell', label: 'Cell', singleMm: 85, doubleMm: 174, minFontPt: 6, minStrokePt: 0.5, labelStyle: 'uppercase-bold', panelTag: 'A, B' },
      { id: 'cn-journal', label: '中文学报', singleMm: 80, doubleMm: 170, minFontPt: 6.5, minStrokePt: 0.5, labelStyle: 'paren-lower', panelTag: '(a), (b)' },
    ]

    function fixSuggestionForRule(rule) {
      if (rule === 'text-overlap') {
        return '建议将相邻标签纵坐标错开至少 10–12pt，或改用外部图例 / adjustText 自动避让，导出前开启 constrained_layout=True。'
      }
      if (rule === 'text-overflow') {
        return '建议扩大右侧画布留白（subplots_adjust / bbox_inches="tight"）或缩短末尾标注文字，确保所有文本完全落在 viewBox 内。'
      }
      if (rule === 'font-size-too-small') {
        return '建议将注释与刻度字号上调至 ≥6pt（Nature ≥5pt，中文学报 ≥6.5pt），防止缩小至单栏排版后糊字。'
      }
      if (rule === 'hairline-stroke') {
        return '建议坐标轴与辅助网格线宽不低于 0.5pt（数据曲线 ≥1.0pt），避免期刊胶印与 PDF 缩放时断线。'
      }
      if (rule === 'missing-axis-or-title') {
        return '建议补充清晰的横纵坐标轴名称与物理量单位，保证图件脱离正文仍可独立阅读。'
      }
      return '建议按期刊单栏目标尺寸重新导出矢量 SVG，并复查文本对齐与线宽。'
    }

    // ------------------------------------------------------------ Tab 1: 环境 (Cached in parent state)

    const ENV_ORDER = ['python', 'matplotlib', 'numpy', 'scipy', 'pymupdf', 'rsvg-convert', 'inkscape']

    function executableCommandOf(row) {
      return String(row.copyCommand || row.hint || '').trim()
    }

    function buildAllMissingCommands(rows) {
      const missing = rows.filter((r) => r.state !== 'ready')
      const commands = []
      const missingPyPkgs = missing.filter((r) => r.category === 'python_pkg')
      const nonPy = missing.filter((r) => r.category !== 'python_pkg')

      for (const row of nonPy) {
        if (row.id === 'python') {
          const cmd = executableCommandOf(row)
          if (cmd) commands.push(cmd)
        }
      }
      if (missingPyPkgs.length >= 2) {
        const pkgMap = { matplotlib: 'matplotlib', numpy: 'numpy', scipy: 'scipy', pymupdf: 'pymupdf' }
        const names = Array.from(new Set(missingPyPkgs.map((r) => pkgMap[r.id] || r.id)))
        const sample = executableCommandOf(missingPyPkgs[0])
        const isWin = sample.includes('\\Scripts\\pip')
        commands.push(isWin
          ? `python -m venv .venv && .venv\\Scripts\\pip install ${names.join(' ')}`
          : `python3 -m venv .venv && .venv/bin/pip install ${names.join(' ')}`)
      } else if (missingPyPkgs.length === 1) {
        const cmd = executableCommandOf(missingPyPkgs[0])
        if (cmd) commands.push(cmd)
      }
      for (const row of nonPy) {
        if (row.id !== 'python') {
          const cmd = executableCommandOf(row)
          if (cmd) commands.push(cmd)
        }
      }
      return Array.from(new Set(commands))
    }

    function formatEnvReport(data) {
      const lines = [
        '# SciFig 环境报告',
        '',
        `工作区：${data.workspace || '(未选择)'}`,
        `就绪：${data.ready}/${data.total}`,
        '',
      ]
      for (const row of data.rows || []) {
        const tag = row.state === 'ready' ? '[OK]' : '[MISSING]'
        lines.push(`- ${tag} ${row.label}${row.detail ? ` — ${row.detail}` : ''}`)
        const cmd = executableCommandOf(row)
        if (row.state !== 'ready' && cmd) lines.push(`  - 安装：${cmd}`)
      }
      return lines.join('\n')
    }

    function EnvTab(props) {
      const { envState, onReload } = props
      const { status, data, error } = envState
      const [copied, flash] = useFlashState(1600)

      if (status === 'loading' && data === undefined) return h(Loading, { label: '正在并发探测本机绘图与矢量工具链…' })
      if (status === 'failed') return h(Failure, { message: error, onRetry: onReload })
      if (!data) return h(Loading, { label: '正在并发探测本机绘图与矢量工具链…' })

      const rows = (data.rows || []).slice().sort((a, b) => {
        const ai = ENV_ORDER.indexOf(a.id)
        const bi = ENV_ORDER.indexOf(b.id)
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
      })
      const ready = data.ready ?? rows.filter((r) => r.state === 'ready').length
      const total = data.total ?? rows.length
      const allMissingCmds = buildAllMissingCommands(rows)
      const allMissingCmdText = allMissingCmds.join('\n')
      const readinessPct = total > 0 ? Math.round((ready / total) * 100) : 0

      return h('div', null,
        h('div', {
          style: {
            ...S.card,
            padding: '14px 16px',
            marginBottom: 14,
            borderRadius: 'var(--dsw-radius-lg, 14px)',
          },
        },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 } },
            h('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' } },
              h('span', { style: { fontSize: 13.5, fontWeight: 650 } }, '工具链就绪度'),
              h('span', { className: 'scifig-tabular', style: { fontSize: 20, fontWeight: 700, letterSpacing: '-.02em' } }, `${ready}/${total}`),
              h('span', { style: S.pill(readinessPct === 100 ? 'pass' : readinessPct >= 50 ? 'warn' : 'fail') }, `${readinessPct}%`),
              h('span', { style: S.pill(data.plottingReady ? 'pass' : 'warn') }, data.plottingReady ? 'Python 绘图栈就绪' : 'Python 绘图栈缺依赖'),
            ),
            h('div', { style: { marginLeft: 'auto', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
              allMissingCmds.length > 0
                ? h('button', {
                    className: 'scifig-btn-primary',
                    onClick: async () => {
                      const ok = await copyText(allMissingCmdText)
                      flash(ok ? 'all-missing' : 'fail')
                    },
                    style: S.btnPrimary,
                  }, copied === 'all-missing' ? `✓ 已复制 ${allMissingCmds.length} 条安装命令` : '复制全部缺失安装命令')
                : h('span', { style: S.pill('pass') }, '✓ 工具链全部就绪'),
              h('button', { className: 'scifig-btn', onClick: onReload, style: S.btn }, '重新探测'),
              h('button', {
                className: 'scifig-btn',
                onClick: async () => {
                  const ok = await copyText(formatEnvReport(data))
                  flash(ok ? 'report' : 'fail')
                },
                style: S.btn,
              }, copied === 'report' ? '已复制报告' : copied === 'fail' ? '复制失败' : '复制报告'),
            ),
          ),

          h('div', {
            'aria-label': '工具链分段就绪进度条',
            style: { display: 'flex', gap: 4, height: 8, marginBottom: 10 },
          }, ...rows.map((row) => h('div', {
            key: row.id,
            title: `${row.label}：${row.state === 'ready' ? (row.detail || '可用') : '缺失'}`,
            style: {
              flex: 1, borderRadius: 99,
              background: row.state === 'ready'
                ? 'var(--dsw-alias-state-success-primary, #10b981)'
                : 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.22))',
              border: row.state === 'ready' ? 'none' : '1px dashed var(--dsw-alias-border-l2, rgba(128,128,128,.35))',
            },
          }))),

          h('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' } },
            h('span', { style: S.hint }, `当前工作区：${data.workspace || '(未选择)'}`),
            h('span', { className: 'scifig-tabular', style: S.hint }, `就绪 ${ready} · 缺失 ${Math.max(0, total - ready)} · 探测结果跨页签缓存，复制命令可直接执行`),
          ),
        ),

        h('div', { className: 'scifig-env-grid' },
          ...rows.map((row) => {
            const isReady = row.state === 'ready'
            const cmd = executableCommandOf(row)
            return h('div', {
              key: row.id,
              style: {
                ...S.card,
                marginBottom: 0,
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                borderLeft: `3px solid ${isReady ? 'var(--dsw-alias-state-success-primary, #10b981)' : 'var(--dsw-alias-state-warn-primary, #d97706)'}`,
              },
            },
              h('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                h('span', { style: { fontWeight: 650, fontSize: 13 } }, row.label),
                row.detail ? h('span', { style: S.code }, row.detail) : null,
                h('span', { style: { ...S.pill(isReady ? 'pass' : 'warn'), marginLeft: 'auto' } }, isReady ? '可用' : '缺失'),
              ),
              h('div', { style: S.hint }, row.enables),
              !isReady && cmd
                ? h('div', {
                    style: {
                      marginTop: 'auto', padding: '6px 8px', borderRadius: 7,
                      background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08))',
                      border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.16))',
                      display: 'flex', gap: 8, alignItems: 'center',
                    },
                  },
                    h('code', { style: { ...S.code, color: 'var(--dsw-alias-state-warn-primary, #d97706)', flex: 1, wordBreak: 'break-all' } }, cmd),
                    h('button', {
                      className: 'scifig-btn',
                      onClick: async () => { await copyText(cmd); flash(row.id) },
                      style: { ...S.btn, padding: '2px 8px', fontSize: 11, flexShrink: 0 },
                    }, copied === row.id ? '已复制' : '复制'),
                  )
                : null,
            )
          }),
        ),
      )
    }

    // ------------------------------------------------------------ Tab 2: 数据 + Full-Dataset Group Means + CVD Simulation

    function PaletteCvdLab(props) {
      const profile = props.profile
      const [cvdMode, setCvdMode] = useState('normal')
      const [selectedPaletteId, setSelectedPaletteId] = useState('okabe-ito')
      const [copiedHex, flashHex] = useFlashState(1200)

      const activePalette = BUILTIN_PALETTE_STRIPS.find((p) => p.id === selectedPaletteId) || BUILTIN_PALETTE_STRIPS[0]

      // Strictly use backend exact full-dataset `profile.groupSummary` when available; never fall back to `lv.count` on truncated previewRows!
      const previewSeries = useMemo(() => {
        const gs = profile && profile.groupSummary
        if (gs && Array.isArray(gs.entries) && gs.entries.length >= 2) {
          const entries = gs.entries.slice(0, 8)
          const maxVal = Math.max(0.0001, ...entries.map((e) => Math.abs(Number(e.mean)) || 0))
          return {
            caption: `全量数据分组均值（${gs.groupColumn} × ${gs.valueColumn}，n=${profile.rowCount}）`,
            bars: entries.map((e, idx) => ({
              label: String(e.group).slice(0, 12),
              meanText: `${fmtNum(e.mean, 2)}${Number.isFinite(e.sd) && e.sd > 0 ? ` ± ${fmtNum(e.sd, 2)}` : ''}`,
              ratio: Math.max(0.14, Math.min(1, Math.abs(Number(e.mean)) / maxVal)),
              hex: activePalette.colors[idx % activePalette.colors.length].hex,
            })),
          }
        }
        const defaults = [
          { label: 'Control', meanText: '1.04 ± 0.05', ratio: 0.28 },
          { label: 'Low Dose', meanText: '2.38 ± 0.14', ratio: 0.54 },
          { label: 'Mid Dose', meanText: '3.84 ± 0.21', ratio: 0.78 },
          { label: 'High Dose', meanText: '4.92 ± 0.26', ratio: 0.96 },
          { label: 'Recovery', meanText: '2.95 ± 0.19', ratio: 0.64 },
        ]
        return {
          caption: '实验分组均值条形图实时色觉模拟示例',
          bars: defaults.map((d, idx) => ({
            ...d,
            hex: activePalette.colors[idx % activePalette.colors.length].hex,
          })),
        }
      }, [profile, activePalette])

      const currentModeMeta = CVD_MODES.find((m) => m.id === cvdMode) || CVD_MODES[0]
      const isSimulated = cvdMode !== 'normal'

      return h('div', {
        'data-testid': 'scifig-cvd-lab',
        style: { ...S.card, marginTop: 14, padding: '14px 16px' },
      },
        h('div', { style: { ...S.toolbar, marginBottom: 10 } },
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h('span', { style: { fontWeight: 650, fontSize: 13.5 } }, '期刊色盲友好色带与色觉模拟'),
            h('span', { style: S.badgeMuted }, currentModeMeta.short),
          ),
          h('div', {
            role: 'group',
            'aria-label': '色盲模拟模式',
            style: { ...S.segTrack, marginLeft: 'auto', flexWrap: 'wrap' },
          }, ...CVD_MODES.map((m) => h('button', {
            key: m.id,
            type: 'button',
            'aria-pressed': cvdMode === m.id,
            onClick: () => setCvdMode(m.id),
            style: S.segBtn(cvdMode === m.id),
          }, m.label))),
        ),

        // 4 journal palette swatch strips showing ALL 6 hex codes (+ orig -> sim when simulating)
        h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(245px, 1fr))', gap: 10, marginBottom: 14 } },
          ...BUILTIN_PALETTE_STRIPS.map((pal) => {
            const isSel = pal.id === selectedPaletteId
            return h('div', {
              key: pal.id,
              role: 'button',
              tabIndex: 0,
              className: 'scifig-card-interactive',
              onClick: () => setSelectedPaletteId(pal.id),
              onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedPaletteId(pal.id) } },
              style: {
                padding: '10px 11px', borderRadius: 9, cursor: 'pointer',
                border: isSel ? `1.5px solid ${GHOST_ACTIVE_BORDER}` : '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))',
                background: isSel ? GHOST_ACTIVE_BG : 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.05))',
              },
            },
              h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 7 } },
                h('span', { style: { fontWeight: 600, fontSize: 12.5 } }, pal.name),
                h('span', { style: { ...S.hint, fontSize: 11 } }, pal.tag),
              ),
              h('div', {
                style: {
                  display: 'flex', height: 22, borderRadius: 6, overflow: 'hidden',
                  border: '1px solid var(--dsw-alias-border-l1, rgba(0,0,0,.12))', marginBottom: 7,
                },
              }, ...pal.colors.map((c) => {
                const sim = simulateHexColor(c.hex, cvdMode)
                return h('div', {
                  key: c.name,
                  title: `${c.name}: 原色 ${c.hex}${isSimulated ? ` → 模拟 ${sim}` : ''}（点击复制原色）`,
                  'data-sim-color': sim,
                  onClick: async (e) => {
                    e.stopPropagation()
                    setSelectedPaletteId(pal.id)
                    await copyText(c.hex)
                    flashHex(`${pal.id}:${c.hex}`)
                  },
                  style: {
                    flex: 1, background: sim, position: 'relative',
                    transition: 'background-color 180ms ease',
                  },
                }, isSimulated
                  ? h('span', {
                      'aria-hidden': 'true',
                      style: {
                        position: 'absolute', bottom: 2, left: 2, width: 6, height: 6, borderRadius: 99,
                        background: c.hex, border: '1px solid rgba(255,255,255,.75)',
                      },
                    })
                  : null)
              })),
              h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '3px 6px' } },
                ...pal.colors.map((c) => {
                  const sim = simulateHexColor(c.hex, cvdMode)
                  const isCopied = copiedHex === `${pal.id}:${c.hex}`
                  return h('code', {
                    key: c.name,
                    title: `${c.hex}${isSimulated ? ` → ${sim}` : ''}`,
                    style: { ...S.code, fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
                  }, isCopied ? '已复制' : c.hex)
                })),
            )
          }),
        ),

        // Live preview mini-bars with exact numeric means and `orig -> sim` hex comparison
        h('div', { style: { ...S.well, marginBottom: 0, padding: '11px 13px' } },
          h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 9, flexWrap: 'wrap' } },
            h('span', { style: { fontWeight: 600, fontSize: 12 } }, `${activePalette.name} · ${previewSeries.caption}`),
            h('span', { style: S.hint }, isSimulated ? `模拟视角：${currentModeMeta.label}（原色 → 模拟色）` : '当前：正常三色视觉'),
          ),
          h('div', { style: { display: 'flex', flexDirection: 'column', gap: 7 } },
            ...previewSeries.bars.map((bar, idx) => {
              const simHex = simulateHexColor(bar.hex, cvdMode)
              return h('div', {
                key: `${bar.label}-${idx}`,
                style: {
                  display: 'grid',
                  gridTemplateColumns: isSimulated ? '84px 1fr 84px 146px' : '84px 1fr 84px 66px',
                  alignItems: 'center',
                  gap: 10,
                },
              },
                h('span', { style: { fontSize: 11.5, color: 'var(--dsw-alias-label-secondary, inherit)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, bar.label),
                h('div', { style: { height: 15, borderRadius: 5, background: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.12))', overflow: 'hidden', border: '1px solid var(--dsw-alias-border-l1, transparent)' } },
                  h('div', {
                    'data-testid': 'scifig-cvd-bar',
                    'data-sim-hex': simHex,
                    style: {
                      width: `${Math.round(bar.ratio * 100)}%`,
                      height: '100%',
                      background: simHex,
                      borderRadius: 4,
                      transition: 'background-color 180ms ease, width 200ms ease',
                    },
                  })),
                h('span', { className: 'scifig-tabular', style: { ...S.code, fontSize: 11, textAlign: 'right', color: 'var(--dsw-alias-label-primary, inherit)', fontWeight: 600 } }, bar.meanText),
                h('span', { className: 'scifig-tabular', style: { ...S.code, fontSize: 10.5, display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 4, whiteSpace: 'nowrap' } },
                  isSimulated
                    ? h('span', { style: { width: 8, height: 8, borderRadius: 2, background: bar.hex, border: '1px solid rgba(128,128,128,.4)', display: 'inline-block', flexShrink: 0 } })
                    : null,
                  isSimulated ? `${bar.hex} → ${simHex}` : bar.hex,
                ),
              )
            }),
          ),
        ),
      )
    }

    function DataTab(props) {
      const workspaceId = props.workspaceId
      const list = useEndpoint(withWorkspace('/api/scifig/datasets', workspaceId))
      const [selectedPath, setSelectedPath] = useState('')
      const datasets = (list.data && list.data.datasets) || []

      useEffect(() => {
        if (datasets.length > 0 && !datasets.some((d) => d.path === selectedPath)) {
          setSelectedPath(datasets[0].path)
        }
      }, [datasets, selectedPath])

      const detailUrl = selectedPath
        ? withWorkspace(`/api/scifig/dataset?path=${encodeURIComponent(selectedPath)}`, workspaceId)
        : null
      const detail = useEndpoint(detailUrl)

      if (list.status === 'loading' && list.data === undefined) return h(Loading, { label: '扫描工作区数据表…' })
      if (list.status === 'failed') return h(Failure, { message: list.error, onRetry: list.reload })
      if (datasets.length === 0) {
        return h('div', null,
          h('div', { style: S.toolbar },
            h('span', { style: { fontWeight: 600 } }, '工作区数据集'),
            h('button', { className: 'scifig-btn', onClick: list.reload, style: { ...S.btn, marginLeft: 'auto' } }, '刷新'),
          ),
          h(Empty, null, '当前工作区未发现 CSV / TSV / 表格型 JSON 文件。放入数据文件后点击刷新，或在对话中调用 scifig_dataset_profile。'),
          h(PaletteCvdLab, { profile: null }),
        )
      }

      const profile = detail.data
      const colTypes = new Map(((profile && profile.columns) || []).map((c) => [c.name, c.type]))
      const headers = profile ? (profile.columns || []).map((c) => c.name) : []

      return h('div', null,
        h('div', { style: S.toolbar },
          h('select', {
            className: 'scifig-select',
            'aria-label': '选择数据集',
            value: selectedPath,
            onChange: (e) => setSelectedPath(e.target.value),
            style: S.select,
          }, ...datasets.map((d) => h('option', { key: d.path, value: d.path }, `${d.path} (${d.format.toUpperCase()})`))),
          h('button', { className: 'scifig-btn', onClick: () => { list.reload(); detail.reload() }, style: S.btn }, '刷新'),
        ),
        detail.status === 'loading' && profile === undefined ? h(Loading, { label: '分析数据列与统计量…' }) : null,
        detail.status === 'failed' ? h(Failure, { message: detail.error, onRetry: detail.reload }) : null,
        profile
          ? h('div', null,
              h('div', { style: S.stat },
                h(Stat, { value: profile.rowCount, label: '行数' }),
                h(Stat, { value: profile.columnCount, label: '列数' }),
                h(Stat, { value: profile.totalMissingCells, label: '缺失单元格' }),
                h(Stat, { value: String(profile.format || '').toUpperCase(), label: '格式' }),
              ),
              h('div', { style: S.card },
                h('div', { style: { fontWeight: 600, marginBottom: 6 } }, '候选绘图角色与建议图型'),
                h('div', { style: { display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12 } },
                  h('span', null, '分组列：', h('code', { style: S.code }, (profile.candidateGroups || []).join(', ') || '(无)')),
                  h('span', null, 'X 轴候选：', h('code', { style: S.code }, (profile.candidateX || []).join(', ') || '(无)')),
                  h('span', null, 'Y 轴候选：', h('code', { style: S.code }, (profile.candidateY || []).join(', ') || '(无)')),
                ),
                (profile.recommendedCharts || []).length > 0
                  ? h('div', { style: { ...S.hint, marginTop: 6 } }, '推荐图型：' + profile.recommendedCharts.join('；'))
                  : null,
              ),
              h('div', { style: { fontWeight: 600, marginBottom: 6 } }, '字段统计摘要'),
              h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8, marginBottom: 14 } },
                ...(profile.columns || []).map((col) => h('div', { key: col.name, style: { ...S.card, marginBottom: 0 } },
                  h('div', { style: { display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 } },
                    h('span', { style: { fontWeight: 600 } }, col.name),
                    h('span', { style: S.pill('info') }, col.type),
                    col.missingCount > 0 ? h('span', { style: { ...S.pill('warn'), marginLeft: 'auto' } }, `缺 ${col.missingCount}`) : null,
                  ),
                  col.numeric
                    ? h('div', { className: 'scifig-tabular', style: S.code },
                        `min ${fmtNum(col.numeric.min)} | med ${fmtNum(col.numeric.median)} | mean ${fmtNum(col.numeric.mean)} (±${fmtNum(col.numeric.sd)}) | max ${fmtNum(col.numeric.max)}`)
                    : col.levels && col.levels.length > 0
                      ? h('div', { style: S.hint },
                          col.levels.slice(0, 6).map((lv) => `${lv.value} (${lv.count})`).join(' · '))
                      : h('div', { style: S.hint }, `唯一值 ${col.uniqueCount}`),
                )),
              ),
              (profile.previewRows || []).length > 0
                ? h('div', { style: S.card },
                    h('div', { style: { fontWeight: 600, marginBottom: 6 } }, `前 ${profile.previewRows.length} 行预览`),
                    h('div', { style: { overflowX: 'auto' } },
                      h('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12 } },
                        h('thead', null,
                          h('tr', null, ...headers.map((colName) => {
                            const t = colTypes.get(colName)
                            const isNum = t === 'numeric' || t === 'integer'
                            return h('th', {
                              key: colName,
                              style: {
                                textAlign: isNum ? 'right' : 'left', padding: '5px 8px', fontWeight: 600,
                                borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.25))',
                                whiteSpace: 'nowrap',
                              },
                            }, colName)
                          }))),
                        h('tbody', null,
                          ...profile.previewRows.map((row, rIdx) => h('tr', { key: rIdx },
                            ...headers.map((colName) => {
                              const t = colTypes.get(colName)
                              const isNum = t === 'numeric' || t === 'integer'
                              return h('td', {
                                key: colName,
                                className: 'scifig-tabular',
                                style: {
                                  padding: '4px 8px',
                                  textAlign: isNum ? 'right' : 'left',
                                  borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.12))',
                                  whiteSpace: 'nowrap',
                                  fontFamily: FONT_MONO,
                                  fontSize: 11.5,
                                },
                              }, row[colName] || '—')
                            })))),
                      ),
                    ),
                  )
                : null,
            )
          : null,
        h(PaletteCvdLab, { profile }),
      )
    }

    // ------------------------------------------------------------ Tab 3: 图件质检

    function overlayStrokeColor(rule) {
      if (rule === 'text-overlap') return '#dc2626'
      if (rule === 'text-overflow') return '#9333ea'
      if (rule === 'font-size-too-small') return '#d97706'
      return '#2563eb'
    }

    function computeCalloutPins(findings, vb, padX, padY) {
      const r = Math.max(5.5, Math.min(8.2, vb.width * 0.023))
      const minX = vb.x - padX + r + 2
      const maxX = vb.x + vb.width + padX - r - 2
      const minY = vb.y - padY + r + 2
      const maxY = vb.y + vb.height + padY - r - 2
      const placed = []

      return findings.map((f, index) => {
        const box = f.bbox
        if (!box) return { finding: f, index: index + 1, pin: null, anchor: null, radius: r }
        const gap = r * 1.45
        // Offset strictly outside text BBox: pick open direction away from axes/edges
        let rawX
        let rawY
        let anchorX
        let anchorY
        if (f.rule === 'text-overflow' || box.x + box.width > vb.x + vb.width * 0.85) {
          rawX = box.x - gap
          rawY = box.y - gap * 0.9
          anchorX = box.x
          anchorY = box.y + box.height * 0.25
        } else if (box.x < vb.x + vb.width * 0.28) {
          rawX = box.x + box.width + gap
          rawY = box.y + box.height * 0.5
          anchorX = box.x + box.width
          anchorY = box.y + box.height * 0.5
        } else {
          rawX = box.x - gap
          rawY = box.y - gap
          anchorX = box.x + Math.min(8, box.width * 0.2)
          anchorY = box.y
        }
        let cx = Math.max(minX, Math.min(maxX, rawX))
        let cy = Math.max(minY, Math.min(maxY, rawY))
        for (let attempt = 0; attempt < 6; attempt += 1) {
          const hit = placed.some((p) => Math.hypot(p.cx - cx, p.cy - cy) < r * 2.4)
          if (!hit) break
          cx = Math.max(minX, Math.min(maxX, cx + (attempt % 2 === 0 ? r * 2.6 : -r * 2.6)))
          cy = Math.max(minY, Math.min(maxY, cy + (attempt >= 2 ? r * 2.4 : -r * 1.6)))
        }
        placed.push({ cx, cy })
        return { finding: f, index: index + 1, pin: { cx, cy }, anchor: { x: anchorX, y: anchorY }, radius: r }
      })
    }

    function FigureAuditPreview(props) {
      const { audit, path, workspaceId, version, showOverlays, spotlightId, onHoverFinding, onToggleFinding, zoomMode, backdropMode } = props
      const vb = audit.viewBox || { x: 0, y: 0, width: 300, height: 200 }
      const padX = Math.max(16, Math.round(vb.width * 0.06))
      const padY = Math.max(12, Math.round(vb.height * 0.06))
      const totalW = vb.width + padX * 2
      const totalH = vb.height + padY * 2
      const aspect = totalW > 0 ? (totalH / totalW) * 100 : 66
      const findings = audit.findings || []
      const src = withWorkspace(`/api/scifig/figure-raw?path=${encodeURIComponent(path)}&v=${version}`, workspaceId)
      const pins = useMemo(() => computeCalloutPins(findings, vb, padX, padY), [findings, vb, padX, padY])

      const widthCss = zoomMode === '150%' ? '150%' : zoomMode === '100%' ? `${Math.max(340, Math.round(totalW * 1.333))}px` : '100%'

      const overlayShapes = []
      if (showOverlays) {
        pins.forEach(({ finding: f, index: num, pin, anchor, radius: r }) => {
          const isTarget = spotlightId === f.id
          const dimmed = Boolean(spotlightId) && !isTarget
          const color = overlayStrokeColor(f.rule)
          const strokeWidth = Math.max(0.65, vb.width * (isTarget ? 0.0044 : 0.0024))
          const boxes = []
          if (f.bbox) boxes.push(f.bbox)
          if (f.relatedBbox) boxes.push(f.relatedBbox)

          const groupChildren = []
          boxes.forEach((box, idx) => {
            groupChildren.push(h('rect', {
              key: `${f.id}-box-${idx}`,
              x: box.x,
              y: box.y,
              width: Math.max(box.width, 4),
              height: Math.max(box.height, 4),
              rx: 1.5,
              fill: isTarget ? `${color}22` : `${color}0b`,
              stroke: color,
              strokeOpacity: isTarget ? 0.92 : 0.58,
              strokeWidth,
              strokeDasharray: isTarget ? undefined : `${strokeWidth * 2.8} ${strokeWidth * 2.0}`,
              style: { pointerEvents: 'none' },
            }))
          })

          if (pin && anchor) {
            groupChildren.push(h('line', {
              key: `${f.id}-leader`,
              x1: pin.cx,
              y1: pin.cy,
              x2: anchor.x,
              y2: anchor.y,
              stroke: color,
              strokeWidth: Math.max(0.6, strokeWidth * 0.8),
              strokeOpacity: isTarget ? 0.9 : 0.65,
              strokeDasharray: isTarget ? undefined : '2 1.5',
              style: { pointerEvents: 'none' },
            }))
            if (isTarget) {
              groupChildren.push(h('circle', {
                key: `${f.id}-halo`,
                cx: pin.cx,
                cy: pin.cy,
                r: r * 1.48,
                fill: `${color}2a`,
                stroke: color,
                strokeWidth: Math.max(0.6, strokeWidth * 0.7),
                style: { pointerEvents: 'none' },
              }))
            }
            groupChildren.push(h('circle', {
              key: `${f.id}-dot`,
              cx: pin.cx,
              cy: pin.cy,
              r: isTarget ? r * 1.1 : r,
              fill: color,
              stroke: '#ffffff',
              strokeWidth: Math.max(1.1, r * 0.24),
            }))
            groupChildren.push(h('text', {
              key: `${f.id}-num`,
              x: pin.cx,
              y: pin.cy + 0.3,
              textAnchor: 'middle',
              dominantBaseline: 'central',
              fontSize: Math.max(6, r * 1.15),
              fontWeight: 700,
              fill: '#ffffff',
              fontFamily: FONT_MONO,
              style: { pointerEvents: 'none', userSelect: 'none' },
            }, String(num)))
          }

          overlayShapes.push(h('g', {
            key: f.id,
            className: 'scifig-pin',
            'data-finding-pin': String(num),
            'data-finding-id': f.id,
            opacity: dimmed ? 0.75 : 1,
            onMouseEnter: () => onHoverFinding(f.id),
            onMouseLeave: () => onHoverFinding(''),
            onClick: () => onToggleFinding(f.id),
          }, ...groupChildren))
        })
      }

      return h('div', {
        style: {
          background: 'var(--dsw-alias-card-fill, var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08)))',
          border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.22))',
          borderRadius: 'var(--dsw-radius-lg, 12px)',
          padding: 14,
          overflow: 'auto',
          maxHeight: 540,
        },
      },
        h('div', {
          className: backdropMode === 'grid' ? 'scifig-paper-grid' : undefined,
          style: {
            position: 'relative',
            width: widthCss,
            minWidth: zoomMode === 'fit' ? '100%' : undefined,
            margin: '0 auto',
            backgroundColor: '#ffffff',
            border: '1px solid rgba(15, 23, 42, 0.14)',
            borderRadius: 8,
            boxShadow: '0 4px 18px rgba(0,0,0,.09)',
            overflow: 'hidden',
          },
        },
          h('div', { style: { position: 'relative', width: '100%', paddingTop: `${Math.min(130, Math.max(35, aspect))}%` } },
            h('img', {
              src,
              alt: path,
              style: {
                position: 'absolute',
                left: `${(padX / totalW) * 100}%`,
                top: `${(padY / totalH) * 100}%`,
                width: `${(vb.width / totalW) * 100}%`,
                height: `${(vb.height / totalH) * 100}%`,
                objectFit: 'contain',
                display: 'block',
              },
            }),
            showOverlays
              ? h('svg', {
                  viewBox: `${vb.x - padX} ${vb.y - padY} ${totalW} ${totalH}`,
                  preserveAspectRatio: 'xMidYMid meet',
                  'data-testid': 'scifig-audit-overlay',
                  style: {
                    position: 'absolute', inset: 0, width: '100%', height: '100%',
                    pointerEvents: 'auto',
                  },
                }, ...overlayShapes)
              : null,
          ),
        ),
      )
    }

    function FiguresTab(props) {
      const workspaceId = props.workspaceId
      const [presetId, setPresetId] = useState('nature')
      const preset = JOURNAL_PRESETS.find((p) => p.id === presetId) || JOURNAL_PRESETS[0]

      const presetQuery = `minFontPt=${encodeURIComponent(preset.minFontPt)}&minStrokePt=${encodeURIComponent(preset.minStrokePt)}&targetWidthMm=${encodeURIComponent(preset.singleMm)}`
      const list = useEndpoint(withWorkspace(`/api/scifig/figures?${presetQuery}`, workspaceId))
      const [selectedPath, setSelectedPath] = useState('')
      const [showOverlays, setShowOverlays] = useState(true)
      const [activeFindingId, setActiveFindingId] = useState('')
      const [hoveredFindingId, setHoveredFindingId] = useState('')
      const [zoomMode, setZoomMode] = useState('fit')
      const [backdropMode, setBackdropMode] = useState('paper')
      const [previewVersion, setPreviewVersion] = useState(1)
      const [showCompose, setShowCompose] = useState(false)
      const [composeSelection, setComposeSelection] = useState([])
      const [composeLayout, setComposeLayout] = useState('1x2')
      const [composeLabelStyle, setComposeLabelStyle] = useState('lowercase-bold')
      const [composeWidthMm, setComposeWidthMm] = useState('183')
      const [composeOutput, setComposeOutput] = useState('composed_figure.svg')
      const [composeBusy, setComposeBusy] = useState(false)
      const [composeMsg, setComposeMsg] = useState('')
      const [composeErr, setComposeErr] = useState('')

      const figures = (list.data && list.data.figures) || []
      const spotlightId = hoveredFindingId || activeFindingId

      useEffect(() => {
        if (figures.length > 0 && !figures.some((f) => f.path === selectedPath)) {
          setSelectedPath(figures[0].path)
        }
      }, [figures, selectedPath])

      useEffect(() => {
        if (figures.length >= 2 && composeSelection.length === 0) {
          setComposeSelection(figures.slice(0, Math.min(2, figures.length)).map((f) => f.path))
        }
      }, [figures, composeSelection.length])

      const applyPreset = (p) => {
        setPresetId(p.id)
        setComposeLabelStyle(p.labelStyle)
        setComposeWidthMm(String(p.doubleMm))
        setActiveFindingId('')
        setHoveredFindingId('')
      }

      const auditUrl = selectedPath
        ? withWorkspace(`/api/scifig/audit?path=${encodeURIComponent(selectedPath)}&${presetQuery}`, workspaceId)
        : null
      const auditRes = useEndpoint(auditUrl)

      const toggleComposeItem = (path) => {
        setComposeSelection((prev) => {
          if (prev.includes(path)) return prev.filter((p) => p !== path)
          if (prev.length >= 6) return prev
          return [...prev, path]
        })
      }

      const runCompose = async () => {
        setComposeBusy(true)
        setComposeErr('')
        setComposeMsg('')
        try {
          const widthNum = Number(composeWidthMm)
          const res = await postJson(withWorkspace('/api/scifig/compose', workspaceId), {
            panels: composeSelection,
            output: composeOutput.trim(),
            layout: composeLayout,
            labelStyle: composeLabelStyle,
            ...(Number.isFinite(widthNum) && widthNum >= 40 ? { targetWidthMm: widthNum } : {}),
          })
          setComposeMsg(`已生成 ${res.output}（${res.layout.rows}x${res.layout.cols}，${res.widthMm}x${res.heightMm} mm，质检 ${res.audit.status.toUpperCase()} ${res.audit.score}/100）`)
          setPreviewVersion((v) => v + 1)
          list.reload()
          setSelectedPath(res.output)
          auditRes.reload()
        } catch (err) {
          setComposeErr(String(err && err.message ? err.message : err))
        } finally {
          setComposeBusy(false)
        }
      }

      if (list.status === 'loading' && list.data === undefined) return h(Loading, { label: '扫描工作区 SVG 图件并计算质检分数…' })
      if (list.status === 'failed') return h(Failure, { message: list.error, onRetry: list.reload })

      const audit = auditRes.data
      const widthMmObserved = audit ? Number((audit.widthPt * 25.4 / 72).toFixed(1)) : undefined
      const fontMeetsPreset = audit && audit.minFontPtObserved !== undefined ? audit.minFontPtObserved >= preset.minFontPt : true
      const strokeMeetsPreset = audit && audit.minStrokePtObserved !== undefined ? audit.minStrokePtObserved >= preset.minStrokePt : true
      const presetCompliant = fontMeetsPreset && strokeMeetsPreset

      return h('div', null,
        h('div', { style: S.toolbar },
          h('span', { style: { fontWeight: 650 } }, `工作区 SVG 图件（${figures.length}）`),
          h('div', {
            role: 'group',
            'aria-label': '期刊预设规范',
            style: { display: 'inline-flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' },
          }, ...JOURNAL_PRESETS.map((p) => {
            const active = p.id === presetId
            return h('button', {
              key: p.id,
              type: 'button',
              className: 'scifig-btn',
              'aria-pressed': active,
              onClick: () => applyPreset(p),
              style: {
                ...(active ? S.btnGhostActive : S.btn),
                padding: '3px 9px', fontSize: 11.5, borderRadius: 99,
              },
            }, p.label)
          })),
          h('div', { style: { marginLeft: 'auto', display: 'flex', gap: 6 } },
            h('button', {
              className: showCompose ? 'scifig-btn-primary' : 'scifig-btn',
              onClick: () => setShowCompose((v) => !v),
              style: showCompose ? S.btnPrimary : S.btn,
            }, showCompose ? '收起多面板拼图' : '多面板拼图'),
            h('button', {
              className: 'scifig-btn',
              onClick: () => { setPreviewVersion((v) => v + 1); list.reload(); auditRes.reload() },
              style: S.btn,
            }, '刷新'),
          ),
        ),

        h('div', {
          style: {
            display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
            padding: '7px 12px', marginBottom: 12, borderRadius: 8,
            background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.06))',
            border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.16))',
            fontSize: 11.5,
          },
        },
          h('span', { style: { fontWeight: 600 } }, `当前对标：${preset.label}`),
          h('span', { className: 'scifig-tabular', style: S.code }, `单栏 ${preset.singleMm}mm · 双栏 ${preset.doubleMm}mm`),
          h('span', { className: 'scifig-tabular', style: S.code }, `最小字号 ≥${preset.minFontPt}pt · 线宽 ≥${preset.minStrokePt}pt · 角标 ${preset.panelTag}`),
          audit
            ? h('span', { style: { ...S.pill(presetCompliant ? 'pass' : 'warn'), marginLeft: 'auto' } },
                !fontMeetsPreset
                  ? `当前图宽 ${widthMmObserved}mm · 最小字号 ${audit.minFontPtObserved}pt < ${preset.minFontPt}pt`
                  : !strokeMeetsPreset
                    ? `当前图宽 ${widthMmObserved}mm · 最细线宽 ${audit.minStrokePtObserved}pt < ${preset.minStrokePt}pt`
                    : `当前图宽 ${widthMmObserved}mm · 字号与线宽达标`)
            : null,
        ),

        showCompose
          ? h('div', { style: S.well },
              h('div', { style: { fontWeight: 600, marginBottom: 8 } }, '一键多面板拼图（2–6 张 SVG）'),
              h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 } },
                ...figures.map((fig) => {
                  const idx = composeSelection.indexOf(fig.path)
                  const checked = idx >= 0
                  return h('label', {
                    key: fig.path,
                    style: {
                      display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12,
                      padding: '3px 9px', borderRadius: 7, cursor: 'pointer',
                      border: `1px solid ${checked ? GHOST_ACTIVE_BORDER : 'var(--dsw-alias-border-l2, rgba(128,128,128,.28))'}`,
                      background: checked ? GHOST_ACTIVE_BG : 'var(--dsw-alias-bg-layer-1, transparent)',
                    },
                  },
                    h('input', {
                      type: 'checkbox',
                      checked,
                      onChange: () => toggleComposeItem(fig.path),
                      style: { accentColor: BRAND },
                    }),
                    checked ? h('strong', null, `[${String.fromCharCode(97 + idx)}]`) : null,
                    fig.path,
                  )
                }),
              ),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                h('select', { className: 'scifig-select', 'aria-label': '拼图网格', value: composeLayout, onChange: (e) => setComposeLayout(e.target.value), style: S.select },
                  h('option', { value: '1x2' }, '1×2 横排双图'),
                  h('option', { value: '2x1' }, '2×1 竖排双图'),
                  h('option', { value: '1x3' }, '1×3 三联图'),
                  h('option', { value: '2x2' }, '2×2 四宫格'),
                  h('option', { value: '2x3' }, '2×3 六联图'),
                ),
                h('select', { className: 'scifig-select', 'aria-label': '角标样式', value: composeLabelStyle, onChange: (e) => setComposeLabelStyle(e.target.value), style: S.select },
                  h('option', { value: 'lowercase-bold' }, 'Nature 小写加粗 (a, b, c)'),
                  h('option', { value: 'uppercase-bold' }, 'Science/Cell 大写加粗 (A, B, C)'),
                  h('option', { value: 'paren-lower' }, 'IEEE 括号小写 ((a), (b))'),
                ),
                h('input', {
                  className: 'scifig-input scifig-tabular',
                  'aria-label': '目标宽度(mm)',
                  value: composeWidthMm,
                  onChange: (e) => setComposeWidthMm(e.target.value),
                  style: { ...S.input, width: 72 },
                  placeholder: '183',
                }),
                h('span', { style: S.hint }, 'mm'),
                h('input', {
                  className: 'scifig-input',
                  'aria-label': '输出路径',
                  value: composeOutput,
                  onChange: (e) => setComposeOutput(e.target.value),
                  style: { ...S.input, width: 185 },
                  placeholder: 'composed_figure.svg',
                }),
                h('button', {
                  className: 'scifig-btn-primary',
                  onClick: runCompose,
                  disabled: composeBusy || composeSelection.length < 2,
                  style: { ...S.btnPrimary, opacity: composeBusy || composeSelection.length < 2 ? 0.55 : 1 },
                }, composeBusy ? '拼图中…' : '生成拼图'),
              ),
              composeMsg ? h('div', { style: { ...S.hint, color: 'var(--dsw-alias-state-success-primary, #059669)', marginTop: 6 } }, composeMsg) : null,
              composeErr ? h('div', { style: { ...S.hint, color: 'var(--dsw-alias-state-error-primary, #dc2626)', marginTop: 6 } }, composeErr) : null,
            )
          : null,

        figures.length === 0
          ? h(Empty, null, '当前工作区暂无 .svg 图件。运行绘图脚本生成 SVG 后点击刷新，即可进行重叠/越界/字号/细线质检。')
          : h('div', null,
              h('div', { style: { display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 12 } },
                ...figures.map((fig) => {
                  const selected = fig.path === selectedPath
                  return h('button', {
                    key: fig.path,
                    className: 'scifig-btn',
                    onClick: () => { setSelectedPath(fig.path); setActiveFindingId(''); setHoveredFindingId('') },
                    style: {
                      ...(selected ? S.btnGhostActive : S.btn),
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                    },
                  },
                    h('span', { style: { ...S.dot(fig.status), marginTop: 0 } }),
                    h('span', null, fig.path),
                    h('span', { className: 'scifig-tabular', style: S.code }, `${fig.score}`),
                  )
                }),
              ),

              auditRes.status === 'loading' && audit === undefined ? h(Loading, { label: '运行 SVG 排版质检…' }) : null,
              auditRes.status === 'failed' ? h(Failure, { message: auditRes.error, onRetry: auditRes.reload }) : null,

              audit
                ? h('div', { className: 'scifig-audit-layout' },
                    h('div', null,
                      h('div', { style: { ...S.toolbar, marginBottom: 8 } },
                        h('span', { style: S.pill(audit.status) }, `${String(audit.status).toUpperCase()} · ${audit.score}/100`),
                        h('span', { className: 'scifig-tabular', style: S.code }, `${audit.widthPt}×${audit.heightPt} pt`),
                        h('div', { role: 'group', 'aria-label': '画布缩放', style: { ...S.segTrack, marginLeft: 'auto' } },
                          ...['fit', '100%', '150%'].map((z) => h('button', {
                            key: z,
                            type: 'button',
                            'aria-pressed': zoomMode === z,
                            onClick: () => setZoomMode(z),
                            style: S.segBtn(zoomMode === z),
                          }, z === 'fit' ? '适应' : z))),
                        h('div', { role: 'group', 'aria-label': '画布底衬', style: S.segTrack },
                          h('button', { type: 'button', 'aria-pressed': backdropMode === 'paper', onClick: () => setBackdropMode('paper'), style: S.segBtn(backdropMode === 'paper') }, '白纸'),
                          h('button', { type: 'button', 'aria-pressed': backdropMode === 'grid', onClick: () => setBackdropMode('grid'), style: S.segBtn(backdropMode === 'grid') }, '网格'),
                        ),
                        h('label', { style: { ...S.hint, display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' } },
                          h('input', {
                            type: 'checkbox',
                            checked: showOverlays,
                            onChange: (e) => setShowOverlays(e.target.checked),
                            style: { accentColor: BRAND },
                          }),
                          '编号标注',
                        ),
                      ),
                      h(FigureAuditPreview, {
                        path: selectedPath,
                        workspaceId,
                        audit,
                        showOverlays,
                        spotlightId,
                        onHoverFinding: setHoveredFindingId,
                        onToggleFinding: (id) => setActiveFindingId((cur) => (cur === id ? '' : id)),
                        zoomMode,
                        backdropMode,
                        version: previewVersion,
                      }),
                    ),

                    h('div', null,
                      h('div', { style: { ...S.card, display: 'flex', gap: 14, flexWrap: 'wrap', padding: '10px 13px', marginBottom: 10 } },
                        h(Stat, { value: audit.errorCount, label: '错误', color: audit.errorCount > 0 ? 'var(--dsw-alias-state-error-primary, #dc2626)' : undefined }),
                        h(Stat, { value: audit.warnCount, label: '警告', color: audit.warnCount > 0 ? 'var(--dsw-alias-state-warn-primary, #d97706)' : undefined }),
                        h(Stat, { value: audit.textCount, label: '文本标签' }),
                        h(Stat, { value: audit.minFontPtObserved !== undefined ? `${audit.minFontPtObserved}pt` : '—', label: '最小字号' }),
                        h(Stat, { value: audit.minStrokePtObserved !== undefined ? `${audit.minStrokePtObserved}pt` : '—', label: '最细线宽' }),
                      ),
                      (audit.findings || []).length === 0
                        ? h('div', {
                            style: {
                              ...S.card,
                              borderLeft: '3.5px solid var(--dsw-alias-state-success-primary, #10b981)',
                            },
                          },
                            h('div', { style: { fontWeight: 650, color: 'var(--dsw-alias-state-success-primary, #059669)', marginBottom: 3 } }, '质检通过'),
                            h('div', { style: S.hint }, `已按 ${preset.label} 阈值（字号 ≥${preset.minFontPt}pt、线宽 ≥${preset.minStrokePt}pt）完成检验，未发现排版缺陷。`),
                          )
                        : h('div', null,
                            h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 } },
                              h('span', { style: S.hint }, '悬停或点击编号卡片与画布图钉双向聚焦：'),
                              activeFindingId
                                ? h('button', {
                                    className: 'scifig-btn',
                                    onClick: () => setActiveFindingId(''),
                                    style: { ...S.btn, padding: '2px 8px', fontSize: 11 },
                                  }, '取消聚焦')
                                : null,
                            ),
                            ...(audit.findings || []).map((f, idx) => {
                              const num = idx + 1
                              const isTarget = spotlightId === f.id
                              const isPinned = activeFindingId === f.id
                              const dimmed = Boolean(spotlightId) && !isTarget
                              const color = overlayStrokeColor(f.rule)
                              return h('div', {
                                key: f.id,
                                role: 'button',
                                tabIndex: 0,
                                className: 'scifig-card-interactive',
                                onMouseEnter: () => setHoveredFindingId(f.id),
                                onMouseLeave: () => setHoveredFindingId(''),
                                onClick: () => setActiveFindingId((cur) => (cur === f.id ? '' : f.id)),
                                onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActiveFindingId((cur) => (cur === f.id ? '' : f.id)) } },
                                style: {
                                  ...S.card,
                                  cursor: 'pointer',
                                  opacity: dimmed ? 0.75 : 1,
                                  borderTop: `1px solid ${isTarget ? color : 'var(--dsw-alias-border-l1, rgba(128,128,128,.22))'}`,
                                  borderRight: `1px solid ${isTarget ? color : 'var(--dsw-alias-border-l1, rgba(128,128,128,.22))'}`,
                                  borderBottom: `1px solid ${isTarget ? color : 'var(--dsw-alias-border-l1, rgba(128,128,128,.22))'}`,
                                  borderLeft: `3.5px solid ${color}`,
                                  background: isTarget ? GHOST_ACTIVE_BG : 'var(--dsw-alias-bg-layer-1, transparent)',
                                },
                              },
                                h('div', { style: { display: 'flex', gap: 7, alignItems: 'center', marginBottom: 5 } },
                                  h('span', {
                                    className: 'scifig-tabular',
                                    style: {
                                      width: 20, height: 20, borderRadius: 99, background: color, color: '#ffffff',
                                      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                                      fontSize: 11, fontWeight: 700, flexShrink: 0,
                                    },
                                  }, String(num)),
                                  h('span', { style: S.pill(f.severity === 'error' ? 'fail' : 'warn') }, f.severity === 'error' ? '错误' : '警告'),
                                  h('code', { style: S.code }, f.rule),
                                  isPinned ? h('span', { style: { ...S.badgeMuted, marginLeft: 'auto', fontSize: 10.5 } }, '已锁定') : null,
                                ),
                                h('div', { style: { fontSize: 12.5, lineHeight: 1.5 } }, f.message),
                                isTarget
                                  ? h('div', {
                                      style: {
                                        marginTop: 8, padding: '7px 9px', borderRadius: 7, fontSize: 11.5, lineHeight: 1.55,
                                        background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.08))',
                                        border: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.18))',
                                        color: 'var(--dsw-alias-label-secondary, inherit)',
                                      },
                                    }, h('strong', { style: { color: 'var(--dsw-alias-label-primary, inherit)' } }, '修复建议：'), fixSuggestionForRule(f.rule))
                                  : null,
                              )
                            }),
                          ),
                    ),
                  )
                : null,
            ),
      )
    }

    // ------------------------------------------------------------ Tab 4: 技能

    function SkillsTab() {
      const skillsRes = useEndpoint('/api/scifig/skills')
      const [journal, setJournal] = useState('nature')
      const [palette, setPalette] = useState('okabe-ito')
      const [columnMode, setColumnMode] = useState('single')
      const [copiedKey, flashCopied] = useFlashState(1400)

      const paletteUrl = useMemo(
        () => `/api/scifig/palettes?journal=${encodeURIComponent(journal)}&palette=${encodeURIComponent(palette)}&columnMode=${encodeURIComponent(columnMode)}`,
        [journal, palette, columnMode],
      )
      const palRes = useEndpoint(paletteUrl)

      if (skillsRes.status === 'loading' && skillsRes.data === undefined) return h(Loading, { label: '读取随包技能…' })
      if (skillsRes.status === 'failed') return h(Failure, { message: skillsRes.error, onRetry: skillsRes.reload })
      const skills = (skillsRes.data && skillsRes.data.skills) || []
      const selected = palRes.data && palRes.data.selected
      const journals = (palRes.data && palRes.data.journals) || []
      const palettes = (palRes.data && palRes.data.palettes) || []

      return h('div', null,
        h('div', { style: S.toolbar },
          h('div', { style: { fontSize: 14, fontWeight: 650 } }, `${skills.length} 个随包原创技能`),
          h('div', { style: S.hint }, '注册于 DSH 技能目录，与 6 个工具协同使用'),
          h('button', { className: 'scifig-btn', onClick: skillsRes.reload, style: { ...S.btn, marginLeft: 'auto' } }, '刷新'),
        ),
        ...skills.map((skill) => h('div', { key: skill.name, style: S.card },
          h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline' } },
            h('span', { style: { fontWeight: 650 } }, skill.name),
            h('span', { style: { ...S.code, marginLeft: 'auto' } }, `${skill.files} 个文件`),
          ),
          h('div', { style: { ...S.hint, marginTop: 3 } }, skill.description),
          skill.whenToUse ? h('div', { style: { ...S.hint, marginTop: 4, fontSize: 11.5 } }, `适用：${skill.whenToUse}`) : null,
        )),

        selected
          ? h('div', { style: { ...S.card, marginTop: 14 } },
              h('div', { style: { ...S.toolbar, marginBottom: 8 } },
                h('span', { style: { fontWeight: 650 } }, '期刊版式与色盲友好调色板速查'),
                h('select', { className: 'scifig-select', 'aria-label': '期刊', value: journal, onChange: (e) => setJournal(e.target.value), style: S.select },
                  ...journals.map((j) => h('option', { key: j.id, value: j.id }, j.name))),
                h('select', { className: 'scifig-select', 'aria-label': '栏宽', value: columnMode, onChange: (e) => setColumnMode(e.target.value), style: S.select },
                  h('option', { value: 'single' }, '单栏'),
                  h('option', { value: 'one_half' }, '1.5 栏'),
                  h('option', { value: 'double' }, '双栏'),
                ),
                h('select', { className: 'scifig-select', 'aria-label': '调色板', value: palette, onChange: (e) => setPalette(e.target.value), style: S.select },
                  ...palettes.map((p) => h('option', { key: p.id, value: p.id }, p.name))),
                h('button', {
                  className: 'scifig-btn-primary',
                  onClick: async () => {
                    const ok = await copyText(selected.matplotlibSnippet)
                    if (ok) flashCopied('rc')
                  },
                  style: { ...S.btnPrimary, marginLeft: 'auto' },
                }, copiedKey === 'rc' ? '✓ 已复制 rcParams' : '复制 rcParams'),
              ),
              h('div', { className: 'scifig-tabular', style: { ...S.hint, marginBottom: 8 } },
                `版宽：${selected.journal.selectedWidthMm} mm（${selected.journal.selectedWidthIn} in） · 最小字号 ${selected.journal.minFontPt}pt · 坐标轴 ${selected.journal.axesLineWidthPt}pt · 面板标号 ${selected.journal.panelLabelFormat}`),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 4 } },
                ...(selected.palette.colors || []).map((c) => h('div', {
                  key: c.name,
                  style: {
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.25))',
                    borderRadius: 6, padding: '2px 7px', fontSize: 11.5,
                  },
                },
                  h('span', { style: { width: 11, height: 11, borderRadius: 3, background: c.hex, display: 'inline-block', border: '1px solid rgba(0,0,0,.15)' } }),
                  h('code', { style: S.code }, c.hex),
                )),
              ),
            )
          : null,
      )
    }

    // ------------------------------------------------------------ Shell

    function SciFigIcon(props) {
      const size = (props && props.size) || 16
      return h('svg', {
        width: size, height: size, viewBox: '0 0 16 16', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
      },
        h('path', { d: 'M2.5 2.5v11h11' }),
        h('path', { d: 'M5 10.5l2.6-3.2 2.4 1.8 3.2-4.6' }),
        h('circle', { cx: 13.2, cy: 4.5, r: 1, fill: 'currentColor', stroke: 'none' }),
      )
    }

    const TABS = [
      { id: 'env', label: '环境' },
      { id: 'data', label: '数据' },
      { id: 'figures', label: '图件质检' },
      { id: 'skills', label: '技能' },
    ]

    function initialTab() {
      try {
        const hash = typeof window !== 'undefined' && window.location ? window.location.hash.replace(/^#/, '') : ''
        if (TABS.some((t) => t.id === hash)) return hash
      } catch {
        // Ignore restricted location access.
      }
      return 'env'
    }

    function SciFigPanel() {
      const [tab, setTab] = useState(initialTab)
      const [workspaces, setWorkspaces] = useState([])
      const [workspaceId, setWorkspaceId] = useState('')
      const [envTick, setEnvTick] = useState(0)
      const [envState, setEnvState] = useState({ status: 'loading', data: undefined, error: '' })

      useEffect(() => {
        let alive = true
        api('/api/scifig/workspaces')
          .then((res) => {
            if (!alive) return
            const list = Array.isArray(res && res.workspaces) ? res.workspaces : []
            setWorkspaces(list)
            if (list.length > 0) setWorkspaceId((cur) => (cur && list.some((w) => w.id === cur) ? cur : list[0].id))
          })
          .catch(() => undefined)
        return () => { alive = false }
      }, [])

      // Cached EnvTab probe in parent state so tab switches never re-spawn subprocesses.
      useEffect(() => {
        let alive = true
        setEnvState((prev) => ({ ...prev, status: 'loading' }))
        api(withWorkspace('/api/scifig/env', workspaceId))
          .then((data) => { if (alive) setEnvState({ status: 'ready', data, error: '' }) })
          .catch((error) => { if (alive) setEnvState({ status: 'failed', data: undefined, error: String(error && error.message ? error.message : error) }) })
        return () => { alive = false }
      }, [workspaceId, envTick])

      const reloadEnv = useCallback(() => setEnvTick((t) => t + 1), [])
      const activeWs = workspaces.find((w) => w.id === workspaceId)

      return h('div', { className: 'scifig-root', style: S.wrap },
        h('style', { 'data-scifig-styles': '' }, SCOPED_CSS),
        h('div', { style: S.head },
          h('div', { style: S.title },
            h(SciFigIcon, { size: 16 }),
            h('span', null, 'SciFig 科研绘图'),
            h('span', { style: S.badgeMuted }, '科绘'),
          ),
          workspaces.length > 1
            ? h('select', {
                className: 'scifig-select',
                'aria-label': '切换工作区',
                title: activeWs ? activeWs.path : '',
                value: workspaceId,
                onChange: (e) => setWorkspaceId(e.target.value),
                style: { ...S.select, maxWidth: 200, padding: '3px 8px', fontSize: 11.5 },
              }, ...workspaces.map((w) => h('option', { key: w.id, value: w.id }, w.name || w.path)))
            : null,
          h('div', { role: 'tablist', 'aria-label': 'SciFig 功能页签', style: S.tabs },
            ...TABS.map((item) => h('button', {
              key: item.id,
              role: 'tab',
              'aria-selected': item.id === tab,
              onClick: () => setTab(item.id),
              style: item.id === tab ? { ...S.tab, ...S.tabOn } : S.tab,
            }, item.label))),
        ),
        h('div', { style: S.body },
          tab === 'env' ? h(EnvTab, { envState, onReload: reloadEnv }) : null,
          tab === 'data' ? h(DataTab, { workspaceId }) : null,
          tab === 'figures' ? h(FiguresTab, { workspaceId }) : null,
          tab === 'skills' ? h(SkillsTab, null) : null,
        ),
      )
    }

    function apply(ctx) {
      ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: PANEL_ID,
        order: 42,
        label: 'SciFig 科研绘图',
      }, SciFigIcon)), 'scifig: sidebar entry')

      ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: PANEL_ID,
      }, SciFigPanel)), 'scifig: main panel')
    }

    exports.apply = apply
    exports.inject = ['slots']
    return module.exports
  },
})
