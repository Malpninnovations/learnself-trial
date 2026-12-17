-- Results stay with students and their guides.
-- The principal (college admin) no longer sees outcome counts; only the LearnSelf team
-- can call this summary (for support). Guides export class reports from their own screen.
create or replace function public.college_outcome_summary()
returns table (batch text, section text, subject_code text, unit_number int, unit_title text,
               demonstrated bigint, needs_practice bigint, insufficient bigint, conflicting bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_team() then
    raise exception 'Only the LearnSelf team can view this summary' using errcode = '42501';
  end if;
  return query
  select b.label, sec.name, sub.code, u.number, u.title,
         count(*) filter (where o.outcome = 'demonstrated'),
         count(*) filter (where o.outcome = 'needs_practice'),
         count(*) filter (where o.outcome = 'insufficient'),
         count(*) filter (where o.outcome = 'conflicting')
  from public.unit_outcome o
  join public.student s on s.person_id = o.student_id
  join public.section sec on sec.id = s.section_id
  join public.batch b on b.id = sec.batch_id
  join public.unit u on u.id = o.unit_id
  join public.subject sub on sub.id = u.subject_id
  group by b.label, sec.name, sub.code, u.number, u.title
  order by b.label, sec.name, sub.code, u.number;
end $$;

-- Mirror wording: teachers are called guides.
update public.topic_outcome
   set evidence_summary = replace(evidence_summary, 'teacher marking', 'guide marking')
 where evidence_summary like '%teacher marking%';
