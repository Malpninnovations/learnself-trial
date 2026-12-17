#!/usr/bin/env python3
"""
LearnSelf Campus · manual college setup.

Builds ONE SQL file that sets up a college: curriculum, hidden topic tags,
default methods, college details, batches, sections, people and teacher
assignments. Paste the file into the Supabase SQL editor (or run it with psql).
It is safe to run more than once: existing rows are kept.

Usage (dummy college):
  python3 setup/build_setup_sql.py \
    --college setup/dummy/college.json \
    --students setup/dummy/students.csv \
    --staff setup/dummy/staff.csv \
    --out setup/output/setup_kcp.sql

Safety: while the college file says "dummy": true, every email must end in
example.com (a reserved test domain). Real data is refused unless
--real-data is passed AND LEARNSELF_DUMMY_DATA_ONLY=false is set.
"""
import argparse
import csv
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CURRICULA = {"BPHARM": ROOT / "curriculum" / "bpharm_pci2026.json"}
METHODS = ROOT / "curriculum" / "methods_v1.json"


def fail(msg):
    sys.exit(f"Setup stopped: {msg}")


def check_email(email, dummy):
    email = email.strip().lower()
    if "@" not in email:
        fail(f"'{email}' is not an email address")
    if dummy and not email.endswith("example.com"):
        fail(f"dummy mode allows only example.com emails, found '{email}'")
    return email


def merge_content(cur):
    """Where a subject has a content file (setup/content/<CODE>.yaml), its units
    and topics are the authority, so the curriculum and content always match."""
    import yaml
    for sb in cur["subjects"]:
        f = ROOT / "content" / f"{sb['code']}.yaml"
        if not f.exists():
            continue
        c = yaml.safe_load(f.read_text(encoding="utf-8"))
        sb["units"] = [{"n": u["n"], "title": u["title"], "hours": u.get("hours"),
                        "topics": [t["title"] for t in u["topics"]],
                        "tags": {str(i): t["type"] for i, t in enumerate(u["topics"], start=1) if t.get("type")}}
                       for u in c["units"]]
    return cur


def dollar(obj):
    """JSON as a dollar-quoted SQL literal (no escaping problems)."""
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"))
    if "$ls$" in text:
        fail("data contains the reserved marker $ls$")
    return f"$ls${text}$ls$::jsonb"


def people_json(cfg, students, staff, dummy):
    """Validate people and build the list for app.load_college()."""
    code = cfg["college"]["short_code"]
    batches = {b["admission_year"]: b for b in cfg["batches"]}
    first_year = cfg["batches"][0]["admission_year"]
    people, emails, ids = [], set(), set()

    def add_email(e):
        e = check_email(e, dummy)
        if e in emails:
            fail(f"duplicate email {e}")
        emails.add(e)
        return e

    for r in students:
        year = int(r.get("admission_year") or first_year)
        b = batches.get(year) or fail(f"student {r['full_name']}: no batch for admission year {year}")
        if r["section"] not in b["sections"]:
            fail(f"student {r['full_name']}: section {r['section']} not in batch {b['label']}")
        lsid = f"LS-{code}-{year % 100:02d}-{int(r['learnself_seq']):03d}"
        if lsid in ids:
            fail(f"duplicate LearnSelf ID {lsid}")
        ids.add(lsid)
        people.append({"role": "student", "full_name": r["full_name"].strip(), "email": add_email(r["email"]),
                       "learnself_id": lsid, "admission_year": year, "section": r["section"],
                       "roll_no": r.get("roll_no") or None,
                       "is_minor": str(r.get("is_minor", "false")).lower() == "true"})
    for r in staff:
        role = r["role"].strip()
        if role not in ("teacher", "admin", "team"):
            fail(f"staff {r['full_name']}: unknown role '{role}'")
        for sec in [x for x in r.get("sections", "").split(";") if x]:
            if ":" in sec:
                y, n = sec.split(":", 1)
                if not y.isdigit() or int(y) not in batches or n not in batches[int(y)]["sections"]:
                    fail(f"staff {r['full_name']}: section {sec} does not match any batch")
        people.append({"role": role, "full_name": r["full_name"].strip(), "email": add_email(r["email"]),
                       "subjects": [x for x in r.get("subjects", "").split(";") if x],
                       "sections": [x for x in r.get("sections", "").split(";") if x]})
    return people


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--college", required=True)
    ap.add_argument("--students", required=True)
    ap.add_argument("--staff", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--real-data", action="store_true", help="allow non-dummy data (needs LEARNSELF_DUMMY_DATA_ONLY=false)")
    a = ap.parse_args()

    cfg = json.loads(Path(a.college).read_text(encoding="utf-8"))
    dummy = bool(cfg.get("dummy"))
    if not dummy:
        if not a.real_data or os.environ.get("LEARNSELF_DUMMY_DATA_ONLY", "true").lower() != "false":
            fail("this is real college data. Pass --real-data and set LEARNSELF_DUMMY_DATA_ONLY=false, "
                 "only after the DPDP review and the college agreement are done.")

    programmes = {b["programme"] for b in cfg["batches"]}
    with open(a.students, newline="", encoding="utf-8") as f:
        students = list(csv.DictReader(f))
    with open(a.staff, newline="", encoding="utf-8") as f:
        staff = list(csv.DictReader(f))

    out = ["-- Generated by setup/build_setup_sql.py. Do not edit by hand.",
           f"-- College: {cfg['college']['name']} ({'DUMMY DATA' if dummy else 'REAL DATA'})",
           "-- Needs migrations 1-4. Paste into the Supabase SQL editor and Run.",
           "begin;"]
    for code in sorted(programmes):
        if code not in CURRICULA:
            fail(f"no curriculum template for programme {code}")
        out.append(f"select app.load_curriculum({dollar(merge_content(json.loads(CURRICULA[code].read_text(encoding='utf-8'))))});")
    out.append(f"select app.load_methods({dollar(json.loads(METHODS.read_text(encoding='utf-8')))});")
    people = people_json(cfg, students, staff, dummy)
    out.append(f"select app.load_college({dollar({k: cfg[k] for k in ('college', 'batches')})}, {dollar(people)});")
    out.append("commit;")

    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text("\n".join(out) + "\n", encoding="utf-8")
    print(f"Wrote {a.out}: {len(students)} students, {len(staff)} staff.")


if __name__ == "__main__":
    main()
