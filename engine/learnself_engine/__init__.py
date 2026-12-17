"""LearnSelf evidence engine: fuses passive evidence into mirror outcomes.
Reusable module: the same engine serves every programme and, later, the
connection platform."""
from .fusion import (Evidence, Settings, TopicResult, fuse_topic, fuse_unit, student_summary, student_detail,
                     DEMONSTRATED, NEEDS_PRACTICE, INSUFFICIENT, CONFLICTING)

__all__ = ["Evidence", "Settings", "TopicResult", "fuse_topic", "fuse_unit", "student_summary", "student_detail",
           "DEMONSTRATED", "NEEDS_PRACTICE", "INSUFFICIENT", "CONFLICTING"]
