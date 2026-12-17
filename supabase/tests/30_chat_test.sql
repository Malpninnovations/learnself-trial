-- LOCAL TEST: invite-only chat. Run after 20_personal_arena_test.sql in the same database.
\set ON_ERROR_STOP 1
\set QUIET 1

select id as s1 from public.person where email = 'kavya.001@students.example.com' \gset
select id as s2 from public.person where email = 'tamilselvi.031@students.example.com' \gset
select id as s3 from public.person where email = 'abinaya.013@students.example.com' \gset
select id as teacher from public.person where email = 'meenakshi@staff.example.com' \gset
select id as admin from public.person where email = 'principal@staff.example.com' \gset
select auth_user_id as u_s1 from public.person where id = :'s1' \gset
select auth_user_id as u_s2 from public.person where id = :'s2' \gset
select auth_user_id as u_s3 from public.person where id = :'s3' \gset
select auth_user_id as u_teacher from public.person where id = :'teacher' \gset
select auth_user_id as u_admin from public.person where id = :'admin' \gset
select auth_user_id as u_team from public.person where email = 'team@learnself.example.com' \gset
select id as proj from public.project where title = 'Herbal cream from local plants' \gset

\echo
\echo '── Direct chat: invite, accept ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select public.chat_invite(:'s3') as dm \gset
select test.fails(format('select public.chat_send(%L, ''hi'')', :'dm'), 'cannot message before the invite is accepted');
select test.fails(format('select public.chat_invite(%L)', :'admin'), 'cannot invite the principal');
select test.fails(format('insert into public.chat_message (thread_id, sender_id, body) values (%L, %L, ''sneaky'')', :'dm', :'s1'), 'messages cannot be written directly');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select test.ok((select count(*) from public.chat_thread where id = :'dm') = 0, 'outsiders do not see the chat');
select test.fails(format('select public.chat_answer(%L, true)', :'dm'), 'outsiders cannot accept someone else''s invite');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s3', false);
select test.ok((select my_status from public.my_chats() where thread_id = :'dm') = 'invited', 'invitee sees the invite');
select test.ok((select count(*) from public.chat_message where thread_id = :'dm') = 0, 'invitee cannot read messages before accepting');
select public.chat_answer(:'dm', true);
select public.chat_send(:'dm', 'Hi Kavya, yes let''s talk');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select public.chat_send(:'dm', 'Great, see you in the lab');
select test.ok((select count(*) from public.chat_message where thread_id = :'dm') = 2, 'both people read the conversation');
select test.ok((select unread from public.my_chats() where thread_id = :'dm'), 'unread mark shows a new message');
select public.chat_mark_read(:'dm');
select test.ok(not (select unread from public.my_chats() where thread_id = :'dm'), 'reading clears the mark');
reset role;

\echo
\echo '── Guides and principal cannot read student chats ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select test.ok((select count(*) from public.chat_message where thread_id = :'dm') = 0, 'guide cannot read a student-to-student chat');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_admin', false);
select test.ok((select count(*) from public.chat_message) = 0, 'principal reads no chats');
select test.fails(format('select public.chat_invite(%L)', :'s1'), 'principal cannot start chats');
reset role;

\echo
\echo '── Guide chat, block, report ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_teacher', false);
select public.chat_invite(:'s1') as gdm \gset
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select public.chat_answer(:'gdm', true);
select public.chat_send(:'gdm', 'Thank you ma''am');
select public.chat_block(:'dm', true);
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s3', false);
select test.fails(format('select public.chat_send(%L, ''hello?'')', :'dm'), 'nobody can send in a blocked chat');
select test.fails(format('select public.chat_block(%L, false)', :'dm'), 'only the person who blocked can unblock');
select test.fails(format('select public.chat_invite(%L)', :'s1'), 'a blocked person cannot re-invite');
select public.chat_report_thread(:'dm', 'testing report');
select test.ok((select count(*) from public.chat_report) = 0, 'students cannot read reports');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', :'u_team', false);
select test.ok((select jsonb_array_length(snapshot) from public.chat_report limit 1) = 2, 'LearnSelf team receives the report with recent messages');
select test.ok((select count(*) from public.chat_message where thread_id = :'dm') = 0, 'LearnSelf team still cannot read chats directly');
reset role;

\echo
\echo '── Team chat ──'
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s2', false);
select public.chat_team_thread(:'proj') as tc \gset
select public.chat_send(:'tc', 'Team, batch 2 on Monday');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s1', false);
select test.ok(public.chat_team_thread(:'proj') = :'tc', 'team members share one team chat');
select test.ok((select count(*) from public.chat_message where thread_id = :'tc') = 1, 'team member reads the team chat');
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', :'u_s3', false);
select test.fails(format('select public.chat_team_thread(%L)', :'proj'), 'non-member cannot open the team chat');
select test.ok((select count(*) from public.chat_message where thread_id = :'tc') = 0, 'non-member cannot read the team chat');
select test.fails(format('select public.chat_send(%L, ''let me in'')', :'tc'), 'non-member cannot post in the team chat');
reset role;

set role anon;
select set_config('request.jwt.claim.sub', '', false);
select test.denied('select * from public.chat_message', 'signed-out visitor reads no chats');
reset role;

\echo
\echo 'ALL CHAT TESTS PASSED'
