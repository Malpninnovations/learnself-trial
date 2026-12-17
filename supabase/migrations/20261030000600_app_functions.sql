-- LearnSelf Campus · Migration 6 · Functions the app screens call
-- Each returns only what the caller is allowed to see; no method names leave the database.

-- Which lab-record fields to show for this topic (from the student's assigned
-- method). Returns neutral field keys such as 'expectation', 'observations'.
create or replace function public.lab_fields(p_topic uuid)
returns text[]
language plpgsql security definer set search_path = '' as $$
declare mv uuid; f text[];
begin
  if app.me() is null then raise exception 'Sign in first' using errcode = '42501'; end if;
  mv := app.method_for(case when app.my_role() = 'student' then app.me() end, p_topic);
  select array(select jsonb_array_elements_text(v.steps->'lab_fields')) into f
  from internal.method_version v where v.id = mv;
  return coalesce(f, array['expectation', 'observations', 'result', 'why']);
end $$;

-- The signed-in student's context in one call.
create or replace function public.my_student_context()
returns table (person_id uuid, full_name text, learnself_id text, section_id uuid, section text,
               batch_id uuid, batch text, semester int, syllabus_version_id uuid,
               consent_at timestamptz, is_minor boolean, guardian_consent_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, s.learnself_id, sec.id, sec.name, b.id, b.label, b.current_semester,
         b.syllabus_version_id, s.consent_at, s.is_minor, s.guardian_consent_at
  from public.person p
  join public.student s on s.person_id = p.id
  join public.section sec on sec.id = s.section_id
  join public.batch b on b.id = sec.batch_id
  where p.id = app.me()
$$;

-- Teacher view: students of one of the teacher's sections with their unit outcomes
-- for one subject (names, not activities).
create or replace function public.class_outcomes(p_assignment uuid)
returns table (person_id uuid, full_name text, learnself_id text, unit_number int, outcome public.outcome_kind)
language plpgsql stable security definer set search_path = '' as $$
declare ta record;
begin
  select * into ta from public.teacher_assignment where id = p_assignment and teacher_id = app.me();
  if ta.id is null then raise exception 'Not your class' using errcode = '42501'; end if;
  return query
  select p.id, p.full_name, s.learnself_id, u.number, o.outcome
  from public.student s
  join public.person p on p.id = s.person_id
  cross join public.unit u
  left join public.unit_outcome o on o.student_id = s.person_id and o.unit_id = u.id
  where s.section_id = ta.section_id
    and u.subject_id = coalesce((select theory_subject_id from public.subject where id = ta.subject_id), ta.subject_id)
  order by p.full_name, u.number;
end $$;

revoke execute on function public.lab_fields(uuid) from public;
revoke execute on function public.my_student_context() from public;
revoke execute on function public.class_outcomes(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.lab_fields(uuid) from anon;
    revoke execute on function public.my_student_context() from anon;
    revoke execute on function public.class_outcomes(uuid) from anon;
  end if;
end $$;
grant execute on function public.lab_fields(uuid) to authenticated;
grant execute on function public.my_student_context() to authenticated;
grant execute on function public.class_outcomes(uuid) to authenticated;
