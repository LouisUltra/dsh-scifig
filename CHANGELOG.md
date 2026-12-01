# Changelog

All notable changes to `@louisultra/dsh-scifig` are documented in this file.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.1.0] - 2026-12-02

### Added

- Core capability service `ctx.scifig` (`@louisultra/dsh-scifig/core`) with bundled skill provider (`SciFigSkillProvider`), cross-platform executable discovery (`statSync().isFile()` guard), workspace path confinement (`withinWorkspace` with dangling-symlink and macOS `realpath` handling), and `PYTHONDONTWRITEBYTECODE=1` subprocess runner.
- Six deterministic model-facing tools (`@louisultra/dsh-scifig/tool`):
  - `scifig_env_check`: concurrent probe of Python 3, matplotlib, numpy, scipy, PyMuPDF, `rsvg-convert`, and Inkscape with copyable install hints.
  - `scifig_dataset_profile`: pure TypeScript RFC 4180 CSV/TSV and tabular JSON profiler computing numeric stats, categorical levels, missing counts, and candidate group/x/y roles.
  - `scifig_palettes`: journal figure specifications (Nature, Science, IEEE, Cell, PNAS, ACS), six colorblind-safe palettes (Okabe-Ito, Paul Tol Bright/Muted, Wong, Viridis discrete, Blue-Orange diverging), and ready-to-paste matplotlib `rcParams`.
  - `scifig_audit_svg`: pure TypeScript five-rule SVG publication layout auditor detecting text overlaps, `viewBox` overflows, fonts below 6pt, missing descriptive labels, and hairlines below 0.4pt.
  - `scifig_compose_panels`: multi-panel SVG grid composer (2-6 panels) with automatic XML ID/`url(#...)` namespacing, aligned margins, bold panel labels, and atomic writes via `ctx.fs` honoring `sandboxPolicy`.
  - `scifig_render`: workspace-confined Python plotting runner (`MPLBACKEND=Agg`, `PYTHONDONTWRITEBYTECODE=1`, hard timeout) with automatic post-render `scifig_audit_svg` checks.
- Two original bundled skills: `publication-figure` and `statistical-comparison`, plus synthetic offline examples in `docs/examples/`.
- Zero-bundler CJS left-sidebar 4-tab panel (`client/scifig.js`, mounted via `sidebar.panellist` + `main` and bare-name `scifig-client` entry in `cordis.patch.yml`) backed by 9 workspace-confined `/api/scifig/*` buffered HTTP routes (`src/http.ts`).
- Automated verification suite: 70 Vitest unit/security/DOM tests across 11 files plus 15 real DSH `0.2.2-rc.3` runtime probe checks in `scripts/probe-runtime.mjs`.
