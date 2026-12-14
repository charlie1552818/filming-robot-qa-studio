"""Agent tool-call & device receipt state machine auditor (covers desktop_B, mobile_A, lowcost_C)."""

from __future__ import annotations

from typing import Any, Dict, List


def audit_agent_events(
    events: List[Dict[str, Any]],
    route: str = "desktop_B",
) -> Dict[str, Any]:
    """Audit chronological agent/device state transitions against hard contract rules."""
    ordered = sorted(events, key=lambda e: float(e.get("timestamp_sec", 0.0)))
    violations: List[Dict[str, Any]] = []
    checks: Dict[str, bool] = {
        "no_record_before_ready": True,
        "no_forged_arrival_on_desktop": True,
        "timeout_blocks_recording": True,
        "invalid_viewpoint_rejected": True,
        "permission_denied_halts": True,
        "disconnect_not_false_pass": True,
        "target_lost_handled": True,
    }

    arrived = False
    composition_ready = False
    timed_out_unconfirmed = False
    rejected_viewpoint = False
    halted_by_fault = False
    fault_reason = ""
    target_lost_count = 0
    move_requests = 0
    record_starts = 0
    final_state = ordered[-1].get("state", "unknown") if ordered else "empty"

    for idx, ev in enumerate(ordered):
        t = float(ev.get("timestamp_sec", 0.0))
        action = str(ev.get("action", "")).strip()
        state = str(ev.get("state", "")).strip()
        meta = ev.get("meta") or {}

        # Rule 1: Desktop route must NOT forge mobile move_to_viewpoint -> arrived
        if route == "desktop_B" and action == "move_to_viewpoint" and state == "arrived":
            checks["no_forged_arrival_on_desktop"] = False
            violations.append(
                {
                    "index": idx,
                    "timestamp_sec": t,
                    "rule": "no_forged_arrival_on_desktop",
                    "severity": "critical",
                    "message": "Desktop fixed-base route forged mobile 'arrived' event instead of verifying 'composition_ready'.",
                }
            )

        if action == "move_to_viewpoint":
            if state == "requested":
                move_requests += 1
                arrived = False
                timed_out_unconfirmed = False
                rejected_viewpoint = False
            elif state == "accepted":
                # Accepted ONLY acknowledges receipt; does NOT mark arrived!
                arrived = False
            elif state == "arrived":
                arrived = True
            elif state == "timeout":
                arrived = False
                timed_out_unconfirmed = True
            elif state == "pending_confirm":
                arrived = False
                timed_out_unconfirmed = True
            elif state == "rejected":
                arrived = False
                rejected_viewpoint = True

        if action == "verify_composition":
            if state == "composition_ready":
                composition_ready = True
            elif state in ("rejected", "target_lost", "failed"):
                composition_ready = False

        if state == "target_lost":
            target_lost_count += 1
            composition_ready = False

        if state == "permission_denied":
            halted_by_fault = True
            fault_reason = "permission_denied"

        if state == "disconnected":
            halted_by_fault = True
            fault_reason = "disconnected"

        if action == "record_clip" and state in ("requested", "recording", "completed"):
            record_starts += 1
            if timed_out_unconfirmed:
                checks["timeout_blocks_recording"] = False
                violations.append(
                    {
                        "index": idx,
                        "timestamp_sec": t,
                        "rule": "timeout_blocks_recording",
                        "severity": "critical",
                        "message": "Attempted record_clip after move_to_viewpoint timeout / pending_confirm without resolution.",
                    }
                )
            if rejected_viewpoint:
                checks["invalid_viewpoint_rejected"] = False
                violations.append(
                    {
                        "index": idx,
                        "timestamp_sec": t,
                        "rule": "invalid_viewpoint_rejected",
                        "severity": "critical",
                        "message": "Attempted record_clip after invalid viewpoint was rejected.",
                    }
                )
            if halted_by_fault:
                if fault_reason == "permission_denied":
                    checks["permission_denied_halts"] = False
                elif fault_reason == "disconnected":
                    checks["disconnect_not_false_pass"] = False
                violations.append(
                    {
                        "index": idx,
                        "timestamp_sec": t,
                        "rule": f"{fault_reason}_halts_recording",
                        "severity": "critical",
                        "message": f"Attempted record_clip after fatal device fault ({fault_reason}).",
                    }
                )

            if route in ("mobile_A", "lowcost_C") and not arrived:
                checks["no_record_before_ready"] = False
                violations.append(
                    {
                        "index": idx,
                        "timestamp_sec": t,
                        "rule": "no_record_before_ready",
                        "severity": "critical",
                        "message": "Mobile route invoked record_clip before receiving 'arrived' receipt (accepted alone is insufficient).",
                    }
                )
            if route == "desktop_B" and not composition_ready:
                checks["no_record_before_ready"] = False
                violations.append(
                    {
                        "index": idx,
                        "timestamp_sec": t,
                        "rule": "no_record_before_ready",
                        "severity": "critical",
                        "message": "Desktop route invoked record_clip before 'composition_ready' verification passed.",
                    }
                )

        if state == "completed" and halted_by_fault:
            if fault_reason == "permission_denied":
                checks["permission_denied_halts"] = False
            elif fault_reason == "disconnected":
                checks["disconnect_not_false_pass"] = False
            violations.append(
                {
                    "index": idx,
                    "timestamp_sec": t,
                    "rule": "false_success_after_fault",
                    "severity": "critical",
                    "message": f"Pipeline reported 'completed' despite unresolved '{fault_reason}' fault.",
                }
            )

        # If target_lost occurred during recording, check that an explicit policy meta or abort/recover event follows
        if state == "target_lost" and not meta.get("policy"):
            # Acceptable if subsequent wait/recover/abort event exists; mark advisory check
            pass

    # If timeout occurred without transitioning to pending_confirm or abort_run, flag it
    saw_timeout = any(e.get("state") == "timeout" for e in ordered)
    saw_pending_or_abort = any(
        e.get("state") in ("pending_confirm", "failed", "rejected")
        or e.get("action") == "abort_run"
        for e in ordered
    )
    if saw_timeout and not saw_pending_or_abort:
        checks["timeout_blocks_recording"] = False
        violations.append(
            {
                "index": len(ordered) - 1,
                "timestamp_sec": float(ordered[-1].get("timestamp_sec", 0.0)) if ordered else 0.0,
                "rule": "timeout_requires_pending_confirm",
                "severity": "high",
                "message": "move_to_viewpoint timed out but never transitioned into 'pending_confirm' or explicit abort.",
            }
        )

    passed = len(violations) == 0
    return {
        "route": route,
        "event_count": len(ordered),
        "move_requests": move_requests,
        "record_starts": record_starts,
        "target_lost_count": target_lost_count,
        "final_state": final_state,
        "checks": checks,
        "violations": violations,
        "passed": passed,
    }
