-- LOCAL TEST: personal mode (Arena, team entries, Ask a guide, team builds).
-- Run right after 10_access_rules_test.sql in the same database, with
-- setup/dummy/personal_dummy.sql loaded (see docs/TESTING.md).
\set ON_ERROR_STOP 1
\set QUIET 1

create or replace function test.fails(stmt text, label text) returns text language plpgsql as $$
begin
  execute stmt;
  raise exception 'FAIL (was allowed): %', label;
exception
  when insufficient_privilege or invalid_parameter_value or check_violation then return 'ok  ' || label || ' (refused)';
end $$;
grant execute on function test.fails(text, text) to authenticated, anon;

-- Fixtures: s1 (Kavya, section A) is an active member of s2's college project "Herbal cream".
-- s3 (section A) is in no team.
insert into auth.users (id, email) values (gen_random_uuid(), 'abinaya.013@students.example.com');
select id as s1 from public.person where email = 'kavya.001@students.example.com' \gset
select id as s2 from public.person where email = 'tamilselvi.031@students.example.com' \gset
select id as s3 from public.person where email = 'abinaya.013@students.example.com' \gset
select id as teacher from public.person where email = 'meenakshi@staff.example.com' \gset
select id as onlya from public.person where email = 'onlya@staff.example.com' \gset
select id as admin from public.person where email = 'principal@staff.example.com' \gset
select auth_user_id as u_s1 from public.person where id = :'s1' \gset
select auth_user_id as u_s2 from public.person where id = :'s2' \gset
select auth_user_id as u_s3 from public.person where id = :'s3' \gset
select auth_user_id as u_teacher from public.person where id = :'teacher' \gset
select auth_user_id as u_onlya from public.person where id = :'onlya' \gset
select auth_user_id as u_admin from public.person where id = :'admin' \gset
select auth_user_id as u_team from public.person where email = 'team@learnself.example.com' \gset
select id as proj from public.project where title = 'Herbal cream from local plants' \gset
select id as item from public.arena_item where title like '[Sample] Campus Health Hack%' \gset
select t.id as topic from public.topic t join public.unit u on u.id = t.unit_id join public.subject s on s.id = u.subject_id
  where s.code = 'BP105T' order by u.number, t.seq limit 1 \gset
select test.ok((select status from public.project_member where project_id = :'proj' and person_id = :'s1') = 'active', 'fixture: s1 is in s2''s team');
select test.ok((select count(*) from public.arena_item where title like '[Sample]%') = 5, 'sample Arena items loaded');

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s3', false);
insert into public.project (owner_id, title) values (:'s3', 'Read-back check') returning id as readback \gset
select test.ok(:'readback' <> '', 'student creates a project and reads it back in one step');
reset role;

