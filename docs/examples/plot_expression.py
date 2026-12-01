"""Reproducible Nature single-column figure from docs/examples/gene_expression.csv.

Requires matplotlib and numpy. Uses Okabe-Ito colorblind-safe palette and keeps
SVG text editable (`svg.fonttype = 'none'`) so `scifig_audit_svg` can inspect
every label directly.
"""
from pathlib import Path
import csv
import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np
from cycler import cycler

PALETTE = ["#0072B2", "#D55E00", "#009E73"]
mpl.rcParams.update({
    "figure.figsize": (3.5039, 2.52),
    "figure.dpi": 300,
    "savefig.dpi": 300,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.05,
    "pdf.fonttype": 42,
    "svg.fonttype": "none",
    "font.family": "sans-serif",
    "font.sans-serif": ["Arial", "Helvetica", "DejaVu Sans"],
    "font.size": 7,
    "axes.labelsize": 7,
    "axes.titlesize": 8,
    "xtick.labelsize": 6.5,
    "ytick.labelsize": 6.5,
    "legend.fontsize": 6.5,
    "axes.linewidth": 0.65,
    "lines.linewidth": 1.25,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.prop_cycle": cycler(color=PALETTE),
})


def load_rows(csv_path: Path) -> list[dict[str, str]]:
    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def main() -> None:
    here = Path(__file__).resolve().parent
    rows = load_rows(here / "gene_expression.csv")
    groups = ["Control", "DrugA", "DrugB"]
    times = [0, 12, 24]

    fig, ax = plt.subplots()
    for idx, group in enumerate(groups):
        means = []
        sds = []
        for time_h in times:
            vals = [
                float(r["expression_fold"])
                for r in rows
                if r["group"] == group and int(r["time_h"]) == time_h
            ]
            means.append(float(np.mean(vals)))
            sds.append(float(np.std(vals, ddof=1)))
            jitter = np.linspace(-0.4, 0.4, len(vals))
            ax.scatter(
                np.full(len(vals), time_h) + jitter,
                vals,
                s=14,
                alpha=0.7,
                color=PALETTE[idx],
                edgecolors="#222222",
                linewidths=0.45,
                zorder=3,
            )
        ax.errorbar(
            times,
            means,
            yerr=sds,
            marker="o",
            markersize=3.5,
            capsize=2.5,
            elinewidth=0.8,
            label=f"{group} (n=3)",
            color=PALETTE[idx],
            zorder=4,
        )

    ax.set_xlabel("Time (h)")
    ax.set_ylabel("Relative expression (fold)")
    ax.set_title("Time-course expression (mean +/- SD)")
    ax.set_xticks(times)
    ax.set_xlim(-2, 26)
    ax.set_ylim(0, 6.6)
    ax.legend(frameon=False, loc="upper left")
    fig.tight_layout()
    fig.savefig(here / "expression_timecourse.svg")
    plt.close(fig)


if __name__ == "__main__":
    main()
