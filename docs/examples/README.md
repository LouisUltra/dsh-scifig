# SciFig Synthetic Examples

These synthetic example files are original MIT-licensed fixtures shipped with `@louisultra/dsh-scifig` so users and tests can exercise every tool offline:

- `gene_expression.csv`: 27-row synthetic time-course dataset (`group`, `treatment`, `time_h`, `replicate`, `expression_fold`, `viability_pct`) for `scifig_dataset_profile` and the **数据** panel tab.
- `plot_expression.py`: Reproducible Nature single-column matplotlib script reading `gene_expression.csv` with the Okabe-Ito colorblind-safe palette.
- `panel_a.svg` and `panel_b.svg`: Two standalone vector panels that intentionally share the same internal `clipPath` id (`plot-area`), demonstrating `scifig_audit_svg` and `scifig_compose_panels` ID namespacing even on machines without matplotlib.
