#!/usr/bin/env python3
"""
Extracts unit-wise syllabus for every B.Pharm theory course from the PCI 2026
syllabus text (pdftotext -layout output). Writes a draft JSON that is then
checked by hand before it goes into bpharm_pci2026.json.

Usage: python3 parse_pci_syllabus.py syllabus.txt out.json
"""
import json
import re
import sys

ROMAN = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6}
HOURS = re.compile(r"(\d{1,2})\s*(?:Hours|Hrs|hours|hrs|Hour)\b")
ROMAN_LINE = re.compile(r"^\s{0,4}(VI|IV|V|I{1,3})\b(?!\))")
ITEM = re.compile(r"^\s*(?:[a-h]\)|[a-h]\.|•|-|•|)\s*")
NOISE = re.compile(r"^\s*(\d{1,3}|B\.Pharm Syllabus|Unit Topics.*|No\.|Lectures|Detailed Syllabus:?)\s*$")


def sections(lines):
    """Yield (code, title_lines, body_lines) for each theory course block."""
    starts = []
    for i, l in enumerate(lines):
        if "Course Code" in l and "Course Title" in l:
            starts.append(i)
    starts.append(len(lines))
    for a, b in zip(starts, starts[1:]):
        block = lines[a:b]
        head = "\n".join(block[:12])
        m = re.search(r"\b(BP\d{3}T)\b", head)
        if not m:
            continue
        title = " ".join(x.strip() for x in block[1:8] if x.strip() and "Course" not in x and "Hours Per" not in x)
        title = re.sub(r"\bBP\d{3}T\b|\bCore\b|\bElective\b|\bCredit\b.*", "", title)
        yield m.group(1), title.strip(), block


def detailed(block):
    txt = block
    s = next((i for i, l in enumerate(txt) if "Detailed Syllabus" in l), None)
    if s is None:
        return []
    out = []
    for l in txt[s + 1:]:
        if re.match(r"^\s*(Recommended|Text ?Books?|Reference|REFERENCE|TEXT|Suggested|Books)", l):
            break
        out.append(l.rstrip())
    return out


def units(body):
    # remove noise lines, keep blanks as separators
    clean = [("" if NOISE.match(l) else l) for l in body]
    paras, cur = [], []
    for l in clean:
        if l.strip():
            cur.append(l)
        elif cur:
            paras.append(cur)
            cur = []
    if cur:
        paras.append(cur)

    result, pending = [], []
    for p in paras:
        has_roman = any(ROMAN_LINE.match(l) for l in p)
        if has_roman:
            p = pending + p
            pending = []
            rn = next(ROMAN[ROMAN_LINE.match(l).group(1)] for l in p if ROMAN_LINE.match(l))
            hrs = next((int(HOURS.search(l).group(1)) for l in p if HOURS.search(l)), None)
            result.append({"n": rn, "hours": hrs, "lines": p})
        else:
            first = p[0].strip()
            starts_item = bool(ITEM.match(p[0])) or first[:1].islower()
            if result and starts_item and not pending:
                result[-1]["lines"].extend(p)
            else:
                pending.extend(p)
    if pending and result:
        result[-1]["lines"].extend(pending)
    for u in result:
        u["text"] = tidy(u.pop("lines"))
    return result


def tidy(lines):
    t = []
    for l in lines:
        l = ROMAN_LINE.sub(" ", l, count=1)
        l = HOURS.sub(" ", l)
        t.append(l.strip())
    s = " ".join(x for x in t if x)
    s = re.sub(r"\s+", " ", s)
    s = s.replace("- ", "-").replace(" ,", ",")
    return s.strip()


def main():
    lines = open(sys.argv[1], encoding="utf-8", errors="replace").read().splitlines()
    out = {}
    for code, title, block in sections(lines):
        us = units(detailed(block))
        if us:
            out[code] = {"title": title, "units": us}
    json.dump(out, open(sys.argv[2], "w"), indent=1, ensure_ascii=False)
    for c, v in out.items():
        print(c, len(v["units"]), [u["n"] for u in v["units"]], [u["hours"] for u in v["units"]])


if __name__ == "__main__":
    main()
