-- LearnSelf Campus · Migration 3 · Access rules (row-level security)
--
-- Who sees what:
--   student : own work, own mirror, their section's notices/tasks/coverage,
--             college-visible projects and portfolio items, names directory
--   teacher : students in sections they teach — work to mark, unit-level
--             outcomes with names; can post section notices, tasks, coverage
--   admin   : college setup, notices and events; outcome COUNTS only
--   team    : LearnSelf team, full support access
--   engine  : service role (bypasses RLS) — the only writer of outcomes
-- The internal methodology schema is invisible to all of these app roles.

-- ───────────────────────── Helper functions ─────────────────────────
-- Kept in schema "app", which the API does not expose.
create schema if not exists app;

create or replace function app.me() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.person p where p.auth_user_id = auth.uid()
$$;

create or replace function app.my_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select p.role from public.person p where p.auth_user_id = auth.uid()
$$;

create or replace function app.is_team() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() = 'team', false)
$$;

create or replace function app.is_admin_or_team() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(app.my_role() in ('admin', 'team'), false)
$$;

create or replace function app.my_section() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.section_id from public.student s where s.person_id = app.me()
$$;

create or replace function app.teaches_section(sec uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teacher_assignment t
                 where t.teacher_id = app.me() and t.section_id = sec)
$$;

create or replace function app.teaches_student(stu uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.student s
                 join public.teacher_assignment t on t.section_id = s.section_id
                 where s.person_id = stu and t.teacher_id = app.me())
$$;

create or replace function app.can_see_project(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.project pr
    where pr.id = pid
      and (pr.owner_id = app.me()
           or pr.visibility = 'college'
           or exists (select 1 from public.project_member m
                      where m.project_id = pid and m.person_id = app.me()
                        and m.status in ('active', 'invited'))))
$$;

create or replace function app.owns_project(pid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.project pr where pr.id = pid and pr.owner_id = app.me())
$$;

-- ───────────────────────── Link login to person on first sign-in ─────────────────────────
-- Requires "Confirm email" to stay ON in Supabase Auth settings.
create or replace function app.link_auth_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.person
     set auth_user_id = new.id
   where email = lower(new.email) and auth_user_id is null;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function app.link_auth_user();

-- ───────────────────────── Enable RLS everywhere in public ─────────────────────────
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on public.%I from anon', t);   -- nothing for signed-out users
    end if;
  end loop;
end $$;

grant usage on schema app to authenticated;
grant execute on all functions in schema app to authenticated;
revoke execute on function app.link_auth_user() from authenticated;

-- ───────────────────────── Curriculum & structure: read for all members ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['college','programme','syllabus_version','batch','section',
                           'subject','unit','topic','practical','domain_update','gov_project','college_event'] loop
    execute format('create policy "members read" on public.%I for select to authenticated using (app.me() is not null)', t);
    execute format('create policy "team writes" on public.%I for all to authenticated using (app.is_team()) with check (app.is_team())', t);
  end loop;
end $$;

-- Admin can edit college branding and post events
create policy "admin updates college" on public.college for update to authenticated
  using (app.my_role() = 'admin') with check (app.my_role() = 'admin');
create policy "admin manages events" on public.college_event for all to authenticated
  using (app.my_role() = 'admin') with check (app.my_role() = 'admin' and posted_by = app.me());

-- ───────────────────────── People ─────────────────────────
create policy "see self" on public.person for select to authenticated
  using (id = app.me());
create policy "teacher sees own students" on public.person for select to authenticated
  using (app.my_role() = 'teacher' and app.teaches_student(id));
create policy "admin/team see all" on public.person for select to authenticated
  using (app.is_admin_or_team());
create policy "team manages people" on public.person for all to authenticated
  using (app.is_team()) with check (app.is_team());

create policy "see own student row" on public.student for select to authenticated
  using (person_id = app.me());
create policy "teacher sees section students" on public.student for select to authenticated
  using (app.teaches_section(section_id));
create policy "admin/team see students" on public.student for select to authenticated
  using (app.is_admin_or_team());
create policy "team manages students" on public.student for all to authenticated
  using (app.is_team()) with check (app.is_team());

