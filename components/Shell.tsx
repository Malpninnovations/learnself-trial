import type { ReactNode } from "react";
import { homeFor, type Me } from "@/lib/session";
import { NavLinks, BottomBar, ModeSwitch } from "@/components/Nav";
import Icon from "@/components/Icon";
import Mark from "@/components/Mark";
import { initials } from "@/lib/initials";

const ROLE_LABEL: Record<string, string> = { student: "student", teacher: "guide", admin: "principal", team: "LearnSelf team" };

export default function Shell({ me, college, children }: { me: Me; college: string | null; children: ReactNode }) {
  const role = ROLE_LABEL[me.role] ?? me.role;
  return (
    <>
      <a href="#content" className="skip">Skip to content</a>
      <header className="top">
        <div className="wrap">
          <a className="brand" href={homeFor(me.role)} aria-label="LearnSelf Campus home">
            <Mark id="hdr" />
            <span className="bt">
              <b>LearnSelf <span>Campus</span></b>
              {college && <small>{college}</small>}
            </span>
          </a>
          <NavLinks role={me.role} />
          <details className="me-menu">
            <summary aria-label={`${me.full_name}, ${role}. Open profile menu`}>
              <span className="avatar" aria-hidden="true">{initials(me.full_name)}</span>
              <span className="who"><b>{me.full_name}</b><small>{role}</small></span>
              <Icon name="caret" className="caret" />
            </summary>
            <div className="me-pop">
              <div className="id">
                <span className="avatar lg" aria-hidden="true">{initials(me.full_name)}</span>
                <span><b>{me.full_name}</b><small>{me.email}</small><span className="role">{role}</span></span>
              </div>
              <form action="/auth/signout" method="post"><button className="ghost" type="submit"><Icon name="signout" />Sign out</button></form>
            </div>
          </details>
        </div>
      </header>
      <main className="wrap" id="content">
        <ModeSwitch role={me.role} />
        {children}
      </main>
      <footer className="foot"><div className="wrap"><Mark className="mark" id="ftr" /><b>LearnSelf</b></div></footer>
      <BottomBar role={me.role} />
    </>
  );
}
