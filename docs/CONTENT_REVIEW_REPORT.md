# Content review report: LearnSelf Campus B.Pharm Learn content

Review date: 22 November 2026. Scope: `setup/content/*.yaml` (49 theory subjects, Semesters I–VIII).
Status: **all content remains DRAFT**. Nothing in this review marks any file as faculty-approved.

## 1. Summary

| | Count |
|---|---|
| Subjects checked (automated audit, all 8 semesters) | 49 |
| Topics checked | 757 |
| Learn blocks checked | 3,283 |
| Blocks rewritten or corrected | 191 (in 20 subject files) |
| Topics with the RUN / MODIFY / OWN-DATA / INTERPRET experience, all reviewed | 64 (11 subjects) |
| Python examples in the content after review | 152 (up from 70) |
| Python examples verified by running them | all new and rewritten examples, run in a clean environment |
| Factual errors corrected | 5 (see section 5) |
| Items flagged for faculty review | 16 (see section 6) |
| Structural changes (units, topics, steps, builds, misconceptions, evidence hints) | none |

**What "checked" means here.** Every block in all eight semesters went through an automated audit (structure, spelling, runnable code, duplicated text, patient-story consistency, dose-like statements, lab references, syllabus coverage). Every finding was then read and acted on by hand. In addition, all 64 RUN/MODIFY/OWN-DATA/INTERPRET topics were read in full and improved. The other ~690 topics were **not** rewritten line by line in this session; section 8 sets out how to continue.

## 2. How the review was done

1. Inspected `docs/CONTENT_PROGRESS.md`, the 49 YAML files, `setup/curriculum/methods_v1.json`, `setup/curriculum/bpharm_pci2026.json` and `setup/build_content_sql.py`.
2. Ran a read-only audit over every block (script kept outside the project).
3. Edited YAML surgically: only the changed block text is replaced; comments, layout and every other byte are untouched. Each edit was re-parsed and compared against the original.
4. Ran every Python example in a clean environment (NumPy, pandas, Matplotlib, SciPy, scikit-learn, statsmodels, RDKit).
5. Checked every numeric claim in rewritten text against the output of its own code (for example "about one patient in six had an ADR").
6. Rebuilt all SQL load files with `setup/build_content_sql.py`. **No SQL was run against Supabase.**

The learning steps are unchanged. Note that RUN, MODIFY, OWN-DATA and INTERPRET belong to topic type T10 only; other topic types use their own steps (for example predict → reveal-compare, case → roleplay), and those were kept.

## 3. Subjects reviewed, by batch

Blocks changed per subject (all other subjects: audited, no change needed).

| Batch | Subjects with changes |
|---|---|
| 1: Sem I–II | BP101T (56, full rewrite), BP201T (24), BP105T (1), BP106T (2), BP203T (1) |
| 2: Sem III–IV | BP301T (30), BP306T (3), BP401T (1), BP405T (2) |
| 3: Sem V–VI | BP604T (17), BP601T (2), BP602T (2), BP502T (1), BP504T (1), BP506T (3) |
| 4: Sem VII–VIII | BP703T (15), BP801T (8), BP701T (2), BP706T (4), BP802T (16) |

BP403T and BP404T each have one T10 topic; both were reviewed and found sound and runnable, so they were left unchanged.

## 4. Improvements made

**RUN / MODIFY / OWN-DATA / INTERPRET (64 topics).**
- Every code example now runs on its own. Previously, 20 examples failed because they used variables defined in another block, and many in BP301T used `X_train`, `y_test` or files that did not exist.
- Each topic now has a **fictional dataset made in code** (with a fixed random seed), so students do not depend on a "teacher-provided" file that may not exist.
- **MODIFY** asks students to predict before running, then change one thing and compare.
- **OWN-DATA** gives a realistic task with data, then asks students to extend it with their own anonymised practical results.
- **INTERPRET** asks for reasoning, limitations and what would change the conclusion, and no longer repeats the RUN explanation.
- The 31 Semester V–VIII AI topics (BP601T, BP602T, BP604T, BP701T, BP703T, BP801T) were text-only. They now include runnable demonstrations where an analysis is described, including:
  - NCA and dosing-regimen simulation
  - enrichment factor and network hubs
  - authentication classifier and QSAR workflow
  - release kinetics, ICH Q1E shelf life with confidence limits, and pass/fail prediction
  - PLS with pre-processing and a counterfeit classifier
  - phenytoin Michaelis–Menten versus linear and random-forest models
  - ROR/PRR with confidence intervals, AKI risk model, calibration and fairness checks
  - CDSS rules and alert fatigue, and a readmission points score
  - PDC adherence, demand forecasting by MAPE, a leakage demonstration and dengue lag selection

  Clear explanatory text and lab-based tasks were kept as they were.

