#!/usr/bin/env python3
"""
Exports content files as a Word review pack for faculty reviewers.

Usage: python3 setup/export_review_docx.py OUT.docx BP101T BP102T ...
Sections appear in the order students see them (default presentation).
No internal labels are included.
"""
import json
import re
import sys
from pathlib import Path

import yaml
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor, Cm

ROOT = Path(__file__).resolve().parent
METHODS = json.loads((ROOT / "curriculum" / "methods_v1.json").read_text(encoding="utf-8"))
ORDER = {m["type"]: m["steps"]["learn"] for m in METHODS["methods"] if m.get("default")}
BLUE = RGBColor(0x1F, 0x4E, 0x79)


def runs(par, text):
    """Add text with **bold**, *italic* and `code` to a paragraph."""
    for part in re.split(r"(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)", text):
        if not part:
            continue
        if part.startswith("**"):
            par.add_run(part[2:-2]).bold = True
        elif part.startswith("`"):
            r = par.add_run(part[1:-1]); r.font.name = "Consolas"; r.font.size = Pt(9)
        elif part.startswith("*"):
            par.add_run(part[1:-1]).italic = True
        else:
            par.add_run(part)


def shade(cell, hex_fill):
    tcPr = cell._tc.get_or_add_tcPr()
    sh = OxmlElement("w:shd"); sh.set(qn("w:val"), "clear"); sh.set(qn("w:color"), "auto"); sh.set(qn("w:fill"), hex_fill)
    tcPr.append(sh)


def markdown(doc, body):
    lines = body.strip("\n").split("\n")
    i = 0
    while i < len(lines):
        l = lines[i]
        if l.strip().startswith("```"):
            code = []
            i += 1
            while i < len(lines) and not lines[i].strip().startswith("```"):
                code.append(lines[i]); i += 1
            p = doc.add_paragraph()
            r = p.add_run("\n".join(code)); r.font.name = "Consolas"; r.font.size = Pt(9)
            p.paragraph_format.left_indent = Cm(0.5)
        elif l.strip().startswith("|"):
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{2,}:?", c) for c in cells):
                    rows.append(cells)
                i += 1
            i -= 1
            t = doc.add_table(rows=len(rows), cols=max(len(r) for r in rows))
            t.style = "Table Grid"
            for ri, r in enumerate(rows):
                for ci, c in enumerate(r):
                    cell = t.cell(ri, ci); cell.text = ""
                    runs(cell.paragraphs[0], c)
                    for p in cell.paragraphs:
                        for rr in p.runs:
                            rr.font.size = Pt(9)
                            if ri == 0:
                                rr.bold = True
                    if ri == 0:
                        shade(cell, "DCE8F4")
        elif re.match(r"^\s*[-*] ", l):
            runs(doc.add_paragraph(style="List Bullet"), re.sub(r"^\s*[-*] ", "", l))
        elif re.match(r"^\s*\d+\. ", l):
            runs(doc.add_paragraph(style="List Number"), re.sub(r"^\s*\d+\. ", "", l))
        elif l.strip():
            runs(doc.add_paragraph(), l.strip())
        i += 1


def review_table(doc):
    t = doc.add_table(rows=4, cols=2); t.style = "Table Grid"
    for r, (k, v) in enumerate([("Scientifically accurate?", "Yes / Needs change"),
                                 ("Right level for this semester?", "Yes / Too easy / Too hard"),
                                 ("Indian context and examples suitable?", "Yes / Needs change"),
                                 ("Reviewer comments", "")]):
        t.cell(r, 0).text = k; t.cell(r, 1).text = v
        shade(t.cell(r, 0), "F2F2F2")
        for c in (0, 1):
            for p in t.cell(r, c).paragraphs:
                for rr in p.runs:
                    rr.font.size = Pt(9)


def main():
    out, codes = sys.argv[1], sys.argv[2:]
    doc = Document()
    st = doc.styles["Normal"]; st.font.name = "Calibri"; st.font.size = Pt(10.5)
    for s in doc.sections:
        s.left_margin = s.right_margin = Cm(2); s.top_margin = s.bottom_margin = Cm(2)
    h = doc.add_heading("LearnSelf Learn content: faculty review pack", 0)
    doc.add_paragraph("B.Pharm, PCI syllabus 2026 (NEP 2020). All content is a DRAFT written for review. "
                      "Patients are fictional. Content is educational only and gives no dosing advice for real patients.")
    doc.add_paragraph("For each topic, please check accuracy, level and Indian context, and write comments in the table "
                      "after the topic. Sections appear in the order a student reads them.")
    total = 0
    for code in codes:
        c = yaml.safe_load((ROOT / "content" / f"{code}.yaml").read_text(encoding="utf-8"))
        doc.add_page_break()
        title = next((ln for ln in (ROOT / "content" / f"{code}.yaml").read_text(encoding="utf-8").splitlines() if ln.startswith("# ")), f"# {code}")
        doc.add_heading(title[2:].split(". DRAFT")[0].split(" (PCI")[0], 1)
        for u in c["units"]:
            doc.add_heading(f"Unit {u['n']}: {u['title']} ({u.get('hours', '?')} h)", 2)
            for t in u["topics"]:
                total += 1
                doc.add_heading(t["title"], 3)
                order = ORDER.get(t["type"][0], list(t["learn"]))
                keys = [k for k in order if k in t["learn"]] + [k for k in t["learn"] if k not in order]
                for k in keys:
                    b = t["learn"][k]
                    p = doc.add_paragraph(); r = p.add_run(b["title"]); r.bold = True; r.font.color.rgb = BLUE
                    markdown(doc, b["body"])
                p = doc.add_paragraph(); p.add_run("Build: ").bold = True
                runs(p, f"{t['build']['title']}. {t['build']['brief']}")
                p = doc.add_paragraph(); p.add_run("Common misconceptions to watch: ").bold = True
                p.add_run("; ".join(t.get("misconceptions", [])))
                review_table(doc)
    doc.save(out)
    print(f"Wrote {out}: {len(codes)} subjects, {total} topics")


if __name__ == "__main__":
    main()
