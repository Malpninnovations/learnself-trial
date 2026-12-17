from datetime import datetime, timedelta, timezone

import pytest

from learnself_engine import (CONFLICTING, DEMONSTRATED, INSUFFICIENT, NEEDS_PRACTICE,
                              Evidence, fuse_topic, fuse_unit, student_summary)
from learnself_engine.fusion import score_kinds
from learnself_engine.metrics import brier_score, calibration_error, cohen_kappa, flag_rates

NOW = datetime(2026, 10, 30, tzinfo=timezone.utc)


def ev(kind, value, days_ago=0, conf=0.8, source="lab_record"):
    return Evidence(kind, value, NOW - timedelta(days=days_ago), conf, source)


def test_demonstrated_when_kinds_agree():
    r = fuse_topic([ev("correctness", 0.9), ev("explanation", 0.85, source="case_note"), ev("build", 0.8, source="build")], NOW)
    assert r.outcome == DEMONSTRATED


def test_fix1_conflicting_evidence_exists():
    # Haemophilia example: lab record explains the cascade, case note gets BT/CT wrong
    r = fuse_topic([ev("explanation", 0.9), ev("correctness", 0.2, source="case_note")], NOW)
    assert r.outcome == CONFLICTING


def test_fix2_low_scores_are_not_insufficient():
    r = fuse_topic([ev("correctness", 0.5), ev("explanation", 0.5)], NOW)
    assert r.outcome == NEEDS_PRACTICE


def test_fix2_insufficient_means_too_little_evidence():
    assert fuse_topic([ev("correctness", 1.0)], NOW).outcome == INSUFFICIENT
    assert fuse_topic([], NOW).outcome == INSUFFICIENT


def test_fix3_gains_and_losses_do_not_cancel():
    # Old failure 120 days ago, recent success: recent evidence must dominate.
    items = [ev("correctness", 0.0, days_ago=120), ev("correctness", 1.0, days_ago=0)]
    (k,) = score_kinds(items, NOW)
    assert k.score > 0.75
    # And the reverse: old success, recent failure -> low score.
    items = [ev("correctness", 1.0, days_ago=120), ev("correctness", 0.0, days_ago=0)]
    (k,) = score_kinds(items, NOW)
    assert k.score < 0.25


def test_fix3_old_evidence_alone_fades_to_insufficient():
    r = fuse_topic([ev("correctness", 1.0, days_ago=400), ev("explanation", 1.0, days_ago=400)], NOW)
    assert r.outcome == INSUFFICIENT


def test_fix4_unknown_is_not_zero():
    with_unknown = fuse_topic([ev("correctness", 0.9), ev("explanation", 0.9), ev("transfer", None)], NOW)
    assert with_unknown.outcome == DEMONSTRATED
    assert all(k.kind != "transfer" for k in with_unknown.kinds)


def test_right_answers_alone_are_not_mastery():
    # fix 6: no explanation or build yet is missing evidence, not weak understanding
    r = fuse_topic([ev("correctness", 0.95), ev("misconception", 1.0)], NOW)
    assert r.outcome == INSUFFICIENT


def test_fix6_own_incomplete_work_never_counts_against():
    # guide marked the practical well; the student's own write-up is middling: not "needs practice"
    r = fuse_topic([ev("correctness", 0.9, source="teacher_mark"), ev("explanation", 0.6),
                    ev("build", 0.7, source="build")], NOW)
    assert r.outcome != NEEDS_PRACTICE


def test_fix6_low_guide_mark_still_needs_practice():
    r = fuse_topic([ev("correctness", 0.4, source="teacher_mark"), ev("explanation", 0.8)], NOW)
    assert r.outcome == NEEDS_PRACTICE


def test_rejects_bad_input():
    with pytest.raises(ValueError):
        Evidence("quiz", 1.0, NOW)
    with pytest.raises(ValueError):
        Evidence("correctness", 1.5, NOW)


def test_unit_rollup():
    assert fuse_unit([DEMONSTRATED, DEMONSTRATED, CONFLICTING]) == CONFLICTING
    assert fuse_unit([DEMONSTRATED] * 4 + [NEEDS_PRACTICE]) == DEMONSTRATED
    assert fuse_unit([DEMONSTRATED, NEEDS_PRACTICE, NEEDS_PRACTICE]) == NEEDS_PRACTICE
    assert fuse_unit([INSUFFICIENT, INSUFFICIENT, DEMONSTRATED]) == INSUFFICIENT
    assert fuse_unit([]) is None


def test_student_summary_hides_internals():
    r = fuse_topic([ev("correctness", 0.9), ev("explanation", 0.9, source="case_note")], NOW)
    text = student_summary(r)
    assert text.startswith("You've shown this.")
    for hidden in ("method", "T2", "score", "engine", "type"):
        assert hidden not in text


def test_metrics():
    assert brier_score([1.0, 0.0], [1, 0]) == 0
    assert brier_score([0.5], [1]) == 0.25
    assert calibration_error([0.8] * 10, [1] * 8 + [0] * 2) == pytest.approx(0.0)
    assert cohen_kappa(["a", "b", "a", "b"], ["a", "b", "a", "b"]) == 1.0
    assert cohen_kappa(["a", "a", "b", "b"], ["a", "b", "a", "b"]) == pytest.approx(0.0)
    assert flag_rates([CONFLICTING, DEMONSTRATED, INSUFFICIENT, DEMONSTRATED]) == {"conflicting": 0.25, "insufficient": 0.25}


def test_fix5_build_alone_is_not_judged():
    now = datetime(2026, 10, 31, tzinfo=timezone.utc)
    items = [Evidence("build", 0.7, now, 0.5, "build"), Evidence("explanation", 0.5, now, 0.3, "build")]
    assert fuse_topic(items, now).outcome == INSUFFICIENT


def test_fix5_build_with_teacher_mark_is_judged():
    now = datetime(2026, 10, 31, tzinfo=timezone.utc)
    items = [Evidence("build", 0.7, now, 0.5, "build"), Evidence("correctness", 0.5, now, 0.8, "teacher_mark")]
    assert fuse_topic(items, now).outcome == NEEDS_PRACTICE
