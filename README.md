# LearnSelf Campus

The LearnSelf college app. One codebase, one separate setup and database per college.

- **Academic mode:** Learn → Lab → Build for every topic, the student's mirror, teacher and admin views.
- **Personal mode:** the student's own projects and builds, project teams, the Arena (challenges, hackathons, government projects, research and internship calls posted inside the college), portfolio, Ask a guide and college events. It works inside the college.
- **Programme templates:** B.Pharm (PCI 2026) is the first one. Engineering, agriculture and other programmes plug in the same way.
- **Later: Connect.** A separate, invite-only platform that connects students across colleges with mentors, industry experts, internships, research work and jobs. It links to college apps through LearnSelf IDs, with the student's consent.

The learning methodology is hidden. It lives in a separate `internal` database area that no student, teacher or admin can reach. Students see their mirror. Nobody sees the method.

## Status: Phase 1 in progress, dummy data only

| Part | Where | Status |
|---|---|---|
| Database tables (academic + personal mode) | `supabase/migrations/…0100_core_tables.sql` | Done |
| Hidden methodology layer | `supabase/migrations/…0200_internal_methodology.sql` | Done |
| Access rules for every role | `supabase/migrations/…0300_access_rules.sql` | Done, 47 checks pass |
| B.Pharm PCI 2026 curriculum (Sem I–VIII in full with practicals, all semesters' subjects) | `setup/curriculum/bpharm_pci2026.json` | Done |
| Default method library v1.0 | `setup/curriculum/methods_v1.json` | Done |
| Manual college setup script | `setup/build_setup_sql.py` | Done |
| Dummy college: Kaveri College of Pharmacy, 60 students | `setup/dummy/` | Done |
| Evidence engine with the 4 fixes | `engine/` | Done |
| App skeleton (Next.js 16, Supabase) | `app/`, `lib/` | Done, builds cleanly |
| Learn content storage (hidden method assembles each page) | `supabase/migrations/…0500_learn_content.sql` | Done |
| Learn content, Semesters I–VIII (49 subjects, 757 topics, 3283 blocks) | `setup/content/*.yaml` | Draft, faculty review after all 8 semesters |
| Phase 1 screens: sign-in (email link + dummy demo sign-in), consent, student Learn/Lab/Build + mirror, teacher results/marking/coverage/tasks, admin | `app/` | Built, typechecks and builds |
| Personal mode: Projects & Teams, Arena inside the college, team entries, portfolio, Ask a guide, build prompt, pharmacy updates (adapted from learnself-phase1) | `app/student/personal`, `app/student/projects`, `app/student/arena`, `app/arena`, `app/guide/requests`, `supabase/migrations/…20261031000300_personal_arena.sql` | Built, typechecks and builds; access rules tested; screens tested end to end on a local copy |
| Student Home feed, Academic / Personal mode switch, phone bottom bar, invite-only chat (direct + team), block and report | `app/student/page.tsx`, `app/student/academic`, `components/Nav.tsx`, `app/chat`, `supabase/migrations/…20261031000400_chat.sql` | Built and tested (chat access rules: 30_chat_test.sql) |
| Engine run: evidence from labs, marks and builds → mirror (GitHub Action every 30 minutes, plus a Refresh button) | `engine/learnself_engine/runner.py`, `supabase/migrations/…0700_engine_io.sql` | Live: tested end to end on Vercel + Supabase (lab → mark → engine → mirror) |
| Mirror cards: each topic shows what we saw (work by name and date), why, one next step, and what changed; students can revise a submitted build (earlier versions kept) | `engine/learnself_engine/fusion.py` (`student_detail`), `app/student/mirror`, `supabase/migrations/…20261031000500_mirror_messages.sql` | Built and tested (engine tests, access rules, local end-to-end run) |
| Build reviews: guides review submitted topic builds (Shown / Partly / Not yet + comment), which counts in the mirror so topics without a practical can be confirmed; personal-mode builds get a review only if the student asks (a guide now, a mentor through Connect later). Next steps never point to a practical that doesn't exist; older results rebuilt with cards; "Your next steps" on student Home | `supabase/migrations/…20261031000600_build_review.sql`, `app/guide/class/[id]` (Builds tab), `app/guide/requests`, `app/student/projects/[id]`, `app/student/page.tsx` | Built and tested (40_build_review_test.sql, engine tests, local end-to-end run) |
| Mirror precision: next steps name the exact experiment to finish (or say it is waiting for marking); a student's own incomplete work (no link, very short write-up) is "not there yet" with what is missing, never "needs practice". Only a guide's mark or review can say "needs practice" | `engine/learnself_engine/`, `supabase/migrations/…20261031000700_practical_steps.sql` | Built and tested (engine tests, local end-to-end run) |

Deploying: `docs/DEPLOY.md`. Content progress: `docs/CONTENT_PROGRESS.md`.

## Getting started

1. Set up Supabase: follow `docs/SETUP_SUPABASE.md`. You only paste files into the Supabase SQL editor; no terminal needed.
2. Testing (for developers): `docs/TESTING.md`.

## Safety rules

- `LEARNSELF_DUMMY_DATA_ONLY=true` stays on until the DPDP legal review and the college agreement are done. The setup script refuses real data while it is on, and in dummy mode it accepts only `example.com` emails.
- Build agents and tools work on dummy data only.
- No real patient data is ever entered. All patient cases are fictional and educational.
- Keep "Confirm email" switched ON in Supabase Auth. Sign-in links a login to a pre-loaded person by email.

## Folder map

```
app/, lib/                 Next.js app (screens arrive in Phase 1)
supabase/migrations/       Database: tables, hidden methodology layer, access rules
supabase/tests/            Local-only test files (never run on Supabase)
setup/curriculum/          Programme templates and method library
setup/dummy/               Dummy college files + ready-to-paste setup SQL
setup/build_setup_sql.py   Builds the setup SQL for any college
engine/                    Evidence engine (Python) + tests
docs/                      Setup and testing guides
```
