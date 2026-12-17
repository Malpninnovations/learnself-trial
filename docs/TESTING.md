# Testing (developers)

## Access rules (needs a local PostgreSQL 15+)
```bash
createdb lsc
psql -d lsc -v ON_ERROR_STOP=1 -f supabase/tests/00_local_supabase_stub.sql   # local only: fake Supabase roles + auth
for f in supabase/migrations/*.sql; do psql -d lsc -v ON_ERROR_STOP=1 -f "$f"; done
psql -d lsc -v ON_ERROR_STOP=1 -f setup/dummy/setup_kcp_dummy.sql
psql -d lsc -v ON_ERROR_STOP=1 -f setup/dummy/personal_dummy.sql
psql -d lsc -X -t -A -f supabase/tests/10_access_rules_test.sql
psql -d lsc -X -t -A -f supabase/tests/20_personal_arena_test.sql
psql -d lsc -X -t -A -f supabase/tests/30_chat_test.sql
psql -d lsc -X -t -A -f supabase/tests/40_build_review_test.sql
```
The two test files print one `ok` line per check and end with `ALL ACCESS-RULE TESTS PASSED` and `ALL PERSONAL-MODE TESTS PASSED`. It stops at the first failure.

Covered: student, second student, teacher of both sections, teacher of one section, principal/admin, LearnSelf team login and signed-out visitor. Includes the key rule that no app role can read the `internal` methodology schema. The personal-mode file covers Arena posting, team entries (drafts private to the team, size limits, locking), Ask a guide, and team builds.

## Evidence engine
```bash
cd engine && python3 -m pytest -q
```
35 tests, including ones for each of the five fixes (conflicting state, insufficient logic, forgetting, unknown is not zero, and self-submitted work alone is not judged) and for the mirror cards (a reason and a next step for every result, never scores or method names, never a practical that doesn't exist, guide build reviews, the exact experiment to finish, incomplete own work never counting against the student).

## App
```bash
npm install
npm run typecheck
npm run build
```

## Regenerate the dummy setup SQL
```bash
python3 setup/build_setup_sql.py --college setup/dummy/college.json \
  --students setup/dummy/students.csv --staff setup/dummy/staff.csv \
  --out setup/dummy/setup_kcp_dummy.sql
```
