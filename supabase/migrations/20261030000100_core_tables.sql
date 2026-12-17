-- LearnSelf Campus · Migration 1 · Core tables
-- One database = one college. Academic mode + personal mode live here.
-- The hidden methodology layer lives in the separate "internal" schema
-- (migration 2), which is never exposed to students, teachers or admins.

create extension if not exists pgcrypto;

-- ───────────────────────── Types ─────────────────────────
create type public.app_role as enum ('student', 'teacher', 'admin', 'team');
create type public.outcome_kind as enum ('demonstrated', 'needs_practice', 'insufficient', 'conflicting');
create type public.record_status as enum ('draft', 'submitted');
create type public.visibility as enum ('private', 'college');

-- Shared trigger to keep updated_at current
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ───────────────────────── College & programme ─────────────────────────
create table public.college (
  id           smallint primary key default 1 check (id = 1),   -- exactly one college per database
  name         text not null,
  short_code   text not null check (short_code ~ '^[A-Z]{2,5}$'), -- used in LearnSelf IDs, e.g. KCP
  affiliation  text,
  logo_url     text,
  created_at   timestamptz not null default now()
);

create table public.programme (
  id                 uuid primary key default gen_random_uuid(),
  code               text not null unique,          -- e.g. BPHARM
  name               text not null,
  duration_semesters int  not null check (duration_semesters between 1 and 12)
);

create table public.syllabus_version (
  id             uuid primary key default gen_random_uuid(),
  programme_id   uuid not null references public.programme(id) on delete cascade,
  code           text not null,                     -- e.g. PCI-2026
  name           text not null,
  effective_from text,                              -- e.g. 2026-27
  unique (programme_id, code)
);

create table public.batch (
  id                  uuid primary key default gen_random_uuid(),
  programme_id        uuid not null references public.programme(id),
  syllabus_version_id uuid not null references public.syllabus_version(id),
  admission_year      int  not null check (admission_year between 2000 and 2100),
  current_semester    int  not null check (current_semester between 1 and 12),
  label               text not null,                -- e.g. 2026-27
  unique (programme_id, admission_year)
);

create table public.section (
  id       uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batch(id) on delete cascade,
  name     text not null,                           -- e.g. A
  unique (batch_id, name)
);

-- ───────────────────────── Curriculum ─────────────────────────
create table public.subject (
  id                  uuid primary key default gen_random_uuid(),
  syllabus_version_id uuid not null references public.syllabus_version(id) on delete cascade,
  code                text not null,                -- e.g. BP104T
  name                text not null,
  semester            int  not null check (semester between 1 and 12),
  kind                text not null check (kind in ('theory', 'practical', 'internship', 'project', 'elective')),
  credits             numeric(4,1),
  theory_subject_id   uuid references public.subject(id),  -- practical -> its theory subject
  unique (syllabus_version_id, code)
);

create table public.unit (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subject(id) on delete cascade,
  number     int  not null check (number > 0),
  title      text not null,
  hours      int,
  unique (subject_id, number)
);

create table public.topic (
  id      uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.unit(id) on delete cascade,
  seq     int  not null check (seq > 0),
  title   text not null,
  unique (unit_id, seq)
);

create table public.practical (
  id         uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subject(id) on delete cascade,  -- the practical subject, e.g. BP109P
  number     int  not null check (number > 0),
  title      text not null,
  unit_id    uuid references public.unit(id),      -- theory unit it supports, when known
  unique (subject_id, number)
);

-- ───────────────────────── People ─────────────────────────
-- Everyone is loaded by the LearnSelf team before they sign in (manual setup).
-- On first sign-in, the auth trigger links the login to this row by email.
create table public.person (
  id           uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique,                         -- filled on first sign-in
  role         public.app_role not null,
  full_name    text not null,
  email        text not null unique check (email = lower(email)),
  created_at   timestamptz not null default now()
);

create table public.student (
  person_id           uuid primary key references public.person(id) on delete cascade,
  learnself_id        text not null unique check (learnself_id ~ '^LS-[A-Z]{2,5}-[0-9]{2}-[0-9]{3,4}$'),
  section_id          uuid not null references public.section(id),
  roll_no             text,
  is_minor            boolean not null default false,
  consent_at          timestamptz,                  -- student's own consent (DPDP)
  guardian_consent_at timestamptz                   -- required when is_minor
);

create table public.teacher_assignment (
  id         uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.person(id) on delete cascade,
  subject_id uuid not null references public.subject(id) on delete cascade,
  section_id uuid not null references public.section(id) on delete cascade,
  unique (teacher_id, subject_id, section_id)
);

-- ───────────────────────── Academic mode: student work ─────────────────────────
-- Field contents live in "data" (jsonb) so lab record templates can differ by
-- practical without schema changes. Typical keys: expectation, observations,
-- calculation, result, deviation, why, photos.
create table public.lab_record (
  id           uuid primary key default gen_random_uuid(),
  student_id   uuid not null references public.person(id) on delete cascade,
  practical_id uuid not null references public.practical(id),
  status       public.record_status not null default 'draft',
  data         jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (student_id, practical_id)
);

