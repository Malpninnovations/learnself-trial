# Deploy the app (Vercel) and switch on the engine (GitHub)

Secret keys are pasted by you, never by an assistant. Copy them from Supabase:
**Project Settings → API Keys** (Project URL, anon/publishable key, service_role/secret key).

## 1. Vercel (the app)
1. vercel.com → **Add New → Project** → import `Malpninnovations/learnself-campus`.
2. Framework: Next.js (detected). Root directory: the repo root.
3. **Environment Variables** (Production and Preview):
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon / publishable key
   - `SUPABASE_SERVICE_ROLE_KEY` = service_role / secret key (mark as Sensitive)
   - `LEARNSELF_DUMMY_DATA_ONLY` = `true`
   - `GITHUB_ENGINE_TOKEN` (optional, Sensitive) = a GitHub fine-grained token for this repo only, with **Actions: Read and write** and nothing else. It switches on the **Refresh mirrors now** button for teachers and admins. Without it the button says it is not switched on, and mirrors still update every 30 minutes.
4. Deploy. Note: on the Hobby plan, commits must be authored by a GitHub user with access to the repo.

## 2. Supabase sign-in redirect
Supabase → **Authentication → URL Configuration**:
- Site URL: your Vercel URL (for example `https://learnself-campus.vercel.app`)
- Redirect URLs: add `https://YOUR-URL/auth/callback`

## 3. GitHub (the engine, every 30 minutes)
GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
- `SUPABASE_URL` = Project URL
- `SUPABASE_SERVICE_ROLE_KEY` = service_role / secret key

Then **Actions → Evidence engine → Run workflow** once to test. It runs every 30 minutes after that (GitHub may delay or skip timed runs when busy; teachers can use **Refresh mirrors now**).

## 4. Try it
Open the Vercel URL → Sign in → use a **Demo sign-in** (dummy college only):
Kavya (student) → open a BP104T topic → Learn, then Lab (submit Exp 9), then sign in as Dr. Meenakshi (teacher) →
Marking → give a mark. Run the engine (step 3). Back as Kavya → My mirror shows the result.

## Free (Hobby) plan: who commits

Vercel's free plan only deploys commits made by the GitHub login linked to the Vercel account (Malpninnovations).
This repository is set to commit as Malpninnovations, so pushes from GitHub Desktop deploy automatically.
If a deployment shows "Blocked" in Vercel, check the commit author first.

## Refresh button token

`GITHUB_ENGINE_TOKEN` was added in Vercel on 31 Oct 2026 (fine-grained token from Malpninnovations, Actions read and write, learnself-campus only).
It expires on 29 Jan 2027. Before then, make a new token the same way and replace the value in Vercel; the 30-minute engine runs keep working either way.
