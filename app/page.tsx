import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/session";
import { isConfigured } from "@/lib/config";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!isConfigured) {
    return <main className="solo"><div className="inner"><h1>LearnSelf Campus</h1><div className="panel"><p>Not configured: add the Supabase keys (see docs/SETUP_SUPABASE.md).</p></div></div></main>;
  }
  const me = await getMe();
  if (!me) redirect("/login");
  redirect(homeFor(me.role));
}
