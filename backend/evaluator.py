"""Unified single-run & 5-round blind-test evaluator with strict raw-denominator & anti-replay audits."""

from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Optional

from .config import AcceptanceThresholds, DEFAULT_THRESHOLDS
from .framing_eval import evaluate_framing, load_tracking_frames
from .manifest_audit import audit_edit_manifest
from .state_machine_audit import audit_agent_events
from .video_metrics import probe_video, sample_video_sharpness_and_fingerprint


def _read_json(path: str) -> Any:
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def evaluate_run_payload(
    meta: Dict[str, Any],
    tracking_frames: List[Dict[str, Any]],
    agent_events: List[Dict[str, Any]],
    edit_manifest: Dict[str, Any],
    video_probe: Optional[Dict[str, Any]] = None,
    video_visual: Optional[Dict[str, Any]] = None,
    run_dir: Optional[str] = None,
    verify_disk_files: bool = False,
    th: AcceptanceThresholds = DEFAULT_THRESHOLDS,
) -> Dict[str, Any]:
    """Evaluate one independent filming run from parsed payload + optional real video probes."""
    task_id = str(meta.get("task_id", "UNKNOWN_TASK")).strip()
    route = str(meta.get("route", "desktop_B")).strip()
    mode = str(meta.get("execution_mode", "real_device")).strip()  # real_device | simulation
    compute_device = str(meta.get("compute_device", "qualcomm_mobile")).strip()  # qualcomm_mobile | desktop_pc
    strategy = str(meta.get("strategy", "visual_tracking")).strip()
    product_box = str(meta.get("product_box_id", "BOX-UNKNOWN")).strip()
    manual_intervention = bool(meta.get("manual_intervention", False))
    manual_edit_or_hold = bool(meta.get("manual_edit_or_hold", False))
    digital_zoom_ratio = float(meta.get("digital_zoom_ratio", 1.0))

    framing = evaluate_framing(tracking_frames, th)
    sm_audit = audit_agent_events(agent_events, route=route)
    manifest_res = audit_edit_manifest(
        edit_manifest,
        expected_task_id=task_id,
        run_dir=run_dir if verify_disk_files else None,
        th=th,
    )

    # Video decodability & duration gate
    video_issues: List[str] = []
    video_passed = True
    if video_probe is not None:
        if not video_probe.get("decodable"):
            video_passed = False
            video_issues.append(f"Final output video is not decodable: {video_probe.get('error', 'unknown')}")
        else:
            dur = float(video_probe.get("duration_sec", 0.0))
            if dur < th.clip_min_duration_sec or dur > th.clip_max_duration_sec:
                video_passed = False
                video_issues.append(
                    f"Final output duration {dur:.2f}s outside required [{th.clip_min_duration_sec:.0f}s, {th.clip_max_duration_sec:.0f}s]."
                )

    disqualifiers: List[str] = []
    if mode != "real_device":
        disqualifiers.append("Execution mode is simulation (cannot substitute for real hardware acceptance).")
    if compute_device == "desktop_pc":
        disqualifiers.append("Edge vision ran on desktop_pc (cannot substitute for Qualcomm mobile on-device acceptance).")
    if manual_intervention or manual_edit_or_hold:
        disqualifiers.append("Manual intervention / manual editing / hand-holding camera recorded — round does not count as autonomous success.")
    if digital_zoom_ratio > th.max_digital_zoom_ratio:
        disqualifiers.append(
            f"Digital zoom/crop ratio {digital_zoom_ratio:.2f}x exceeds {th.max_digital_zoom_ratio:.2f}x — suspected crop masquerading as viewpoint change."
        )
    if manifest_res.get("old_clip_reuse_detected"):
        disqualifiers.append("Old clip reuse detected in edit manifest — round disqualified.")

    all_issues: List[str] = (
        disqualifiers
        + video_issues
        + framing.get("issues", [])
        + [v["message"] for v in sm_audit.get("violations", [])]
        + manifest_res.get("issues", [])
    )

    checks_summary = {
        "real_hardware": mode == "real_device",
        "on_device_edge": compute_device != "desktop_pc",
        "autonomous_no_manual": not (manual_intervention or manual_edit_or_hold),
        "no_crop_cheat": digital_zoom_ratio <= th.max_digital_zoom_ratio,
        "video_decodable_and_duration": video_passed,
        "center_60x60_hit_ge_80pct": bool(framing["center_hit_pass"]),
        "front_readable_ge_2s": bool(framing["front_readable_pass"]),
        "side_readable_ge_2s": bool(framing["side_readable_pass"]),
        "state_machine_compliant": bool(sm_audit["passed"]),
        "manifest_traceable": bool(manifest_res["passed"]),
    }

    overall_pass = all(checks_summary.values())

    return {
        "task_id": task_id,
        "route": route,
        "strategy": strategy,
        "product_box_id": product_box,
        "execution_mode": mode,
        "compute_device": compute_device,
        "manual_intervention": manual_intervention or manual_edit_or_hold,
        "run_dir": run_dir or "",
        "overall_pass": overall_pass,
        "checks": checks_summary,
        "disqualifiers": disqualifiers,
        "issues": all_issues,
        "video_probe": video_probe or {},
        "video_visual": video_visual or {},
        "framing": framing,
        "state_machine": sm_audit,
        "manifest": manifest_res,
    }


