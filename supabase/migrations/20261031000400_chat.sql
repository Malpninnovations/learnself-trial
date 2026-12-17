-- LearnSelf Campus · Chat inside the college (invite-only).
-- Direct chats open only after the other person accepts the invite (students and guides).
-- Every project team gets a group chat for its owner and active members.
-- Nobody else reads a chat: not guides, not the principal. "Report" sends a copy of the
-- recent messages to the LearnSelf team only. Text and links only.
-- Run once in the Supabase SQL editor after the personal-mode migration. Safe to run again.

create table if not exists public.chat_thread (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('direct', 'team')),
  project_id      uuid unique references public.project(id) on delete cascade,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check ((kind = 'team') = (project_id is not null))
);

-- Direct chats only (team chat membership comes from the project team).
create table if not exists public.chat_member (
  thread_id  uuid not null references public.chat_thread(id) on delete cascade,
  person_id  uuid not null references public.person(id) on delete cascade,
  status     text not null check (status in ('invited', 'active', 'blocked')),
  invited_by uuid references public.person(id) on delete set null,
  last_read_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (thread_id, person_id)
);

create table if not exists public.chat_message (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.chat_thread(id) on delete cascade,
  sender_id  uuid not null references public.person(id) on delete cascade,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table if not exists public.chat_report (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid references public.chat_thread(id) on delete set null,
  reported_by uuid not null references public.person(id) on delete cascade,
  reason      text,
  snapshot    jsonb not null default '[]'::jsonb,   -- last 50 messages at the time of the report
  created_at  timestamptz not null default now()
);

create index if not exists chat_message_thread_idx on public.chat_message (thread_id, created_at);
create index if not exists chat_member_person_idx on public.chat_member (person_id);

alter table public.chat_thread enable row level security;
alter table public.chat_member enable row level security;
alter table public.chat_message enable row level security;
alter table public.chat_report enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.chat_thread, public.chat_member, public.chat_message, public.chat_report from anon;
  end if;
end $$;

-- Can I read this thread? Direct: I am a member who accepted (or who blocked it, to keep history).
-- Team: I am the project owner or an active member.
create or replace function app.can_read_thread(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_thread t where t.id = tid and (
      (t.kind = 'team' and app.in_project(t.project_id))
   or (t.kind = 'direct' and exists (select 1 from public.chat_member m
         where m.thread_id = t.id and m.person_id = app.me() and m.status in ('active', 'blocked')))))
$$;
create or replace function app.in_thread(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_member m where m.thread_id = tid and m.person_id = app.me())
$$;
grant execute on function app.can_read_thread(uuid) to authenticated;
grant execute on function app.in_thread(uuid) to authenticated;

drop policy if exists "read my threads" on public.chat_thread;
create policy "read my threads" on public.chat_thread for select to authenticated
  using (app.can_read_thread(id) or app.in_thread(id));
drop policy if exists "read members of my threads" on public.chat_member;
create policy "read members of my threads" on public.chat_member for select to authenticated
  using (person_id = app.me() or app.in_thread(thread_id));
drop policy if exists "read messages of my threads" on public.chat_message;
create policy "read messages of my threads" on public.chat_message for select to authenticated
  using (app.can_read_thread(thread_id));
drop policy if exists "team reads reports" on public.chat_report;
create policy "team reads reports" on public.chat_report for select to authenticated
  using (app.is_team());
-- No insert/update/delete policies: every change goes through the functions below.

-- Invite someone to a direct chat (students and guides only). If they already invited me, this accepts.
create or replace function public.chat_invite(p_person uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := app.me(); tid uuid; their text; mine text;
begin
  if me is null or app.my_role() not in ('student', 'teacher') then
    raise exception 'Only students and guides can chat' using errcode = '42501';
  end if;
  if p_person = me or not exists (select 1 from public.person p where p.id = p_person and p.role in ('student', 'teacher')) then
    raise exception 'You can only invite a student or guide in your college' using errcode = '42501';
  end if;
  select t.id into tid from public.chat_thread t
  where t.kind = 'direct'
    and exists (select 1 from public.chat_member a where a.thread_id = t.id and a.person_id = me)
    and exists (select 1 from public.chat_member b where b.thread_id = t.id and b.person_id = p_person);
  if tid is not null then
    select status into mine from public.chat_member where thread_id = tid and person_id = me;
    select status into their from public.chat_member where thread_id = tid and person_id = p_person;
    if mine = 'blocked' or their = 'blocked' then raise exception 'This chat is blocked' using errcode = '42501'; end if;
    if mine = 'invited' then update public.chat_member set status = 'active' where thread_id = tid and person_id = me; end if;
    return tid;
  end if;
  insert into public.chat_thread (kind) values ('direct') returning id into tid;
  insert into public.chat_member (thread_id, person_id, status, invited_by) values
    (tid, me, 'active', me), (tid, p_person, 'invited', me);
  return tid;
end $$;

-- Accept or decline an invite. Declining removes the chat.
create or replace function public.chat_answer(p_thread uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.chat_member where thread_id = p_thread and person_id = app.me() and status = 'invited') then
    raise exception 'No invite to answer' using errcode = '42501';
  end if;
  if p_accept then
    update public.chat_member set status = 'active' where thread_id = p_thread and person_id = app.me();
  else
    delete from public.chat_thread where id = p_thread and kind = 'direct';
  end if;
end $$;

-- Block a direct chat: nobody can send in it any more. Only the person who blocked can unblock.
create or replace function public.chat_block(p_thread uuid, p_block boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_member set status = case when p_block then 'blocked' else 'active' end
  where thread_id = p_thread and person_id = app.me()
    and status = case when p_block then 'active' else 'blocked' end;
  if not found then raise exception 'Not your chat' using errcode = '42501'; end if;
end $$;

-- Send a message. Direct: both people must have accepted and nobody blocked. Team: I am in the team.
create or replace function public.chat_send(p_thread uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare t record; body text := btrim(coalesce(p_body, ''));
begin
  select * into t from public.chat_thread where id = p_thread;
  if t.id is null then raise exception 'Chat not found' using errcode = '42501'; end if;
  if body = '' then raise exception 'Write a message first' using errcode = '22023'; end if;
  if t.kind = 'team' then
    if not app.in_project(t.project_id) then raise exception 'Not your team' using errcode = '42501'; end if;
  else
    if not exists (select 1 from public.chat_member where thread_id = t.id and person_id = app.me() and status = 'active')
       or exists (select 1 from public.chat_member where thread_id = t.id and status <> 'active') then
      raise exception 'This chat is not open' using errcode = '42501';
    end if;
  end if;
  insert into public.chat_message (thread_id, sender_id, body) values (t.id, app.me(), left(body, 2000));
  update public.chat_thread set last_message_at = now() where id = t.id;
end $$;

-- The team chat for a project (created on first use). Only team members can open it.
create or replace function public.chat_team_thread(p_project uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare tid uuid;
begin
  if not app.in_project(p_project) then raise exception 'Not your team' using errcode = '42501'; end if;
  select id into tid from public.chat_thread where project_id = p_project;
  if tid is null then
    insert into public.chat_thread (kind, project_id) values ('team', p_project)
    on conflict (project_id) do nothing returning id into tid;
    if tid is null then select id into tid from public.chat_thread where project_id = p_project; end if;
  end if;
  return tid;
end $$;

-- Report a chat to the LearnSelf team with a copy of its last 50 messages.
create or replace function public.chat_report_thread(p_thread uuid, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not app.can_read_thread(p_thread) then raise exception 'Not your chat' using errcode = '42501'; end if;
  insert into public.chat_report (thread_id, reported_by, reason, snapshot)
  select p_thread, app.me(), left(p_reason, 1000), coalesce(jsonb_agg(jsonb_build_object(
           'from', p.full_name, 'at', m.created_at, 'text', m.body) order by m.created_at), '[]'::jsonb)
  from (select * from public.chat_message where thread_id = p_thread order by created_at desc limit 50) m
  join public.person p on p.id = m.sender_id;
end $$;

-- Mark a chat as read (for the unread dot).
create or replace function public.chat_mark_read(p_thread uuid) returns void
language sql security definer set search_path = '' as $$
  update public.chat_member set last_read_at = now() where thread_id = p_thread and person_id = app.me();
$$;

drop function if exists public.my_chats();
-- My chats in one call: direct chats (with the other person's name and status) and team chats.
create or replace function public.my_chats()
returns table (thread_id uuid, kind text, title text, other_id uuid, project_id uuid, my_status text, other_status text,
               last_message_at timestamptz, last_text text, unread boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.kind, o.full_name, o.id, null::uuid, mm.status, om.status, t.last_message_at,
         (select left(m.body, 80) from public.chat_message m where m.thread_id = t.id order by m.created_at desc limit 1),
         exists (select 1 from public.chat_message m where m.thread_id = t.id and m.sender_id <> app.me()
                 and m.created_at > coalesce(mm.last_read_at, '-infinity'::timestamptz))
  from public.chat_thread t
  join public.chat_member mm on mm.thread_id = t.id and mm.person_id = app.me()
  join public.chat_member om on om.thread_id = t.id and om.person_id <> app.me()
  join public.person o on o.id = om.person_id
  where t.kind = 'direct'
  union all
  select t.id, t.kind, pr.title, null, pr.id, 'active', null, t.last_message_at,
         (select left(m.body, 80) from public.chat_message m where m.thread_id = t.id order by m.created_at desc limit 1),
         false
  from public.chat_thread t
  join public.project pr on pr.id = t.project_id
  where t.kind = 'team' and app.in_project(t.project_id)
  order by 8 desc
$$;

do $$
declare f text;
begin
  foreach f in array array['public.chat_invite(uuid)', 'public.chat_answer(uuid, boolean)', 'public.chat_block(uuid, boolean)',
                           'public.chat_send(uuid, text)', 'public.chat_team_thread(uuid)', 'public.chat_report_thread(uuid, text)',
                           'public.chat_mark_read(uuid)', 'public.my_chats()'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