create policy "see relevant assignments" on public.teacher_assignment for select to authenticated
  using (teacher_id = app.me() or section_id = app.my_section() or app.is_admin_or_team());
create policy "team manages assignments" on public.teacher_assignment for all to authenticated
  using (app.is_team()) with check (app.is_team());

-- ───────────────────────── Lab records, marks, case notes ─────────────────────────
create policy "student reads own records" on public.lab_record for select to authenticated
  using (student_id = app.me());
create policy "student creates own records" on public.lab_record for insert to authenticated
  with check (student_id = app.me() and app.my_role() = 'student');
create policy "student edits own drafts" on public.lab_record for update to authenticated
  using (student_id = app.me() and status = 'draft')
  with check (student_id = app.me());
create policy "student deletes own drafts" on public.lab_record for delete to authenticated
  using (student_id = app.me() and status = 'draft');
create policy "teacher reads section records" on public.lab_record for select to authenticated
  using (app.teaches_student(student_id));
create policy "team reads records" on public.lab_record for select to authenticated
  using (app.is_team());

create policy "student sees own marks" on public.lab_mark for select to authenticated
  using (exists (select 1 from public.lab_record r where r.id = lab_record_id and r.student_id = app.me()));
create policy "teacher marks section records" on public.lab_mark for all to authenticated
  using (exists (select 1 from public.lab_record r where r.id = lab_record_id and app.teaches_student(r.student_id)))
  with check (teacher_id = app.me()
              and exists (select 1 from public.lab_record r
                          where r.id = lab_record_id and r.status = 'submitted' and app.teaches_student(r.student_id)));

create policy "student owns case notes" on public.case_note for select to authenticated
  using (student_id = app.me());
create policy "student creates case notes" on public.case_note for insert to authenticated
  with check (student_id = app.me() and app.my_role() = 'student');
create policy "student edits draft case notes" on public.case_note for update to authenticated
  using (student_id = app.me() and status = 'draft') with check (student_id = app.me());
create policy "teacher reads section case notes" on public.case_note for select to authenticated
  using (app.teaches_student(student_id));

-- ───────────────────────── Builds, projects, portfolio (personal mode) ─────────────────────────
create policy "student owns builds" on public.build for all to authenticated
  using (student_id = app.me())
  with check (student_id = app.me() and app.my_role() = 'student');
create policy "teacher reads academic builds" on public.build for select to authenticated
  using (mode = 'academic' and app.teaches_student(student_id));
create policy "project members read project builds" on public.build for select to authenticated
  using (project_id is not null and app.can_see_project(project_id)
         and exists (select 1 from public.project_member m
                     where m.project_id = build.project_id and m.person_id = app.me() and m.status = 'active'));

create policy "see visible projects" on public.project for select to authenticated
  using (app.can_see_project(id));
create policy "student creates projects" on public.project for insert to authenticated
  with check (owner_id = app.me() and app.my_role() = 'student');
create policy "owner edits project" on public.project for update to authenticated
  using (owner_id = app.me()) with check (owner_id = app.me());
create policy "owner deletes project" on public.project for delete to authenticated
  using (owner_id = app.me());

create policy "see members of visible projects" on public.project_member for select to authenticated
  using (app.can_see_project(project_id));
create policy "owner invites or student requests" on public.project_member for insert to authenticated
  with check (
    (app.owns_project(project_id) and status = 'invited' and person_id <> app.me())
    or (person_id = app.me() and status = 'requested'
        and exists (select 1 from public.project p where p.id = project_id
                    and p.visibility = 'college' and p.looking_for_members)));
create policy "owner accepts requests" on public.project_member for update to authenticated
  using (app.owns_project(project_id) and status = 'requested')
  with check (app.owns_project(project_id) and status = 'active');
create policy "invitee accepts invite" on public.project_member for update to authenticated
  using (person_id = app.me() and status = 'invited')
  with check (person_id = app.me() and status = 'active');
create policy "owner or member removes" on public.project_member for delete to authenticated
  using (app.owns_project(project_id) or person_id = app.me());

