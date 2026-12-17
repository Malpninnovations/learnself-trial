"""
Evidence fusion: turns evidence from normal learning work into one of four
outcomes per topic. Pure Python, no third-party packages.

Value meaning for every evidence kind: 1.0 = clear evidence of understanding,
0.0 = clear evidence against it. For "misconception", 0.0 means a known
misconception was detected and 1.0 means it was checked and absent.
value=None means "unknown": no usable evidence. It is never treated as 0.

Fixes over the earlier research code:
  1. Conflicting Evidence is now a real outcome (strong evidence for AND against).
  2. Insufficient Evidence depends only on how much and how varied the evidence
     is, never on low scores (low scores mean Needs More Practice).
  3. Forgetting: older evidence counts less, by age, whether it was good or bad.
     Gains and losses no longer cancel each other out.
  4. Missing evidence is unknown, not zero.
  5. Self-submitted work alone (builds, write-ups) gives "not enough evidence",
     not a judgement, until a teacher has assessed something for that topic.
  6. Only assessed work (a guide's mark or review, or checked answers) can say
     "needs practice". The student's own incomplete work (a build with no link,
     a very short write-up) is "not there yet", never evidence against them.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Iterable, Optional

KINDS = ("correctness", "explanation", "misconception", "transfer", "delayed_recall", "build")
# Kinds that show more than right answers. Mastery needs at least one of these.
DEPTH_KINDS = ("explanation", "transfer", "delayed_recall", "build")
# Kinds a student produces alone (write-ups, builds). On their own they never decide an outcome.
SELF_KINDS = ("explanation", "build")

DEMONSTRATED = "demonstrated"
NEEDS_PRACTICE = "needs_practice"
INSUFFICIENT = "insufficient"
CONFLICTING = "conflicting"


@dataclass(frozen=True)
class Evidence:
    kind: str
    value: Optional[float]          # None = unknown
    observed_at: datetime
    confidence: float = 0.5
    source: str = "lab_record"
    label: Optional[str] = None     # plain name of the work, e.g. "BP103P Exp 3: Buffers". Shown to the student.
    gap: Optional[str] = None       # for incomplete own work (value None): what is missing, in plain words

    def __post_init__(self):
        if self.kind not in KINDS:
            raise ValueError(f"unknown evidence kind: {self.kind}")
        if self.value is not None and not 0.0 <= self.value <= 1.0:
            raise ValueError("value must be between 0 and 1, or None for unknown")
        if not 0.0 <= self.confidence <= 1.0:
            raise ValueError("confidence must be between 0 and 1")


@dataclass(frozen=True)
class Settings:
    half_life_days: float = 60.0     # evidence weight halves every 60 days
    min_kinds: int = 2               # distinct kinds needed before judging
    min_kind_weight: float = 0.25    # a kind counts as observed above this weight
    pass_level: float = 0.70         # each observed kind must reach this to demonstrate
    fused_pass: float = 0.75         # overall score needed to demonstrate
    conflict_high: float = 0.70      # one kind at or above this ...
    conflict_low: float = 0.35       # ... and another at or below this = conflicting
    kind_weights: dict = field(default_factory=lambda: {
        "correctness": 1.0, "explanation": 1.0, "misconception": 1.0,
        "transfer": 1.2, "delayed_recall": 1.2, "build": 1.0})


@dataclass(frozen=True)
class KindScore:
    kind: str
    score: float      # weighted mean of known values
    weight: float     # total decayed weight behind it
    items: int


@dataclass(frozen=True)
class TopicResult:
    outcome: str
    fused_score: Optional[float]
    kinds: tuple[KindScore, ...]
    sources: tuple[str, ...]
    reason: str        # internal explanation for the LearnSelf team; never shown to students


def _decay(age_days: float, half_life: float) -> float:
    return math.exp(-math.log(2) * max(age_days, 0.0) / half_life)


def score_kinds(items: Iterable[Evidence], now: datetime, s: Settings = Settings()) -> tuple[KindScore, ...]:
    totals: dict[str, list[float]] = {}
    for e in items:
        if e.value is None:                      # fix 4: unknown is skipped, not scored as 0
            continue
        age = (now - e.observed_at).total_seconds() / 86400
        w = e.confidence * _decay(age, s.half_life_days)   # fix 3: decay by age only
        t = totals.setdefault(e.kind, [0.0, 0.0, 0])
        t[0] += w * e.value
        t[1] += w
        t[2] += 1
    return tuple(KindScore(k, v[0] / v[1], v[1], v[2]) for k, v in sorted(totals.items()) if v[1] > 0)


def fuse_topic(items: Iterable[Evidence], now: Optional[datetime] = None, s: Settings = Settings()) -> TopicResult:
    items = list(items)
    now = now or datetime.now(timezone.utc)
    kinds = score_kinds(items, now, s)
    observed = [k for k in kinds if k.weight >= s.min_kind_weight]
    sources = tuple(sorted({e.source for e in items if e.value is not None}))

    # fix 5: a student's own submissions (builds, lab write-ups) are not judged on their own.
    # Until something assessed exists (a teacher mark or another checked kind), the topic stays
    # "not enough evidence" instead of "needs practice" or "demonstrated".
    assessed = any(e.value is not None and (e.source == "teacher_mark" or e.kind not in SELF_KINDS) for e in items)
    if not assessed:
        return TopicResult(INSUFFICIENT, None, kinds, sources,
                           "only the student's own submissions so far; waiting for a guide's review")

    # fix 2: insufficient = too little or too narrow evidence, regardless of scores
    if len(observed) < s.min_kinds:
        return TopicResult(INSUFFICIENT, None, kinds, sources,
                           f"{len(observed)} kind(s) of evidence observed; need {s.min_kinds}")

    total_w = sum(s.kind_weights[k.kind] * k.weight for k in observed)
    fused = sum(s.kind_weights[k.kind] * k.weight * k.score for k in observed) / total_w

    # fix 1: strong evidence both for and against
    highs = [k.kind for k in observed if k.score >= s.conflict_high]
    lows = [k.kind for k in observed if k.score <= s.conflict_low]
    if highs and lows:
        return TopicResult(CONFLICTING, fused, kinds, sources,
                           f"strong for ({', '.join(highs)}) but against ({', '.join(lows)})")

    has_depth = any(k.kind in DEPTH_KINDS for k in observed)
    if fused >= s.fused_pass and all(k.score >= s.pass_level for k in observed) and has_depth:
        return TopicResult(DEMONSTRATED, fused, kinds, sources, "all observed kinds agree")

    # fix 6: only assessed work can say "needs practice"
    checked = lambda kind: any(e.value is not None and e.kind == kind and (e.source == "teacher_mark" or kind not in SELF_KINDS)
                               for e in items)
    weak_checked = [k.kind for k in observed if k.score < s.pass_level and checked(k.kind)]
    if not weak_checked:
        why = "no explanation, transfer, recall or build yet" if not has_depth else "own work not complete enough to confirm"
        return TopicResult(INSUFFICIENT, fused, kinds, sources, why)
    return TopicResult(NEEDS_PRACTICE, fused, kinds, sources, f"below the pass level: {', '.join(weak_checked)}")


def fuse_unit(topic_outcomes: Iterable[str]) -> Optional[str]:
    """Roll topic outcomes up to a unit outcome (what teachers see)."""
    outs = list(topic_outcomes)
    if not outs:
        return None
    if CONFLICTING in outs:
        return CONFLICTING
    judged = [o for o in outs if o != INSUFFICIENT]
    if len(judged) < len(outs) / 2:
        return INSUFFICIENT
    share = sum(o == DEMONSTRATED for o in judged) / len(judged)
    return DEMONSTRATED if share >= 0.8 else NEEDS_PRACTICE


_SOURCE_WORDS = {
    "lab_record": "lab records", "case_note": "case notes", "build": "builds",
    "learn": "study notes", "roleplay": "role-plays", "notebook": "code notebooks",
    "teacher_mark": "guide marking",
}

STUDENT_LABEL = {
    DEMONSTRATED: "You've shown this.",
    NEEDS_PRACTICE: "Keep practising this.",
    INSUFFICIENT: "Not enough yet to tell.",
    CONFLICTING: "Mixed signals. Worth a quick talk with your teacher.",
}


def student_summary(r: TopicResult) -> str:
    """Plain words for the mirror. Never mentions methods, types or scores."""
    seen = [_SOURCE_WORDS.get(x, x) for x in r.sources]
    basis = f" Based on your {', '.join(seen)}." if seen else ""
    return STUDENT_LABEL[r.outcome] + basis


# ───────────────────────── Mirror card (what the student reads) ─────────────────────────
# Plain words only. Never scores, weights, thresholds or method names.

_KIND_WORDS = {
    "correctness": "right answers", "explanation": "your own explanation",
    "misconception": "checks for common mix-ups", "transfer": "using it in a new situation",
    "delayed_recall": "remembering it later", "build": "your build",
}
_SOURCE_NAME = {
    "lab_record": "a lab record", "case_note": "a case note", "build": "your build",
    "learn": "your study notes", "roleplay": "a role-play", "notebook": "a code notebook",
    "teacher_mark": "one of your lab records",
}


def _kind_word(kind: str, sources: set[str]) -> str:
    if kind == "correctness" and sources == {"teacher_mark"}:
        return "your guide's marking"
    if kind == "build" and "teacher_mark" in sources:
        return "your guide's review of your build"
    return _KIND_WORDS[kind]


def _name(e: Evidence) -> str:
    return e.label or _SOURCE_NAME.get(e.source, "your work")


def _join(words: list[str]) -> str:
    return words[0] if len(words) == 1 else ", ".join(words[:-1]) + " and " + words[-1]


def student_detail(r: TopicResult, items: Iterable[Evidence], s: Settings = Settings(), has_practical: bool = True,
                   practicals: Optional[list] = None) -> dict:
    """The mirror card for one topic: what we saw, why, and one next step.

    next.action is one of: learn, lab, build, revise_build, ask_guide, project.
    The app turns it into a button. Nothing here reveals scores or methods.
    has_practical: whether the topic has a practical. Never suggest one that doesn't exist.
    practicals: this student's practicals for the topic, [{label, number, status}] with status
      not_started / draft / waiting / marked. When given, the next step names the exact one.
    """
    items = list(items)
    if practicals is not None:
        has_practical = len(practicals) > 0
    gaps = sorted((e for e in items if e.value is None and e.gap), key=lambda e: e.observed_at, reverse=True)
    known = sorted((e for e in items if e.value is not None), key=lambda e: e.observed_at, reverse=True)
    has_build = any(e.kind == "build" for e in known)
    build_reviewed = any(e.kind == "build" and e.source == "teacher_mark" for e in known)

    def get_checked() -> dict:
        """Next step when nothing has been checked by a guide yet."""
        if practicals:
            todo = [p for p in practicals if p["status"] in ("not_started", "draft")]
            waiting = [p for p in practicals if p["status"] == "waiting"]
            if todo:
                p = sorted(todo, key=lambda p: (p["status"] != "draft", p["number"]))[0]
                verb = "Finish and submit" if p["status"] == "draft" else "Do and submit"
                return {"action": "lab", "exp": p["number"], "text": f"{verb} {p['label']} so your guide can mark it."}
            if waiting:
                names = _join([p["label"].split(":")[0] for p in waiting])
                return {"action": "wait", "text": f"{names} {'is' if len(waiting) == 1 else 'are'} waiting for your guide's marking. Nothing to do yet."}
        if has_practical and not practicals:
            return {"action": "lab", "text": "Submit the practical record for this topic so your guide can mark it."}
        if has_build:
            return {"action": "ask_guide", "text": "Your build is with your guide for review. If it has been a while, ask your guide to look at it."}
        return {"action": "build", "text": "Make and submit a build for this topic. Your guide reviews it."}

    # What we saw: one line per piece of work, newest first.
    seen, order = {}, []
    for e in known:
        key = e.label or e.source
        if key not in seen:
            seen[key] = {"label": _name(e), "date": e.observed_at.date().isoformat(), "kinds": []}
            order.append(key)
        w = _kind_word(e.kind, {e.source})
        if w not in seen[key]["kinds"]:
            seen[key]["kinds"].append(w)
    seen_list = [seen[k] for k in order[:5]]
    latest = {"label": _name(known[0]), "date": known[0].observed_at.date().isoformat()} if known else None

    observed = {k.kind: k for k in r.kinds if k.weight >= s.min_kind_weight}
    srcs = lambda kind: {e.source for e in known if e.kind == kind}
    newest = lambda kind: next((e for e in known if e.kind == kind), None)

    def make_or_fix_build(text_fix: str, text_new: str) -> dict:
        return {"action": "revise_build", "text": text_fix} if has_build else {"action": "build", "text": text_new}

    if r.outcome == DEMONSTRATED:
        why = "Your work on this topic agrees: " + _join([_kind_word(k, srcs(k)) for k in observed]) + "."
        nxt = {"action": "project", "text": "Try using it in one of your projects."}

    elif r.outcome == CONFLICTING:
        highs = [_kind_word(k.kind, srcs(k.kind)) for k in observed.values() if k.score >= s.conflict_high]
        lows = [_kind_word(k.kind, srcs(k.kind)) for k in observed.values() if k.score <= s.conflict_low]
        why = f"{_join(highs).capitalize()} look{'s' if len(highs) == 1 else ''} strong, but {_join(lows)} {'doesn' if len(lows) == 1 else 'don'}'t match yet."
        nxt = {"action": "ask_guide", "text": "Talk it through with your guide, or explain it again in your build."}

    elif r.outcome == INSUFFICIENT:
        assessed = any(e.source == "teacher_mark" or e.kind not in SELF_KINDS for e in known)
        nxt_checked = get_checked() if not assessed else None
        gap = gaps[0] if gaps else None
        if gap and not (nxt_checked and nxt_checked["action"] == "lab"):
            # The student's own work is incomplete: say exactly what is missing. Not a judgement.
            if gap.kind == "build":
                why = f"Your build {('“' + gap.label + '”') if gap.label else ''} is missing {gap.gap}, so it doesn't count yet.".replace("build  is", "build is")
                nxt = {"action": "revise_build", "text": f"Add {gap.gap} to your build."}
            else:
                why = f"Your write-up in {gap.label or 'your work'} is too short to show your thinking yet, so it doesn't count yet."
                nxt = make_or_fix_build("Explain in your build why it works, in your own words.",
                                        "Make a build for this topic and explain why it works.")
        elif not assessed:
            why = ("Your guide hasn't marked any of your work on this topic yet." if has_practical
                   else "Your guide hasn't reviewed any of your work on this topic yet.")
            nxt = nxt_checked
        elif "explanation" not in observed:
            why = "We haven't seen you explain it in your own words yet."
            nxt = make_or_fix_build("Add a short explanation of why it works to your build.",
                                    "Make a build for this topic and write what you learned while making it.")
        elif "build" not in observed:
            why = "We haven't seen you use it in a build yet."
            nxt = {"action": "build", "text": "Make a build for this topic."}
        else:
            why = "There isn't enough of your work on this topic yet to tell."
            nxt = get_checked() if not build_reviewed else {"action": "ask_guide", "text": "Ask your guide what to add next."}

    else:  # NEEDS_PRACTICE
        has_depth = any(k in DEPTH_KINDS for k in observed)
        weak = sorted((k for k in observed.values() if k.score < s.pass_level), key=lambda k: k.score)
        guide_build = next((x for x in known if x.kind == "build" and x.source == "teacher_mark"), None)
        if guide_build and guide_build.value < s.pass_level:
            name = f"“{guide_build.label}”" if guide_build.label else "your build"
            why = f"Your guide's review of {name} says it isn't all there yet."
            nxt = {"action": "revise_build", "text": "Read your guide's comment on the Build tab, then revise your build."}
        elif not has_depth:
            why = "So far we've seen right answers, but not your own explanation or a build."
            nxt = make_or_fix_build("Explain in your build why it works, in your own words.",
                                    "Make a build for this topic and write what you learned while making it.")
        elif weak and weak[0].kind == "correctness":
            e = newest("correctness")
            if e and e.source == "teacher_mark":
                why = f"Your guide's marking of {_name(e)} shows some parts still need work."
                nxt = {"action": "ask_guide", "text": f"Read your guide's comment, revisit the lesson, then ask your guide what to improve in {_name(e)}."}
            else:
                why = "Some of your answers on this topic weren't right yet."
                nxt = {"action": "learn", "text": "Revisit the lesson, then try the practical again."}
        elif weak and weak[0].kind == "explanation":
            e = newest("explanation")
            why = f"Your explanation in {_name(e) if e else 'your work'} was short or didn't yet say why."
            nxt = make_or_fix_build("Explain in your build why it works, in your own words.",
                                    "Make a build for this topic and explain why it works.")
        elif weak and weak[0].kind == "build":
            e = next((x for x in known if x.kind == "build" and x.source == "teacher_mark"), None) or newest("build")
            name = f"“{e.label}”" if e and e.label else "your build"
            if e and e.source == "teacher_mark":
                why = f"Your guide's review of {name} says it isn't all there yet."
                nxt = {"action": "revise_build", "text": "Read your guide's comment on the Build tab, then revise your build."}
            else:
                why = f"Your build {name} needs more detail, or a link to what you made.".replace("build your build", "build")
                nxt = {"action": "revise_build", "text": "Add more on what you made and how, plus a link to a file, photo or video."}
        else:
            why = "Parts of your work on this topic don't agree yet."
            nxt = {"action": "ask_guide", "text": "Ask your guide which part to work on first."}

    return {"seen": seen_list, "why": why, "next": nxt, "latest": latest}

