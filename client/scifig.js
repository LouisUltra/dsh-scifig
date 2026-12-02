/**
 * SciFig (科绘) 4-tab browser panel mounted in DSH left sidebar.
 *
 * Plain CJS bundle loaded via `window.__ModuleLoader__.load({ id, factory })`
 * using platform `react` (`React.createElement`) with zero build-chain lock-in.
 * Registers on `sidebar.panellist` (`id: 'scifig'`) and `main` (`key: 'scifig'`).
 *
 * Tabs:
 *   - 环境: local plotting & vector toolchain readiness + copyable install commands
 *   - 数据: workspace CSV/TSV/JSON profiler, column schema, and preview table
 *   - 图件质检: workspace SVG gallery, sandboxed preview + interactive audit
 *              collision overlays, and one-click multi-panel SVG composition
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

    const PANEL_ID = 'scifig'

    // ------------------------------------------------------------ HTTP helpers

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

    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text)
        return true
      } catch {
        return false
      }
    }

    // ------------------------------------------------------------ Styles

    const S = {
      wrap: {
        display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0,
        fontSize: 13, color: 'var(--dsw-alias-label-primary, inherit)',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Helvetica Neue", sans-serif',
      },
      head: {
        display: 'flex', alignItems: 'center', gap: 10, padding: '11px 16px', flexWrap: 'wrap',
        borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.24))', flexShrink: 0,
      },
      title: { fontSize: 14, fontWeight: 650, letterSpacing: '.01em', display: 'flex', alignItems: 'center', gap: 8 },
      badgeMuted: {
        fontSize: 11, fontWeight: 500, padding: '2px 7px', borderRadius: 99,
        background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))',
        color: 'var(--dsw-alias-label-secondary, inherit)',
      },
      tabs: {
        display: 'flex', gap: 2, marginLeft: 'auto',
        background: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.1))', padding: 3, borderRadius: 9,
      },
      tab: {
        border: '1px solid transparent', background: 'transparent', cursor: 'pointer', fontSize: 12.5,
        padding: '5px 12px', borderRadius: 7, color: 'var(--dsw-alias-label-secondary, inherit)',
      },
      tabOn: {
        background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.18))',
        color: 'var(--dsw-alias-label-primary, inherit)',
        border: '1px solid var(--dsw-alias-border-l1, transparent)',
        fontWeight: 600, boxShadow: '0 1px 2px rgba(0,0,0,.12)',
      },
      body: { overflow: 'auto', padding: '16px 18px 28px', minHeight: 0, flex: 1 },
      toolbar: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 12 },
      btn: {
        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.32))',
        background: 'var(--dsw-alias-bg-layer-1, transparent)',
        cursor: 'pointer', fontSize: 12, padding: '4px 10px', borderRadius: 7, color: 'inherit',
      },
      btnPrimary: {
        border: '1px solid transparent', background: '#0072B2', color: '#ffffff',
        cursor: 'pointer', fontSize: 12, fontWeight: 500, padding: '5px 12px', borderRadius: 7,
      },
      hint: { color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, inherit))', fontSize: 12, lineHeight: 1.6 },
      card: {
        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.24))',
        borderRadius: 10, padding: '11px 13px', marginBottom: 10,
        background: 'var(--dsw-alias-bg-layer-1, transparent)',
      },
      code: {
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: 11.5, color: 'var(--dsw-alias-label-secondary, inherit)',
      },
      select: {
        fontSize: 12, padding: '5px 8px', borderRadius: 7, maxWidth: 420,
        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.32))',
        background: 'var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-2, transparent))',
        color: 'var(--dsw-alias-label-primary, inherit)',
      },
      input: {
        fontSize: 12, padding: '5px 8px', borderRadius: 7, boxSizing: 'border-box',
        border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.32))',
        background: 'var(--dsw-specific-input-major, var(--dsw-alias-bg-layer-2, transparent))',
        color: 'var(--dsw-alias-label-primary, inherit)', outline: 'none',
      },
      stat: { display: 'flex', gap: 18, flexWrap: 'wrap', marginBottom: 12, alignItems: 'flex-start' },
      statNum: { fontSize: 17, fontWeight: 650, lineHeight: 1.15 },
      statLabel: { color: 'var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary, inherit))', fontSize: 11.5, marginTop: 2 },
      dot: (state) => ({
        width: 8, height: 8, borderRadius: 4, flexShrink: 0, marginTop: 5,
        background: state === 'ready' || state === 'pass'
          ? 'var(--dsw-alias-state-success-primary, #009E73)'
          : state === 'warn'
            ? 'var(--dsw-alias-state-warn-primary, #D97706)'
            : 'var(--dsw-alias-state-error-primary, #D55E00)',
      }),
      pill: (tone) => {
        const map = {
          pass: { bg: 'rgba(0,158,115,.14)', fg: 'var(--dsw-alias-state-success-primary, #059669)', border: 'rgba(0,158,115,.38)' },
          warn: { bg: 'rgba(217,119,6,.14)', fg: 'var(--dsw-alias-state-warn-primary, #d97706)', border: 'rgba(217,119,6,.38)' },
          fail: { bg: 'rgba(213,94,0,.15)', fg: 'var(--dsw-alias-state-error-primary, #ea580c)', border: 'rgba(213,94,0,.4)' },
          info: { bg: 'rgba(0,114,178,.14)', fg: 'var(--dsw-alias-state-business-primary, #0284c7)', border: 'rgba(0,114,178,.36)' },
        }
        const c = map[tone] || map.info
        return {
          display: 'inline-block', fontSize: 11, fontWeight: 600, padding: '1px 7px',
          borderRadius: 99, background: c.bg, color: c.fg, border: `1px solid ${c.border}`,
        }
      },
    }

    function Loading(props) {
      return h('div', { style: { ...S.hint, display: 'flex', alignItems: 'center', gap: 8, padding: '10px 0' } },
        h('span', {
          style: {
            width: 12, height: 12, borderRadius: 6, border: '1.5px solid rgba(120,120,120,.35)',
            borderTopColor: '#0072B2', animation: 'scifig-spin .7s linear infinite', display: 'inline-block',
          },
        }),
        props.label || '读取中…')
    }

    function Failure(props) {
      return h('div', { style: { ...S.card, borderColor: 'rgba(213,94,0,.45)', background: 'rgba(213,94,0,.06)' } },
        h('div', { style: { fontWeight: 600, marginBottom: 3 } }, '读取失败'),
        h('div', { style: { ...S.hint, color: 'inherit' } }, props.message),
        props.onRetry ? h('button', { onClick: props.onRetry, style: { ...S.btn, marginTop: 8 } }, '重试') : null)
    }

    function Empty(props) {
      return h('div', { style: { padding: '20px 0', ...S.hint } }, props.children)
    }

    function Stat(props) {
      return h('div', null,
        h('div', { style: S.statNum }, String(props.value)),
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

    // ------------------------------------------------------------ Tab 1: 环境

    const ENV_ORDER = ['python', 'matplotlib', 'numpy', 'scipy', 'pymupdf', 'rsvg-convert', 'inkscape']

    function formatEnvReport(data) {
      const lines = [
        '# SciFig 环境报告',
        '',
        `工作区：${data.workspace || '(未知)'}`,
        `就绪：${data.ready}/${data.total}`,
        '',
      ]
      for (const row of data.rows || []) {
        const tag = row.state === 'ready' ? '[OK]' : '[MISSING]'
        lines.push(`- ${tag} ${row.label}${row.detail ? ` — ${row.detail}` : ''}`)
        if (row.state !== 'ready' && row.hint) lines.push(`  - 安装：${row.hint}`)
      }
      return lines.join('\n')
    }

    function EnvTab() {
      const { status, data, error, reload } = useEndpoint('/api/scifig/env')
      const [copied, setCopied] = useState('')
      const flash = useCallback((id) => {
        setCopied(id)
        setTimeout(() => setCopied(''), 1400)
      }, [])

      if (status === 'loading' && data === undefined) return h(Loading, { label: '正在并发探测本机绘图与矢量工具链…' })
      if (status === 'failed') return h(Failure, { message: error, onRetry: reload })

      const rows = (data.rows || []).slice().sort((a, b) => {
        const ai = ENV_ORDER.indexOf(a.id)
        const bi = ENV_ORDER.indexOf(b.id)
        return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi)
      })
      const ready = data.ready ?? 0
      const total = data.total ?? rows.length

      return h('div', null,
        h('div', { style: S.stat },
          h(Stat, { value: `${ready}/${total}`, label: '就绪工具' }),
          h(Stat, { value: total - ready, label: '缺失' }),
          h(Stat, { value: data.plottingReady ? '就绪' : '缺依赖', label: 'Python 绘图栈' }),
          h('div', { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
            h('button', { onClick: reload, style: S.btn }, '重新探测'),
            h('button', {
              onClick: async () => {
                const ok = await copyText(formatEnvReport(data))
                flash(ok ? 'report' : 'fail')
              },
              style: S.btn,
            }, copied === 'report' ? '已复制' : copied === 'fail' ? '复制失败' : '复制报告'),
          ),
        ),
        h('div', { style: { ...S.hint, marginBottom: 12 } }, `工作区：${data.workspace || '(未知)'}`),
        ...rows.map((row) => h('div', { key: row.id, style: { ...S.card, display: 'flex', gap: 10 } },
          h('div', { style: S.dot(row.state) }),
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline' } },
              h('span', { style: { fontWeight: 600 } }, row.label),
              row.detail ? h('span', { style: S.code }, row.detail) : null,
              h('span', { style: { ...S.hint, marginLeft: 'auto' } }, row.state === 'ready' ? '可用' : '缺失'),
            ),
            h('div', { style: S.hint }, row.enables),
            row.hint
              ? h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline', marginTop: 5 } },
                  h('code', { style: { ...S.code, color: 'var(--dsw-alias-state-warn-primary, #d97706)', flex: 1, wordBreak: 'break-all' } }, row.hint),
                  h('button', {
                    onClick: async () => { await copyText(row.hint); flash(row.id) },
                    style: { ...S.btn, padding: '2px 8px' },
                  }, copied === row.id ? '已复制' : '复制'),
                )
              : null,
          ),
        )),
      )
    }

    // ------------------------------------------------------------ Tab 2: 数据

    function DataTab() {
      const list = useEndpoint('/api/scifig/datasets')
      const [selectedPath, setSelectedPath] = useState('')
      const datasets = (list.data && list.data.datasets) || []

      useEffect(() => {
        if (datasets.length > 0 && !datasets.some((d) => d.path === selectedPath)) {
          setSelectedPath(datasets[0].path)
        }
      }, [datasets, selectedPath])

      const detailUrl = selectedPath ? `/api/scifig/dataset?path=${encodeURIComponent(selectedPath)}` : null
      const detail = useEndpoint(detailUrl)

      if (list.status === 'loading' && list.data === undefined) return h(Loading, { label: '扫描工作区数据表…' })
      if (list.status === 'failed') return h(Failure, { message: list.error, onRetry: list.reload })
      if (datasets.length === 0) {
        return h('div', null,
          h('div', { style: S.toolbar },
            h('span', { style: { fontWeight: 600 } }, '工作区数据集'),
            h('button', { onClick: list.reload, style: { ...S.btn, marginLeft: 'auto' } }, '刷新'),
          ),
          h(Empty, null, '当前工作区未发现 CSV / TSV / 表格型 JSON 文件。放入数据文件后点击刷新，或在对话中调用 scifig_dataset_profile。'),
        )
      }

      const profile = detail.data
      const headers = profile ? (profile.columns || []).map((c) => c.name) : []

      return h('div', null,
        h('div', { style: S.toolbar },
          h('select', {
            'aria-label': '选择数据集',
            value: selectedPath,
            onChange: (e) => setSelectedPath(e.target.value),
            style: S.select,
          }, ...datasets.map((d) => h('option', { key: d.path, value: d.path }, `${d.path} (${d.format.toUpperCase()})`))),
          h('button', { onClick: () => { list.reload(); detail.reload() }, style: S.btn }, '刷新'),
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
                    ? h('div', { style: S.code },
                        `min ${col.numeric.min} | med ${col.numeric.median} | mean ${col.numeric.mean} (±${col.numeric.sd}) | max ${col.numeric.max}`)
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
                          h('tr', null, ...headers.map((colName) => h('th', {
                            key: colName,
                            style: {
                              textAlign: 'left', padding: '5px 8px', fontWeight: 600,
                              borderBottom: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.25))',
                              whiteSpace: 'nowrap',
                            },
                          }, colName)))),
                        h('tbody', null,
                          ...profile.previewRows.map((row, rIdx) => h('tr', { key: rIdx },
                            ...headers.map((colName) => h('td', {
                              key: colName,
                              style: {
                                padding: '4px 8px',
                                borderBottom: '1px solid var(--dsw-alias-border-l1, rgba(128,128,128,.12))',
                                whiteSpace: 'nowrap',
                                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                                fontSize: 11.5,
                              },
                            }, row[colName] || '—'))))),
                      ),
                    ),
                  )
                : null,
            )
          : null,
      )
    }

    // ------------------------------------------------------------ Tab 3: 图件质检

    function overlayStrokeColor(rule) {
      if (rule === 'text-overlap') return '#dc2626'
      if (rule === 'text-overflow') return '#c026d3'
      if (rule === 'font-size-too-small') return '#d97706'
      return '#2563eb'
    }

    function FigureAuditPreview(props) {
      const audit = props.audit
      const vb = audit.viewBox || { x: 0, y: 0, width: 300, height: 200 }
      const aspect = vb.width > 0 ? (vb.height / vb.width) * 100 : 66
      const findings = audit.findings || []
      const src = `/api/scifig/figure-raw?path=${encodeURIComponent(props.path)}&v=${props.version}`

      const overlayShapes = []
      if (props.showOverlays) {
        findings.forEach((f) => {
          const active = props.activeFindingId === f.id
          const color = overlayStrokeColor(f.rule)
          const strokeWidth = Math.max(0.8, vb.width * (active ? 0.006 : 0.0035))
          const boxes = []
          if (f.bbox) boxes.push(f.bbox)
          if (f.relatedBbox) boxes.push(f.relatedBbox)
          boxes.forEach((box, idx) => {
            overlayShapes.push(h('rect', {
              key: `${f.id}-${idx}`,
              x: box.x,
              y: box.y,
              width: Math.max(box.width, 4),
              height: Math.max(box.height, 4),
              fill: active ? `${color}38` : `${color}1e`,
              stroke: color,
              strokeWidth,
              strokeDasharray: f.rule === 'text-overflow' ? `${strokeWidth * 2.5} ${strokeWidth * 1.5}` : undefined,
            }))
          })
          if (f.bbox) {
            const labelSize = Math.max(6, Math.min(10, vb.width * 0.024))
            const nearRight = f.bbox.x > vb.x + vb.width * 0.66
            overlayShapes.push(h('text', {
              key: `${f.id}-tag`,
              x: nearRight ? Math.min(vb.x + vb.width - 3, f.bbox.x + f.bbox.width) : Math.max(vb.x + 2, f.bbox.x),
              y: Math.max(vb.y + labelSize, f.bbox.y - 2),
              textAnchor: nearRight ? 'end' : 'start',
              fontSize: labelSize,
              fontWeight: 700,
              fill: color,
              fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
            }, f.rule))
          }
        })
      }

      return h('div', {
        style: {
          position: 'relative', width: '100%', background: '#ffffff',
          border: '1px solid var(--dsw-alias-border-l2, rgba(128,128,128,.28))',
          borderRadius: 8, overflow: 'hidden',
        },
      },
        h('div', { style: { position: 'relative', width: '100%', paddingTop: `${Math.min(130, Math.max(35, aspect))}%` } },
          h('img', {
            src,
            alt: props.path,
            style: {
              position: 'absolute', inset: 0, width: '100%', height: '100%',
              objectFit: 'contain', display: 'block',
            },
          }),
          props.showOverlays
            ? h('svg', {
                viewBox: `${vb.x} ${vb.y} ${vb.width} ${vb.height}`,
                preserveAspectRatio: 'xMidYMid meet',
                'data-testid': 'scifig-audit-overlay',
                style: {
                  position: 'absolute', inset: 0, width: '100%', height: '100%',
                  pointerEvents: 'none',
                },
              }, ...overlayShapes)
            : null,
        ),
      )
    }

    function FiguresTab() {
      const list = useEndpoint('/api/scifig/figures')
      const [selectedPath, setSelectedPath] = useState('')
      const [showOverlays, setShowOverlays] = useState(true)
      const [activeFindingId, setActiveFindingId] = useState('')
      const [previewVersion, setPreviewVersion] = useState(1)
      const [showCompose, setShowCompose] = useState(false)
      const [composeSelection, setComposeSelection] = useState([])
      const [composeLayout, setComposeLayout] = useState('1x2')
      const [composeLabelStyle, setComposeLabelStyle] = useState('lowercase-bold')
      const [composeWidthMm, setComposeWidthMm] = useState('180')
      const [composeOutput, setComposeOutput] = useState('composed_figure.svg')
      const [composeBusy, setComposeBusy] = useState(false)
      const [composeMsg, setComposeMsg] = useState('')
      const [composeErr, setComposeErr] = useState('')

      const figures = (list.data && list.data.figures) || []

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

      const auditUrl = selectedPath ? `/api/scifig/audit?path=${encodeURIComponent(selectedPath)}` : null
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
          const res = await postJson('/api/scifig/compose', {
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

      return h('div', null,
        h('div', { style: S.toolbar },
          h('span', { style: { fontWeight: 600 } }, `工作区 SVG 图件（${figures.length}）`),
          h('button', {
            onClick: () => setShowCompose((v) => !v),
            style: showCompose ? S.btnPrimary : S.btn,
          }, showCompose ? '收起多面板拼图' : '多面板拼图'),
          h('button', {
            onClick: () => { setPreviewVersion((v) => v + 1); list.reload(); auditRes.reload() },
            style: { ...S.btn, marginLeft: 'auto' },
          }, '刷新'),
        ),

        showCompose
          ? h('div', { style: { ...S.card, background: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.06))' } },
              h('div', { style: { fontWeight: 600, marginBottom: 6 } }, '一键多面板拼图（2–6 张 SVG）'),
              h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 } },
                ...figures.map((fig) => {
                  const idx = composeSelection.indexOf(fig.path)
                  const checked = idx >= 0
                  return h('label', {
                    key: fig.path,
                    style: {
                      display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12,
                      padding: '3px 8px', borderRadius: 7, cursor: 'pointer',
                      border: `1px solid ${checked ? 'var(--dsw-alias-state-business-primary, #0072B2)' : 'var(--dsw-alias-border-l2, rgba(128,128,128,.28))'}`,
                      background: checked ? 'rgba(0,114,178,.12)' : 'transparent',
                    },
                  },
                    h('input', {
                      type: 'checkbox',
                      checked,
                      onChange: () => toggleComposeItem(fig.path),
                    }),
                    checked ? h('strong', null, `[${String.fromCharCode(97 + idx)}]`) : null,
                    fig.path,
                  )
                }),
              ),
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' } },
                h('select', { 'aria-label': '拼图网格', value: composeLayout, onChange: (e) => setComposeLayout(e.target.value), style: S.select },
                  h('option', { value: '1x2' }, '1×2 横排双图'),
                  h('option', { value: '2x1' }, '2×1 竖排双图'),
                  h('option', { value: '1x3' }, '1×3 三联图'),
                  h('option', { value: '2x2' }, '2×2 四宫格'),
                  h('option', { value: '2x3' }, '2×3 六联图'),
                ),
                h('select', { 'aria-label': '角标样式', value: composeLabelStyle, onChange: (e) => setComposeLabelStyle(e.target.value), style: S.select },
                  h('option', { value: 'lowercase-bold' }, 'Nature 小写加粗 (a, b, c)'),
                  h('option', { value: 'uppercase-bold' }, 'Science/Cell 大写加粗 (A, B, C)'),
                  h('option', { value: 'paren-lower' }, 'IEEE 括号小写 ((a), (b))'),
                ),
                h('input', {
                  'aria-label': '目标宽度(mm)',
                  value: composeWidthMm,
                  onChange: (e) => setComposeWidthMm(e.target.value),
                  style: { ...S.input, width: 72 },
                  placeholder: '180',
                }),
                h('span', { style: S.hint }, 'mm'),
                h('input', {
                  'aria-label': '输出路径',
                  value: composeOutput,
                  onChange: (e) => setComposeOutput(e.target.value),
                  style: { ...S.input, width: 185 },
                  placeholder: 'composed_figure.svg',
                }),
                h('button', {
                  onClick: runCompose,
                  disabled: composeBusy || composeSelection.length < 2,
                  style: { ...S.btnPrimary, opacity: composeBusy || composeSelection.length < 2 ? 0.55 : 1 },
                }, composeBusy ? '拼图中…' : '生成拼图'),
              ),
              composeMsg ? h('div', { style: { ...S.hint, color: 'var(--dsw-alias-state-success-primary, #059669)', marginTop: 6 } }, composeMsg) : null,
              composeErr ? h('div', { style: { ...S.hint, color: 'var(--dsw-alias-state-error-primary, #ef4444)', marginTop: 6 } }, composeErr) : null,
            )
          : null,

        figures.length === 0
          ? h(Empty, null, '当前工作区暂无 .svg 图件。运行绘图脚本生成 SVG 后点击刷新，即可进行重叠/越界/字号/细线质检。')
          : h('div', null,
              h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 } },
                ...figures.map((fig) => {
                  const selected = fig.path === selectedPath
                  return h('button', {
                    key: fig.path,
                    onClick: () => { setSelectedPath(fig.path); setActiveFindingId('') },
                    style: {
                      ...S.btn,
                      display: 'inline-flex', alignItems: 'center', gap: 6,
                      borderColor: selected ? 'var(--dsw-alias-state-business-primary, #0072B2)' : 'var(--dsw-alias-border-l2, rgba(128,128,128,.28))',
                      background: selected ? 'rgba(0,114,178,.12)' : 'var(--dsw-alias-bg-layer-1, transparent)',
                      fontWeight: selected ? 600 : 400,
                    },
                  },
                    h('span', { style: { ...S.dot(fig.status), marginTop: 0 } }),
                    h('span', null, fig.path),
                    h('span', { style: S.code }, `${fig.score}`),
                  )
                }),
              ),
              auditRes.status === 'loading' && audit === undefined ? h(Loading, { label: '运行 SVG 排版质检…' }) : null,
              auditRes.status === 'failed' ? h(Failure, { message: auditRes.error, onRetry: auditRes.reload }) : null,
              audit
                ? h('div', { style: { display: 'grid', gridTemplateColumns: 'minmax(280px, 1.35fr) minmax(240px, 1fr)', gap: 14, alignItems: 'start' } },
                    h('div', null,
                      h('div', { style: { ...S.toolbar, marginBottom: 8 } },
                        h('span', { style: S.pill(audit.status) }, `${String(audit.status).toUpperCase()} · ${audit.score}/100`),
                        h('span', { style: S.code }, `${audit.widthPt}×${audit.heightPt} pt`),
                        h('label', { style: { ...S.hint, marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' } },
                          h('input', { type: 'checkbox', checked: showOverlays, onChange: (e) => setShowOverlays(e.target.checked) }),
                          '显示质检高亮框',
                        ),
                      ),
                      h(FigureAuditPreview, {
                        path: selectedPath,
                        audit,
                        showOverlays,
                        activeFindingId,
                        version: previewVersion,
                      }),
                    ),
                    h('div', null,
                      h('div', { style: { ...S.stat, gap: 12, marginBottom: 10 } },
                        h(Stat, { value: audit.errorCount, label: '错误' }),
                        h(Stat, { value: audit.warnCount, label: '警告' }),
                        h(Stat, { value: audit.textCount, label: '文本标签' }),
                        h(Stat, { value: audit.minFontPtObserved !== undefined ? `${audit.minFontPtObserved}pt` : '—', label: '最小字号' }),
                        h(Stat, { value: audit.minStrokePtObserved !== undefined ? `${audit.minStrokePtObserved}pt` : '—', label: '最细线宽' }),
                      ),
                      (audit.findings || []).length === 0
                        ? h('div', { style: { ...S.card, borderColor: 'rgba(0,158,115,.4)', background: 'rgba(0,158,115,.08)' } },
                            h('div', { style: { fontWeight: 600, color: 'var(--dsw-alias-state-success-primary, #059669)' } }, '质检通过'),
                            h('div', { style: S.hint }, '未检出文字重叠、越界、字号过小、缺失坐标轴或细线问题。'),
                          )
                        : h('div', null,
                            h('div', { style: { ...S.hint, marginBottom: 6 } }, '点击问题项可在左侧图件中聚焦对应位置：'),
                            ...(audit.findings || []).map((f) => {
                              const selected = activeFindingId === f.id
                              return h('div', {
                                key: f.id,
                                role: 'button',
                                tabIndex: 0,
                                onClick: () => setActiveFindingId((cur) => cur === f.id ? '' : f.id),
                                style: {
                                  ...S.card,
                                  cursor: 'pointer',
                                  borderColor: selected
                                    ? overlayStrokeColor(f.rule)
                                    : f.severity === 'error'
                                      ? 'rgba(213,94,0,.45)'
                                      : 'rgba(217,119,6,.45)',
                                  background: selected ? 'rgba(0,114,178,.12)' : 'var(--dsw-alias-bg-layer-1, transparent)',
                                },
                              },
                                h('div', { style: { display: 'flex', gap: 6, alignItems: 'center', marginBottom: 4 } },
                                  h('span', { style: S.pill(f.severity === 'error' ? 'fail' : 'warn') }, f.severity === 'error' ? '错误' : '警告'),
                                  h('code', { style: S.code }, f.rule),
                                ),
                                h('div', { style: { fontSize: 12, lineHeight: 1.5 } }, f.message),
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
      const [copied, setCopied] = useState(false)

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
          h('div', { style: { fontSize: 14, fontWeight: 600 } }, `${skills.length} 个随包原创技能`),
          h('div', { style: S.hint }, '注册于 DSH 技能目录，与 6 个工具协同使用'),
          h('button', { onClick: skillsRes.reload, style: { ...S.btn, marginLeft: 'auto' } }, '刷新'),
        ),
        ...skills.map((skill) => h('div', { key: skill.name, style: S.card },
          h('div', { style: { display: 'flex', gap: 8, alignItems: 'baseline' } },
            h('span', { style: { fontWeight: 600 } }, skill.name),
            h('span', { style: { ...S.code, marginLeft: 'auto' } }, `${skill.files} 个文件`),
          ),
          h('div', { style: { ...S.hint, marginTop: 3 } }, skill.description),
          skill.whenToUse ? h('div', { style: { ...S.hint, marginTop: 4, fontSize: 11.5 } }, `适用：${skill.whenToUse}`) : null,
        )),

        selected
          ? h('div', { style: { ...S.card, marginTop: 14 } },
              h('div', { style: { ...S.toolbar, marginBottom: 8 } },
                h('span', { style: { fontWeight: 600 } }, '期刊版式与色盲友好调色板速查'),
                h('select', { 'aria-label': '期刊', value: journal, onChange: (e) => setJournal(e.target.value), style: S.select },
                  ...journals.map((j) => h('option', { key: j.id, value: j.id }, j.name))),
                h('select', { 'aria-label': '栏宽', value: columnMode, onChange: (e) => setColumnMode(e.target.value), style: S.select },
                  h('option', { value: 'single' }, '单栏'),
                  h('option', { value: 'one_half' }, '1.5 栏'),
                  h('option', { value: 'double' }, '双栏'),
                ),
                h('select', { 'aria-label': '调色板', value: palette, onChange: (e) => setPalette(e.target.value), style: S.select },
                  ...palettes.map((p) => h('option', { key: p.id, value: p.id }, p.name))),
                h('button', {
                  onClick: async () => {
                    const ok = await copyText(selected.matplotlibSnippet)
                    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 1400) }
                  },
                  style: { ...S.btnPrimary, marginLeft: 'auto' },
                }, copied ? '已复制 rcParams' : '复制 rcParams'),
              ),
              h('div', { style: { ...S.hint, marginBottom: 8 } },
                `版宽：${selected.journal.selectedWidthMm} mm（${selected.journal.selectedWidthIn} in） · 最小字号 ${selected.journal.minFontPt}pt · 坐标轴 ${selected.journal.axesLineWidthPt}pt · 面板标号 ${selected.journal.panelLabelFormat}`),
              h('div', { style: { display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 } },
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
      return h('div', { style: S.wrap },
        h('style', null, '@keyframes scifig-spin{to{transform:rotate(360deg)}}'),
        h('div', { style: S.head },
          h('div', { style: S.title },
            h(SciFigIcon, { size: 16 }),
            h('span', null, 'SciFig 科研绘图'),
            h('span', { style: S.badgeMuted }, '科绘'),
          ),
          h('div', { style: S.tabs }, ...TABS.map((item) => h('button', {
            key: item.id,
            onClick: () => setTab(item.id),
            style: item.id === tab ? { ...S.tab, ...S.tabOn } : S.tab,
          }, item.label))),
        ),
        h('div', { style: S.body },
          tab === 'env' ? h(EnvTab, null) : null,
          tab === 'data' ? h(DataTab, null) : null,
          tab === 'figures' ? h(FiguresTab, null) : null,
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
