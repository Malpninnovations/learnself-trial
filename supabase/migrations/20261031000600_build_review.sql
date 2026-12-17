-- LearnSelf Campus · Migration 13 · Build reviews, practical-aware next steps, mirror catch-up
-- Academic mode: every submitted topic build goes to the student's guides for a quick review
--   (Shown / Partly / Not yet + a comment). The review counts in the mirror like a practical mark,
--   so topics with no practical can be confirmed too. No extra work for the student.
-- Personal mode: the student builds on their own and asks for a review only if they want,
--   from a guide now, or a mentor once Connect opens.

create table if not exists public.build_review (
  build_id      uuid primary key references public.build(id) on delete cascade,
  student_id    uuid not null references public.person(id) on delete cascade,
  reviewer_kind text not null default 'guide' check (reviewer_kind in ('guide', 'mentor')),
  requested_to  uuid references public.person(id),     -- a chosen guide; null = any of my guides
  requested_at  timestamptz,                           -- set for personal-mode requests
  note          text,                                  -- what the student wants feedback on
  reviewer_id   uuid references public.person(id),
  verdict       text check (verdict in ('shown', 'partly', 'not_yet')),
  comment       text,
  reviewed_at   timestamptz
);
create index if not exists build_review_student_idx on public.build_review (student_id);
alter table public.build_review enable row level security;

drop policy if exists "people involved read build reviews" on public.build_review;
create policy "people involved read build reviews" on public.build_review for select to authenticated
  using (student_id = app.me() or reviewer_id = app.me() or app.is_team()
         or (app.my_role() = 'teacher' and app.teaches_student(student_id)));
-- No insert/update/delete policies: changes go only through the functions below.

-- Guides may read a personal build only when the student asked a guide to review it.
drop policy if exists "guide reads personal builds sent for review" on public.build;
create policy "guide reads personal builds sent for review" on public.build for select to authenticated
  using (mode = 'personal' and app.my_role() = 'teacher' and app.teaches_student(student_id)
         and exists (select 1 from public.build_review r where r.build_id = build.id and r.reviewer_kind = 'guide'
                     and (r.requested_to is null or r.requested_to = app.me())));