create policy "student owns portfolio" on public.portfolio_item for all to authenticated
  using (student_id = app.me())
  with check (student_id = app.me() and app.my_role() = 'student');
create policy "college sees shared portfolio" on public.portfolio_item for select to authenticated
  using (visibility = 'college' and app.me() is not null);

-- ───────────────────────── Notices, tasks, coverage ─────────────────────────
create policy "read notices" on public.notice for select to authenticated
  using (app.me() is not null and (scope = 'college' or section_id = app.my_section()
         or app.teaches_section(section_id) or app.is_admin_or_team()));
create policy "admin posts college notices" on public.notice for insert to authenticated
  with check (posted_by = app.me() and app.is_admin_or_team());
create policy "teacher posts section notices" on public.notice for insert to authenticated
  with check (posted_by = app.me() and scope = 'section' and app.teaches_section(section_id));
create policy "poster edits own notices" on public.notice for update to authenticated
  using (posted_by = app.me()) with check (posted_by = app.me());
create policy "poster deletes own notices" on public.notice for delete to authenticated
  using (posted_by = app.me() or app.is_admin_or_team());

create policy "read section tasks" on public.class_task for select to authenticated
  using (section_id = app.my_section() or app.teaches_section(section_id) or app.is_admin_or_team());
create policy "teacher manages tasks" on public.class_task for all to authenticated
  using (app.teaches_section(section_id))
  with check (app.teaches_section(section_id) and created_by = app.me());

create policy "read section coverage" on public.lesson_coverage for select to authenticated
  using (section_id = app.my_section() or app.teaches_section(section_id) or app.is_admin_or_team());
create policy "teacher updates coverage" on public.lesson_coverage for all to authenticated
  using (app.teaches_section(section_id))
  with check (app.teaches_section(section_id) and updated_by = app.me());

-- ───────────────────────── Mirror ─────────────────────────
-- Written ONLY by the engine (service role). No insert/update policies exist.
create policy "student sees own topic outcomes" on public.topic_outcome for select to authenticated
  using (student_id = app.me() or app.is_team());
create policy "student sees own unit outcomes" on public.unit_outcome for select to authenticated
  using (student_id = app.me() or app.is_team());
create policy "teacher sees section unit outcomes" on public.unit_outcome for select to authenticated
  using (app.teaches_student(student_id));
create policy "student sees own patterns" on public.mirror_pattern for select to authenticated
  using (student_id = app.me() or app.is_team());

-- ───────────────────────── Functions the app calls ─────────────────────────
-- Names directory for the college (no emails): used for teams, notices, teachers.
create or replace function public.directory()
returns table (person_id uuid, full_name text, role public.app_role, learnself_id text, section text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, p.role, s.learnself_id,
         case when s.person_id is null then null else b.label || ' · ' || sec.name end
  from public.person p
  left join public.student s on s.person_id = p.id
  left join public.section sec on sec.id = s.section_id
  left join public.batch b on b.id = sec.batch_id
  where app.me() is not null and p.role <> 'team'
  order by p.full_name
$$;

-- Admin view: outcome counts per section and unit. No names.
create or replace function public.college_outcome_summary()
returns table (batch text, section text, subject_code text, unit_number int, unit_title text,
               demonstrated bigint, needs_practice bigint, insufficient bigint, conflicting bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.is_admin_or_team() then
    raise exception 'Only the college admin can view this summary' using errcode = '42501';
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

-- Student records consent on first sign-in.
create or replace function public.give_consent() returns void
language sql security definer set search_path = '' as $$
  update public.student set consent_at = coalesce(consent_at, now()) where person_id = app.me();
$$;

revoke execute on function public.directory() from public;
revoke execute on function public.college_outcome_summary() from public;
revoke execute on function public.give_consent() from public;
-- Supabase grants EXECUTE to "anon" by default; take it back explicitly.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.directory() from anon;
    revoke execute on function public.college_outcome_summary() from anon;
    revoke execute on function public.give_consent() from anon;
    revoke execute on function public.touch_updated_at() from anon;
  end if;
end $$;
grant execute on function public.directory() to authenticated;
grant execute on function public.college_outcome_summary() to authenticated;
grant execute on function public.give_consent() to authenticated;
