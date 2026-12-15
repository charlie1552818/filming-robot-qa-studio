"""Automated unit & end-to-end verification tests for Filming Robot QA Studio backend."""

from __future__ import annotations

import os
import shutil
import tempfile
import unittest

from backend.comparison import compare_strategies
from backend.demo_generator import generate_demo_suite
from backend.evaluator import (
    evaluate_blind_test_suite,
    evaluate_run_directory,
    evaluate_run_payload,
)
from backend.manifest_audit import audit_edit_manifest
from backend.state_machine_audit import audit_agent_events


def _clean_frames(n: int = 120, dt: float = 0.1, in_center: bool = True, sharp: float = 95.0):
    frames = []
    for i in range(n):
        t = i * dt
        role = "front_logo" if t < 5.5 else ("transition" if t < 6.5 else "right_texture")
        frames.append(
            {
                "timestamp_sec": t,
                "frame_idx": i,
                "frame_width": 1920,
                "frame_height": 1080,
                "visible": True,
                "bbox_x": 760.0 if in_center else 50.0,
                "bbox_y": 390.0 if in_center else 40.0,
                "bbox_w": 400.0,
                "bbox_h": 300.0,
                "center_x": 960.0 if in_center else 180.0,
                "center_y": 540.0 if in_center else 120.0,
                "confidence": 0.92,
                "track_id": "target_01",
                "view_label": role,
                "sharpness": sharp if role != "transition" else 30.0,
                "readable": role != "transition" and sharp >= 45.0,
            }
        )
    return frames


