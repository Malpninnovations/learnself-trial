# Set up Supabase for a college (dummy college first)

No terminal needed. You only use the Supabase website.

## 1. Create the project
1. Go to supabase.com and sign in.
2. Click **New project**.
   - Name: `learnself-kcp-dummy` (one project per college)
   - Region: **South Asia (Mumbai)**
   - Set a strong database password and keep it safe
3. Wait until the project is ready.

## 2. Auth settings
1. Go to **Authentication → Sign In / Providers → Email**.
2. Keep **Confirm email** ON.
3. In **Authentication → Sign In / Providers**, turn **Allow new users to sign up** ON for now. Only people pre-loaded by the setup file get any access; anyone else sees nothing.

## 3. Paste the database files, in this order
Open **SQL Editor → New query**. For each file: open it from this project folder in Notepad, copy everything, paste it, click **Run**, and wait for "Success".

1. `supabase/migrations/20261030000100_core_tables.sql`
2. `supabase/migrations/20261030000200_internal_methodology.sql`
3. `supabase/migrations/20261030000300_access_rules.sql`
4. `supabase/migrations/20261030000400_setup_loader.sql`
5. `supabase/migrations/20261030000500_learn_content.sql`
6. `supabase/migrations/20261030000600_app_functions.sql`
7. `supabase/migrations/20261030000700_engine_io.sql`
8. `setup/dummy/setup_kcp_dummy.sql` (the dummy college: curriculum, methods, 60 students, 6 teachers, admin)
9. `setup/content/load_content.sql` (Learn content for every subject written so far)

### Adding a new semester's content later
1. `setup/curriculum/update_curriculum.sql` (new units, topics and practicals; safe to run again)
2. The semester's content files, for example `setup/content/load_content_sem2a.sql` then `load_content_sem2b.sql`

If Supabase asks "Potential issue detected… without Row Level Security", choose **Run and enable RLS**.

Do **not** paste anything from `supabase/tests/`. Those files are for local testing only.

## 4. Hide the internal area from the API (check once)
Go to **Project Settings → Data API → Exposed schemas**. Only `public` (and `graphql_public`) should be listed. **Never add `internal` or `app`.**

## 5. Connect the app
Go to **Project Settings → API** and copy:
- Project URL → `NEXT_PUBLIC_SUPABASE_URL`
- anon public key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- service_role key → `SUPABASE_SERVICE_ROLE_KEY` (secret: only on the server, never in the browser)

Put these in Vercel (Project → Settings → Environment Variables) when the app is deployed, plus `LEARNSELF_DUMMY_DATA_ONLY=true`.

## A new college later
1. Fill in a college file, a students CSV and a staff CSV like the ones in `setup/dummy/`.
2. A developer runs `setup/build_setup_sql.py` to produce that college's setup SQL.
3. Create a new Supabase project for that college and repeat steps 1–5.

Real college data needs `--real-data` and `LEARNSELF_DUMMY_DATA_ONLY=false`. Do this only after the DPDP review and the signed college agreement.

## Update 31 Oct 2026: teachers across batches and more demo batches
1. Run `supabase/migrations/20261031000100_teacher_multi_batch.sql` once in the SQL editor.
2. Run `setup/dummy/setup_kcp_dummy.sql` again (safe to repeat). It adds dummy batches in Semesters 3, 5 and 7 with 5 students each, and Dr. N. Senthil teaching one theory + practical pair in each.

In the staff file, a section can now be written `A` (the first batch) or `2025:A` (the batch admitted in 2025). A teacher is only linked to subjects that the batch is studying in its current semester.

## Update 31 Oct 2026 (b): guides and principal

Run `supabase/migrations/20261031000200_principal_no_results.sql` once in the SQL editor.
It stops the principal from seeing outcome counts (results stay with students and their guides) and changes "teacher marking" to "guide marking" in existing mirrors.

## Update 31 Oct 2026 (c): personal mode, Arena and Ask a guide

1. Run `supabase/migrations/20261031000300_personal_arena.sql` once in the SQL editor (safe to run again).
2. For the demo college only: run `setup/dummy/personal_dummy.sql`. It adds five sample Arena items and three sample pharmacy updates, all marked `[Sample]`.

What it adds: Arena items posted by guides, the principal or the LearnSelf team; one team entry per project per item; student requests to guides; personal builds that name a topic now feed the mirror. It also fixes students not being able to create a project from the app.
New pharmacy updates and Arena items for a real college are added the same way as the samples (SQL editor), or posted from the Arena page by a LearnSelf team login.

## Update 31 Oct 2026 (d): Home feed, modes and chat

Run `supabase/migrations/20261031000400_chat.sql` once in the SQL editor (safe to run again).
It adds invite-only chat inside the college: direct chats between students and guides open only after the invite is accepted, every project team gets a group chat, and "Report" sends the last 50 messages to the LearnSelf team only. Guides and the principal cannot read student chats.
