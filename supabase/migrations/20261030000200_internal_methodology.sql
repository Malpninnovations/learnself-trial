-- LearnSelf Campus · Migration 2 · Hidden methodology layer
-- Everything here is internal to the LearnSelf team. The "internal" schema is
-- NOT exposed by the Supabase API, and students, teachers and admins (the
-- "anon" and "authenticated" database roles) have no access to it at all.
-- Only the engine (service role) and the LearnSelf team (direct DB access) use it.

create schema if not exists internal;
revoke all on schema internal from public;

create table internal.topic_type (
  code text primary key check (code ~ '^T[0-9]{1,2}$'),   -- T1..T11
  name text not null
);

-- Default tag per subject; a topic can override with its own tag.
create table internal.subject_tag (
  subject_id     uuid primary key references public.subject(id) on delete cascade,
  primary_type   text not null references internal.topic_type(code),
  secondary_type text references internal.topic_type(code),
  check (secondary_type is null or secondary_type <> primary_type)
);

create table internal.topic_tag (
  topic_id       uuid primary key references public.topic(id) on delete cascade,
  primary_type   text not null references internal.topic_type(code),
  secondary_type text references internal.topic_type(code),
  check (secondary_type is null or secondary_type <> primary_type)
);

-- Method library: 2-4 variants per topic type, each versioned.
create table internal.method (
  id          uuid primary key default gen_random_uuid(),
  topic_type  text not null references internal.topic_type(code),
  slug        text not null check (slug ~ '^[a-z0-9-]+$'),   -- e.g. case-first
  description text not null,
  is_default  boolean not null default false,
  unique (topic_type, slug)
);
-- Only one default method per topic type
create unique index method_one_default on internal.method (topic_type) where is_default;

create table internal.method_version (
  id          uuid primary key default gen_random_uuid(),
  method_id   uuid not null references internal.method(id) on delete cascade,
  version     text not null check (version ~ '^[0-9]+\.[0-9]+$'),  -- e.g. 1.0
  steps       jsonb not null,                -- ordered Learn steps, lab record fields, build suggestion
  status      text not null default 'draft' check (status in ('draft', 'approved', 'retired')),
  approved_by text,                           -- LearnSelf team member; required when approved
  approved_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (method_id, version),
  check (status <> 'approved' or (approved_by is not null and approved_at is not null))
);

-- Which method version each student got for each topic (and why).
create table internal.method_assignment (
  student_id        uuid not null references public.person(id) on delete cascade,
  topic_id          uuid not null references public.topic(id) on delete cascade,
  method_version_id uuid not null references internal.method_version(id),
  reason            text not null check (reason in ('default', 'explore', 'personalised')),
  assigned_at       timestamptz not null default now(),
  primary key (student_id, topic_id)
);

-- Evidence collected passively from normal learning work.
-- value NULL means "unknown" (no evidence), never zero.
create table internal.evidence_item (
  id                uuid primary key default gen_random_uuid(),
  student_id        uuid not null references public.person(id) on delete cascade,
  topic_id          uuid not null references public.topic(id) on delete cascade,
  kind              text not null check (kind in ('correctness', 'explanation', 'misconception', 'transfer', 'delayed_recall', 'build')),
  value             numeric(4,3) check (value is null or value between 0 and 1),
  confidence        numeric(4,3) not null default 0.5 check (confidence between 0 and 1),
  source            text not null check (source in ('lab_record', 'case_note', 'build', 'learn', 'roleplay', 'notebook', 'teacher_mark')),
  source_id         uuid,
  method_version_id uuid references internal.method_version(id),  -- logged on every item from Phase 1
  observed_at       timestamptz not null default now()
);
create index on internal.evidence_item (student_id, topic_id);
create index on internal.evidence_item (method_version_id);

-- Lock the schema down. Supabase roles: anon (not signed in),
-- authenticated (any signed-in user), service_role (the engine).
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema internal from anon';
    execute 'revoke all on schema internal from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on all tables in schema internal from authenticated';
    execute 'revoke all on schema internal from authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant usage on schema internal to service_role';
    execute 'grant all on all tables in schema internal to service_role';
  end if;
end $$;

-- ───────── Topic types (names match the Pharmacy Learning Methodology Model) ─────────
insert into internal.topic_type (code, name) values
  ('T1',  'Molecule & Mechanism'),
  ('T2',  'Body Systems & Disease'),
  ('T3',  'Drug Action'),
  ('T4',  'Formulation & Process'),
  ('T5',  'Calculation & Kinetics'),
  ('T6',  'Identify & Observe'),
  ('T7',  'Analysis & Quality'),
  ('T8',  'Patient, Public Health & Safety'),
  ('T9',  'Rules, Ethics & IP'),
  ('T10', 'Code, Data & AI'),
  ('T11', 'Innovation & Enterprise');
