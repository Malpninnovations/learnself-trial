-- LearnSelf Campus · Migration 14 · Exact practical next steps; incomplete work is "not there yet"
-- 1. The engine reads each student's practicals for a topic (not started / draft / waiting for
--    marking / marked), so the mirror names the exact experiment to finish, or says it is waiting.
-- 2. A student's own incomplete work (a build with no link, a very short write-up) is stored as
--    unknown with what is missing, never as evidence against them. Only a guide's mark or review
--    can say "needs practice".
-- 3. All earlier work is re-read once with these rules (the engine watermark is reset).

alter table internal.evidence_item add column if not exists gap text;   -- what is missing, plain words

create or replace function public.engine_evidence(p_pairs jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('student_id', e.student_id, 'topic_id', e.topic_id, 'kind', e.kind,
    'value', e.value, 'confidence', e.confidence, 'source', e.source, 'source_id', e.source_id,
    'label', e.label, 'gap', e.gap, 'observed_at', e.observed_at)), '[]'::jsonb)
  from internal.evidence_item e
  join jsonb_to_recordset(p_pairs) as x(student_id uuid, topic_id uuid)
    on x.student_id = e.student_id and x.topic_id = e.topic_id
$$;

create or replace function public.engine_store(p jsonb)
returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0;
begin
  delete from internal.evidence_item e
  where e.source_id in (select x.source_id from jsonb_to_recordset(coalesce(p->'evidence', '[]'::jsonb)) as x(source_id uuid));

  insert into internal.evidence_item (student_id, topic_id, kind, value, confidence, source, source_id, label, gap, method_version_id, observed_at)
  select x.student_id, x.topic_id, x.kind, x.value, x.confidence, x.source, x.source_id, left(x.label, 300), left(x.gap, 300),
         (select a.method_version_id from internal.method_assignment a where a.student_id = x.student_id and a.topic_id = x.topic_id),
         coalesce(x.observed_at, now())
  from jsonb_to_recordset(coalesce(p->'evidence', '[]'::jsonb))
    as x(student_id uuid, topic_id uuid, kind text, value numeric, confidence numeric, source text, source_id uuid, label text, gap text, observed_at timestamptz);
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

-- Each student's practicals for a topic: the same list the topic's Lab tab shows.
create or replace function public.engine_practical_status(p_pairs jsonb)
returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('student_id', x.student_id, 'topic_id', x.topic_id,
    'practicals', coalesce((
      select jsonb_agg(jsonb_build_object(
               'number', p.number, 'label', s.code || ' Exp ' || p.number || ': ' || p.title,
               'status', case when r.id is null then 'not_started'
                              when r.status = 'draft' then 'draft'
                              when m.lab_record_id is null then 'waiting'
                              else 'marked' end) order by p.number)
      from public.topic t
      join public.practical p on p.unit_id = t.unit_id
      join public.subject s on s.id = p.subject_id
      left join public.lab_record r on r.practical_id = p.id and r.student_id = x.student_id
      left join public.lab_mark m on m.lab_record_id = r.id
      where t.id = x.topic_id), '[]'::jsonb))), '[]'::jsonb)
  from jsonb_to_recordset(p_pairs) as x(student_id uuid, topic_id uuid)
$$;

-- Re-read all earlier work once with the new rules.
delete from internal.engine_state where key = 'watermark';

do $$
declare f text;
begin
  foreach f in array array['public.engine_evidence(jsonb)', 'public.engine_store(jsonb)', 'public.engine_practical_status(jsonb)'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke execute on function %s from authenticated', f); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', f); end if;
  end loop;
end $$;