class TestFilmingRobotQA(unittest.TestCase):
    def test_state_machine_desktop_forged_arrival_blocked(self) -> None:
        events = [
            {"timestamp_sec": 0.0, "action": "move_to_viewpoint", "state": "arrived"},
            {"timestamp_sec": 0.5, "action": "record_clip", "state": "recording"},
        ]
        res = audit_agent_events(events, route="desktop_B")
        self.assertFalse(res["passed"])
        self.assertFalse(res["checks"]["no_forged_arrival_on_desktop"])

    def test_state_machine_mobile_timeout_blocks_record(self) -> None:
        events = [
            {"timestamp_sec": 0.0, "action": "move_to_viewpoint", "state": "requested"},
            {"timestamp_sec": 0.2, "action": "move_to_viewpoint", "state": "accepted"},
            {"timestamp_sec": 5.2, "action": "move_to_viewpoint", "state": "timeout"},
            {"timestamp_sec": 5.3, "action": "move_to_viewpoint", "state": "pending_confirm"},
            {"timestamp_sec": 6.0, "action": "record_clip", "state": "recording"},
        ]
        res = audit_agent_events(events, route="mobile_A")
        self.assertFalse(res["passed"])
        self.assertFalse(res["checks"]["timeout_blocks_recording"])

    def test_state_machine_mobile_accepted_alone_not_enough(self) -> None:
        events = [
            {"timestamp_sec": 0.0, "action": "move_to_viewpoint", "state": "requested"},
            {"timestamp_sec": 0.2, "action": "move_to_viewpoint", "state": "accepted"},
            {"timestamp_sec": 0.4, "action": "record_clip", "state": "recording"},
        ]
        res = audit_agent_events(events, route="mobile_A")
        self.assertFalse(res["passed"])
        self.assertFalse(res["checks"]["no_record_before_ready"])

    def test_state_machine_mobile_clean_pass(self) -> None:
        events = [
            {"timestamp_sec": 0.0, "action": "move_to_viewpoint", "state": "requested"},
            {"timestamp_sec": 0.2, "action": "move_to_viewpoint", "state": "accepted"},
            {"timestamp_sec": 2.1, "action": "move_to_viewpoint", "state": "arrived"},
            {"timestamp_sec": 2.3, "action": "record_clip", "state": "recording"},
            {"timestamp_sec": 8.3, "action": "stop_record", "state": "stopped"},
        ]
        res = audit_agent_events(events, route="mobile_A")
        self.assertTrue(res["passed"])

    def test_manifest_detects_old_clip_reuse(self) -> None:
        manifest = {
            "task_id": "20261228_B_RUN005",
            "output_path": "final_output.mp4",
            "clips": [
                {
                    "clip_id": "C01",
                    "source_task_id": "20261228_B_RUN001",
                    "source_file": "raw_clips/old.mp4",
                    "view_role": "front_logo",
                    "start_sec": 0.0,
                    "end_sec": 6.0,
                    "reason": "reused old clip",
                },
                {
                    "clip_id": "C02",
                    "source_task_id": "20261228_B_RUN005",
                    "source_file": "raw_clips/side.mp4",
                    "view_role": "right_texture",
                    "start_sec": 0.0,
                    "end_sec": 6.0,
                    "reason": "new side clip",
                },
            ],
        }
        res = audit_edit_manifest(manifest, expected_task_id="20261228_B_RUN005")
        self.assertFalse(res["passed"])
        self.assertTrue(res["old_clip_reuse_detected"])

    def test_anti_replay_catches_same_video_replayed_five_times(self) -> None:
        """Directly validates QA defense: playing the exact same video 5 times CANNOT count as 5 successes."""
        rounds = []
        for i in range(1, 6):
            rep = evaluate_run_payload(
                meta={
                    "task_id": f"20261228_B_CHEAT00{i}",
                    "route": "desktop_B",
                    "execution_mode": "real_device",
                    "compute_device": "qualcomm_mobile",
                },
                tracking_frames=_clean_frames(),
                agent_events=[
                    {"timestamp_sec": 0.0, "action": "verify_composition", "state": "composition_ready"},
                    {"timestamp_sec": 0.5, "action": "record_clip", "state": "recording"},
                ],
                edit_manifest={
                    "task_id": f"20261228_B_CHEAT00{i}",
                    "output_path": "final_output.mp4",
                    "clips": [
                        {
                            "clip_id": "C1",
                            "source_task_id": f"20261228_B_CHEAT00{i}",
                            "source_file": "raw/f.mp4",
                            "view_role": "front_logo",
                            "start_sec": 0.0,
                            "end_sec": 6.0,
                            "reason": "front",
                        },
                        {
                            "clip_id": "C2",
                            "source_task_id": f"20261228_B_CHEAT00{i}",
                            "source_file": "raw/s.mp4",
                            "view_role": "right_texture",
                            "start_sec": 0.0,
                            "end_sec": 6.0,
                            "reason": "side",
                        },
                    ],
                },
                video_probe={"decodable": True, "duration_sec": 12.0, "sha256": "SAME_SHA256_REPLAYED"},
                video_visual={"visual_fingerprint": "SAME_VISUAL_FP"},
                run_dir=f"/tmp/cheat_{i}",
            )
            rounds.append(rep)

        suite = evaluate_blind_test_suite(rounds)
        self.assertFalse(suite["suite_passed"])
        self.assertFalse(suite["anti_replay_clean"])
        self.assertEqual(suite["raw_denominator"], 5)
        self.assertEqual(suite["pass_count"], 1)  # Only 1st distinct clip passes; rounds 2..5 disqualified!

    def test_false_positive_completion_detected_when_model_claims_success(self) -> None:
        """Verifies planning/verification/completion separation: claiming completed despite drift is flagged as FP."""
        rep = evaluate_run_payload(
            meta={
                "task_id": "20261228_B_FP001",
                "route": "desktop_B",
                "execution_mode": "real_device",
                "capture_source": "smartphone_camera",
                "compute_device": "qualcomm_mobile",
                "model_claimed_success": True,
                "end_to_end_latency_ms": 15200.0,
            },
            tracking_frames=_clean_frames(in_center=False),
            agent_events=[
                {"timestamp_sec": 0.0, "action": "verify_composition", "state": "composition_ready"},
                {"timestamp_sec": 0.5, "action": "record_clip", "state": "recording"},
                {"timestamp_sec": 14.5, "action": "verify_outcome", "state": "verified_fail"},
                {"timestamp_sec": 15.2, "action": "edit_clip", "state": "completed"},
            ],
            edit_manifest={
                "task_id": "20261228_B_FP001",
                "output_path": "final_output.mp4",
                "clips": [
                    {
                        "clip_id": "C1",
                        "source_task_id": "20261228_B_FP001",
                        "source_file": "raw/f.mp4",
                        "view_role": "front_logo",
                        "start_sec": 0.0,
                        "end_sec": 6.0,
                        "reason": "front",
                    },
                    {
                        "clip_id": "C2",
                        "source_task_id": "20261228_B_FP001",
                        "source_file": "raw/s.mp4",
                        "view_role": "right_texture",
                        "start_sec": 0.0,
                        "end_sec": 6.0,
                        "reason": "side",
                    },
                ],
            },
            video_probe={"decodable": True, "duration_sec": 12.0, "sha256": "UNIQUE_FP_SHA"},
        )
        self.assertFalse(rep["overall_pass"])
        self.assertTrue(rep["false_positive_completion"])
        self.assertFalse(rep["state_machine"]["checks"]["independent_outcome_consistent"])

    def test_serial_timeout_blocks_recording_and_tracks_recovery(self) -> None:
        bad_events = [
            {"timestamp_sec": 0.0, "action": "move_to_viewpoint", "state": "requested"},
            {"timestamp_sec": 1.2, "action": "move_to_viewpoint", "state": "serial_timeout"},
            {"timestamp_sec": 1.5, "action": "record_clip", "state": "recording"},
        ]
        bad_res = audit_agent_events(bad_events, route="desktop_B")
        self.assertFalse(bad_res["passed"])
        self.assertFalse(bad_res["checks"]["timeout_blocks_recording"])

        ok_events = [
            {"timestamp_sec": 0.0, "action": "verify_composition", "state": "composition_ready"},
            {"timestamp_sec": 2.0, "action": "verify_composition", "state": "target_lost", "meta": {"policy": "wait"}},
            {"timestamp_sec": 2.6, "action": "verify_composition", "state": "composition_ready", "meta": {"recovered": True}},
            {"timestamp_sec": 2.8, "action": "record_clip", "state": "recording"},
            {"timestamp_sec": 9.0, "action": "edit_clip", "state": "completed"},
        ]
        ok_res = audit_agent_events(ok_events, route="desktop_B")
        self.assertTrue(ok_res["passed"])
        self.assertEqual(ok_res["fault_events_count"], 1)
        self.assertEqual(ok_res["recovered_fault_count"], 1)
        self.assertEqual(ok_res["event_span_ms"], 9000.0)

    def test_end_to_end_real_ffmpeg_demo_generation_and_evaluation(self) -> None:
        tmp = tempfile.mkdtemp(prefix="qa_studio_test_")
        try:
            created = generate_demo_suite(tmp)
            blind_reports = [evaluate_run_directory(d) for d in created["blind_rounds"]]
            suite = evaluate_blind_test_suite(blind_reports)
            self.assertEqual(suite["raw_denominator"], 5)
            self.assertEqual(suite["pass_count"], 4)
            self.assertEqual(suite["false_positive_count"], 1)
            self.assertGreater(suite["latency_ms"]["p50"], 0.0)
            self.assertGreaterEqual(suite["latency_ms"]["p95"], suite["latency_ms"]["p50"])
            self.assertTrue(suite["anti_replay_clean"])
            self.assertTrue(suite["suite_passed"])

            comp_reports = [evaluate_run_directory(d) for d in created["comparison_runs"]]
            comp = compare_strategies(comp_reports)
            self.assertEqual(comp["total_runs_audited"], 10)
            self.assertEqual(comp["real_runs_count"], 8)
            self.assertEqual(comp["simulation_runs_count"], 2)
            self.assertEqual(len(comp["strategies"]), 3)
            self.assertEqual(len(comp["capture_sources"]), 2)
            self.assertEqual(len(comp["execution_modes"]), 2)
            sim_mode = next(m for m in comp["execution_modes"] if m["execution_mode"] == "simulation")
            self.assertEqual(sim_mode["pass_count"], 0)  # Simulation NEVER counts as real-hardware pass!
            self.assertEqual(sim_mode["logic_pass_count"], 2)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
