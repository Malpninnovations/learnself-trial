-- LOCAL TEST: access rules for every role. Run after the stub, migrations and
-- the dummy college setup (see docs/TESTING.md). Stops at the first failure.
\set ON_ERROR_STOP 1
\set QUIET 1

-- ───────── Test helpers ─────────
create schema if not exists test;
grant usage on schema test to anon, authenticated;

create or replace function test.ok(cond boolean, label text) returns text language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', label; end if;
  return 'ok  ' || label;
end $$;

create or replace function test.denied(stmt text, label text) returns text language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL (was allowed): %', label;
exception
  when insufficient_privilege then return 'ok  ' || label || ' (denied)';
end $$;

create or replace function test.rows(stmt text) returns int language plpgsql as $$
declare n int;
begin execute stmt; get diagnostics n = row_count; return n; end $$;

grant execute on all functions in schema test to anon, authenticated;

-- ───────── Fixtures (as the engine / LearnSelf team) ─────────
insert into auth.users (id, email)
select gen_random_uuid(), p.email from public.person p
where p.email in ('kavya.001@students.example.com', 'tamilselvi.031@students.example.com',
                  'meenakshi@staff.example.com', 'principal@staff.example.com', 'team@learnself.example.com');

-- A teacher who teaches section A only (for isolation tests)
insert into public.person (role, full_name, email) values ('teacher', 'Test Teacher A', 'onlya@staff.example.com');
insert into public.teacher_assignment (teacher_id, subject_id, section_id)
select p.id, s.id, sec.id from public.person p, public.subject s, public.section sec
where p.email = 'onlya@staff.example.com' and s.code = 'BP104T' and sec.name = 'A';
insert into auth.users (id, email) values (gen_random_uuid(), 'onlya@staff.example.com');

select id as s1 from public.person where email = 'kavya.001@students.example.com' \gset
select id as s2 from public.person where email = 'tamilselvi.031@students.example.com' \gset
select auth_user_id as u_s1 from public.person where id = :'s1' \gset
select auth_user_id as u_s2 from public.person where id = :'s2' \gset
select auth_user_id as u_teacher from public.person where email = 'meenakshi@staff.example.com' \gset
select auth_user_id as u_onlya from public.person where email = 'onlya@staff.example.com' \gset
select auth_user_id as u_admin from public.person where email = 'principal@staff.example.com' \gset
select auth_user_id as u_team from public.person where email = 'team@learnself.example.com' \gset
select test.ok(:'u_s1' <> '' and :'u_team' <> '', 'sign-in links login to the pre-loaded person by email');

select pr.id as rbc from public.practical pr join public.subject s on s.id = pr.subject_id where s.code = 'BP109P' and pr.number = 9 \gset
select pr.id as hb  from public.practical pr join public.subject s on s.id = pr.subject_id where s.code = 'BP109P' and pr.number = 11 \gset
select u.id as unit3 from public.unit u join public.subject s on s.id = u.subject_id where s.code = 'BP104T' and u.number = 3 \gset
select t.id as topic_h from public.topic t where t.unit_id = :'unit3' and t.seq = 4 \gset

insert into public.lab_record (student_id, practical_id, status, data, submitted_at) values
  (:'s1', :'rbc', 'submitted', '{"expectation":"4.2-5.4 million/mm3","calculation":"470 x 10,000"}', now()),
  (:'s1', :'hb',  'draft',     '{}', null),
  (:'s2', :'rbc', 'submitted', '{}', now());
select id as rec_s1 from public.lab_record where student_id = :'s1' and practical_id = :'rbc' \gset
select id as draft_s1 from public.lab_record where student_id = :'s1' and practical_id = :'hb' \gset
insert into public.unit_outcome (student_id, unit_id, outcome) values (:'s1', :'unit3', 'needs_practice'), (:'s2', :'unit3', 'conflicting');
insert into public.topic_outcome (student_id, topic_id, outcome, evidence_summary) values (:'s1', :'topic_h', 'conflicting', 'Case note and lab record disagree');
insert into public.mirror_pattern (student_id, statement) values (:'s1', 'You check your own numbers and catch errors');
insert into internal.evidence_item (student_id, topic_id, kind, value, source) values (:'s1', :'topic_h', 'correctness', 0.9, 'lab_record');
insert into public.project (owner_id, title, visibility, looking_for_members) values (:'s2', 'Herbal cream from local plants', 'college', true);
insert into public.project (owner_id, title) values (:'s1', 'My private idea');
select id as proj_s2 from public.project where owner_id = :'s2' \gset
select s.id as sec_a from public.section s join public.batch b on b.id = s.batch_id where s.name = 'A' and b.admission_year = 2026 \gset
select id as sec_b from public.section where name = 'B' \gset

