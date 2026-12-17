#!/usr/bin/env python3
"""
Builds setup/curriculum/update_curriculum.sql: re-runs the curriculum loader so a
college that is already set up picks up new subjects, units, topics and practicals.
Safe to run more than once (existing rows are kept). Paste it BEFORE load_content.sql.

Usage: python3 setup/build_curriculum_update_sql.py [CURRICULUM_CODE]
"""
import json
import sys
from pathlib import Path

from build_setup_sql import CURRICULA, ROOT, dollar, merge_content

code = sys.argv[1] if len(sys.argv) > 1 else next(iter(CURRICULA))
cur = merge_content(json.loads(CURRICULA[code].read_text(encoding="utf-8")))
out = ROOT / "curriculum" / "update_curriculum.sql"
out.write_text("-- LearnSelf Campus: curriculum update (no personal data). Paste before load_content.sql.\n"
               f"select app.load_curriculum({dollar(cur)});\n", encoding="utf-8")
print(f"Wrote {out.relative_to(ROOT.parent)} ({out.stat().st_size // 1024} KB)")
