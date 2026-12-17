/** Shared by the Mirror and the student Home: turning a mirror card's next step into a link. */
export type MirrorCard = {
  seen?: { label: string; date: string; kinds: string[] }[];
  why?: string;
  next?: { action: string; text: string; exp?: number };
  latest?: { label: string; date: string } | null;
};

export const NEXT_BUTTON: Record<string, string> = {
  learn: "Open lesson", lab: "Open practical", build: "Start build", revise_build: "Revise build",
  ask_guide: "Ask a guide", project: "My projects",
};

/** "wait" means nothing for the student to do yet (e.g. practicals waiting for marking): no button. */
export function hasButton(action: string) {
  return action !== "wait";
}

export function nextHref(action: string, topicId: string, title: string, exp?: number) {
  switch (action) {
    case "learn": return `/student/topic/${topicId}?tab=learn`;
    case "lab": return `/student/topic/${topicId}?tab=lab${exp ? `#exp-${exp}` : ""}`;
    case "build": case "revise_build": return `/student/topic/${topicId}?tab=build`;
    case "ask_guide": return `/student/ask?topic=${encodeURIComponent(title)}`;
    case "project": return "/student/projects";
    default: return `/student/topic/${topicId}`;
  }
}

export const VERDICT: Record<string, string> = { shown: "Shown", partly: "Partly", not_yet: "Not yet" };