**Across all semesters.**
- **Patient timeline:** recurring patients appear older from Semester V (Selvam 62, Kamala 71, Lakshmi 34, Ravi 19) with no explanation, which read as contradictions (for example Ravi is 8 in Semester I and 19 in Semester V). All 16 later-age mentions now read "Ravi, now 19," and the rule is added to `CONTENT_PROGRESS.md`.
- **Spelling:** the content consistently uses Indian/British spelling. Three stray "sulfate"s became "sulphate" to match IP names. INCI cosmetic names (sodium laureth sulfate) and "acetaminophen (paracetamol)" were kept on purpose.
- **Typos:** codespell found 105 hits. All were checked; almost all are correct technical terms (torsades de pointes, dura mater, trough level, LOD, AAS, Hepler and Strand). None needed changing.
- **Short blocks:** 17 short recap and explanation blocks were expanded with the link to the topic they introduce and a check question (BP802T disease "normal-flow-map" blocks, BP203T, BP405T, BP306T, BP401T, BP105T, BP106T). The 47 "predict" and 9 "reflect" prompts were left brief on purpose: they pose a question that the next block answers.

## 5. Accuracy corrections

| Subject | Was | Now |
|---|---|---|
| BP101T NumPy arrays | Half-life "2.1 h" from the block's own data | About 4.9 h (k ≈ 0.140/h) |
| BP301T Linear regression | Dose-response slope "10.6 points per doubling" | 11.6, which is what the data give |
| BP306T In-process QC | Uniformity of weight: "> 250 mg: ±5%" (250 mg fell in no band) | "250 mg or more: ±5%"; "more than 80 and less than 250 mg: ±7.5%" (IP wording) |
| BP703T Risk prediction | Pima Indians Diabetes dataset with no context | Notes that it comes from Akimel O'odham (Pima) women in Arizona, USA, not India, and does not represent Indian patients |
| BP101T Uniformity of weight | Exercise data in which no tablet failed, so the test showed nothing | Data now give one tablet outside the limit, and the IP rule is stated for the weight band |

## 6. Items for faculty review

All 57 dose-like statements were read in context. Every one is inside a worked calculation, a fictional case or a counselling example, with no personal dosing advice. The values checked against standard references were left unchanged, including:
- adrenaline 0.5 mg IM (children 0.01 mg/kg)
- aspirin 75–150 mg antiplatelet; folic acid 400 µg or 5 mg
- iron poisoning thresholds 20 and 60 mg/kg; GHS Category 1
- WHO zinc for diarrhoea
- levetiracetam, nitrofurantoin, levothyroxine 1.6 µg/kg, alendronate 70 mg weekly
- H. pylori triple therapy; endotoxin K = 5 EU/kg
- the phenytoin Michaelis–Menten arithmetic

Please verify the following against your current references.

