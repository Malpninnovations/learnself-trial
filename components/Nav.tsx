"use client";
import { usePathname } from "next/navigation";
import Icon, { type IconName } from "@/components/Icon";

type Link = { href: string; label: string; icon: IconName; match: string[] };

const ACADEMIC = ["/student/academic", "/student/subject", "/student/topic"];
const PERSONAL = ["/student/personal", "/student/projects", "/student/arena", "/student/portfolio", "/student/ask"];

const LINKS: Record<string, Link[]> = {
  student: [
    { href: "/student", label: "Home", icon: "home", match: ["/student$"] },
    { href: "/student/academic", label: "Academic", icon: "academic", match: ACADEMIC },
    { href: "/student/personal", label: "Personal", icon: "personal", match: PERSONAL },
    { href: "/chat", label: "Chat", icon: "chat", match: ["/chat"] },
    { href: "/student/mirror", label: "Mirror", icon: "mirror", match: ["/student/mirror"] },
  ],
  teacher: [
    { href: "/guide", label: "Classes", icon: "classes", match: ["/guide$", "/guide/class"] },
    { href: "/guide/requests", label: "Requests", icon: "requests", match: ["/guide/requests"] },
    { href: "/arena", label: "Arena", icon: "arena", match: ["/arena"] },
    { href: "/chat", label: "Chat", icon: "chat", match: ["/chat"] },
  ],
  admin: [
    { href: "/admin", label: "College", icon: "college", match: ["/admin"] },
    { href: "/arena", label: "Arena", icon: "arena", match: ["/arena"] },
  ],
  team: [
    { href: "/admin", label: "College", icon: "college", match: ["/admin"] },
    { href: "/arena", label: "Arena", icon: "arena", match: ["/arena"] },
  ],
};

const isOn = (path: string, l: Link) =>
  l.match.some((m) => (m.endsWith("$") ? path === m.slice(0, -1) : path === m || path.startsWith(m + "/") || path.startsWith(m + "?")));

/** Top links on wide screens. Sign out lives in the profile menu (Shell). */
export function NavLinks({ role }: { role: string }) {
  const path = usePathname() ?? "";
  const links = LINKS[role] ?? [];
  return (
    <nav className="links" aria-label="Main">
      {links.map((l) => {
        const on = isOn(path, l);
        return <a key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}><Icon name={l.icon} />{l.label}</a>;
      })}
    </nav>
  );
}

/** Floating bar on phones. Rendered outside the header: the header's blur would otherwise pin it to the header. */
export function BottomBar({ role }: { role: string }) {
  const path = usePathname() ?? "";
  const links = LINKS[role] ?? [];
  if (links.length < 2) return null;
  return (
    <nav className="bottombar" aria-label="Main (mobile)">
      {links.map((l) => {
        const on = isOn(path, l);
        return <a key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}><Icon name={l.icon} />{l.label}</a>;
      })}
    </nav>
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
      <a href="/student/academic" className={inAcademic ? "on" : ""} aria-current={inAcademic ? "true" : undefined}>Academic mode</a>
      <a href="/student/personal" className={inPersonal ? "on" : ""} aria-current={inPersonal ? "true" : undefined}>Personal mode</a>
    </nav>
  );
}
