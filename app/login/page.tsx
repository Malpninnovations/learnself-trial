import { DUMMY_DATA_ONLY } from "@/lib/config";
import { sendLink, demoSignIn } from "./actions";
import CampusScene from "@/components/CampusScene";
import Mark from "@/components/Mark";
import Icon from "@/components/Icon";
import { initials } from "@/lib/initials";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in" };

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

const GROUPS: { key: string; label: string; test: (role: string) => boolean }[] = [
  { key: "student", label: "Students", test: (r) => r.startsWith("Student") },
  { key: "guide", label: "Guides", test: (r) => r.startsWith("Guide") },
  { key: "admin", label: "College", test: (r) => !r.startsWith("Student") && !r.startsWith("Guide") },
];

export default async function Login({ searchParams }: { searchParams: Promise<{ e?: string; sent?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="login">
      <section className="login-stage">
        <CampusScene />
        <div className="login-word">
          <div className="brand" style={{ marginBottom: 28 }}>
            <Mark id="lgn" />
            <span className="bt"><b>LearnSelf <span>Campus</span></b></span>
          </div>
          <h1>LearnSelf<span>Campus</span></h1>
          <p>Learn your subjects, build real things and see what your own work shows, all in one place for your college.</p>
        </div>
        <div className="login-foot">
          <span className="inline"><Icon name="academic" />Academic mode</span>
          <span className="inline"><Icon name="personal" />Personal mode</span>
          <span className="inline"><Icon name="mirror" />Your mirror</span>
        </div>
      </section>

      <section className="login-side" aria-label="Sign in">
        <div className="glass-xl">
          <h2>Sign in</h2>
          <p className="sub">Use your college email. We will send you a one-time sign-in link.</p>
          <form className="f" action={sendLink}>
            <label>College email<input name="email" type="email" required autoComplete="email" inputMode="email" placeholder="you@college.edu" /></label>
            <button type="submit">Email me a sign-in link</button>
          </form>
          {sp.sent && <p className="okmsg" role="status">Check your email for the sign-in link.</p>}
          {sp.e && <p className="err" role="alert">{ERR[sp.e] ?? "Something went wrong."}</p>}
        </div>

        {DUMMY_DATA_ONLY && (
          <div className="glass-xl demo">
            <h2>Demo sign-in</h2>
            <p className="note">Dummy college only. Fictional people from Kaveri College of Pharmacy. Turned off automatically when real data is enabled.</p>
            {GROUPS.map((g) => {
              const people = DEMO.filter(([, , role]) => g.test(role));
              return (
                <div key={g.key} className={`demo-group g-${g.key}`} role="group" aria-label={g.label}>
                  <span>{g.label}</span>
                  <div className="demo-grid">
                    {people.map(([email, name, role]) => (
                      <form key={email} action={demoSignIn}>
                        <input type="hidden" name="email" value={email} />
                        <button className="person" type="submit" aria-label={`Sign in as ${name}, ${role}`}>
                          <span className="avatar" aria-hidden="true">{initials(name)}</span>
                          <span className="pn"><b>{name}</b><small>{role}</small></span>
                        </button>
                      </form>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
