/** Stroke icons drawn on a 24px grid. Decorative by default (aria-hidden). */
export type IconName =
  | "home" | "academic" | "personal" | "chat" | "mirror" | "classes" | "requests" | "arena" | "college" | "signout" | "caret";

const PATHS: Record<IconName, React.ReactNode> = {
  home: <path d="M3.5 10.5 12 3.8l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4.2V15h-5.6v5.5H5A1.5 1.5 0 0 1 3.5 19z" />,
  // A flask: this is a pharmacy college
  academic: <><path d="M9 3.5h6M10 3.5v5.6L4.6 18.3A1.7 1.7 0 0 0 6.1 21h11.8a1.7 1.7 0 0 0 1.5-2.7L14 9.1V3.5" /><path d="M7.2 15h9.6" /></>,
  personal: <><path d="m12 3 1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="m18.5 15.5.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" /></>,
  chat: <path d="M20 14.5a2 2 0 0 1-2 2H9l-4.5 3.8V6a2 2 0 0 1 2-2H18a2 2 0 0 1 2 2z" />,
  mirror: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" fillOpacity=".3" /><path d="M8 8.5a5 5 0 0 1 2.2-1.8" /></>,
  classes: <><rect x="3.5" y="4.5" width="17" height="15" rx="2.2" /><path d="M3.5 9.5h17M9 9.5v10" /></>,
  requests: <><circle cx="12" cy="12" r="8.5" /><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.3" /><path d="M12 16.8v.1" /></>,
  arena: <><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5.2a2.8 2.8 0 0 0 2.9 3.8M16 6h2.8a2.8 2.8 0 0 1-2.9 3.8M12 13v4M8.5 20.5h7M9.8 17h4.4" /></>,
  college: <><path d="M3 9.2 12 4l9 5.2" /><path d="M5.5 10v8M10 10v8M14 10v8M18.5 10v8M3 20.5h18" /></>,
  signout: <><path d="M14.5 4H18a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3.5" /><path d="m10 16.5 4.5-4.5L10 7.5M14.5 12H3.5" /></>,
  caret: <path d="m6 9 6 6 6-6" />,
};

export default function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