\echo
\echo '── Student (Kavya, section A) ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok((select count(*) from public.person) = 1, 'student sees only own person row (no other emails)');
select test.ok((select count(*) from public.lab_record) = 2, 'student sees only own lab records');
select test.ok((select count(*) from public.unit_outcome) = 1, 'student sees only own unit outcomes');
select test.ok((select count(*) from public.topic_outcome) = 1, 'student sees own topic outcomes (mirror)');
select test.ok((select count(*) from public.mirror_pattern) = 1, 'student sees own mirror patterns');
select test.ok((select count(*) from public.directory()) = 84, 'names directory lists college members (75 students, 8 teachers, 1 admin), not the LearnSelf team');
select test.ok((select count(*) from public.subject) = 80, 'curriculum is readable (all 80 subjects and practicals)');
select test.ok((select count(*) from public.project) = 2, 'sees own private project and college-visible project');
select test.denied('select * from internal.evidence_item', 'student cannot read evidence (methodology layer)');
select test.denied('select * from internal.topic_tag', 'student cannot read topic tags');
select test.denied('select * from internal.method_version', 'student cannot read methods');
select test.denied(format('insert into public.lab_record (student_id, practical_id) values (%L, %L)', :'s2', :'hb'), 'student cannot create a record for someone else');
select test.denied(format('insert into public.unit_outcome (student_id, unit_id, outcome) values (%L, %L, %L)', :'s1', :'unit3', 'demonstrated'), 'student cannot write own outcomes');
select test.ok(test.rows(format('update public.lab_record set data = ''{}'' where id = %L', :'rec_s1')) = 0, 'submitted record is locked');
select test.ok(test.rows(format('update public.lab_record set data = ''{"why":"x"}'' where id = %L', :'draft_s1')) = 1, 'draft record is editable');
select test.ok(test.rows(format('insert into public.project_member (project_id, person_id, status) values (%L, %L, ''requested'')', :'proj_s2', :'s1')) = 1, 'student can request to join a college project');
select test.ok(test.rows(format('update public.project_member set status = ''active'' where project_id = %L and person_id = %L', :'proj_s2', :'s1')) = 0, 'student cannot approve own join request');
select test.denied('select * from public.college_outcome_summary()', 'student cannot see admin summary');
reset role;

\echo
\echo '── Second student (section B) ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select count(*) from public.project where title = 'My private idea') = 0, 'cannot see another student''s private project');
select test.ok((select count(*) from public.topic_outcome) = 0, 'cannot see another student''s mirror');
select test.ok(test.rows(format('update public.project_member set status = ''active'' where project_id = %L and person_id = %L', :'proj_s2', :'s1')) = 1, 'project owner approves join request');
reset role;

\echo
\echo '── Teacher (BP104T, sections A and B) ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.person) = 61, 'teacher sees self + students of own sections');
select test.ok((select count(*) from public.unit_outcome) = 2, 'teacher sees unit outcomes with names');
select test.ok((select count(*) from public.topic_outcome) = 0, 'teacher does not see topic-level mirror');
select test.ok((select count(*) from public.mirror_pattern) = 0, 'teacher does not see strengths and patterns');
select test.ok((select count(*) from public.project) = 1, 'teacher sees only college-visible projects');
select test.denied('select * from internal.evidence_item', 'teacher cannot read methodology layer');
select test.ok(test.rows(format('insert into public.lab_mark (lab_record_id, teacher_id, marks, max_marks) values (%L, %L, 8, 10)', :'rec_s1', (select id from public.person where email = 'meenakshi@staff.example.com'))) = 1, 'teacher marks a submitted record');
select test.denied(format('insert into public.lab_mark (lab_record_id, teacher_id, marks, max_marks) values (%L, %L, 8, 10)', :'draft_s1', (select id from public.person where email = 'meenakshi@staff.example.com')), 'teacher cannot mark a draft');
select test.ok(test.rows(format('insert into public.notice (scope, section_id, title, posted_by) values (''section'', %L, ''Exp 10 due Friday'', %L)', :'sec_a', (select id from public.person where email = 'meenakshi@staff.example.com'))) = 1, 'teacher posts a section notice');
select test.denied(format('insert into public.notice (scope, title, posted_by) values (''college'', ''x'', %L)', (select id from public.person where email = 'meenakshi@staff.example.com')), 'teacher cannot post college-wide notice');
reset role;

\echo
\echo '── Teacher of section A only ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_onlya', false);
select test.ok((select count(*) from public.unit_outcome) = 1, 'sees outcomes of own section only');
select test.ok((select count(*) from public.lab_record where student_id = :'s2') = 0, 'cannot see other section''s records');
select test.denied(format('insert into public.notice (scope, section_id, title, posted_by) values (''section'', %L, ''x'', %L)', :'sec_b', (select id from public.person where email = 'onlya@staff.example.com')), 'cannot post to a section not taught');
reset role;

\echo
\echo '── Second student sees section A notice? ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select count(*) from public.notice) = 0, 'section B student does not see section A notice');
reset role;

\echo
\echo '── Principal / Admin ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_admin', false);
select test.ok((select count(*) from public.unit_outcome) = 0, 'admin sees no individual outcomes');
select test.ok((select count(*) from public.topic_outcome) = 0, 'admin sees no mirror');
select test.denied('select * from public.college_outcome_summary()', 'principal does not see results, not even counts');
select test.denied('select * from internal.method', 'admin cannot read methodology layer');
select test.ok(test.rows('update public.college set logo_url = ''https://example.com/logo.png''') = 1, 'admin updates college branding');
select test.ok(test.rows(format('insert into public.college_event (title, starts_on, posted_by) values (''Blood donation camp'', current_date, %L)', (select id from public.person where email = 'principal@staff.example.com'))) = 1, 'admin posts an event');
select test.ok(test.rows('delete from public.subject where code = ''BP101T''') = 0, 'admin cannot change curriculum');
reset role;

\echo
\echo '── LearnSelf team (app login) ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_team', false);
select test.ok((select count(*) from public.topic_outcome) = 1, 'team can support mirror issues');
select test.ok((select sum(needs_practice + conflicting) from public.college_outcome_summary()) = 2, 'team sees outcome counts for support');
select test.denied('select * from internal.evidence_item', 'methodology is still not reachable through the app API');
reset role;

\echo
\echo '── Signed-out visitor ──'
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.denied('select * from public.college', 'signed-out visitor sees nothing');
select test.denied('select * from public.directory()', 'signed-out visitor cannot list names');
reset role;

\echo
\echo 'ALL ACCESS-RULE TESTS PASSED'
