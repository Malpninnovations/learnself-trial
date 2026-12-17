-- LearnSelf Campus · Personal mode: Arena (inside the college), team entries, Ask a guide.
-- Projects, project members (teams), builds, portfolio and college events already exist.
-- Run once in the Supabase SQL editor after the earlier migrations. Safe to run again.

-- ───────────────────────── Helpers ─────────────────────────
-- Owner or active member of a project (a "team").
create or replace function app.in_project(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project pr where pr.id = pid and pr.owner_id = app.me())
      or exists (select 1 from public.project_member m
                 where m.project_id = pid and m.person_id = app.me() and m.status = 'active')
$$;

create or replace function app.is_teacher(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.person p where p.id = pid and p.role = 'teacher')
$$;

grant execute on function app.in_project(uuid) to authenticated;
grant execute on function app.is_teacher(uuid) to authenticated;

-- Fix: a student could not read back a project they had just created (the visibility
-- check looked the row up before it existed), so "create project" failed in the app.
drop policy if exists "owner sees own project" on public.project;
create policy "owner sees own project" on public.project for select to authenticated
  using (owner_id = app.me() or (visibility = 'college' and app.me() is not null));

-- ───────────────────────── Arena ─────────────────────────
-- Challenges, hackathons, government projects with grants, research and internship calls
-- posted inside the college by guides, the principal or the LearnSelf team.
create table if not exists public.arena_item (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('challenge', 'hackathon', 'gov_project', 'research', 'internship')),
  title         text not null,
  summary       text,
  details       text,
  subject_codes text[] not null default '{}',   -- e.g. {BP104T}; used to rank, never to hide
  team_size_max int  not null default 4 check (team_size_max between 1 and 10),
  closes_on     date,
  source_url    text,
  status        text not null default 'open' check (status in ('open', 'closed')),
  posted_by     uuid not null references public.person(id),
  created_at    timestamptz not null default now()
);

-- One entry per team (project) per Arena item.
create table if not exists public.arena_entry (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references public.arena_item(id) on delete cascade,
  project_id   uuid not null references public.project(id) on delete cascade,
  created_by   uuid not null references public.person(id),
  build_id     uuid references public.build(id) on delete set null,
  note         text,
  link         text,
  status       public.record_status not null default 'draft',
  submitted_at timestamptz,
  created_at   timestamptz not null default now(),
  unique (item_id, project_id)
);

