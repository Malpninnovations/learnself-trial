import "server-only";
import { createClient } from "@supabase/supabase-js";

/** Service-role client. SERVER ONLY. Bypasses row-level security; used only for
 *  the dummy-mode demo sign-in and by background jobs. Never import in client code. */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
