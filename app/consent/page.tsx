import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { requireRole } from "@/lib/session";
import Mark from "@/components/Mark";

export const dynamic = "force-dynamic";

async function agree() {
  "use server";
  const supabase = await supabaseServer();
  await supabase.rpc("give_consent");
  redirect("/student");
}

export default async function Consent() {
  await requireRole("student");
  return (
    <main className="solo">
      <div className="inner">
      <div className="brand"><Mark id="cns" /><span className="bt"><b>LearnSelf <span>Campus</span></b></span></div>
      <h1>Before you start</h1>
      <div className="panel stack">
        <p>LearnSelf runs for your college. As you learn, the app keeps your lab records, case notes and builds so it can show you your own <b>mirror</b>: what you have shown, what to practise, and how you are growing.</p>
        <ul>
          <li>Your guide sees your overall results by unit, with your name, and the work you submit for marking.</li>
          <li>Your strengths and patterns are visible only to you.</li>
          <li>Your data stays with your college's LearnSelf setup and is not sold or shared for advertising.</li>
          <li>You can ask for a copy of your data, or for it to be deleted, as the law allows.</li>
        </ul>
        <p className="note">If you are under 18, a parent or guardian must also agree before you can submit work. Your college will contact them.</p>
        <form action={agree}><button type="submit">I understand and agree</button></form>
      </div>
      </div>
    </main>
  );
}
