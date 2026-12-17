import type { ReactNode } from "react";
import type { Me } from "@/lib/session";
import { NavLinks, ModeSwitch } from "@/components/Nav";

const ROLE_LABEL: Record<string, string> = { student: "student", teacher: "guide", admin: "principal", team: "LearnSelf team" };

export default function Shell({ me, college, children }: { me: Me; college: string | null; children: ReactNode }) {
  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="brand"><b>{college ?? "LearnSelf Campus"}</b><small>{me.full_name} · {ROLE_LABEL[me.role] ?? me.role}</small></div>
          <NavLinks role={me.role} />
        </div>
      </header>
      <main className="wrap">
        <ModeSwitch role={me.role} />
        {children}
      </main>
      <footer className="foot"><div className="wrap">LearnSelf</div></footer>
    </>
  );
}
