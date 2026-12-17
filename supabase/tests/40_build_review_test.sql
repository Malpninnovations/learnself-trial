-- LOCAL TEST: build reviews (academic: guide reviews submitted topic builds;
-- personal: the student asks a guide only if they want; mentors come with Connect).
-- Run after 10_access_rules_test.sql and 20_personal_arena_test.sql in the same database.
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

-- s1 Kavya (section A), s2 Tamilselvi (section B). meenakshi teaches A and B; onlya teaches A only.
select id as s1 from public.person where email = 'kavya.001@students.example.com' \gset
select id as s2 from public.person where email = 'tamilselvi.031@students.example.com' \gset
select id as teacher from public.person where email = 'meenakshi@staff.example.com' \gset
select id as onlya from public.person where email = 'onlya@staff.example.com' \gset
select auth_user_id as u_s1 from public.person where id = :'s1' \gset
select auth_user_id as u_s2 from public.person where id = :'s2' \gset
select auth_user_id as u_teacher from public.person where id = :'teacher' \gset
select auth_user_id as u_onlya from public.person where id = :'onlya' \gset
select t.id as topic2 from public.topic t join public.unit u on u.id = t.unit_id join public.subject s on s.id = u.subject_id
  where s.code = 'BP105T' order by u.number, t.seq offset 3 limit 1 \gset
select id as proj from public.project where title = 'Herbal cream from local plants' \gset

\echo
\echo '── Academic build review ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
insert into public.build (student_id, mode, topic_id, title, data, status)
  values (:'s2', 'academic', :'topic2', 'Review me', '{"what":"a model","link":"https://example.com/m"}', 'submitted') returning id as ab \gset
select test.fails(format('select public.review_build(%L, ''shown'', ''x'')', :'ab'), 'student cannot review a build');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_onlya', false);
select test.fails(format('select public.review_build(%L, ''shown'', ''x'')', :'ab'), 'guide who does not teach the student cannot review');
select test.ok((select count(*) from public.build_review where build_id = :'ab') = 0, 'that guide cannot read the review row either');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select public.review_build(:'ab', 'partly', 'Good start; add the calculation.');
select test.ok((select verdict from public.build_review where build_id = :'ab') = 'partly', 'guide reviews a student''s academic build');
select test.fails(format('select public.review_build(%L, ''great'', ''x'')', :'ab'), 'unknown verdict');
select test.fails(format('insert into public.build_review (build_id, student_id, verdict) values (%L, %L, ''shown'')', :'ab', :'s2'), 'no direct writes to reviews');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select comment from public.build_review where build_id = :'ab') like 'Good start%', 'student reads the review of their build');
select public.reopen_build(:'ab');
select test.ok((select data->'versions'->0->'review'->>'verdict' from public.build where id = :'ab') = 'partly', 'reopening keeps the old review with the old version');
select test.ok((select count(*) from public.build_review where build_id = :'ab') = 0, 'the reopened build waits for a fresh review');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok((select count(*) from public.build_review where student_id = :'s2') = 0, 'another student cannot see someone''s reviews');
reset role;

\echo
\echo '── Personal build review (only if the student asks) ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
insert into public.build (student_id, mode, project_id, title, data, status)
  values (:'s1', 'personal', :'proj', 'My own idea', '{"what":"prototype"}', 'submitted') returning id as pb \gset
insert into public.build (student_id, mode, project_id, title, data, status)
  values (:'s1', 'personal', :'proj', 'Still a draft', '{}', 'draft') returning id as pd \gset
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.build where id = :'pb') = 0, 'guide cannot see a personal build nobody asked them about');
select test.fails(format('select public.review_build(%L, ''shown'', ''x'')', :'pb'), 'guide cannot review a personal build without a request');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.fails(format('select public.request_build_review(%L, ''mentor'', null, null)', :'pb'), 'mentor reviews wait for Connect');
select test.fails(format('select public.request_build_review(%L, ''guide'', null, null)', :'pd'), 'a draft cannot be sent for review');
select test.fails(format('select public.request_build_review(%L, ''guide'', %L, null)', :'pb', :'s2'), 'only your own guides can be asked');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.fails(format('select public.request_build_review(%L, ''guide'', null, null)', :'pb'), 'nobody else can send your build for review');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select public.request_build_review(:'pb', 'guide', :'onlya', 'Is the formulation safe?');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.build where id = :'pb') = 0, 'a different guide than the one asked cannot see it');
select test.fails(format('select public.review_build(%L, ''shown'', ''x'')', :'pb'), 'a different guide cannot review it');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_onlya', false);
select test.ok((select count(*) from public.build where id = :'pb') = 1, 'the guide who was asked sees the build');
select public.review_build(:'pb', 'shown', 'Yes, well reasoned.');
select test.ok((select verdict from public.build_review where build_id = :'pb') = 'shown', 'the guide who was asked reviews it');
reset role;

set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.fails(format('select public.review_build(%L, ''shown'', ''x'')', :'pb'), 'signed-out visitor');
reset role;

\echo
\echo 'ALL BUILD-REVIEW TESTS PASSED'
