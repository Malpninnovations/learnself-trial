-- LearnSelf Campus · Migration 7 · Engine input/output
-- Functions only the engine (service role) can call. They move work into the
-- hidden evidence store and write mirror outcomes. No app role can call them.

create table if not exists internal.engine_state (key text primary key, value text not null);
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on internal.engine_state to service_role;
  end if;
end $$;

-- New or changed work since the last run.
-- lab: submitted records (and their teacher marks); build: submitted academic builds.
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
      where b.status = 'submitted' and b.mode = 'academic' and b.topic_id is not null and b.updated_at > p_since), '[]'::jsonb),
    'now', now())
$$;

-- All evidence for the given (student, topic) pairs.
create or replace function public.engine_evidence(p_pairs jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('student_id', e.student_id, 'topic_id', e.topic_id, 'kind', e.kind,
    'value', e.value, 'confidence', e.confidence, 'source', e.source, 'observed_at', e.observed_at)), '[]'::jsonb)
  from internal.evidence_item e
  join jsonb_to_recordset(p_pairs) as x(student_id uuid, topic_id uuid)
    on x.student_id = e.student_id and x.topic_id = e.topic_id
$$;

-- Store evidence (replacing earlier evidence from the same source and kind),
-- topic outcomes, then recompute unit outcomes for the affected students.
-- Unit rule (same as engine fuse_unit): any mixed topic -> conflicting; fewer than
-- half of the unit's topics judged -> insufficient; at least 80% of judged topics
-- demonstrated -> demonstrated; otherwise needs_practice.
create or replace function public.engine_store(p jsonb)
returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0;
begin
  delete from internal.evidence_item e
  using jsonb_to_recordset(coalesce(p->'evidence', '[]'::jsonb)) as x(source_id uuid, kind text)
  where e.source_id = x.source_id and e.kind = x.kind;

  insert into internal.evidence_item (student_id, topic_id, kind, value, confidence, source, source_id, method_version_id, observed_at)
  select x.student_id, x.topic_id, x.kind, x.value, x.confidence, x.source, x.source_id,
         (select a.method_version_id from internal.method_assignment a where a.student_id = x.student_id and a.topic_id = x.topic_id),
         coalesce(x.observed_at, now())
  from jsonb_to_recordset(coalesce(p->'evidence', '[]'::jsonb))
    as x(student_id uuid, topic_id uuid, kind text, value numeric, confidence numeric, source text, source_id uuid, observed_at timestamptz);
  get diagnostics n = row_count;

  insert into public.topic_outcome (student_id, topic_id, outcome, evidence_summary, updated_at)
  select x.student_id, x.topic_id, x.outcome::public.outcome_kind, x.summary, now()
  from jsonb_to_recordset(coalesce(p->'outcomes', '[]'::jsonb)) as x(student_id uuid, topic_id uuid, outcome text, summary text)
  on conflict (student_id, topic_id) do update set outcome = excluded.outcome, evidence_summary = excluded.evidence_summary, updated_at = now();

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

create or replace function public.engine_watermark()
returns timestamptz
language sql stable security definer set search_path = '' as $$
  select coalesce((select value::timestamptz from internal.engine_state where key = 'watermark'), '-infinity'::timestamptz)
$$;

-- Lock down: service role only.
do $$
declare f text;
begin
  foreach f in array array['public.engine_feed(timestamptz)', 'public.engine_evidence(jsonb)',
                           'public.engine_store(jsonb)', 'public.engine_watermark()'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke execute on function %s from authenticated', f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $$;