\echo
\echo '── Arena posting ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok((select count(*) from public.arena_item) = 5, 'student sees every Arena item');
select test.fails(format('insert into public.arena_item (kind, title, posted_by) values (''challenge'', ''x'', %L)', :'s1'), 'student cannot post to Arena');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok(test.rows(format('insert into public.arena_item (kind, title, team_size_max, posted_by) values (''challenge'', ''Solo tablet-hardness challenge'', 1, %L)', :'teacher')) = 1, 'guide posts an Arena challenge');
select test.fails(format('insert into public.arena_item (kind, title, posted_by) values (''challenge'', ''x'', %L)', :'admin'), 'guide cannot post in someone else''s name');
reset role;
select id as solo from public.arena_item where title = 'Solo tablet-hardness challenge' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_admin', false);
select test.ok(test.rows(format('insert into public.arena_item (kind, title, posted_by) values (''hackathon'', ''Principal''''s pharma quiz-free hackathon'', %L)', :'admin')) = 1, 'principal posts an Arena hackathon');
select test.ok(test.rows(format('update public.arena_item set summary = ''changed'' where id = %L', :'solo')) = 0, 'principal cannot edit a guide''s Arena item');
reset role;

\echo
\echo '── Team builds ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok(test.rows(format('insert into public.build (student_id, mode, project_id, topic_id, title, data, status) values (%L, ''personal'', %L, %L, ''Cream batch 1'', ''{"what":"Made a small batch","link":"https://example.com/b1"}'', ''submitted'')', :'s1', :'proj', :'topic')) = 1, 'team member adds a personal build to the team project');
reset role;
select id as build from public.build where title = 'Cream batch 1' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select count(*) from public.build where id = :'build') = 1, 'project owner sees a teammate''s build');
select test.ok(test.rows(format('update public.build set title = ''hijack'' where id = %L', :'build')) = 0, 'only the author can change a build');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.build where id = :'build') = 0, 'guides do not see personal builds');
reset role;

select test.ok((public.engine_feed('-infinity'::timestamptz)->'builds') @> jsonb_build_array(jsonb_build_object('id', :'build')), 'engine reads personal builds that name a topic');

\echo
\echo '── Arena entries ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok(test.rows(format('insert into public.arena_entry (item_id, project_id, created_by) values (%L, %L, %L)', :'item', :'proj', :'s1')) = 1, 'team member starts an entry for the team');
select test.fails(format('insert into public.arena_entry (item_id, project_id, created_by) values (%L, %L, %L)', :'item', (select id from public.project where title = 'My private idea'), :'s2'), 'cannot start an entry in someone else''s name');
reset role;
select id as entry from public.arena_entry where item_id = :'item' and project_id = :'proj' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.fails(format('select public.arena_submit(%L)', :'entry'), 'empty entry cannot be submitted');
select test.fails(format('update public.arena_entry set status = ''submitted'' where id = %L', :'entry'), 'entry cannot be marked submitted directly');
select test.ok(test.rows(format('update public.arena_entry set note = ''Our cream and a usage leaflet'', build_id = %L where id = %L', :'build', :'entry')) = 1, 'team links its build to the entry');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s3', false);
select test.ok((select count(*) from public.arena_entry) = 0, 'students outside the team do not see its entry');
select test.ok(test.rows(format('update public.arena_entry set note = ''x'' where id = %L', :'entry')) = 0, 'students outside the team cannot change it');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select count(*) from public.arena_entry where id = :'entry') = 1, 'project owner sees the team entry');
select public.arena_submit(:'entry');
select test.ok((select status from public.arena_entry where id = :'entry') = 'submitted', 'team submits the entry');
select test.ok(test.rows(format('update public.arena_entry set note = ''late change'' where id = %L', :'entry')) = 0, 'submitted entry is locked');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok(test.rows(format('insert into public.arena_entry (item_id, project_id, created_by, note) values (%L, %L, %L, ''solo try'')', :'solo', :'proj', :'s1')) = 1, 'team starts an entry for the one-person challenge');
select test.fails(format('select public.arena_submit((select id from public.arena_entry where item_id = %L))', :'solo'), 'a team of two cannot enter a one-person challenge');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.arena_entry) = 0, 'guide who did not post the item sees no entries');
select test.denied(format('select * from public.arena_entries_for(%L)', :'item'), 'guide who did not post the item cannot list its entries');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_team', false);
select test.ok((select count(*) from public.arena_entry where status = 'submitted') = 1, 'LearnSelf team (poster) sees submitted entries');
select test.ok((select count(*) from public.arena_entry where status = 'draft') = 0, 'nobody outside the team sees drafts');
select test.ok((select cardinality(members) from public.arena_entries_for(:'item')) = 2, 'poster sees the team''s names on submitted entries');
reset role;

\echo
\echo '── Ask a guide ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok(test.rows(format('insert into public.guide_request (student_id, topic, details) values (%L, ''Help with blood cell counting'', ''My RBC count looks too high'')', :'s1')) = 1, 'student asks any of their guides');
select test.fails(format('insert into public.guide_request (student_id, topic, reply) values (%L, ''x'', ''I answer myself'')', :'s1'), 'student cannot write the reply');
select test.fails(format('insert into public.guide_request (student_id, guide_id, topic) values (%L, %L, ''x'')', :'s1', :'s2'), 'student cannot address a request to another student');
select test.fails(format('insert into public.guide_request (student_id, topic) values (%L, ''x'')', :'s2'), 'student cannot ask in someone else''s name');
reset role;
select id as req from public.guide_request where topic = 'Help with blood cell counting' \gset

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select count(*) from public.guide_request) = 0, 'other students do not see the request');
select test.fails(format('select public.guide_request_claim(%L)', :'req'), 'student cannot pick up a request');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_onlya', false);
select test.ok((select count(*) from public.guide_request where id = :'req') = 1, 'guide who teaches the student sees the open request');
select public.guide_request_claim(:'req');
select public.guide_request_reply(:'req', 'Check your dilution factor: 1 in 200, not 1 in 20.');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.guide_request where id = :'req') = 0, 'once picked up, other guides no longer see it');
select test.fails(format('select public.guide_request_reply(%L, ''x'')', :'req'), 'another guide cannot reply');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok((select status from public.guide_request where id = :'req') = 'answered', 'student sees the request answered');
select test.ok((select reply from public.guide_request where id = :'req') like 'Check your dilution%', 'student reads the reply');
select public.guide_request_close(:'req');
select test.ok((select status from public.guide_request where id = :'req') = 'closed', 'student closes the request');
reset role;

\echo
\echo '── Signed-out visitor ──'
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.denied('select * from public.arena_item', 'signed-out visitor sees no Arena');
select test.denied('select * from public.guide_request', 'signed-out visitor sees no requests');
reset role;

\echo
\echo 'ALL PERSONAL-MODE TESTS PASSED'
