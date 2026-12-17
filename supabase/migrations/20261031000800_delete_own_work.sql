-- LearnSelf Campus · Migration 16 · Students can delete their own builds and projects
-- Fixes "Zero Edit or Delete controls anywhere": test junk no longer stays on a student's record.
-- Deleting a build also removes the mirror evidence read from it and its portfolio entry, so a
-- deleted build never keeps counting. A build a guide has reviewed stays: the review is part of the record.
-- Run after 20261031000700_practical_steps.sql. Safe to run more than once.

create or replace function public.delete_my_build(p_build uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare b public.build;
begin
  select * into b from public.build where id = p_build and student_id = app.me() and mode = 'personal' for update;
  if b.id is null then raise exception 'Not your build' using errcode = '42501'; end if;
  if exists (select 1 from public.build_review r where r.build_id = b.id and r.verdict is not null) then
    raise exception 'This build has been reviewed by a guide' using errcode = 'P0001';
  end if;
  delete from public.portfolio_item where build_id = b.id and student_id = b.student_id;
  delete from internal.evidence_item where source_id = b.id;
  delete from public.build where id = b.id;
  if b.topic_id is not null then
    if exists (select 1 from internal.evidence_item e where e.student_id = b.student_id and e.topic_id = b.topic_id) then
      -- Other work still counts for this topic: clearing the card makes the next engine run work the result out again.
      update public.topic_outcome set detail = null where student_id = b.student_id and topic_id = b.topic_id;
    else
      delete from public.topic_outcome where student_id = b.student_id and topic_id = b.topic_id;
    end if;
  end if;
end $$;

create or replace function public.delete_my_project(p_project uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare pr public.project; bid uuid;
begin
  select * into pr from public.project where id = p_project and owner_id = app.me() for update;
  if pr.id is null then raise exception 'Not your project' using errcode = '42501'; end if;
  if exists (select 1 from public.arena_entry a where a.project_id = pr.id and a.status = 'submitted') then
    raise exception 'This team has a submitted Arena entry' using errcode = 'P0001';
  end if;
  -- The owner's own builds in it go too (except reviewed ones, which stay as personal builds).
  -- Teammates keep their builds; only the link to the deleted project is cleared.
  for bid in select b.id from public.build b
             where b.project_id = pr.id and b.student_id = pr.owner_id and b.mode = 'personal'
               and not exists (select 1 from public.build_review r where r.build_id = b.id and r.verdict is not null) loop
    perform public.delete_my_build(bid);
  end loop;
  delete from public.portfolio_item where project_id = pr.id and student_id = pr.owner_id;
  delete from public.project where id = pr.id;   -- members, draft entries and the team chat go with it
end $$;

do $$
declare f text;
begin
  foreach f in array array['public.delete_my_build(uuid)', 'public.delete_my_project(uuid)'] loop
    execute format('revoke execute on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke execute on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('grant execute on function %s to authenticated', f); end if;
  end loop;
end $$;