1. **BP506T**: "prednisolone above about 7.5 mg/day for more than 3 weeks suppresses the HPA axis". Thresholds differ between references.
2. **BP405T**: expected Hb rise on oral iron "roughly 1 g/dL every 2–3 weeks". Some references state about 2 g/dL in 3–4 weeks.
3. **BP506T**: lignocaine maximum "about 3 mg/kg plain, 7 mg/kg with adrenaline". Some references give 4.5 mg/kg plain.
4. **BP103T**: SBAR example of amoxicillin 1 g TDS for a 24 kg child, changed to 500 mg TDS. Confirm that the example dose suits your teaching.
5. **BP606T**: Schedule H1 register retention (3 years) and Schedule X record retention (2 years). Check against the current Drugs Rules.
6. **BP606T**: the Medicinal and Toilet Preparations Act note (repealed under GST, 2017). Already noted in CONTENT_PROGRESS.
7. **BP101T**: BMI cut-offs. The example uses WHO cut-offs and notes that Indian guidance uses lower ones; confirm which your college teaches.
8. **BP101T and BP201T**: haemoglobin reference ranges used in exercises (F 12.0–15.5, M 13.5–17.5 g/dL). These are illustrative; labs differ.
9. **BP306T and BP101T**: IP uniformity-of-weight bands. Confirm against the IP edition the college uses.
10. **BP604T**: ICH Q1E poolability at a significance level of 0.25, and the extrapolation limits (up to twice the real-time data, not more than 12 months beyond).
11. **BP604T**: Korsmeyer–Peppas n boundaries (0.45 / 0.89, for cylinders).
12. **BP403T**: Human Genome Project and GenomeIndia figures. These can date quickly.
13. **BP601T, BP604T and BP703T**: names and availability of online tools (SwissADME, pkCSM, ADMETlab, ProTox, IMPPAT, TCMSP, AYUSH Research Portal). Tools change or close.
14. **BP703T and BP801T**: the ICMR AI guidelines (2023), DPDP Act 2023, CDSCO medical device software and EU AI Act references. Regulation is changing.
15. **BP802T**: oral iron 60–120 mg elemental per day or alternate days. Compare with current national guidance (Anemia Mukt Bharat).
16. **All new code examples**: coefficients, odds ratios and effects are **invented for practice**. The text says so, but a reviewer should confirm that no simulated value reads like a real clinical fact.

## 7. Missing or incomplete areas

- **Syllabus alignment, Semesters II–VIII.** The project's parsed syllabus (`bpharm_pci2026.json`) has unit-by-unit topics for Semester I only. The other 43 subjects list no units, and the raw syllabus text (`docs/reference/pci_bpharm_2026_syllabus.txt`) is not in the project. **Alignment for Semesters II–VIII could not be verified and needs checking against the official PCI 2026 syllabus.**
- **Semester I alignment.** All syllabus topics are covered. The audit flagged 8 items whose wording differs from the topic titles (for example "Tissue types" is covered by "Tissues – epithelial, connective, muscular and nervous"); each was checked and found covered.
- **Electives and internships** (AEC/SEC/VAC, BP411I, research projects) have no Learn content, as before.
- **The ~690 non-T10 topics** were audited but not rewritten line by line.
- **"Predict" and "reflect" prompts** were left short on purpose.
- **One code cell** (`%%writefile pharmcalc.py` in BP101T) is a Jupyter command, so it runs in Jupyter but not as a plain Python script. This is expected.

## 8. Validation results

- `python3 setup/build_content_sql.py`: **all 49 subjects OK**, 757 topics, 3,283 blocks. It rewrote `setup/content/load_content.sql`.
- The semester SQL files were rebuilt with their original subject groupings: `load_content_sem2a.sql` to `load_content_sem8b.sql`.
- Structural comparison with the original files: no unit, topic, step key, build brief, misconception, evidence hint or file header changed; no topic or block was deleted.
- All new and rewritten Python examples ran without error, and the numbers stated in the text match the code's output.
- Remaining audit hits are expected:
  - short predict/reflect prompts
  - spelling hits that are technical terms or code variable names (`te`, `ehr`, `mape`)
  - setup lines repeated on purpose so each block runs on its own
  - the Jupyter `%%writefile` cell
  - the deliberate "acetaminophen (paracetamol)"
- **Not done:** no SQL was executed against Supabase, and no live app testing was part of this review.

## 9. Remaining work

1. **Faculty review** of the 16 items above, then of each subject. Export review packs with `python3 setup/export_review_docx.py OUT.docx BP101T ...`.
2. **Syllabus check for Semesters II–VIII** once the official PCI 2026 syllabus text is available. Add its units to `bpharm_pci2026.json`.
3. **Line-by-line editorial pass on the other ~690 topics**, batch by batch (Sem I–II → III–IV → V–VI → VII–VIII), using the same rules: surgical edits, runnable code, numbers checked against outputs, nothing marked approved.
4. Load updated content into a **test** college first, then production, using the rebuilt SQL files.

## 10. Reproducing the checks

```bash
pip install pyyaml          # plus numpy pandas matplotlib scipy scikit-learn statsmodels to run the examples
python3 setup/build_content_sql.py                       # validate all subjects and write load_content.sql
python3 setup/build_content_sql.py BP201T BP202T BP203T --out=load_content_sem2a.sql   # one semester file
python3 setup/export_review_docx.py review_BP101T.docx BP101T                          # faculty review pack
```
