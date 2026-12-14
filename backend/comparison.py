"""W3 Same-Sample 3-Strategy Comparator (Fixed Script vs Visual Tracking vs Candidate Planning)."""

from __future__ import annotations

from collections import defaultdict
from typing import Any, Dict, List


STRATEGY_LABELS = {
    "fixed_script": "固定脚本 (Fixed Script)",
    "visual_tracking": "视觉跟拍 (Visual Tracking)",
    "candidate_planning": "候选规划 (Candidate Planning)",
}


def compare_strategies(run_reports: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Group run evaluations by strategy on the same sample set while retaining every failed attempt."""
    buckets: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for r in run_reports:
        strat = str(r.get("strategy", "unknown")).strip()
        buckets[strat].append(r)

    summary_rows: List[Dict[str, Any]] = []
    for strat, items in buckets.items():
        n = len(items)
        passes = sum(1 for x in items if x.get("overall_pass"))
        interventions = sum(1 for x in items if x.get("manual_intervention"))
        hit_rates = [float((x.get("framing") or {}).get("center_hit_rate", 0.0)) for x in items]
        front_secs = [float((x.get("framing") or {}).get("front_readable_sec", 0.0)) for x in items]
        side_secs = [float((x.get("framing") or {}).get("side_readable_sec", 0.0)) for x in items]
        jitters = [float((x.get("framing") or {}).get("rms_jitter_norm", 0.0)) for x in items]
        id_switches = sum(int((x.get("framing") or {}).get("id_switches", 0)) for x in items)

        failed_runs = [
            {
                "task_id": x.get("task_id"),
                "product_box_id": x.get("product_box_id"),
                "issues": x.get("issues", []),
            }
            for x in items
            if not x.get("overall_pass")
        ]

        summary_rows.append(
            {
                "strategy": strat,
                "label": STRATEGY_LABELS.get(strat, strat),
                "raw_denominator": n,
                "pass_count": passes,
                "fail_count": n - passes,
                "pass_rate": round(passes / n, 4) if n else 0.0,
                "manual_interventions": interventions,
                "mean_center_hit_rate": round(sum(hit_rates) / n, 4) if n else 0.0,
                "mean_front_readable_sec": round(sum(front_secs) / n, 3) if n else 0.0,
                "mean_side_readable_sec": round(sum(side_secs) / n, 3) if n else 0.0,
                "mean_rms_jitter_norm": round(sum(jitters) / n, 4) if n else 0.0,
                "total_id_switches": id_switches,
                "failed_runs": failed_runs,
            }
        )

    order = ["fixed_script", "visual_tracking", "candidate_planning"]
    summary_rows.sort(key=lambda r: order.index(r["strategy"]) if r["strategy"] in order else 99)

    return {
        "total_runs_audited": len(run_reports),
        "strategies": summary_rows,
    }
