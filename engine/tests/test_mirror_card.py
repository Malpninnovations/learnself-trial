"""The mirror card: plain words, a reason, and one next step. Never scores or method names."""
import json
import re
from datetime import datetime, timedelta, timezone

from learnself_engine import Evidence, fuse_topic, student_detail

NOW = datetime(2026, 10, 31, tzinfo=timezone.utc)


def ev(kind, value, days_ago=0, conf=0.8, source="lab_record", label=None):
    return Evidence(kind, value, NOW - timedelta(days=days_ago), conf, source, label)


def card(items):
    return student_detail(fuse_topic(items, NOW), items)


def no_numbers_or_methods(c):
    text = json.dumps({k: v for k, v in c.items() if k != "seen"} | {"seen": [s["label"] + " ".join(s["kinds"]) for s in c["seen"]]})
    assert not re.search(r"\d\.\d|%|score|weight|threshold|method|confidence", text, re.I), text


def test_only_own_submissions_asks_for_a_marked_practical():
    c = card([ev("build", 0.5, source="build", label="Buffer demo")])
    assert "hasn't marked" in c["why"] and c["next"]["action"] == "lab"
    assert c["seen"][0]["label"] == "Buffer demo"
    no_numbers_or_methods(c)


def test_missing_explanation_points_to_revising_the_build():
    items = [ev("correctness", 0.9, source="teacher_mark", label="BP103P Exp 3: Buffers"),
             ev("build", 0.7, source="build", label="Buffer demo")]
    r = fuse_topic(items, NOW)
    c = student_detail(r, items)
    assert c["why"] and c["next"]["action"] in ("revise_build", "build", "project")
    no_numbers_or_methods(c)


def test_low_guide_mark_names_the_practical():
    items = [ev("correctness", 0.4, source="teacher_mark", label="BP103P Exp 5: Coating"),
             ev("explanation", 0.6, source="lab_record", label="BP103P Exp 5: Coating"),
             ev("build", 0.7, source="build", label="Coating poster")]
    r = fuse_topic(items, NOW)
    assert r.outcome == "needs_practice"
    c = student_detail(r, items)
    assert "BP103P Exp 5: Coating" in c["why"] and c["next"]["action"] == "ask_guide"
    # lab explanation and guide mark on the same record show as one line
    assert [s["label"] for s in c["seen"]].count("BP103P Exp 5: Coating") == 1
    no_numbers_or_methods(c)


def test_short_explanation_is_named():
    items = [ev("correctness", 0.9, source="teacher_mark", label="Exp 2"),
             ev("explanation", 0.3, source="lab_record", label="Exp 2")]
    r = fuse_topic(items, NOW)
    c = student_detail(r, items)
    assert r.outcome in ("needs_practice", "conflicting")
    assert c["next"]["action"] in ("build", "revise_build", "ask_guide")
    no_numbers_or_methods(c)


def test_conflicting_says_what_disagrees():
    items = [ev("explanation", 0.9, label="Case 1"), ev("correctness", 0.2, source="case_note", label="Case 2")]
    c = card(items)
    assert "strong, but" in c["why"] and c["next"]["action"] == "ask_guide"
    no_numbers_or_methods(c)


def test_demonstrated_suggests_a_project():
    items = [ev("correctness", 0.9, source="teacher_mark", label="Exp 1"),
             ev("explanation", 0.85, label="Exp 1"), ev("build", 0.8, source="build", label="Model")]
    c = card(items)
    assert c["next"]["action"] == "project" and c["why"].startswith("Your work on this topic agrees")
    assert c["latest"]["label"] in ("Exp 1", "Model")
    no_numbers_or_methods(c)


def test_never_just_keep_practising():
    for items in ([ev("correctness", 0.5, source="teacher_mark"), ev("explanation", 0.5)],
                  [ev("correctness", 0.8, source="teacher_mark"), ev("misconception", 0.8)]):
        c = card(items)
        assert c["why"] != "Keep practising this." and c["next"]["text"]


def test_no_practical_never_suggests_a_practical():
    items = [ev("build", 0.7, source="build", label="Python calculator")]
    c = student_detail(fuse_topic(items, NOW), items, has_practical=False)
    assert c["next"]["action"] != "lab" and "practical" not in c["next"]["text"].lower()
    c2 = student_detail(fuse_topic([], NOW), [], has_practical=False)
    assert c2["next"]["action"] == "build" and "practical" not in c2["next"]["text"].lower()


def test_guide_build_review_confirms_a_topic_without_practical():
    items = [ev("build", 0.7, source="build", label="Python calculator"),
             ev("explanation", 0.8, source="build", label="Python calculator"),
             ev("build", 0.9, source="teacher_mark", label="Python calculator")]
    r = fuse_topic(items, NOW)
    assert r.outcome == "demonstrated"
    c = student_detail(r, items, has_practical=False)
    assert "your guide's review of your build" in c["why"]


def test_partly_review_points_to_the_comment_and_revision():
    items = [ev("build", 0.5, source="build", label="Python calculator"),
             ev("explanation", 0.8, source="build", label="Python calculator"),
             ev("build", 0.55, source="teacher_mark", label="Python calculator")]
    r = fuse_topic(items, NOW)
    c = student_detail(r, items, has_practical=False)
    assert r.outcome == "needs_practice" and c["next"]["action"] == "revise_build"
    assert "guide's review" in c["why"] and "Python calculator" in c["why"]
    no_numbers_or_methods(c)



def test_incomplete_build_says_what_is_missing_not_needs_practice():
    items = [ev("correctness", 0.9, source="teacher_mark", label="BP103P Exp 2: Blood count"),
             Evidence("build", None, NOW, 0.5, "build", "Blood count reader", "a link to it (a file, photo or video)")]
    r = fuse_topic(items, NOW)
    assert r.outcome == "insufficient"
    c = student_detail(r, items, has_practical=True, practicals=[{"label": "BP103P Exp 2: Blood count", "number": 2, "status": "marked"}])
    assert "Blood count reader" in c["why"] and "missing a link" in c["why"] and c["next"]["action"] == "revise_build"
    no_numbers_or_methods(c)


def test_next_step_names_the_unfinished_experiment():
    items = [ev("build", 0.7, source="build", label="Tissue model")]
    pr = [{"label": "BP104P Exp 1: Epithelium", "number": 1, "status": "waiting"},
          {"label": "BP104P Exp 2: Connective tissue", "number": 2, "status": "waiting"},
          {"label": "BP104P Exp 3: Muscle tissue", "number": 3, "status": "draft"}]
    c = student_detail(fuse_topic(items, NOW), items, practicals=pr)
    assert c["next"]["action"] == "lab" and c["next"]["exp"] == 3 and "Exp 3: Muscle tissue" in c["next"]["text"]
    assert c["next"]["text"].startswith("Finish and submit")


def test_all_submitted_practicals_wait_for_marking():
    items = [ev("build", 0.7, source="build", label="Tissue model")]
    pr = [{"label": "BP104P Exp 1: Epithelium", "number": 1, "status": "waiting"},
          {"label": "BP104P Exp 2: Connective tissue", "number": 2, "status": "waiting"}]
    c = student_detail(fuse_topic(items, NOW), items, practicals=pr)
    assert c["next"]["action"] == "wait" and "BP104P Exp 1 and BP104P Exp 2 are waiting" in c["next"]["text"]
