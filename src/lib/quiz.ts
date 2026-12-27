import type { VibeType } from "./types";

interface QuizOption {
  id: string;
  label: string;
  vibe?: Partial<Record<VibeType, number>>;
}
export interface QuizQuestion {
  id: string;
  prompt: string;
  options: QuizOption[];
}

// Everyone answers these.
export const CORE_QUESTIONS: QuizQuestion[] = [
  {
    id: "trip",
    prompt: "You're planning a weekend trip. What's your role?",
    options: [
      { id: "trip-research", label: "Research every detail before we go", vibe: { explorer: 2 } },
      { id: "trip-wing-it", label: "Wing it once we get there", vibe: { wanderer: 2 } },
      { id: "trip-plan-everything", label: "Build the itinerary down to the hour", vibe: { challenger: 2 } },
      { id: "trip-whoever-invites", label: "Whoever invites me, I show up", vibe: { creator: 1, wanderer: 1 } },
    ],
  },
  {
    id: "weekend",
    prompt: "Free Saturday, no plans. What actually happens?",
    options: [
      { id: "weekend-new-place", label: "Explore a part of the city I've never seen", vibe: { explorer: 2 } },
      { id: "weekend-competitive-game", label: "Round up people for a competitive game night", vibe: { challenger: 2 } },
      { id: "weekend-making-something", label: "Get lost making something", vibe: { creator: 2 } },
      { id: "weekend-low-key", label: "Do absolutely nothing, and love it", vibe: { wanderer: 2 } },
    ],
  },
  {
    id: "conflict",
    prompt: "Something's off with a friend. What's your move?",
    options: [
      { id: "conflict-debate-it-out", label: "Talk it out, directly, now", vibe: { challenger: 2 } },
      { id: "conflict-need-space", label: "Give it space before saying anything", vibe: { wanderer: 2 } },
      { id: "conflict-reframe-it", label: "Find a way to laugh about it first", vibe: { creator: 1, explorer: 1 } },
    ],
  },
  {
    id: "energy",
    prompt: "Your best ideas show up when...",
    options: [
      { id: "energy-plan-the-plan", label: "You've mapped out the whole plan", vibe: { challenger: 1, explorer: 1 } },
      { id: "energy-see-what-happens", label: "You stop trying to control it", vibe: { wanderer: 2 } },
      { id: "energy-make-something-of-it", label: "You're actually making something", vibe: { creator: 2 } },
    ],
  },
];

// Optional. The more of these two people have both answered, the more they
// count towards the match (see habitsFit).
export const EXTRA_QUESTIONS: QuizQuestion[] = [
  {
    id: "pace",
    prompt: "How long should a good game run?",
    options: [
      { id: "pace-quick", label: "Quick. Get in, get out" },
      { id: "pace-long", label: "Long. I like to settle in" },
    ],
  },
  {
    id: "talk",
    prompt: "What makes a first conversation good?",
    options: [
      { id: "talk-deep", label: "Skipping straight to the real stuff", vibe: { explorer: 1 } },
      { id: "talk-banter", label: "Banter, and lots of it", vibe: { creator: 1 } },
      { id: "talk-debate", label: "A friendly argument", vibe: { challenger: 1 } },
      { id: "talk-easy", label: "Comfortable silences allowed", vibe: { wanderer: 1 } },
    ],
  },
  {
    id: "clock",
    prompt: "When are you at your best?",
    options: [
      { id: "clock-morning", label: "First thing in the morning" },
      { id: "clock-day", label: "Middle of the day" },
      { id: "clock-night", label: "Late at night" },
    ],
  },
  {
    id: "plans",
    prompt: "How far ahead do you like to make plans?",
    options: [
      { id: "plans-now", label: "Text me, I'm already on my way" },
      { id: "plans-days", label: "A few days is perfect" },
      { id: "plans-weeks", label: "It's in the calendar or it isn't real" },
    ],
  },
  {
    id: "crowd",
    prompt: "Pick your ideal crowd.",
    options: [
      { id: "crowd-one", label: "One good person" },
      { id: "crowd-few", label: "A small table" },
      { id: "crowd-many", label: "The whole party" },
    ],
  },
  {
    id: "winning",
    prompt: "How much do you care about winning?",
    options: [
      { id: "winning-lots", label: "I've flipped a board before", vibe: { challenger: 1 } },
      { id: "winning-some", label: "I like it, I'll live" },
      { id: "winning-none", label: "Who's keeping score?", vibe: { wanderer: 1 } },
    ],
  },
];

export type QuizAnswers = Record<string, string>;

// Keeps only real answers to real questions.
export function cleanAnswers(raw: Record<string, unknown> | null | undefined): QuizAnswers {
  const clean: QuizAnswers = {};
  for (const q of [...CORE_QUESTIONS, ...EXTRA_QUESTIONS]) {
    const option = q.options.find((o) => o.id === raw?.[q.id]);
    if (option) clean[q.id] = option.id;
  }
  return clean;
}

export const coreDone = (answers: QuizAnswers) => CORE_QUESTIONS.every((q) => answers[q.id]);
export const extrasLeft = (answers: QuizAnswers) => EXTRA_QUESTIONS.filter((q) => !answers[q.id]);

// Each answer nudges toward one or two vibe types and the highest total wins.
// Ties fall back to "wanderer", which gets on with the widest range of people.
export function vibeFrom(answers: QuizAnswers): VibeType {
  const totals: Record<VibeType, number> = { explorer: 0, challenger: 0, creator: 0, wanderer: 0 };
  for (const q of [...CORE_QUESTIONS, ...EXTRA_QUESTIONS]) {
    const vibe = q.options.find((o) => o.id === answers[q.id])?.vibe ?? {};
    for (const [type, points] of Object.entries(vibe) as [VibeType, number][]) totals[type] += points;
  }
  return (Object.keys(totals) as VibeType[]).reduce((best, v) => (totals[v] > totals[best] ? v : best), "wanderer" as VibeType);
}

// How alike two people's optional answers are, and how much of the optional
// set they have both answered. Both run from 0 to 1.
export function habitsFit(a: QuizAnswers, b: QuizAnswers): { fit: number; known: number } {
  const both = EXTRA_QUESTIONS.filter((q) => a[q.id] && b[q.id]);
  if (both.length === 0) return { fit: 0, known: 0 };
  return { fit: both.filter((q) => a[q.id] === b[q.id]).length / both.length, known: both.length / EXTRA_QUESTIONS.length };
}
