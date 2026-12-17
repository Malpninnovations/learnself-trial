"""
Engine run: feed -> evidence -> fusion -> mirror outcomes.

Phase 1 reads evidence with simple, conservative rules (low confidence for
anything read from free text). AI-assisted reading of explanations comes later
and will raise or lower these confidences, not replace the fusion rules.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import urllib.request
import urllib.error
from datetime import datetime, timezone

from .fusion import Evidence, fuse_topic, student_detail

EXPLAIN_FIELDS = ("why", "interpretation", "reflection")
REVIEW_VALUE = {"shown": 0.9, "partly": 0.55, "not_yet": 0.2}
CATCH_UP_BATCH = 400   # older results rebuilt with a mirror card per run


_KEY_ROWS = [r for row in ("qwertyuiop", "asdfghjkl", "zxcvbnm") for r in (row, row[::-1])]


def _junk_word(w: str) -> bool:
    """One word that looks like keyboard mashing: "hhhhh", "dfghjk", "qwertyuiop", "asdfgjk"."""
    if re.search(r"([a-z])\1{3,}", w):
        return True
    if len(w) >= 6 and not re.search(r"[aeiouy]", w):
        return True
    return any(w[i:i + 5] in r for i in range(len(w) - 4) for r in _KEY_ROWS)


def _is_junk(s: str | None) -> bool:
    """Mostly keyboard mashing, or no letters or numbers at all. Same rule as isJunk in lib/student.ts."""
    t = (s or "").strip().lower()
    if not t:
        return False
    if not re.search(r"[a-z0-9]", t):
        return True
    words = [w for w in re.findall(r"[a-z]+", t) if len(w) >= 3]
    return bool(words) and sum(map(_junk_word, words)) * 2 >= len(words)


def _words(s: str | None) -> int:
    """Real words only: text that is keyboard mashing counts as no words, so it is never evidence."""
    return 0 if _is_junk(s) else len((s or "").split())


def _explanation_value(text: str | None):
    w = _words(text)
    if w < 8:
        return None                      # missing or too short to read: unknown, not evidence against (fix 6)
    return 0.6 if w < 25 else 0.8


def _build_gap(data: dict) -> str | None:
    """What an incomplete build is missing, in plain words; None when complete."""
    missing = []
    if _words(data.get("what")) < 30:
        missing.append("more detail on what you made and how")
    if not data.get("link"):
        missing.append("a link to it (a file, photo or video)")
    return ", and ".join(missing) or None


def extract(feed: dict) -> list[dict]:
    """Rule-based evidence from submitted work. Each item names its source."""
    items = []
    for lab in feed.get("labs", []):
        data = lab.get("data") or {}
        text = next((data.get(f) for f in EXPLAIN_FIELDS if data.get(f)), None)
        ev = _explanation_value(text)
        short = text is not None and ev is None
        for topic in lab.get("topics", []):
            base = {"student_id": lab["student_id"], "topic_id": topic, "source_id": lab["id"],
                    "observed_at": lab.get("submitted_at"), "label": lab.get("label")}
            if ev is not None:
                items.append({**base, "kind": "explanation", "value": ev, "confidence": 0.35, "source": "lab_record"})
            elif short:
                items.append({**base, "kind": "explanation", "value": None, "confidence": 0.35, "source": "lab_record",
                              "gap": "a fuller explanation of why"})
            m = lab.get("mark")
            if m and m.get("max"):
                items.append({**base, "kind": "correctness", "value": round(min(1, max(0, m["marks"] / m["max"])), 3),
                              "confidence": 0.8, "source": "teacher_mark", "observed_at": m.get("at")})
    for b in feed.get("builds", []):
        data = b.get("data") or {}
        base = {"student_id": b["student_id"], "topic_id": b["topic_id"], "source_id": b["id"],
                "observed_at": b.get("at"), "label": b.get("title")}
        gap = _build_gap(data)
        # An incomplete build is "not there yet" (unknown), never evidence against the student (fix 6).
        items.append({**base, "kind": "build", "value": None if gap else 0.7, "confidence": 0.5, "source": "build", "gap": gap})
        rv = b.get("review")
        reviewed = bool(rv and rv.get("verdict") in REVIEW_VALUE)
        ev = _explanation_value(data.get("reflection"))
        if ev is not None or reviewed:
            # Once a guide has read the build, their verdict replaces the word-count reading of the write-up.
            if _words(data.get("reflection")) > 0:
                items.append({**base, "kind": "explanation", "value": REVIEW_VALUE[rv["verdict"]] if reviewed else ev,
                              "confidence": 0.3, "source": "build"})
        if reviewed:   # a guide's review of the build counts like a practical mark
            items.append({**base, "kind": "build", "value": REVIEW_VALUE[rv["verdict"]], "confidence": 0.8,
                          "source": "teacher_mark", "observed_at": rv.get("at") or b.get("at")})
    return items


def _ts(s):
    if not s:
        return datetime.now(timezone.utc)
    return datetime.fromisoformat(str(s).replace("Z", "+00:00"))


def run(call, now: datetime | None = None) -> dict:
    """call(fn_name, args_dict) -> JSON result of a database function."""
    now = now or datetime.now(timezone.utc)
    since = call("engine_watermark", {})
    feed = call("engine_feed", {"p_since": since or "-infinity"})
    new = extract(feed)
    if new:
        call("engine_store", {"p": {"evidence": new}})
    pairs = {(e["student_id"], e["topic_id"]) for e in new}
    try:   # catch-up: older results that have no mirror card yet
        pairs |= {(p["student_id"], p["topic_id"]) for p in (call("engine_pending_pairs", {"p_limit": CATCH_UP_BATCH}) or [])}
    except Exception:
        pass   # database not updated yet
    pairs = sorted(pairs)
    outcomes = []
    if pairs:
        try:
            info = {i["topic_id"]: bool(i["has_practical"]) for i in
                    (call("engine_topic_info", {"p_topics": sorted({t for _, t in pairs})}) or [])}
        except Exception:
            info = {}
        try:   # each student's practicals for the topic, so the next step can name the exact one
            prac = {(i["student_id"], i["topic_id"]): i["practicals"] or [] for i in
                    (call("engine_practical_status", {"p_pairs": [{"student_id": a, "topic_id": b} for a, b in pairs]}) or [])}
        except Exception:
            prac = None
        rows = call("engine_evidence", {"p_pairs": [{"student_id": s, "topic_id": t} for s, t in pairs]})
        by = {}
        for r in rows:
            by.setdefault((r["student_id"], r["topic_id"]), []).append(
                Evidence(r["kind"], None if r["value"] is None else float(r["value"]), _ts(r["observed_at"]),
                         float(r["confidence"]), r["source"], r.get("label"), r.get("gap")))
        for (s, t) in pairs:   # a result with no evidence left becomes "not enough evidence", with a card
            evs = by.get((s, t), [])
            res = fuse_topic(evs, now)
            card = student_detail(res, evs, has_practical=info.get(t, True),
                                  practicals=None if prac is None else prac.get((s, t), []))
            outcomes.append({"student_id": s, "topic_id": t, "outcome": res.outcome, "summary": card["why"], "detail": card})
    call("engine_store", {"p": {"outcomes": outcomes, "watermark": feed.get("now")}})
    return {"evidence": len(new), "outcomes": len(outcomes)}


def rest_caller(url: str, key: str):
    """Calls Supabase database functions over the REST API with the service key."""
    def call(fn, args):
        headers = {"apikey": key, "Content-Type": "application/json"}
        if key.startswith("eyJ"):  # older JWT-style keys also go in Authorization; new sb_secret_ keys must not
            headers["Authorization"] = f"Bearer {key}"
        req = urllib.request.Request(f"{url.rstrip('/')}/rest/v1/rpc/{fn}", data=json.dumps(args).encode(), headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                body = r.read().decode() or "null"
                return json.loads(body)
        except urllib.error.HTTPError as e:
            raise RuntimeError(f"{fn}: HTTP {e.code}: {e.read().decode()[:300]}") from None
    return call


def psql_caller(dsn_args: list[str]):
    """Local testing: calls the same functions through psql as the service role."""
    def call(fn, args):
        params = ", ".join(f"{k} => %s" % ("'" + (json.dumps(v) if isinstance(v, (dict, list)) else str(v)).replace("'", "''") + "'") for k, v in args.items())
        sql = f"set role service_role; select to_json({fn}({params}));"
        out = subprocess.run(["psql", *dsn_args, "-X", "-q", "-t", "-A", "-c", sql], capture_output=True, text=True, check=True).stdout.strip()
        return json.loads(out.splitlines()[-1]) if out else None
    return call


if __name__ == "__main__":
    caller = rest_caller(os.environ["SUPABASE_URL"], os.environ["SUPABASE_SERVICE_ROLE_KEY"])
    print(run(caller))
