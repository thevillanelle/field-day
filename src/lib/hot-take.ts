import type { Vertical } from "./types";

export interface HotTakePrompt {
  id: string;
  statement: string;
}

const SOCIAL: HotTakePrompt[] = [
  { id: "small-talk", statement: "Small talk is underrated." },
  { id: "text-first", statement: "It's fine to text first." },
  { id: "astrology", statement: "Astrology says something real about people." },
  { id: "plans", statement: "Canceling plans is a form of self-care." },
  { id: "true-crime", statement: "It's a little unhinged how much people enjoy true crime podcasts." },
];

const BIZ: HotTakePrompt[] = [
  { id: "remote-work", statement: "Remote work makes people worse coworkers." },
  { id: "meetings", statement: "Most meetings should have been a message." },
  { id: "passion", statement: "\"Follow your passion\" is bad career advice." },
  { id: "job-hop", statement: "Staying at one job for ten years is a red flag." },
  { id: "networking", statement: "Networking events are a waste of a good evening." },
];

export const hotTakePrompts = (vertical: Vertical) => (vertical === "biz" ? BIZ : SOCIAL);
