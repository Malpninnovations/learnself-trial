from learnself_engine.runner import extract


def test_lab_with_explanation_and_mark():
    feed = {"labs": [{"id": "r1", "student_id": "s", "submitted_at": "2026-10-30T00:00:00+00:00",
                      "data": {"why": " ".join(["word"] * 30)}, "mark": {"marks": 9, "max": 10, "at": None},
                      "topics": ["t1", "t2"]}]}
    items = extract(feed)
    assert {(i["topic_id"], i["kind"]) for i in items} == {("t1", "explanation"), ("t1", "correctness"),
                                                          ("t2", "explanation"), ("t2", "correctness")}
    assert all(i["source_id"] == "r1" for i in items)


def test_empty_explanation_is_unknown_not_zero():
    items = extract({"labs": [{"id": "r", "student_id": "s", "data": {"why": ""}, "mark": None, "topics": ["t"]}]})
    assert items == []


def test_build_evidence():
    items = extract({"builds": [{"id": "b", "student_id": "s", "topic_id": "t", "at": None,
                                 "data": {"what": " ".join(["x"] * 40), "link": "https://example.com", "reflection": "short note"}}]})
    kinds = {i["kind"]: i["value"] for i in items}
    assert kinds == {"build": 0.7}          # a two-word reflection is too short to read: not counted


def test_incomplete_build_is_unknown_with_what_is_missing():
    items = extract({"builds": [{"id": "b", "student_id": "s", "topic_id": "t", "at": None, "title": "Blood count reader",
                                 "data": {"what": "an app"}}]})
    b = [i for i in items if i["kind"] == "build"][0]
    assert b["value"] is None and "link" in b["gap"] and "how" in b["gap"]


def test_guide_review_becomes_checked_build_evidence():
    items = extract({"builds": [{"id": "b", "student_id": "s", "topic_id": "t", "at": None, "title": "Calc",
                                 "data": {"what": "x"}, "review": {"verdict": "shown", "at": "2026-10-31T00:00:00+00:00"}}]})
    checked = [i for i in items if i["source"] == "teacher_mark"]
    assert len(checked) == 1 and checked[0]["kind"] == "build" and checked[0]["value"] == 0.9 and checked[0]["label"] == "Calc"


def test_guide_verdict_replaces_word_count_reading_of_the_write_up():
    b = {"id": "b", "student_id": "s", "topic_id": "t", "at": None, "title": "Calc",
         "data": {"what": "x", "reflection": "short note here"}, "review": {"verdict": "shown", "at": None}}
    expl = [i for i in extract({"builds": [b]}) if i["kind"] == "explanation"]
    assert expl[0]["value"] == 0.9
