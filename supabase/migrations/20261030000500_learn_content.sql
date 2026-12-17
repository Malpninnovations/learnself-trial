-- LearnSelf Campus · Migration 5 · Learn content
-- Topic material is stored as blocks keyed by "step". Each hidden method is an
-- ordered list of steps, so different methods present the SAME reviewed
-- content in a different order and emphasis. Blocks live in the internal
-- schema; students receive an assembled page with no method or step names.

create table internal.learn_block (
  topic_id    uuid not null references public.topic(id) on delete cascade,
  step_key    text not null check (step_key ~ '^[a-z0-9-]+$'),
  title       text not null,
  body        text not null,                  -- Markdown
  review      text not null default 'draft' check (review in ('draft', 'reviewed')),
  reviewed_by text,
  updated_at  timestamptz not null default now(),
  primary key (topic_id, step_key)
);

-- Internal notes the engine and teachers' flags use; never shown to students.
create table internal.topic_note (
  topic_id       uuid primary key references public.topic(id) on delete cascade,
  misconceptions jsonb not null default '[]'::jsonb,  -- known wrong ideas to watch for
  evidence_hints jsonb not null default '{}'::jsonb   -- what counts as evidence for this topic
);

-- Build suggestion per topic (visible to students: it is part of the topic).
create table public.topic_build (
  topic_id uuid primary key references public.topic(id) on delete cascade,
  title    text not null,
  brief    text not null
);
alter table public.topic_build enable row level security;
create policy "members read builds" on public.topic_build for select to authenticated using (app.me() is not null);
create policy "team writes builds" on public.topic_build for all to authenticated using (app.is_team()) with check (app.is_team());
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke all on public.topic_build from anon; end if;
end $$;

do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on internal.learn_block, internal.topic_note from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on internal.learn_block, internal.topic_note from authenticated;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on internal.learn_block, internal.topic_note to service_role;
  end if;
end $$;

-- The topic's effective tag: its own tag, else its subject's tag.
create or replace function app.topic_type(t uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select tt.primary_type from internal.topic_tag tt where tt.topic_id = t),
    (select st.primary_type from internal.subject_tag st
       join public.unit u on u.subject_id = st.subject_id
       join public.topic tp on tp.unit_id = u.id where tp.id = t))
$$;

-- Picks (and records) the method version for this student and topic.
-- Phase 1: always the approved default method. Exploration comes in Phase 4.
create or replace function app.method_for(stu uuid, t uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare mv uuid;
begin
  select method_version_id into mv from internal.method_assignment where student_id = stu and topic_id = t;
  if mv is not null then return mv; end if;
  select v.id into mv
  from internal.method m join internal.method_version v on v.method_id = m.id
  where m.topic_type = app.topic_type(t) and m.is_default and v.status = 'approved'
  order by v.created_at desc limit 1;
  if mv is not null and stu is not null then
    insert into internal.method_assignment (student_id, topic_id, method_version_id, reason)
    values (stu, t, mv, 'default') on conflict do nothing;
  end if;
  return mv;
end $$;

-- The Learn page a student sees: ordered sections, no method or step names.
create or replace function public.learn_page(p_topic uuid)
returns table (seq int, title text, body text)
language plpgsql security definer set search_path = '' as $$
declare mv uuid; steps jsonb; who uuid := app.me();
begin
  if who is null then
    raise exception 'Sign in to view this topic' using errcode = '42501';
  end if;
  -- Students get a recorded assignment; staff previews use the default without recording.
  mv := app.method_for(case when app.my_role() = 'student' then who end, p_topic);
  select v.steps into steps from internal.method_version v where v.id = mv;
  return query
  with ordered as (
    select s.key, s.ord::int as ord
    from jsonb_array_elements_text(coalesce(steps->'learn', '[]'::jsonb)) with ordinality s(key, ord)
  ), picked as (
    select o.ord, b.title, b.body from ordered o
    join internal.learn_block b on b.topic_id = p_topic and b.step_key = o.key
    union all   -- blocks not used by this method's steps come after (e.g. a summary)
    select 1000 + row_number() over (order by b.step_key)::int, b.title, b.body
    from internal.learn_block b
    where b.topic_id = p_topic and b.step_key not in (select key from ordered)
  )
  select row_number() over (order by ord)::int, picked.title, picked.body from picked order by ord;
end $$;

revoke execute on function public.learn_page(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke execute on function public.learn_page(uuid) from anon; end if;
end $$;
grant execute on function public.learn_page(uuid) to authenticated;
revoke execute on function app.method_for(uuid, uuid) from public, authenticated;
revoke execute on function app.topic_type(uuid) from public, authenticated;

-- Loader for content files (setup/content/<CODE>.json). Team / setup use only.
create or replace function app.load_content(c jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare u jsonb; tp jsonb; sub_id uuid; v_unit uuid; v_topic uuid; k text; blk jsonb; n int := 0; i int;
begin
  select s.id into sub_id from public.subject s
  join public.syllabus_version sv on sv.id = s.syllabus_version_id
  where s.code = c->>'code' and sv.code = coalesce(c->>'syllabus', 'PCI-2026');
  if sub_id is null then raise exception 'Subject % not loaded', c->>'code'; end if;

  for u in select * from jsonb_array_elements(c->'units') loop
    insert into public.unit (subject_id, number, title, hours)
    values (sub_id, (u->>'n')::int, u->>'title', (u->>'hours')::int)
    on conflict (subject_id, number) do update set title = excluded.title, hours = excluded.hours;
    select id into v_unit from public.unit where subject_id = sub_id and number = (u->>'n')::int;
    i := 0;
    for tp in select * from jsonb_array_elements(u->'topics') loop
      i := i + 1;
      insert into public.topic (unit_id, seq, title) values (v_unit, i, tp->>'title')
      on conflict (unit_id, seq) do update set title = excluded.title;
      select id into v_topic from public.topic where unit_id = v_unit and seq = i;
      if tp ? 'type' then
        insert into internal.topic_tag (topic_id, primary_type, secondary_type)
        values (v_topic, tp->'type'->>0, tp->'type'->>1)
        on conflict (topic_id) do update set primary_type = excluded.primary_type, secondary_type = excluded.secondary_type;
      end if;
      for k, blk in select * from jsonb_each(coalesce(tp->'learn', '{}'::jsonb)) loop
        insert into internal.learn_block (topic_id, step_key, title, body)
        values (v_topic, k, blk->>'title', blk->>'body')
        on conflict (topic_id, step_key) do update
          set title = excluded.title, body = excluded.body, review = 'draft', reviewed_by = null, updated_at = now();
        n := n + 1;
      end loop;
      if tp ? 'build' then
        insert into public.topic_build (topic_id, title, brief) values (v_topic, tp->'build'->>'title', tp->'build'->>'brief')
        on conflict (topic_id) do update set title = excluded.title, brief = excluded.brief;
      end if;
      insert into internal.topic_note (topic_id, misconceptions, evidence_hints)
      values (v_topic, coalesce(tp->'misconceptions', '[]'::jsonb), coalesce(tp->'evidence', '{}'::jsonb))
      on conflict (topic_id) do update set misconceptions = excluded.misconceptions, evidence_hints = excluded.evidence_hints;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function app.load_content(jsonb) from public, authenticated;