create or replace function public.request_build_review(p_build uuid, p_kind text, p_to uuid, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare b public.build;
begin
  select * into b from public.build where id = p_build and student_id = app.me();
  if b.id is null then raise exception 'Not your build' using errcode = '42501'; end if;
  if b.status <> 'submitted' then raise exception 'Submit the build first' using errcode = '22023'; end if;
  if p_kind = 'mentor' then raise exception 'Mentors join through Connect, which is not open yet' using errcode = '22023'; end if;
  if p_to is not null and not exists (select 1 from public.student s join public.teacher_assignment t on t.section_id = s.section_id
                                      where s.person_id = b.student_id and t.teacher_id = p_to) then
    raise exception 'Pick one of your own guides' using errcode = '22023';
  end if;
  insert into public.build_review (build_id, student_id, reviewer_kind, requested_to, requested_at, note)
  values (b.id, b.student_id, 'guide', p_to, now(), left(p_note, 1000))
  on conflict (build_id) do update set requested_to = excluded.requested_to, requested_at = now(), note = excluded.note,
    reviewer_id = null, verdict = null, comment = null, reviewed_at = null;
end $$;

create or replace function public.review_build(p_build uuid, p_verdict text, p_comment text)
returns void
language plpgsql security definer set search_path = '' as $$
declare b public.build; r public.build_review;
begin
  if app.my_role() <> 'teacher' then raise exception 'Only guides review builds' using errcode = '42501'; end if;
  select * into b from public.build where id = p_build;
  if b.id is null or not app.teaches_student(b.student_id) then raise exception 'Not your student' using errcode = '42501'; end if;
  if b.status <> 'submitted' then raise exception 'This build is not submitted' using errcode = '22023'; end if;
  if p_verdict not in ('shown', 'partly', 'not_yet') then raise exception 'Unknown verdict' using errcode = '22023'; end if;
  select * into r from public.build_review where build_id = b.id;
  if b.mode = 'personal' and (r.build_id is null or r.reviewer_kind <> 'guide' or (r.requested_to is not null and r.requested_to <> app.me())) then
    raise exception 'The student has not asked you to review this build' using errcode = '42501';
  end if;
  insert into public.build_review (build_id, student_id, reviewer_id, verdict, comment, reviewed_at)
  values (b.id, b.student_id, app.me(), p_verdict, left(p_comment, 2000), now())
  on conflict (build_id) do update set reviewer_id = excluded.reviewer_id, verdict = excluded.verdict,
    comment = excluded.comment, reviewed_at = excluded.reviewed_at;
end $$;

-- Reopening an academic build keeps the old review with the old version.
create or replace function public.reopen_build(p_build uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare b public.build; r public.build_review;
begin
  select * into b from public.build where id = p_build and student_id = app.me() and mode = 'academic' for update;
  if b.id is null then raise exception 'Not your build' using errcode = '42501'; end if;
  if b.status <> 'submitted' then return; end if;
  select * into r from public.build_review where build_id = b.id;
  update public.build set status = 'draft',
    data = jsonb_set(b.data, '{versions}',
      coalesce(b.data->'versions', '[]'::jsonb) || jsonb_build_array(
        jsonb_build_object('title', b.title, 'what', b.data->'what', 'link', b.data->'link',
                           'reflection', b.data->'reflection', 'submitted_at', b.updated_at,
                           'review', case when r.verdict is null then null
                                          else jsonb_build_object('verdict', r.verdict, 'comment', r.comment, 'at', r.reviewed_at) end)))
  where id = b.id;
  delete from public.build_review where build_id = b.id;
end $$;

-- Engine feed: builds now carry their guide review, and a new review re-feeds the build.
create or replace function public.engine_feed(p_since timestamptz)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'labs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'student_id', r.student_id, 'data', r.data, 'submitted_at', r.submitted_at,
        'label', s.code || ' Exp ' || p.number || ': ' || p.title,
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
      select jsonb_agg(jsonb_build_object('id', b.id, 'student_id', b.student_id, 'topic_id', b.topic_id,
                                          'title', b.title, 'data', b.data, 'at', b.updated_at,
                                          'review', case when rv.verdict is null then null
                                                         else jsonb_build_object('verdict', rv.verdict, 'at', rv.reviewed_at) end))
      from public.build b
      left join public.build_review rv on rv.build_id = b.id
      where b.status = 'submitted' and b.topic_id is not null
        and (b.updated_at > p_since or rv.reviewed_at > p_since)), '[]'::jsonb),
    'now', now())
$$;

-- Which topics have a practical (the topic page's Lab tab shows practicals of the topic's unit).
create or replace function public.engine_topic_info(p_topics jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('topic_id', t.id,
           'has_practical', exists (select 1 from public.practical p where p.unit_id = t.unit_id))), '[]'::jsonb)
  from public.topic t
  where t.id in (select (x #>> '{}')::uuid from jsonb_array_elements(p_topics) x)
$$;

-- Catch-up: results written before mirror cards existed (no card yet). The engine rebuilds them a batch at a time.
create or replace function public.engine_pending_pairs(p_limit int)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('student_id', o.student_id, 'topic_id', o.topic_id)), '[]'::jsonb)
  from (select student_id, topic_id from public.topic_outcome where detail is null limit greatest(p_limit, 0)) o
$$;

-- Give older evidence a plain name so catch-up cards can say which work they mean.
update internal.evidence_item e set label = s.code || ' Exp ' || p.number || ': ' || p.title
from public.lab_record r join public.practical p on p.id = r.practical_id join public.subject s on s.id = p.subject_id
where e.label is null and e.source in ('lab_record', 'teacher_mark') and e.source_id = r.id;
update internal.evidence_item e set label = b.title
from public.build b
where e.label is null and e.source = 'build' and e.source_id = b.id;

do $$
declare f text;
begin
  foreach f in array array['public.engine_feed(timestamptz)', 'public.engine_topic_info(jsonb)', 'public.engine_pending_pairs(int)'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke execute on function %s from authenticated', f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
  foreach f in array array['public.request_build_review(uuid, text, uuid, text)', 'public.review_build(uuid, text, text)', 'public.reopen_build(uuid)'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant select on public.build_review to service_role; end if;
end $$;
