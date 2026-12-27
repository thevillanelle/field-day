import type { LiveVertical } from "./types";

export interface VerticalMeta {
  id: LiveVertical;
  emoji: string;
  label: string;
  tagline: string;
  description: string;
  color: string;
  bg: string;
  cta: string;
  partnerNoun: string;
  intents: { id: string; label: string }[];
}

// The single source of truth for what Field Day offers. Order is display order.
export const VERTICALS: VerticalMeta[] = [
  {
    id: "friends",
    emoji: "🌻",
    label: "Friends",
    tagline: "Hang with your people.",
    description: "Find your kind of person through the games you love.",
    color: "#8a6500",
    bg: "#fdf9e8",
    cta: "Find a friend",
    partnerNoun: "friend",
    intents: [
      { id: "new-in-town", label: "New in town" },
      { id: "expand-circle", label: "Expanding my circle" },
      { id: "activity-partners", label: "Activity partners" },
    ],
  },
  {
    id: "biz",
    emoji: "⚡",
    label: "Biz",
    tagline: "Skip the small talk.",
    description: "Meet collaborators, mentors and your next great contact over a game.",
    color: "#2d6a4f",
    bg: "#eef6f2",
    cta: "Find a contact",
    partnerNoun: "contact",
    intents: [
      { id: "collaborate", label: "Find a collaborator" },
      { id: "network", label: "Grow my network" },
      { id: "find-mentor", label: "Find a mentor" },
      { id: "be-mentor", label: "Mentor someone" },
      { id: "hiring", label: "Hire someone" },
      { id: "job-hunting", label: "Find my next role" },
    ],
  },
  {
    id: "dating",
    emoji: "💘",
    label: "Dating",
    tagline: "Play before you fall.",
    description: "Meet someone through a game before you ever meet IRL.",
    color: "#c23a69",
    bg: "#fdf0f5",
    cta: "Find a match",
    partnerNoun: "match",
    intents: [
      { id: "casual", label: "Something casual" },
      { id: "serious", label: "Something serious" },
      { id: "open", label: "Not sure yet, let's just play" },
    ],
  },
];

export const LIVE_VERTICAL_IDS = VERTICALS.map((v) => v.id);

const BY_ID = new Map(VERTICALS.map((v) => [v.id as string, v]));

export function isLiveVertical(value: unknown): value is LiveVertical {
  return typeof value === "string" && BY_ID.has(value);
}

export function verticalMeta(id: LiveVertical): VerticalMeta {
  return BY_ID.get(id)!;
}

export function intentLabel(vertical: LiveVertical, intent: string | null): string | null {
  return verticalMeta(vertical).intents.find((i) => i.id === intent)?.label ?? null;
}

// How well two reasons for being here fit together, from 0 to 1. In Biz the
// best pairs are complements (mentor and mentee), not twins.
const BIZ_COMPLEMENT: Record<string, string> = {
  "find-mentor": "be-mentor",
  "be-mentor": "find-mentor",
  hiring: "job-hunting",
  "job-hunting": "hiring",
};

export function intentFit(vertical: LiveVertical, a?: string | null, b?: string | null): number {
  if (!a || !b) return 0.5;
  if (vertical === "biz") {
    if (BIZ_COMPLEMENT[a]) {
      if (BIZ_COMPLEMENT[a] === b) return 1;
      return a === b ? 0.1 : 0.4;
    }
    if (BIZ_COMPLEMENT[b]) return 0.4;
    return a === b ? 1 : 0.7;
  }
  if (a === b) return 1;
  if (vertical === "dating") return a === "open" || b === "open" ? 0.6 : 0;
  return 0.5;
}
