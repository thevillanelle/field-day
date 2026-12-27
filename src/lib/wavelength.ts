import type { Vertical } from "./types";

export interface WavelengthPrompt {
  id: string;
  left: string;
  right: string;
}

const SOCIAL: WavelengthPrompt[] = [
  { id: "planned-chaotic", left: "Fully planned", right: "Fully chaotic" },
  { id: "recharge", left: "Recharges alone", right: "Recharges with people" },
  { id: "logic-feeling", left: "Leads with logic", right: "Leads with feeling" },
  { id: "night", left: "Quiet night in", right: "Loud night out" },
  { id: "time", left: "Lives in the past", right: "Lives in the future" },
];

const BIZ: WavelengthPrompt[] = [
  { id: "planned-chaotic", left: "Fully planned", right: "Fully chaotic" },
  { id: "risk", left: "Play it safe", right: "Bet the house" },
  { id: "logic-feeling", left: "Leads with logic", right: "Leads with feeling" },
  { id: "feedback", left: "Gentle feedback", right: "Brutal feedback" },
  { id: "ambition", left: "Work to live", right: "Live to work" },
];

export const wavelengthPrompts = (vertical: Vertical) => (vertical === "biz" ? BIZ : SOCIAL);