def evaluate_run_directory(
    run_dir: str,
    th: AcceptanceThresholds = DEFAULT_THRESHOLDS,
) -> Dict[str, Any]:
    """Evaluate a physical run directory on disk (reads real MP4s with ffprobe/ffmpeg)."""
    meta_path = os.path.join(run_dir, "run_meta.json")
    events_path = os.path.join(run_dir, "agent_events.json")
    manifest_path = os.path.join(run_dir, "edit_manifest.json")
    track_csv = os.path.join(run_dir, "tracking_frames.csv")
    track_json = os.path.join(run_dir, "tracking_frames.json")

    meta = _read_json(meta_path) if os.path.isfile(meta_path) else {"task_id": os.path.basename(run_dir)}
    events = _read_json(events_path) if os.path.isfile(events_path) else []
    manifest = _read_json(manifest_path) if os.path.isfile(manifest_path) else {}

    frames: List[Dict[str, Any]] = []
    if os.path.isfile(track_csv):
        frames = load_tracking_frames(track_csv)
    elif os.path.isfile(track_json):
        frames = load_tracking_frames(track_json)

    output_rel = manifest.get("output_path") or "final_output.mp4"
    output_abs = output_rel if os.path.isabs(output_rel) else os.path.join(run_dir, output_rel)
    v_probe = probe_video(output_abs)
    v_visual = (
        sample_video_sharpness_and_fingerprint(output_abs, sample_fps=2.0)
        if v_probe.get("decodable")
        else {}
    )

    return evaluate_run_payload(
        meta=meta,
        tracking_frames=frames,
        agent_events=events,
        edit_manifest=manifest,
        video_probe=v_probe,
        video_visual=v_visual,
        run_dir=run_dir,
        verify_disk_files=True,
        th=th,
    )


def evaluate_blind_test_suite(
    run_reports: List[Dict[str, Any]],
    th: AcceptanceThresholds = DEFAULT_THRESHOLDS,
) -> Dict[str, Any]:
    """Aggregate 5-round blind test with strict raw denominator, duplicate-directory, and anti-replay hash checks."""
    seen_dirs = set()
    seen_task_ids = set()
    seen_sha256: Dict[str, str] = {}
    seen_visual_fp: Dict[str, str] = {}

    audited_rounds: List[Dict[str, Any]] = []
    pass_count = 0
    intervention_count = 0
    replay_flags: List[str] = []

    for idx, rep in enumerate(run_reports):
        r = json.loads(json.dumps(rep))  # deep copy so caller data is untouched
        round_no = idx + 1
        tid = r.get("task_id", f"ROUND_{round_no}")
        rdir = os.path.normpath(r.get("run_dir", "")) if r.get("run_dir") else ""
        sha = (r.get("video_probe") or {}).get("sha256", "")
        vfp = (r.get("video_visual") or {}).get("visual_fingerprint", "")

        extra_flags: List[str] = []
        if tid in seen_task_ids:
            extra_flags.append(f"Duplicate task_id '{tid}' across blind-test rounds (must start from fresh task_id).")
        seen_task_ids.add(tid)

        if rdir and rdir in seen_dirs:
            extra_flags.append(f"Reused directory '{rdir}' (must start each round from a fresh directory).")
        if rdir:
            seen_dirs.add(rdir)

        if sha and sha in seen_sha256:
            extra_flags.append(
                f"ANTI-REPLAY VIOLATION: identical MP4 SHA-256 hash matches earlier round '{seen_sha256[sha]}'!"
            )
        elif sha:
            seen_sha256[sha] = tid

        if vfp and vfp in seen_visual_fp:
            extra_flags.append(
                f"ANTI-REPLAY VIOLATION: visual frame fingerprint matches earlier round '{seen_visual_fp[vfp]}' (suspected re-encoded duplicate)!"
            )
        elif vfp:
            seen_visual_fp[vfp] = tid

        if extra_flags:
            r["overall_pass"] = False
            r["disqualifiers"] = list(r.get("disqualifiers", [])) + extra_flags
            r["issues"] = list(r.get("issues", [])) + extra_flags
            replay_flags.extend([f"[Round {round_no} / {tid}] {m}" for m in extra_flags])

        if r.get("manual_intervention"):
            intervention_count += 1
        if r.get("overall_pass"):
            pass_count += 1

        r["round_index"] = round_no
        audited_rounds.append(r)

    raw_denominator = len(audited_rounds)
    pass_rate = (pass_count / raw_denominator) if raw_denominator > 0 else 0.0
    suite_passed = (
        raw_denominator >= th.blind_test_total_rounds
        and pass_count >= th.blind_test_min_passes
        and len(replay_flags) == 0
    )

    return {
        "raw_denominator": raw_denominator,
        "required_rounds": th.blind_test_total_rounds,
        "required_passes": th.blind_test_min_passes,
        "pass_count": pass_count,
        "fail_count": raw_denominator - pass_count,
        "manual_intervention_count": intervention_count,
        "pass_rate": round(pass_rate, 4),
        "anti_replay_clean": len(replay_flags) == 0,
        "replay_violations": replay_flags,
        "suite_passed": suite_passed,
        "rounds": audited_rounds,
    }