create table public.lab_mark (
  lab_record_id uuid primary key references public.lab_record(id) on delete cascade,
  teacher_id    uuid not null references public.person(id),
  marks         numeric(5,2) not null check (marks >= 0),
  max_marks     numeric(5,2) not null check (max_marks > 0),
  comment       text,
  marked_at     timestamptz not null default now(),
  check (marks <= max_marks)
);

create table public.case_note (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.person(id) on delete cascade,
  topic_id   uuid not null references public.topic(id),
  status     public.record_status not null default 'draft',
  data       jsonb not null default '{}'::jsonb,   -- summary, chain, decision
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ───────────────────────── Personal mode ─────────────────────────
create table public.project (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references public.person(id) on delete cascade,
  title               text not null,
  summary             text,
  visibility          public.visibility not null default 'private',
  looking_for_members boolean not null default false,
  status              text not null default 'idea' check (status in ('idea', 'active', 'done')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table public.project_member (
  project_id uuid not null references public.project(id) on delete cascade,
  person_id  uuid not null references public.person(id) on delete cascade,
  status     text not null check (status in ('invited', 'requested', 'active')),
  created_at timestamptz not null default now(),
  primary key (project_id, person_id)
);

-- A build can come from a topic (academic mode) or a project (personal mode).
create table public.build (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.person(id) on delete cascade,
  mode       text not null check (mode in ('academic', 'personal')),
  topic_id   uuid references public.topic(id),
  project_id uuid references public.project(id) on delete set null,
  title      text not null,
  data       jsonb not null default '{}'::jsonb,   -- brief, versions, files, reflection
  status     public.record_status not null default 'draft',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (mode = 'personal' or topic_id is not null)
);

create table public.portfolio_item (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.person(id) on delete cascade,
  build_id    uuid references public.build(id) on delete set null,
  project_id  uuid references public.project(id) on delete set null,
  title       text not null,
  description text,
  visibility  public.visibility not null default 'private',
  created_at  timestamptz not null default now()
);

create table public.domain_update (
  id           uuid primary key default gen_random_uuid(),
  programme_id uuid references public.programme(id),
  title        text not null,
  summary      text,
  source_url   text,
  published_on date not null default current_date
);

create table public.gov_project (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  agency     text,
  summary    text,
  grant_info text,
  source_url text,
  deadline   date
);

-- ───────────────────────── College life ─────────────────────────
create table public.notice (
  id         uuid primary key default gen_random_uuid(),
  scope      text not null check (scope in ('college', 'section')),
  section_id uuid references public.section(id) on delete cascade,
  title      text not null,
  body       text,
  posted_by  uuid not null references public.person(id),
  posted_at  timestamptz not null default now(),
  check ((scope = 'section') = (section_id is not null))
);

create table public.college_event (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  starts_on   date not null,
  ends_on     date,
  posted_by   uuid not null references public.person(id),
  check (ends_on is null or ends_on >= starts_on)
);

create table public.lesson_coverage (
  section_id uuid not null references public.section(id) on delete cascade,
  unit_id    uuid not null references public.unit(id) on delete cascade,
  percent    int  not null check (percent between 0 and 100),
  updated_by uuid not null references public.person(id),
  updated_at timestamptz not null default now(),
  primary key (section_id, unit_id)
);

create table public.class_task (
  id         uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.section(id) on delete cascade,
  subject_id uuid not null references public.subject(id),
  title      text not null,
  due_on     date,
  created_by uuid not null references public.person(id),
  created_at timestamptz not null default now()
);

-- ───────────────────────── Mirror (written only by the engine) ─────────────────────────
create table public.topic_outcome (
  student_id       uuid not null references public.person(id) on delete cascade,
  topic_id         uuid not null references public.topic(id) on delete cascade,
  outcome          public.outcome_kind not null,
  evidence_summary text,                           -- plain words for the student, never method names
  updated_at       timestamptz not null default now(),
  primary key (student_id, topic_id)
);

create table public.unit_outcome (
  student_id uuid not null references public.person(id) on delete cascade,
  unit_id    uuid not null references public.unit(id) on delete cascade,
  outcome    public.outcome_kind not null,
  updated_at timestamptz not null default now(),
  primary key (student_id, unit_id)
);

create table public.mirror_pattern (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.person(id) on delete cascade,
  statement  text not null,                        -- e.g. "You check your own numbers and catch errors"
  updated_at timestamptz not null default now()
);

-- updated_at triggers
create trigger t_lab_record_touch before update on public.lab_record for each row execute function public.touch_updated_at();
create trigger t_case_note_touch  before update on public.case_note  for each row execute function public.touch_updated_at();
create trigger t_build_touch      before update on public.build      for each row execute function public.touch_updated_at();
create trigger t_project_touch    before update on public.project    for each row execute function public.touch_updated_at();

-- Helpful indexes
create index on public.student (section_id);
create index on public.teacher_assignment (teacher_id);
create index on public.teacher_assignment (section_id);
create index on public.lab_record (student_id);
create index on public.case_note (student_id);
create index on public.build (student_id);
create index on public.project_member (person_id);
create index on public.unit (subject_id);
create index on public.topic (unit_id);
