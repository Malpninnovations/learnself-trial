"""
Measures that prove the engine works (internal console, incubator proof).
  - brier_score: lower is better; how close predicted chances are to what happened
  - calibration_error: does "80% sure" come true about 80% of the time?
  - cohen_kappa: agreement between the engine and teachers beyond chance
  - flag_rates: share of Conflicting and Insufficient outcomes
"""
from __future__ import annotations

from collections import Counter
from typing import Sequence


def brier_score(predicted: Sequence[float], actual: Sequence[int]) -> float:
    if len(predicted) != len(actual) or not predicted:
        raise ValueError("need equal, non-empty lists")
    return sum((p - a) ** 2 for p, a in zip(predicted, actual)) / len(predicted)


def calibration_error(predicted: Sequence[float], actual: Sequence[int], bins: int = 10) -> float:
    """Expected calibration error, equal-width bins."""
    if len(predicted) != len(actual) or not predicted:
        raise ValueError("need equal, non-empty lists")
    groups: dict[int, list[tuple[float, int]]] = {}
    for p, a in zip(predicted, actual):
        groups.setdefault(min(int(p * bins), bins - 1), []).append((p, a))
    n = len(predicted)
    return sum(len(g) / n * abs(sum(p for p, _ in g) / len(g) - sum(a for _, a in g) / len(g)) for g in groups.values())


def cohen_kappa(a: Sequence[str], b: Sequence[str]) -> float:
    if len(a) != len(b) or not a:
        raise ValueError("need equal, non-empty lists")
    n = len(a)
    observed = sum(x == y for x, y in zip(a, b)) / n
    ca, cb = Counter(a), Counter(b)
    expected = sum(ca[k] * cb[k] for k in set(ca) | set(cb)) / (n * n)
    return 1.0 if expected == 1 else (observed - expected) / (1 - expected)


def flag_rates(outcomes: Sequence[str]) -> dict[str, float]:
    n = len(outcomes) or 1
    c = Counter(outcomes)
    return {"conflicting": c["conflicting"] / n, "insufficient": c["insufficient"] / n}
