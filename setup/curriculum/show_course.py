#!/usr/bin/env python3
"""Print one course's syllabus text compactly: python3 show_course.py syllabus.txt BP111P"""
import re, sys
lines = open(sys.argv[1], encoding="utf-8", errors="replace").read().splitlines()
code = sys.argv[2]
starts = [i for i, l in enumerate(lines) if "Course Code" in l and "Course Title" in l] + [len(lines)]
for a, b in zip(starts, starts[1:]):
    if code in "\n".join(lines[a:a + 12]):
        block = lines[a:b]
        s = next((i for i, l in enumerate(block) if re.search(r"Detailed Syllabus|List of Experiments|Experiments|Practicals?:", l)), 0)
        for l in block[s:]:
            l = re.sub(r"\s{2,}", " ", l).strip()
            if l and not re.fullmatch(r"\d{1,3}|B\.Pharm Syllabus", l):
                print(l)
        break
