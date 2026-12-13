"""
scripts/summarize_eval.py — Compare baseline vs. BM25-optimized evaluation results.

Reads `results_baseline.json` and `results_optimized.json` from the repository
root, computes average tokens, latency, and estimated cost per 1,000 queries in INR,
prints a Markdown summary table, and displays side-by-side answers for manual
quality scoring (out of 15).
"""

import json
import sys
from pathlib import Path

BASELINE_PATH = Path("results_baseline.json")
OPTIMIZED_PATH = Path("results_optimized.json")

# Groq openai/gpt-oss-120b pricing constants
MODEL_NAME = "openai/gpt-oss-120b"
INPUT_USD_PER_1M = 0.15
OUTPUT_USD_PER_1M = 0.60
INR_PER_USD = 92.40


def load_results(path: Path) -> list[dict]:
    """Load JSON list of evaluation results or exit with a helpful message."""
    if not path.exists():
        print(
            f"Missing evaluation file: {path}\n"
            "Run `python baseline.py` and `python optimized.py` with a valid "
            "GROQ_API_KEY in .env before running this summary script."
        )
        sys.exit(1)

    with path.open("r", encoding="utf-8") as f:
        data = json.load(f)

    if not isinstance(data, list) or len(data) == 0:
        print(f"Expected a non-empty JSON list in {path}.")
        sys.exit(1)

    return data


def estimate_cost_per_1k_inr(avg_in: float, avg_out: float) -> float:
    """Compute INR cost per 1,000 queries from average input/output token counts."""
    cost_per_query_usd = (
        (avg_in * INPUT_USD_PER_1M / 1_000_000)
        + (avg_out * OUTPUT_USD_PER_1M / 1_000_000)
    )
    return round(cost_per_query_usd * 1000 * INR_PER_USD, 2)


def compute_metrics(rows: list[dict]) -> dict:
    """Compute averages for tokens, latency, and cost per 1,000 queries."""
    n = len(rows)
    avg_in = sum(row.get("input_tokens", 0) for row in rows) / n
    avg_out = sum(row.get("output_tokens", 0) for row in rows) / n
    avg_latency = sum(row.get("latency_s", 0.0) for row in rows) / n
    cost_1k_inr = estimate_cost_per_1k_inr(avg_in, avg_out)

    return {
        "count": n,
        "avg_input_tokens": round(avg_in, 2),
        "avg_output_tokens": round(avg_out, 2),
        "avg_latency_s": round(avg_latency, 2),
        "cost_per_1k_inr": cost_1k_inr,
    }


def pct_delta(base_val: float, opt_val: float) -> str:
    """Format percentage change from baseline to optimized."""
    if base_val == 0:
        return "N/A"
    change = ((opt_val - base_val) / base_val) * 100
    sign = "+" if change > 0 else ""
    return f"{sign}{change:.1f}%"


def print_summary_table(base: dict, opt: dict) -> None:
    """Print pricing formula and Markdown comparison table."""
    print("=" * 78)
    print(f"DAILY BREW — PART B EVALUATION COMPARISON ({MODEL_NAME})")
    print("=" * 78)
    print(
        f"Cost Formula ({MODEL_NAME}, INR / 1,000 queries): "
        f"1000 * ((avg_in * ${INPUT_USD_PER_1M:.2f} / 1,000,000) + "
        f"(avg_out * ${OUTPUT_USD_PER_1M:.2f} / 1,000,000)) * ₹{INR_PER_USD:.2f}/USD"
    )
    print(
        f"Sample Size: Baseline = {base['count']} questions | "
        f"Optimized = {opt['count']} questions\n"
    )

    print("| Metric | Baseline (`baseline.py`) | Optimized (`optimized.py`) | Delta |")
    print("| --- | ---: | ---: | ---: |")
    print(
        f"| Avg Input Tokens / Query | {base['avg_input_tokens']} | "
        f"{opt['avg_input_tokens']} | "
        f"{pct_delta(base['avg_input_tokens'], opt['avg_input_tokens'])} |"
    )
    print(
        f"| Avg Output Tokens / Query | {base['avg_output_tokens']} | "
        f"{opt['avg_output_tokens']} | "
        f"{pct_delta(base['avg_output_tokens'], opt['avg_output_tokens'])} |"
    )
    print(
        f"| Avg Latency (s) | {base['avg_latency_s']}s | "
        f"{opt['avg_latency_s']}s | "
        f"{pct_delta(base['avg_latency_s'], opt['avg_latency_s'])} |"
    )
    print(
        f"| Est. Cost / 1,000 Queries (₹) | ₹{base['cost_per_1k_inr']} | "
        f"₹{opt['cost_per_1k_inr']} | "
        f"{pct_delta(base['cost_per_1k_inr'], opt['cost_per_1k_inr'])} |"
    )
    print("| Good Answers (out of 15) | _Score manually below_ | _Score manually below_ | — |\n")


def print_side_by_side_answers(baseline_rows: list[dict], optimized_rows: list[dict]) -> None:
    """Print each question's baseline and optimized answers for manual grading."""
    print("=" * 78)
    print("SIDE-BY-SIDE ANSWERS FOR MANUAL QUALITY SCORING (COMPARE WITH eval/expected.md)")
    print("=" * 78)

    total = max(len(baseline_rows), len(optimized_rows))
    for i in range(total):
        b = baseline_rows[i] if i < len(baseline_rows) else {}
        o = optimized_rows[i] if i < len(optimized_rows) else {}
        question = b.get("question") or o.get("question") or "(unknown question)"
        sources = o.get("retrieved_docs", [])

        print(f"\n[Q{i + 1}] {question}")
        print(
            f"  Baseline  (in={b.get('input_tokens', '?')}, out={b.get('output_tokens', '?')}, "
            f"{b.get('latency_s', '?')}s): {b.get('answer', '(missing)')}"
        )
        print(
            f"  Optimized (in={o.get('input_tokens', '?')}, out={o.get('output_tokens', '?')}, "
            f"{o.get('latency_s', '?')}s, sources={sources}): {o.get('answer', '(missing)')}"
        )


def main() -> None:
    baseline_rows = load_results(BASELINE_PATH)
    optimized_rows = load_results(OPTIMIZED_PATH)

    base_metrics = compute_metrics(baseline_rows)
    opt_metrics = compute_metrics(optimized_rows)

    print_summary_table(base_metrics, opt_metrics)
    print_side_by_side_answers(baseline_rows, optimized_rows)


if __name__ == "__main__":
    main()
