"""Arrival-Log Discrete-Event Waiting-Time Simulator (FCFS vs Priority Scheduling).

EXPLICIT TRANSPARENCY:
- Distinguishes SIMULATED ESTIMATES (computed by replaying an arrival log under
  FCFS vs Priority scheduling) from MEASURED LIVE RESULTS (queried from real
  PostgreSQL `queue_entries`).
- Never fabricates or hardcodes performance improvements.
"""

from datetime import timezone
import heapq
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.queue_entry import QueueEntry
from app.schemas.analytics import WaitingTimeComparisonOut, WaitingTimeMetrics
from data.generate_synthetic_data import generate_datasets


def _simulate_queue(
    df: pd.DataFrame,
    *,
    num_rooms: int,
    use_priority: bool,
    policy_name: str,
) -> WaitingTimeMetrics:
    # Sort input log chronologically by arrival_minute, tie-breaking by original sequence
    records = df.sort_values(by=["arrival_minute", "arrival_seq"] if "arrival_seq" in df.columns else ["arrival_minute"]).to_dict("records")
    n = len(records)
    if n == 0:
        return WaitingTimeMetrics(
            policy_name=policy_name,
            total_cases=0,
            avg_wait_minutes=0.0,
            median_wait_minutes=0.0,
            max_wait_minutes=0.0,
            emergency_avg_wait_minutes=0.0,
            emergency_median_wait_minutes=0.0,
            emergency_max_wait_minutes=0.0,
            p95_wait_minutes=0.0,
        )

    # Track when each consultation room becomes available
    room_free_times = [0.0] * max(1, num_rooms)
    heapq.heapify(room_free_times)

    # Waiting heap stores: (priority_key, arrival_minute, seq, service_duration, true_level)
    waiting_heap: list[tuple[int, float, int, float, int]] = []
    idx = 0
    all_waits: list[float] = []
    emerg_waits: list[float] = []

    while idx < n or waiting_heap:
        if not waiting_heap:
            next_arrival = float(records[idx]["arrival_minute"])
            earliest_room = heapq.heappop(room_free_times)
            start_clock = max(next_arrival, earliest_room)
            heapq.heappush(room_free_times, start_clock)
        else:
            start_clock = room_free_times[0]

        # Enqueue everyone who has arrived up to current decision time
        while idx < n and float(records[idx]["arrival_minute"]) <= max(start_clock, room_free_times[0]):
            rec = records[idx]
            arr = float(rec["arrival_minute"])
            lvl = int(rec["true_triage_level"])
            dur = float(rec["consultation_duration_min"])
            prio = lvl if use_priority else 1
            heapq.heappush(waiting_heap, (prio, arr, idx, dur, lvl))
            idx += 1

        if not waiting_heap:
            continue

        earliest_room = heapq.heappop(room_free_times)
        _, arr_t, _, dur_t, lvl_t = heapq.heappop(waiting_heap)
        service_start = max(earliest_room, arr_t)
        wait_min = max(0.0, service_start - arr_t)

        all_waits.append(wait_min)
        if lvl_t in (1, 2):
            emerg_waits.append(wait_min)

        heapq.heappush(room_free_times, service_start + dur_t)

    arr_all = np.array(all_waits, dtype=float)
    arr_em = np.array(emerg_waits, dtype=float) if emerg_waits else np.array([0.0])

    return WaitingTimeMetrics(
        policy_name=policy_name,
        total_cases=n,
        avg_wait_minutes=round(float(np.mean(arr_all)), 2),
        median_wait_minutes=round(float(np.median(arr_all)), 2),
        max_wait_minutes=round(float(np.max(arr_all)), 2),
        emergency_avg_wait_minutes=round(float(np.mean(arr_em)), 2),
        emergency_median_wait_minutes=round(float(np.median(arr_em)), 2),
        emergency_max_wait_minutes=round(float(np.max(arr_em)), 2),
        p95_wait_minutes=round(float(np.percentile(arr_all, 95)), 2),
    )


