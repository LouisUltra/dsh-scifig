---
name: publication-figure
description: End-to-end reproducible scientific figure workflow from tabular CSV/TSV/JSON data to journal-compliant SVG/PDF, automated SVG layout audit, and multi-panel composition.
whenToUse: Use when a user wants to produce publication-ready figures, charts, or multi-panel SVGs from experimental or computational datasets for Nature, Science, IEEE, Cell, PNAS, or ACS submissions.
---

# Publication Figure Workflow

Follow this deterministic five-stage sequence whenever generating a scientific figure. Never guess column names, dimensions, or visual clarity without running the corresponding tool.

## Stage 1: Check Toolchain and Profile Data

1. Call `scifig_env_check` to confirm whether `python3`, `matplotlib`, `numpy`, `scipy`, `pymupdf`, and `rsvg-convert` are installed on the user's machine. If a required library is missing, surface the exact install command and stop before running Python.
2. Call `scifig_dataset_profile` on every source CSV/TSV/JSON file. Inspect:
   - Exact column names, data types, and missing counts.
   - Numeric scale (`min`, `max`, `mean`, `median`, `sd`) and categorical levels.
   - Candidate group/x/y roles so axes and units match the real dataset.

## Stage 2: Lock Journal Spec and Colorblind-Safe Palette

1. Call `scifig_palettes` with the target journal (`nature`, `science`, `ieee`, `cell`, `pnas`, `acs`), column mode (`single`, `one_half`, or `double`), and a colorblind-safe palette (`okabe-ito`, `tol-bright`, `tol-muted`, `wong`, `viridis-discrete`, or `blue-orange-diverging`).
2. Copy the returned `matplotlibSnippet` (`rcParams`) directly into the plotting script:
   - Keep `"svg.fonttype": "none"` and `"pdf.fonttype": 42` so text remains editable in Illustrator/Inkscape and auditable as `<text>` elements.
   - Never rely on red-green pairs alone; pair hue with marker shape or line style when plotting more than 4 series.
   - Remove top and right spines (`axes.spines.top = False`, `axes.spines.right = False`) unless a box frame is required by a heatmap or phase diagram.

## Stage 3: Author and Execute a Reproducible Script

1. Save a standalone Python script (e.g. `figures/plot_fig1.py`) inside the workspace that reads the raw data file directly (no hardcoded numbers copied by hand from summaries).
2. Write vector outputs (`.svg` and optionally `.pdf`) at the exact physical journal dimensions rather than plotting large and shrinking in LaTeX/Word later.
3. Run the script through `scifig_render` with `expectedOutputs` pointing to the `.svg` file(s). `scifig_render` sets `MPLBACKEND=Agg` and `PYTHONDONTWRITEBYTECODE=1`, captures stdout/stderr, and immediately runs `scifig_audit_svg` on every generated SVG.

## Stage 4: Fix Every Layout Audit Defect

Inspect the automatic `audits` report from `scifig_render` (or call `scifig_audit_svg` directly on any existing SVG):

- `text-overlap`: Rotate or shorten tick labels, move direct data labels or legend outside the dense region, or increase figure height/margins.
- `text-overflow`: Increase `savefig.pad_inches`, call `fig.tight_layout()` / `constrained_layout=True`, or shorten long axis titles.
- `font-size-too-small`: Raise any label below `6pt` (avoid shrinking fonts to squeeze crammed legends).
- `hairline-stroke`: Keep axes, error bars, and connector strokes at `>= 0.4pt` (typically `0.6pt` for axes, `1.2pt` for primary series).
- `missing-axis-or-title`: Ensure both axes carry descriptive labels with units (e.g. `Fold change (log2)`, `Time (h)`).

Re-run `scifig_render` until `status` is `pass` (zero errors, zero unresolved warnings).

## Stage 5: Compose Multi-Panel Figures

When assembling 2–6 standalone panels into one combined plate:

1. Generate each panel cleanly at matching font sizes and aspect ratios.
2. Call `scifig_compose_panels` with the ordered panel paths, grid layout (`1x2`, `2x2`, `1x3`, `2x3`), target journal width (`targetWidthMm`), and journal label style (`lowercase-bold` for Nature/ACS, `uppercase-bold` for Science/Cell/PNAS, `paren-lower` for IEEE).
3. Inspect the post-compose audit returned by `scifig_compose_panels`. Because internal SVG `<clipPath>` and gradient IDs are namespaced automatically, combined panels keep independent clipping regions without manual Inkscape cleanup.
4. Keep the source CSV, Python script, per-panel SVGs, and composed SVG together in the workspace for full reproducibility. Reference example files live under `docs/examples/`.
