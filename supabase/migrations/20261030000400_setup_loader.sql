-- LearnSelf Campus · Migration 4 · Setup loader
-- Functions the LearnSelf team uses to set up a college from compact JSON
-- produced by setup/build_setup_sql.py. Safe to run more than once.
-- No app role (anon / authenticated) can call these.

create or replace function app.load_curriculum(cur jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  prog_id uuid; sv_id uuid; sb jsonb; u jsonb; pr jsonb; sub_id uuid; v_unit uuid;
  i int; t text; tag jsonb;
begin
  insert into public.programme (code, name, duration_semesters)
  values (cur->'programme'->>'code', cur->'programme'->>'name', (cur->'programme'->>'duration_semesters')::int)
  on conflict (code) do nothing;
  select id into prog_id from public.programme where code = cur->'programme'->>'code';

  insert into public.syllabus_version (programme_id, code, name, effective_from)
  values (prog_id, cur->'syllabus'->>'code', cur->'syllabus'->>'name', cur->'syllabus'->>'effective_from')
  on conflict (programme_id, code) do nothing;
  select id into sv_id from public.syllabus_version where programme_id = prog_id and code = cur->'syllabus'->>'code';

  for sb in select * from jsonb_array_elements(cur->'subjects') loop
    insert into public.subject (syllabus_version_id, code, name, semester, kind, credits)
    values (sv_id, sb->>'code', sb->>'name', (sb->>'semester')::int, sb->>'kind', (sb->>'credits')::numeric)
    on conflict (syllabus_version_id, code) do nothing;
  end loop;

  for sb in select * from jsonb_array_elements(cur->'subjects') loop
    select id into sub_id from public.subject where syllabus_version_id = sv_id and code = sb->>'code';
    if sb ? 'theory' then
      update public.subject set theory_subject_id =
        (select id from public.subject where syllabus_version_id = sv_id and code = sb->>'theory')
      where id = sub_id;
    end if;
    tag := sb->'tag';
    if tag is not null and jsonb_typeof(tag) = 'array' then
      insert into internal.subject_tag (subject_id, primary_type, secondary_type)
      values (sub_id, tag->>0, tag->>1)
      on conflict (subject_id) do update set primary_type = excluded.primary_type, secondary_type = excluded.secondary_type;
    end if;

    for u in select * from jsonb_array_elements(coalesce(sb->'units', '[]'::jsonb)) loop
      insert into public.unit (subject_id, number, title, hours)
      values (sub_id, (u->>'n')::int, u->>'title', (u->>'hours')::int)
      on conflict (subject_id, number) do nothing;
      select id into v_unit from public.unit where subject_id = sub_id and number = (u->>'n')::int;
      i := 0;
      for t in select * from jsonb_array_elements_text(u->'topics') loop
        i := i + 1;
        insert into public.topic (unit_id, seq, title) values (v_unit, i, t) on conflict (unit_id, seq) do nothing;
        tag := coalesce(u->'tags'->(i::text), sb->'tag');
        if tag is not null and jsonb_typeof(tag) = 'array' then
          insert into internal.topic_tag (topic_id, primary_type, secondary_type)
          select id, tag->>0, tag->>1 from public.topic where unit_id = v_unit and seq = i
          on conflict (topic_id) do update set primary_type = excluded.primary_type, secondary_type = excluded.secondary_type;
        end if;
      end loop;
    end loop;
  end loop;

  -- practicals (after all units exist)
  for sb in select * from jsonb_array_elements(cur->'subjects') loop
    select id into sub_id from public.subject where syllabus_version_id = sv_id and code = sb->>'code';
    for pr in select * from jsonb_array_elements(coalesce(sb->'practicals', '[]'::jsonb)) loop
      insert into public.practical (subject_id, number, title, unit_id)
      values (sub_id, (pr->>'n')::int, pr->>'title',
              (select un.id from public.unit un join public.subject th on th.id = un.subject_id
               where th.syllabus_version_id = sv_id and th.code = sb->>'theory' and un.number = (pr->>'unit')::int))
      on conflict (subject_id, number) do nothing;
    end loop;
  end loop;
end $$;

create or replace function app.load_methods(m jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare meth jsonb; st text;
begin
  for meth in select * from jsonb_array_elements(m->'methods') loop
    insert into internal.method (topic_type, slug, description, is_default)
    values (meth->>'type', meth->>'slug', meth->>'description', coalesce((meth->>'default')::boolean, false))
    on conflict (topic_type, slug) do nothing;
    st := coalesce(meth->>'status', 'approved');
    insert into internal.method_version (method_id, version, steps, status, approved_by, approved_at)
    select id, '1.0', meth->'steps', st,
           case when st = 'approved' then m->>'approved_by' end,
           case when st = 'approved' then now() end
    from internal.method where topic_type = meth->>'type' and slug = meth->>'slug'
    on conflict (method_id, version) do nothing;
  end loop;
end $$;

-- cfg: college + batches; people: [{role, full_name, email, learnself_id?, admission_year?, section?, roll_no?, is_minor?, subjects?, sections?}]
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
        for s in select * from jsonb_array_elements_text(coalesce(p->'sections', '[]'::jsonb)) loop
          insert into public.teacher_assignment (teacher_id, subject_id, section_id)
          select pid, sub.id, sec.id
          from public.subject sub, public.section sec, public.batch bt
          where bt.id = v_batch and sub.syllabus_version_id = bt.syllabus_version_id and sub.code = sc
            and sec.batch_id = bt.id and sec.name = s
          on conflict do nothing;
        end loop;
      end loop;
    end if;
  end loop;
end $$;

revoke execute on function app.load_curriculum(jsonb) from public;
revoke execute on function app.load_methods(jsonb) from public;
revoke execute on function app.load_college(jsonb, jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke execute on function app.load_curriculum(jsonb) from authenticated;
    revoke execute on function app.load_methods(jsonb) from authenticated;
    revoke execute on function app.load_college(jsonb, jsonb) from authenticated;
  end if;
end $$;
