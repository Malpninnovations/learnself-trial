# Learn content progress (PCI B.Pharm 2026)

Source of truth for syllabus text: `docs/reference/pci_bpharm_2026_syllabus.txt` (local only, not in git;
extracted from the PCI 2026 syllabus PDF). Content files: `setup/content/<CODE>.yaml`.
Check + build: `python3 setup/build_content_sql.py` → `setup/content/load_content.sql`.

Rules for every topic:
- `type: [primary, secondary]` from T1–T11; blocks for every Learn step of that type's methods
  (see `setup/curriculum/methods_v1.json`).
- Student-facing words only: no "method", "topic type", "engine" talk.
- A build brief, misconceptions, and evidence hints (lab refs like BP109P-9).
- Patients are fictional and recur across subjects: Selvam (56, auto driver, Madurai: hypertension → angina → heart failure, later diabetes);
  Lakshmi (19, hostel student: iron-deficiency anaemia); Ravi (8: haemophilia A); Kamala (62, retired teacher: osteoporosis, glaucoma).
  From Semester V onwards the same patients reappear years later (Selvam 62, Lakshmi 34, Ravi 19, Kamala 71); write the
  later age as "Selvam, now 62," so students see the time jump.
- Educational only: no dosing advice for real patients.
- Every file is a DRAFT until a pharmacy teacher marks it reviewed.

| Sem | Code | Subject | Status |
|---|---|---|---|
| I | BP101T | Basics of Python Programming for Pharmaceutical Sciences | **draft done** (14 topics, 56 blocks) |
| I | BP102T | General Pharmacy | **draft done** (15 topics, 69 blocks) |
| I | BP103T | Healthcare Psychology and Communication Skills | **draft done** (15 topics, 60 blocks) |
| I | BP104T | Human Anatomy, Physiology and Pathophysiology I | **draft done** (25 topics, 100 blocks) |
| I | BP105T | Introduction to Pharmacognosy | **draft done** (15 topics, 64 blocks) |
| I | BP106T | Pharmaceutical Inorganic and Analytical Chemistry | **draft done** (15 topics, 69 blocks) |
| II | BP201T | Applied Biostatistics and Data Analytics | **draft done** (16 topics, 64 blocks) |
| II | BP202T | Biochemistry | **draft done** (23 topics, 103 blocks) |
| II | BP203T | Human Anatomy, Physiology and Pathophysiology II | **draft done** (26 topics, 104 blocks) |
| II | BP204T | Pharmaceutical Organic Chemistry | **draft done** (16 topics, 80 blocks) |
| II | BP205T | Pharmacognosy and Phytochemistry | **draft done** (18 topics, 80 blocks) |
| II | BP206T | Physical Pharmaceutics | **draft done** (15 topics, 68 blocks) |
| III | BP301T | Introduction to Machine Learning in Pharmaceutical Sciences | **draft done** (13 topics, 52 blocks) |
| III | BP302T | Environmental Sciences | **draft done** (8 topics, 32 blocks) |
| III | BP303T | Ethics and Universal Human Values | **draft done** (9 topics, 36 blocks) |
| III | BP304T | General Pharmacology | **draft done** (21 topics, 91 blocks) |
| III | BP305T | Heterocyclic Compounds and Stereochemistry | **draft done** (16 topics, 80 blocks) |
| III | BP306T | Pharmaceutical Dosage Forms I | **draft done** (16 topics, 80 blocks) |
| III | BP307T | Pharmaceutical Engineering | **draft done** (14 topics, 67 blocks) |
| III | BP308T | Pharmaceutical Microbiology | **draft done** (16 topics, 73 blocks) |
| IV | BP401T | Herbal Drug Technology | **draft done** (16 topics, 73 blocks) |
| IV | BP402T | Medicinal Chemistry | **draft done** (16 topics, 80 blocks) |
| IV | BP403T | Pharmaceutical Biotechnology | **draft done** (15 topics, 73 blocks) |
| IV | BP404T | Social Pharmacy and Public Health | **draft done** (17 topics, 65 blocks) |
| IV | BP405T | Systemic Pharmacology I | **draft done** (27 topics, 134 blocks) |
| IV | BP411I | Mandatory Internship I | no Learn content (internship) |
| V | BP501T | Biomedicinal Chemistry | **draft done** (18 topics, 90 blocks) |
| V | BP502T | Industrial Pharmacognosy | **draft done** (14 topics, 59 blocks) |
| V | BP503T | Innovation and Startup Ecosystem | **draft done** (12 topics, 48 blocks) |
| V | BP504T | Pharmaceutical Dosage Forms II | **draft done** (12 topics, 60 blocks) |
| V | BP505T | Pharmaceutical Quality Assurance | **draft done** (14 topics, 52 blocks) |
| V | BP506T | Systemic Pharmacology II | **draft done** (27 topics, 133 blocks) |
| VI | BP601T | Advanced Pharmacognosy | **draft done** (13 topics, 53 blocks) |
| VI | BP602T | Biopharmaceutics and Pharmacokinetics | **draft done** (18 topics, 72 blocks) |
| VI | BP603T | Intellectual Property Rights | **draft done** (10 topics, 31 blocks) |
| VI | BP604T | AI Applications in Pharmaceutical Sciences | **draft done** (10 topics, 39 blocks) |
| VI | BP605T | Pharmaceutical Analysis | **draft done** (16 topics, 80 blocks) |
| VI | BP606T | Pharmaceutical Jurisprudence | **draft done** (19 topics, 57 blocks) |
| VII | BP701T | Biostatistics and Research Methodology | **draft done** (15 topics, 61 blocks) |
| VII | BP702T | Cosmetics and Cosmeceuticals | **draft done** (11 topics, 52 blocks) |
| VII | BP703T | AI in Clinical Applications | **draft done** (9 topics, 36 blocks) |
| VII | BP704T | Modern Analytical Techniques | **draft done** (13 topics, 65 blocks) |
| VII | BP705T | Pharmacovigilance | **draft done** (15 topics, 61 blocks) |
| VII | BP706T | Pharmacy Practice | **draft done** (16 topics, 64 blocks) |
| VII | BP707T | Regulatory Affairs | **draft done** (11 topics, 33 blocks) |
| VIII | BP801T | Ethics and Translational Applications of AI in Pharmacy | **draft done** (9 topics, 34 blocks) |
| VIII | BP802T | Clinical Pharmacotherapeutics | **draft done** (19 topics, 76 blocks) |
| VIII | BP803T | Industrial Pharmacy and Facility Design | **draft done** (12 topics, 52 blocks) |
| VIII | BP804T | Pharmaceutical Management | **draft done** (10 topics, 40 blocks) |
| VIII | BP805T | Sterile Dosage Forms and Novel Drug Delivery Systems | **draft done** (17 topics, 82 blocks) |
| — | Electives (AEC/SEC/VAC) | by college choice | later |