-- ───────────────────────── Ask a guide ─────────────────────────
-- A student asks for help; a guide who teaches them (or the guide they chose) picks it up.
create table if not exists public.guide_request (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.person(id) on delete cascade,
  guide_id   uuid references public.person(id) on delete set null,
  topic      text not null,
  details    text,
  reply      text,
  status     text not null default 'open' check (status in ('open', 'claimed', 'answered', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists arena_entry_project_idx on public.arena_entry (project_id);
create index if not exists guide_request_student_idx on public.guide_request (student_id);

drop trigger if exists t_guide_request_touch on public.guide_request;
create trigger t_guide_request_touch before update on public.guide_request for each row execute function public.touch_updated_at();

alter table public.arena_item enable row level security;
alter table public.arena_entry enable row level security;
alter table public.guide_request enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on public.arena_item, public.arena_entry, public.guide_request from anon;
  end if;
end $$;

-- Arena items: every member reads; guides, principal and team post; poster or team edit.
drop policy if exists "members read arena" on public.arena_item;
create policy "members read arena" on public.arena_item for select to authenticated
  using (app.me() is not null);
drop policy if exists "staff post arena" on public.arena_item;
create policy "staff post arena" on public.arena_item for insert to authenticated
  with check (posted_by = app.me() and app.my_role() in ('teacher', 'admin', 'team'));
drop policy if exists "poster edits arena" on public.arena_item;
create policy "poster edits arena" on public.arena_item for update to authenticated
  using (posted_by = app.me() or app.is_team()) with check (posted_by = app.me() or app.is_team());
drop policy if exists "poster deletes arena" on public.arena_item;
create policy "poster deletes arena" on public.arena_item for delete to authenticated
  using (posted_by = app.me() or app.is_team());

-- Arena entries: the team works on its own entry; the poster and the LearnSelf team read submitted ones.
drop policy if exists "team reads own entries" on public.arena_entry;
create policy "team reads own entries" on public.arena_entry for select to authenticated
  using (app.in_project(project_id));
drop policy if exists "poster reads submitted entries" on public.arena_entry;
create policy "poster reads submitted entries" on public.arena_entry for select to authenticated
  using (status = 'submitted' and (app.is_team()
         or exists (select 1 from public.arena_item i where i.id = item_id and i.posted_by = app.me())));
drop policy if exists "team creates entry" on public.arena_entry;
create policy "team creates entry" on public.arena_entry for insert to authenticated
  with check (created_by = app.me() and app.my_role() = 'student' and app.in_project(project_id)
              and status = 'draft'
              and exists (select 1 from public.arena_item i where i.id = item_id and i.status = 'open'));
drop policy if exists "team edits draft entry" on public.arena_entry;
create policy "team edits draft entry" on public.arena_entry for update to authenticated
  using (app.in_project(project_id) and status = 'draft')
  with check (app.in_project(project_id) and status = 'draft'
              and (build_id is null or exists (select 1 from public.build b
                   where b.id = build_id and b.project_id = arena_entry.project_id)));
drop policy if exists "team removes draft entry" on public.arena_entry;
create policy "team removes draft entry" on public.arena_entry for delete to authenticated
  using (app.in_project(project_id) and status = 'draft');

-- Guide requests: read by the student, the chosen guide, guides who teach the student
-- (open requests addressed to nobody) and the LearnSelf team. Changes go through functions.
drop policy if exists "read guide requests" on public.guide_request;
create policy "read guide requests" on public.guide_request for select to authenticated
  using (student_id = app.me() or guide_id = app.me() or app.is_team()
         or (guide_id is null and status = 'open' and app.my_role() = 'teacher' and app.teaches_student(student_id)));
drop policy if exists "student asks a guide" on public.guide_request;
create policy "student asks a guide" on public.guide_request for insert to authenticated
  with check (student_id = app.me() and app.my_role() = 'student' and status = 'open' and reply is null
              and (guide_id is null or app.is_teacher(guide_id)));

create or replace function public.guide_request_claim(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.guide_request r set guide_id = app.me(), status = 'claimed'
  where r.id = p_id and r.status = 'open' and app.my_role() = 'teacher'
    and (r.guide_id = app.me() or (r.guide_id is null and app.teaches_student(r.student_id)));
  if not found then raise exception 'You cannot pick up this request' using errcode = '42501'; end if;
end $$;

create or replace function public.guide_request_reply(p_id uuid, p_reply text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.guide_request r set reply = left(p_reply, 3000), status = 'answered'
  where r.id = p_id and r.guide_id = app.me() and r.status in ('open', 'claimed', 'answered')
    and app.my_role() = 'teacher';
  if not found then raise exception 'Pick up this request first' using errcode = '42501'; end if;
end $$;

create or replace function public.guide_request_close(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.guide_request r set status = 'closed'
  where r.id = p_id and (r.student_id = app.me() or r.guide_id = app.me());
  if not found then raise exception 'Not your request' using errcode = '42501'; end if;
end $$;

-- Submit an Arena entry: checks the team size limit and locks it.
create or replace function public.arena_submit(p_entry uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare e record; size int; max_size int;
begin
  select * into e from public.arena_entry where id = p_entry;
  if e.id is null or not app.in_project(e.project_id) or e.status <> 'draft' then
    raise exception 'Not your team''s draft entry' using errcode = '42501';
  end if;
  select i.team_size_max into max_size from public.arena_item i where i.id = e.item_id and i.status = 'open';
  if max_size is null then raise exception 'This Arena item is closed' using errcode = '42501'; end if;
  select 1 + count(*) into size from public.project_member m where m.project_id = e.project_id and m.status = 'active';
  if size > max_size then raise exception 'Team is larger than % for this item', max_size using errcode = '22023'; end if;
  if coalesce(e.note, '') = '' and coalesce(e.link, '') = '' then
    raise exception 'Add a note or a link before submitting' using errcode = '22023';
  end if;
  update public.arena_entry set status = 'submitted', submitted_at = now() where id = p_entry;
end $$;

-- Submitted entries for an Arena item, with the team name and members, for the poster
-- (or the LearnSelf team). Works even when the team's project is private.
create or replace function public.arena_entries_for(p_item uuid)
returns table (entry_id uuid, team text, members text[], note text, link text, build_title text, build_link text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.arena_item i where i.id = p_item and (i.posted_by = app.me() or app.is_team())) then
    raise exception 'Only the person who posted this item can see its entries' using errcode = '42501';
  end if;
  return query
  select e.id, pr.title,
         array(select p.full_name from public.person p
               where p.id = pr.owner_id
                  or p.id in (select m.person_id from public.project_member m where m.project_id = pr.id and m.status = 'active')
               order by p.full_name),
         e.note, e.link, b.title, b.data->>'link', e.submitted_at
  from public.arena_entry e
  join public.project pr on pr.id = e.project_id
  left join public.build b on b.id = e.build_id
  where e.item_id = p_item and e.status = 'submitted'
  order by e.submitted_at;
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.arena_entries_for(uuid)', 'public.guide_request_claim(uuid)', 'public.guide_request_reply(uuid, text)',
                           'public.guide_request_close(uuid)', 'public.arena_submit(uuid)'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ───────────────────────── Builds ─────────────────────────
-- Everyone in a team (owner included) reads the team's project builds. Only the author
-- can change a build (unchanged "student owns builds" policy).
drop policy if exists "team reads project builds" on public.build;
create policy "team reads project builds" on public.build for select to authenticated
  using (project_id is not null and app.in_project(project_id));

-- Personal builds that name a topic now feed the mirror too (no extra questions):
-- the engine reads submitted builds of both modes that have a topic.
create or replace function public.engine_feed(p_since timestamptz)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'labs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'student_id', r.student_id, 'data', r.data, 'submitted_at', r.submitted_at,
        'mark', case when m.lab_record_id is null then null else jsonb_build_object('marks', m.marks, 'max', m.max_marks, 'at', m.marked_at) end,
        'topics', coalesce((
          select jsonb_agg(t.id) from public.topic t
          join internal.topic_note n on n.topic_id = t.id
          where n.evidence_hints->'lab' ? (s.code || '-' || p.number)), (
          select jsonb_agg(t.id) from public.topic t where t.unit_id = p.unit_id), '[]'::jsonb)))
      from public.lab_record r
      join public.practical p on p.id = r.practical_id
      join public.subject s on s.id = p.subject_id
      left join public.lab_mark m on m.lab_record_id = r.id
      where r.status = 'submitted' and (r.submitted_at > p_since or m.marked_at > p_since)), '[]'::jsonb),
    'builds', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'student_id', b.student_id, 'topic_id', b.topic_id, 'data', b.data, 'at', b.updated_at))
      from public.build b
      where b.status = 'submitted' and b.topic_id is not null and b.updated_at > p_since), '[]'::jsonb),
    'now', now())
$$;
revoke execute on function public.engine_feed(timestamptz) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke execute on function public.engine_feed(timestamptz) from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then revoke execute on function public.engine_feed(timestamptz) from authenticated; end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.engine_feed(timestamptz) to service_role; end if;
end $$;
