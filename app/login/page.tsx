import { DUMMY_DATA_ONLY } from "@/lib/config";
import { sendLink, demoSignIn } from "./actions";

export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  email: "Enter your college email address.",
  send: "Could not send the sign-in link. Try again in a minute.",
  link: "That sign-in link has expired or was already used. Request a new one.",
  demo: "Demo sign-in is not available for that account.",
};

const DEMO = [
  ["kavya.001@students.example.com", "Kavya S", "Student, Section A"],
  ["tamilselvi.031@students.example.com", "Tamilselvi", "Student, Section B"],
  ["harini.2501@students.example.com", "Harini K", "Student, Semester 3"],
  ["pradeep.2401@students.example.com", "Pradeep S", "Student, Semester 5"],
  ["meera.2301@students.example.com", "Meera J", "Student, Semester 7"],
  ["meenakshi@staff.example.com", "Dr. S. Meenakshi", "Guide, BP104T/BP109P"],
  ["senthil@staff.example.com", "Dr. N. Senthil", "Guide, Semesters 3, 5, 7"],
  ["principal@staff.example.com", "Dr. V. Ramesh", "Principal / Admin"],
];

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string; sent?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="wrap" style={{ maxWidth: 520 }}>
      <h1>Sign in</h1>
      <p className="lede">LearnSelf Campus</p>
      <div className="stack">
        <div className="panel">
          <form className="f" action={sendLink}>
            <label>College email<input name="email" type="email" required autoComplete="email" /></label>
            <button type="submit">Email me a sign-in link</button>
          </form>
          {sp.sent && <p className="okmsg">Check your email for the sign-in link.</p>}
          {sp.e && <p className="err">{ERR[sp.e] ?? "Something went wrong."}</p>}
        </div>
        {DUMMY_DATA_ONLY && (
          <div className="panel">
            <h3>Demo sign-in (dummy college only)</h3>
            <p className="note">Fictional people from Kaveri College of Pharmacy. Turned off automatically when real data is enabled.</p>
            <div className="list">
              {DEMO.map(([email, name, role]) => (
                <form key={email} action={demoSignIn}>
                  <input type="hidden" name="email" value={email} />
                  <button className="ghost" type="submit" style={{ width: "100%", textAlign: "left" }}>{name} · {role}</button>
                </form>
              ))}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
