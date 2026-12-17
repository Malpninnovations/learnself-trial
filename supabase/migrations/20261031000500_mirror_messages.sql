-- LearnSelf Campus · Migration 12 · Mirror messages and build revisions
-- Every mirror result now carries a short card for the student: what we saw
-- (their own work, by name and date), why, and one next step. When a result
-- changes, the earlier result is kept so the mirror can say what changed.
-- Plain words only: no scores, weights or method names ever reach this card.

alter table internal.evidence_item add column if not exists label text;   -- e.g. "BP103P Exp 3: Buffers"

alter table public.topic_outcome add column if not exists detail jsonb;               -- {seen, why, next, latest}
alter table public.topic_outcome add column if not exists previous_outcome public.outcome_kind;
alter table public.topic_outcome add column if not exists changed_at timestamptz;

-- Feed: same as before (personal_arena version), plus a plain name for each piece of work.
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
                                          'title', b.title, 'data', b.data, 'at', b.updated_at))
      from public.build b
      where b.status = 'submitted' and b.topic_id is not null and b.updated_at > p_since), '[]'::jsonb),
    'now', now())
$$;

create or replace function public.engine_evidence(p_pairs jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('student_id', e.student_id, 'topic_id', e.topic_id, 'kind', e.kind,
    'value', e.value, 'confidence', e.confidence, 'source', e.source, 'source_id', e.source_id,
    'label', e.label, 'observed_at', e.observed_at)), '[]'::jsonb)
  from internal.evidence_item e
  join jsonb_to_recordset(p_pairs) as x(student_id uuid, topic_id uuid)
    on x.student_id = e.student_id and x.topic_id = e.topic_id
$$;

-- Store: re-reading a piece of work (a revised build, a newly marked lab) replaces ALL
-- earlier evidence from it, so a part the student removed no longer counts.
create or replace function public.engine_store(p jsonb)
returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0;
begin
  delete from internal.evidence_item e
  where e.source_id in (select x.source_id from jsonb_to_recordset(coalesce(p->'evidence', '[]'::jsonb)) as x(source_id uuid));

  insert into internal.evidence_item (student_id, topic_id, kind, value, confidence, source, source_id, label, method_version_id, observed_at)
  select x.student_id, x.topic_id, x.kind, x.value, x.confidence, x.source, x.source_id, left(x.label, 300),
         (select a.method_version_id from internal.method_assignment a where a.student_id = x.student_id and a.topic_id = x.topic_id),
         coalesce(x.observed_at, now())
  from jsonb_to_recordset(coalesce(p->'evidence', '[]'::jsonb))
    as x(student_id uuid, topic_id uuid, kind text, value numeric, confidence numeric, source text, source_id uuid, label text, observed_at timestamptz);
  get diagnostics n = row_count;

  insert into public.topic_outcome (student_id, topic_id, outcome, evidence_summary, detail, updated_at)
  select x.student_id, x.topic_id, x.outcome::public.outcome_kind, x.summary, x.detail, now()
  from jsonb_to_recordset(coalesce(p->'outcomes', '[]'::jsonb)) as x(student_id uuid, topic_id uuid, outcome text, summary text, detail jsonb)
  on conflict (student_id, topic_id) do update set
    previous_outcome = case when public.topic_outcome.outcome is distinct from excluded.outcome
                            then public.topic_outcome.outcome else public.topic_outcome.previous_outcome end,
    changed_at       = case when public.topic_outcome.outcome is distinct from excluded.outcome
                            then now() else public.topic_outcome.changed_at end,
    outcome = excluded.outcome, evidence_summary = excluded.evidence_summary, detail = excluded.detail, updated_at = now();

  with affected as (
    select distinct x.student_id, t.unit_id
    from jsonb_to_recordset(coalesce(p->'outcomes', '[]'::jsonb)) as x(student_id uuid, topic_id uuid)
    join public.topic t on t.id = x.topic_id
  ), tally as (
    select a.student_id, a.unit_id,
           count(t.id) as total,
           count(o.outcome) filter (where o.outcome <> 'insufficient') as judged,
           count(o.outcome) filter (where o.outcome = 'demonstrated') as shown,
           count(o.outcome) filter (where o.outcome = 'conflicting') as mixed
    from affected a
    join public.topic t on t.unit_id = a.unit_id
    left join public.topic_outcome o on o.topic_id = t.id and o.student_id = a.student_id
    group by a.student_id, a.unit_id
  )
  insert into public.unit_outcome (student_id, unit_id, outcome, updated_at)
  select student_id, unit_id,
         (case when mixed > 0 then 'conflicting'
               when judged * 2 < total then 'insufficient'
               when shown >= 0.8 * judged then 'demonstrated'
               else 'needs_practice' end)::public.outcome_kind, now()
  from tally
  on conflict (student_id, unit_id) do update set outcome = excluded.outcome, updated_at = now();

  if p ? 'watermark' then
    insert into internal.engine_state (key, value) values ('watermark', p->>'watermark')
    on conflict (key) do update set value = excluded.value;
  end if;
  return n;
end $$;

-- Revise a submitted academic build: the submitted version is kept in data.versions,
-- the build goes back to draft, and the student submits again when ready.
create or replace function public.reopen_build(p_build uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare b public.build;
begin
  select * into b from public.build where id = p_build and student_id = app.me() and mode = 'academic' for update;
  if b.id is null then raise exception 'Not your build' using errcode = '42501'; end if;
  if b.status <> 'submitted' then return; end if;
  update public.build set status = 'draft',
    data = jsonb_set(b.data, '{versions}',
      coalesce(b.data->'versions', '[]'::jsonb) || jsonb_build_array(
        jsonb_build_object('title', b.title, 'what', b.data->'what', 'link', b.data->'link',
                           'reflection', b.data->'reflection', 'submitted_at', b.updated_at)))
  where id = b.id;
end $$;

-- Lock down: engine functions service role only; reopen_build for signed-in users (checks ownership).
do $$
declare f text;
begin
  foreach f in array array['public.engine_feed(timestamptz)', 'public.engine_evidence(jsonb)', 'public.engine_store(jsonb)'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke execute on function %s from authenticated', f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
  revoke execute on function public.reopen_build(uuid) from public;
  if exists (select 1 from pg_roles where rolname = 'anon') then revoke execute on function public.reopen_build(uuid) from anon; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then grant execute on function public.reopen_build(uuid) to authenticated; end if;
end $$;
