import type { DbBizProfile, DbProfile, DbUser, LiveVertical, VibeType } from "./types";

export type When = "first" | "after" | "never";

export const WHEN_OPTIONS: { id: When; label: string }[] = [
  { id: "first", label: "Right away" },
  { id: "after", label: "After the game" },
  { id: "never", label: "Never" },
];

// Everything a match could be shown, and when they see it unless you change it.
export const DETAILS = [
  { id: "photo", label: "Photo", default: "first" },
  { id: "bio", label: "Bio", default: "first" },
  { id: "interests", label: "Interests", default: "first" },
  { id: "work", label: "Headline and industry (Biz)", default: "first" },
  { id: "company", label: "Company (Biz)", default: "after" },
  { id: "vibe", label: "Vibe type", default: "after" },
  { id: "city", label: "City", default: "after" },
  { id: "age", label: "Age", default: "never" },
  { id: "gender", label: "Gender", default: "never" },
] as const satisfies readonly { id: string; label: string; default: When }[];

export type DetailId = (typeof DETAILS)[number]["id"];
export type Visibility = Record<DetailId, When>;

const isWhen = (v: unknown): v is When => WHEN_OPTIONS.some((o) => o.id === v);

export function readVisibility(saved: Record<string, unknown> | null | undefined): Visibility {
  return Object.fromEntries(DETAILS.map((d) => [d.id, isWhen(saved?.[d.id]) ? saved[d.id] : d.default])) as Visibility;
}

export const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || "Player";

// The only name other players ever see: the one they chose, or a first name.
export const playerName = (profile: Pick<DbProfile, "display_name"> | null | undefined, googleName: string | null | undefined) =>
  profile?.display_name || firstName(googleName);

export const VIBE_LABELS: Record<VibeType, string> = {
  explorer: "The Explorer",
  challenger: "The Challenger",
  creator: "The Creator",
  wanderer: "The Wanderer",
};

export interface PlayerCard {
  name: string;
  photo: string | null;
  bio: string | null;
  interests: string[];
  work: string | null;
  company: string | null;
  vibe: string | null;
  city: string | null;
  age: number | null;
  gender: string | null;
}

// The one place that decides what another player sees. Work details are only
// ever shown in Biz, so being matched in one field reveals nothing of another.
export function playerCard(
  user: Pick<DbUser, "name" | "avatar_url">,
  profile: DbProfile | null,
  biz: Pick<DbBizProfile, "headline" | "industry" | "company"> | null,
  opts: { played: boolean; vertical: LiveVertical }
): PlayerCard {
  const visibility = readVisibility(profile?.visibility);
  const shows = (id: DetailId) => visibility[id] === "first" || (visibility[id] === "after" && opts.played);
  const inBiz = opts.vertical === "biz";
  return {
    name: playerName(profile, user.name),
    photo: shows("photo") ? user.avatar_url : null,
    bio: shows("bio") ? (profile?.bio ?? null) : null,
    interests: shows("interests") ? (profile?.interests ?? []) : [],
    work: inBiz && biz && shows("work") ? `${biz.headline} · ${biz.industry}` : null,
    company: inBiz && shows("company") ? (biz?.company ?? null) : null,
    vibe: profile?.vibe_type && shows("vibe") ? VIBE_LABELS[profile.vibe_type] : null,
    city: shows("city") ? (profile?.location ?? null) : null,
    age: shows("age") ? (profile?.age ?? null) : null,
    gender: shows("gender") ? (profile?.gender ?? null) : null,
  };
}