def compute_measured_live_stats(db: Session) -> dict[str, Any]:
    """Compute actual measured queue wait times from persisted PostgreSQL queue entries."""
    entries = db.query(QueueEntry).all()
    if not entries:
        return {
            "source": "MEASURED_POSTGRESQL_LIVE_QUEUE",
            "completed_or_seen_count": 0,
            "currently_waiting_count": 0,
            "measured_avg_wait_minutes": None,
            "measured_emergency_avg_wait_minutes": None,
        }

    seen_waits: list[float] = []
    emerg_waits: list[float] = []
    waiting_count = 0

    for e in entries:
        if e.status == "WAITING":
            waiting_count += 1
        start_ref = e.consultation_started_at or e.completed_at
        if start_ref and e.queued_at:
            q_at = e.queued_at if e.queued_at.tzinfo else e.queued_at.replace(tzinfo=timezone.utc)
            s_at = start_ref if start_ref.tzinfo else start_ref.replace(tzinfo=timezone.utc)
            w_min = max(0.0, (s_at - q_at).total_seconds() / 60.0)
            seen_waits.append(w_min)
            if e.is_emergency or e.priority_level <= 2:
                emerg_waits.append(w_min)

    return {
        "source": "MEASURED_POSTGRESQL_LIVE_QUEUE",
        "completed_or_seen_count": len(seen_waits),
        "currently_waiting_count": waiting_count,
        "measured_avg_wait_minutes": round(float(np.mean(seen_waits)), 2) if seen_waits else None,
        "measured_emergency_avg_wait_minutes": round(float(np.mean(emerg_waits)), 2) if emerg_waits else None,
    }


def compare_waiting_times(
    db: Session,
    *,
    arrival_log_path: Path | None = None,
    arrival_log_name: str = "synthetic_arrival_log.csv",
    num_consultation_rooms: int = 4,
    is_supplied_official_log: bool = False,
) -> WaitingTimeComparisonOut:
    settings = get_settings()
    data_dir = settings.data_dir
    log_path = arrival_log_path or (data_dir / "synthetic_arrival_log.csv")

    if not log_path.exists():
        generate_datasets(data_dir)

    df = pd.read_csv(log_path)

    fcfs = _simulate_queue(
        df,
        num_rooms=num_consultation_rooms,
        use_priority=False,
        policy_name="FCFS Baseline (First-Come-First-Served)",
    )
    prio = _simulate_queue(
        df,
        num_rooms=num_consultation_rooms,
        use_priority=True,
        policy_name="Priority-Based Scheduling (FIFO within priority)",
    )

    overall_diff = round(fcfs.avg_wait_minutes - prio.avg_wait_minutes, 2)
    overall_pct = round((overall_diff / fcfs.avg_wait_minutes) * 100.0, 2) if fcfs.avg_wait_minutes > 0 else 0.0

    em_diff = round(fcfs.emergency_avg_wait_minutes - prio.emergency_avg_wait_minutes, 2)
    em_pct = (
        round((em_diff / fcfs.emergency_avg_wait_minutes) * 100.0, 2)
        if fcfs.emergency_avg_wait_minutes > 0
        else 0.0
    )

    disclaimer = (
        "SIMULATED ESTIMATE from supplied OPD arrival log under discrete-event replay "
        f"({num_consultation_rooms} consultation rooms). Live system measurements are reported separately."
        if is_supplied_official_log
        else (
            f"SIMULATED ESTIMATE on synthetic development arrival log ({num_consultation_rooms} rooms) because no "
            "hospital arrival log was supplied. Live PostgreSQL queue measurements are reported separately."
        )
    )

    return WaitingTimeComparisonOut(
        arrival_log_name=arrival_log_name,
        is_simulated=True,
        simulation_disclaimer=disclaimer,
        num_consultation_rooms=num_consultation_rooms,
        fcfs_baseline=fcfs,
        priority_scheduling=prio,
        overall_avg_reduction_minutes=overall_diff,
        overall_avg_reduction_pct=overall_pct,
        emergency_avg_reduction_minutes=em_diff,
        emergency_avg_reduction_pct=em_pct,
        measured_live_stats=compute_measured_live_stats(db),
    )