**Semester I complete:** 6 subjects, 99 topics, 418 blocks.
**Semester II complete:** 6 subjects, 114 topics, 499 blocks; practicals BP207P–BP211P (63 experiments) added to the curriculum.
**Semester III complete:** 8 subjects, 113 topics, 511 blocks; practicals BP309P–BP311P (43 experiments) added.
**Semester IV complete:** 5 subjects, 91 topics, 425 blocks; practicals BP406P–BP410P (84 experiments) added.

**Semester V complete:** 6 subjects, 97 topics, 442 blocks; practicals BP507P–BP510P (63 experiments) added. BP503T and BP505T have no practical, so their topics carry no lab links.

**Semester VI complete:** 6 subjects, 86 topics, 332 blocks; practicals BP608P–BP609P (28 experiments) added. The AEC (BP607T) and SEC (BP610P) electives are not included, as with electives in earlier semesters. Note for faculty: the Medicinal and Toilet Preparations Act listed in BP606T was repealed under GST in 2017; the topic teaches it with that update.

**Semester VII complete:** 7 subjects, 90 topics, 372 blocks; practical BP709P (14 experiments) added. AEC elective BP708T and Research Project BP710RP have no Learn content.

**Semester VIII complete:** 5 subjects, 67 topics, 284 blocks; practicals for BP807P (12, linked to BP804T) and BP808P (17, linked to BP805T) added. Electives BP806T and BP809P, and Research Project BP810RP, have no Learn content.

**All 8 semesters drafted:** 49 theory subjects, 757 topics, 3283 blocks. Next step: faculty review packs.

**Content review (22 Nov 2026):** all 49 subjects audited; 191 blocks improved in 20 subjects (all 64 RUN/MODIFY/OWN-DATA/INTERPRET
topics rewritten with runnable, self-contained code on fictional data; 5 factual errors corrected; patient time-jump markers added).
Still DRAFT. Faculty review items, syllabus gaps (Semesters II–VIII need the official syllabus) and next steps: `docs/CONTENT_REVIEW_REPORT.md`.
To load only the 20 changed subjects into an existing database, run in the SQL editor, in order:
`setup/content/load_content_review_nov2026_part1.sql`, `_part2.sql`, `_part3.sql` (safe to re-run; topics keep their IDs, so student work stays linked).
All drafts await faculty review, which will happen once all 8 semesters are written.

Loading a semester into an existing college: paste `setup/curriculum/update_curriculum.sql` first, then the
semester's content file(s) (`setup/content/load_content_sem2a.sql`/`sem2b`, `load_content_sem3a.sql`/`sem3b`, `load_content_sem4a.sql`/`sem4b`). Build them with
`python3 setup/build_curriculum_update_sql.py` and `python3 setup/build_content_sql.py CODE... --out=NAME.sql`.
