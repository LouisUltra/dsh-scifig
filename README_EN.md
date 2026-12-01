# dsh-scifig (SciFig)

[简体中文](README.md) | English

`@louisultra/dsh-scifig` is a standalone MIT-licensed scientific figure plugin for DeepSeek Harness (DSH) and EduWork, built for reproducible plotting workflows, journal typography checks, and multi-panel SVG assembly (ECNU/EduWork #126 and #127).

## Capabilities

The plugin ships 6 deterministic model-facing tools, 2 original bundled skills, and a 4-tab browser sidebar panel:

- `scifig_env_check`: concurrently probes local Python 3, matplotlib, numpy, scipy, PyMuPDF, `rsvg-convert`, and Inkscape without bundling binaries; returns structured install commands when items are missing.
- `scifig_dataset_profile`: profiles workspace-confined CSV, TSV, and tabular JSON files in pure TypeScript, reporting row/column counts, missing counts, numeric statistics (min/max/mean/median/sd/quartiles), categorical levels, and candidate group/x/y columns.
- `scifig_palettes`: returns journal column widths and font/stroke specifications (Nature, Science, IEEE, Cell, PNAS, ACS), colorblind-safe palettes (Okabe-Ito, Paul Tol Bright/Muted, Wong, Viridis discrete, Blue-Orange diverging), and a copy-ready matplotlib `rcParams` snippet.
- `scifig_audit_svg`: inspects workspace SVG files in pure TypeScript for text overlaps, `viewBox` text overflows, fonts under 6pt, missing axis/title labels, and hairlines under 0.4pt, returning a score and exact bounding boxes.
- `scifig_compose_panels`: composes 2 to 6 workspace SVGs into an aligned grid (`1x2`, `2x2`, `1x3`, etc.) with automatic internal ID namespacing and bold panel labels, writing atomically through `ctx.fs`.
- `scifig_render`: executes a workspace-confined Python plotting script with `PYTHONDONTWRITEBYTECODE=1` and `MPLBACKEND=Agg`, captures output and timeouts, and automatically runs `scifig_audit_svg` on generated `.svg` files.

Bundled skills `publication-figure` and `statistical-comparison` document reproducible script workflows and small-sample plotting rules. The browser client registers on `sidebar.panellist` and `main` with four tabs: Environment, Data, Figure Audit (with visual collision overlays and one-click panel composition), and Skills.

## Installation and development

Requires Node.js `>=24.22.1`. Dev dependencies lock DSH `0.2.2-rc.3` and `@deepseek-ai/cordis` `4.1.0`; peer ranges accept `0.2.1-rc.5` and `0.2.2-rc.*`.

```sh
npm ci
npm run check
npm pack --dry-run --json
```

External plotting tools are never bundled and remain user-installed. See [DEVELOPMENT.md](DEVELOPMENT.md) for verification scope and limitations.
