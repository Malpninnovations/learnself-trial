import { createBrowserClient } from "@supabase/ssr";

/** Supabase client for the browser. Uses the public anon key; every query is
 *  limited by the row-level security rules in supabase/migrations. */
export function supabaseBrowser() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
