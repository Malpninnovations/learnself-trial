"use client";
import { usePathname } from "next/navigation";

type Link = { href: string; label: string; icon: string; match: string[] };

const ACADEMIC = ["/student/academic", "/student/subject", "/student/topic"];
const PERSONAL = ["/student/personal", "/student/projects", "/student/arena", "/student/portfolio", "/student/ask"];

const LINKS: Record<string, Link[]> = {
  student: [
    { href: "/student", label: "Home", icon: "⌂", match: ["/student$"] },
    { href: "/student/academic", label: "Academic", icon: "▤", match: ACADEMIC },
    { href: "/student/personal", label: "Personal", icon: "✦", match: PERSONAL },
    { href: "/chat", label: "Chat", icon: "✉", match: ["/chat"] },
    { href: "/student/mirror", label: "Mirror", icon: "◐", match: ["/student/mirror"] },
  ],
  teacher: [
    { href: "/guide", label: "Classes", icon: "▤", match: ["/guide$", "/guide/class"] },
    { href: "/guide/requests", label: "Requests", icon: "?", match: ["/guide/requests"] },
    { href: "/arena", label: "Arena", icon: "✦", match: ["/arena"] },
    { href: "/chat", label: "Chat", icon: "✉", match: ["/chat"] },
  ],
  admin: [
    { href: "/admin", label: "College", icon: "⌂", match: ["/admin"] },
    { href: "/arena", label: "Arena", icon: "✦", match: ["/arena"] },
  ],
  team: [
    { href: "/admin", label: "College", icon: "⌂", match: ["/admin"] },
    { href: "/arena", label: "Arena", icon: "✦", match: ["/arena"] },
  ],
};

const isOn = (path: string, l: Link) =>
  l.match.some((m) => (m.endsWith("$") ? path === m.slice(0, -1) : path === m || path.startsWith(m + "/") || path.startsWith(m + "?")));

/** Top links on wide screens, a fixed bottom bar on phones. */
export function NavLinks({ role }: { role: string }) {
  const path = usePathname() ?? "";
  const links = LINKS[role] ?? [];
  return (
    <>
      <nav className="links">
        {links.map((l) => <a key={l.href} href={l.href} className={isOn(path, l) ? "on" : ""}>{l.label}</a>)}
        <form action="/auth/signout" method="post"><button className="ghost" type="submit">Sign out</button></form>
      </nav>
      {links.length > 1 && (
        <nav className="bottombar" aria-label="Main">
          {links.map((l) => (
            <a key={l.href} href={l.href} className={isOn(path, l) ? "on" : ""}><span aria-hidden="true">{l.icon}</span>{l.label}</a>
          ))}
        </nav>
      )}
    </>
  );
}

/** Academic | Personal switch, shown inside either mode. */
export function ModeSwitch({ role }: { role: string }) {
  const path = usePathname() ?? "";
  if (role !== "student") return null;
  const inAcademic = ACADEMIC.some((m) => path.startsWith(m));
  const inPersonal = PERSONAL.some((m) => path.startsWith(m));
  if (!inAcademic && !inPersonal) return null;
  return (
    <nav className="tabs mode" aria-label="Mode">
      <a href="/student/academic" className={inAcademic ? "on" : ""}>Academic mode</a>
      <a href="/student/personal" className={inPersonal ? "on" : ""}>Personal mode</a>
    </nav>
  );
}
