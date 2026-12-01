---
name: statistical-comparison
description: Honest statistical comparison plotting workflow covering raw-point overlays, error bar choice (SD vs 95% CI vs IQR), small-n rules, paired slopegraphs, and significance bracket hygiene.
whenToUse: Use when comparing experimental groups, treatments, ablation conditions, or paired pre/post measurements in scientific papers.
---

# Statistical Comparison Plotting Guide

Use this workflow alongside `scifig_dataset_profile`, `scifig_palettes`, `scifig_render`, and `scifig_audit_svg` whenever visualizing group comparisons.

## 1. Inspect Sample Size and Distribution First

Run `scifig_dataset_profile` on the source table before choosing a plot geometry. Record per-group sample size `n`, missing counts, and spread (`mean`, `sd`, `median`, `q25`, `q75`).

## 2. Small-n Honesty Rules (`n < 10` per group)

- Do NOT hide small-sample distributions behind opaque bar charts ("dynamite plots") or smooth violins.
- Plot every individual observation with horizontal jitter or beeswarm spacing (`alpha=0.8`, subtle dark edge stroke `>= 0.5pt`).
- Overlay a clean summary mark: horizontal mean bar + `± SD` whiskers (for symmetric continuous data) or median + IQR bar (for skewed data).
- Always state `n` per group in the axis tick label or caption (e.g. `Control (n=6)`).

## 3. Larger Samples (`n >= 10` per group)

- Combine a translucent distribution summary (boxplot or half-violin) with semi-transparent raw points (`alpha=0.35–0.5`) so multimodality and outliers remain visible.
- Explicitly label what error bars represent (`mean ± SD` describes dispersion; `mean ± 95% CI` or `± SEM` describes precision of the mean — never show unlabeled error bars).

## 4. Paired vs. Unpaired Designs

- If measurements share a subject, cell line, or replicate ID across conditions, connect matched observations with thin neutral lines (`#888888`, `linewidth=0.7`, `alpha=0.6`) to form a paired slopegraph instead of pretending groups are independent.
- Match the statistical test to the design: paired t-test / Wilcoxon signed-rank for paired data; Welch's t-test / Mann-Whitney U for two independent groups; adjust for multiple comparisons (Holm-Bonferroni or Benjamini-Hochberg) when comparing more than two groups.

## 5. Significance Annotations Without Clutter

- Prefer reporting exact p-values (`p = 0.0032`, `p < 0.001`) alongside effect sizes (mean difference or fold change) rather than cryptic star stacks alone.
- Reserve generous vertical headroom (`ylim` extended by 15–25% above the highest observation) before drawing significance brackets so bracket text never collides with data points, titles, or top `viewBox` edges.
- Always run `scifig_render` (which triggers `scifig_audit_svg`) to confirm zero `text-overlap` and zero `text-overflow` findings on bracket labels and tick marks.
