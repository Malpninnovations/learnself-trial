-- Teachers can now be assigned to sections in any batch: a section is written "A" (first batch
-- in the college file) or "2025:A" (the batch admitted in 2025). A subject is only assigned to
-- sections whose batch is in that subject's semester, so one staff row can list subjects for
-- several batches. Same function otherwise.
create or replace function app.load_college(cfg jsonb, people jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare b jsonb; s text; p jsonb; prog_id uuid; sv_id uuid; v_batch uuid; pid uuid; sc text; first_year int;
begin
  insert into public.college (id, name, short_code, affiliation)
  values (1, cfg->'college'->>'name', cfg->'college'->>'short_code', cfg->'college'->>'affiliation')
  on conflict (id) do update set name = excluded.name, short_code = excluded.short_code, affiliation = excluded.affiliation;

  for b in select * from jsonb_array_elements(cfg->'batches') loop
    select id into prog_id from public.programme where code = b->>'programme';
    select id into sv_id from public.syllabus_version where programme_id = prog_id and code = b->>'syllabus';
    if sv_id is null then raise exception 'Syllabus % % not loaded', b->>'programme', b->>'syllabus'; end if;
    insert into public.batch (programme_id, syllabus_version_id, admission_year, current_semester, label)
    values (prog_id, sv_id, (b->>'admission_year')::int, (b->>'current_semester')::int, b->>'label')
    on conflict (programme_id, admission_year) do update set current_semester = excluded.current_semester;
    select id into v_batch from public.batch where programme_id = prog_id and admission_year = (b->>'admission_year')::int;
    for s in select * from jsonb_array_elements_text(b->'sections') loop
      insert into public.section (batch_id, name) values (v_batch, s) on conflict (batch_id, name) do nothing;
    end loop;
  end loop;
  first_year := (cfg->'batches'->0->>'admission_year')::int;

  for p in select * from jsonb_array_elements(people) loop
    insert into public.person (role, full_name, email)
    values ((p->>'role')::public.app_role, p->>'full_name', p->>'email')
    on conflict (email) do nothing;
    select id into pid from public.person where email = p->>'email';

    select bt.id into v_batch from public.batch bt
    where bt.admission_year = coalesce((p->>'admission_year')::int, first_year);

    if p->>'role' = 'student' then
      insert into public.student (person_id, learnself_id, section_id, roll_no, is_minor)
      values (pid, p->>'learnself_id',
              (select id from public.section where batch_id = v_batch and name = p->>'section'),
              p->>'roll_no', coalesce((p->>'is_minor')::boolean, false))
      on conflict (person_id) do nothing;
    elsif p->>'role' = 'teacher' then
      for sc in select * from jsonb_array_elements_text(coalesce(p->'subjects', '[]'::jsonb)) loop
        -- a section is "A" (first batch) or "2025:A" (batch admitted in 2025)
        for s in select * from jsonb_array_elements_text(coalesce(p->'sections', '[]'::jsonb)) loop
          insert into public.teacher_assignment (teacher_id, subject_id, section_id)
          select pid, sub.id, sec.id
          from public.subject sub, public.section sec, public.batch bt
          where bt.admission_year = case when position(':' in s) > 0 then split_part(s, ':', 1)::int else first_year end
            and sub.syllabus_version_id = bt.syllabus_version_id and sub.code = sc
            and sub.semester = bt.current_semester   -- only subjects that batch is taking now
            and sec.batch_id = bt.id and sec.name = case when position(':' in s) > 0 then split_part(s, ':', 2) else s end
          on conflict do nothing;
        end loop;
      end loop;
    end if;
  end loop;
end $$;

revoke execute on function app.load_college(jsonb, jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function app.load_college(jsonb, jsonb) from authenticated;
  end if;
end $$;
