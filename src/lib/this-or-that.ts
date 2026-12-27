import type { Vertical } from "./types";

export interface ThisOrThatPrompt {
  id: string;
  a: string;
  b: string;
}

const SOCIAL: ThisOrThatPrompt[] = [
  { id: "beach-mountains", a: "Beach", b: "Mountains" },
  { id: "texting-calling", a: "Texting", b: "Calling" },
  { id: "early-night", a: "Early bird", b: "Night owl" },
  { id: "planned-spontaneous", a: "Planned everything", b: "Fully spontaneous" },
  { id: "sweet-savory", a: "Sweet", b: "Savory" },
  { id: "book-movie", a: "The book", b: "The movie" },
  { id: "coffee-tea", a: "Coffee", b: "Tea" },
  { id: "big-party-small-group", a: "Big party", b: "Small group" },
  { id: "window-aisle", a: "Window seat", b: "Aisle seat" },
  { id: "dogs-cats", a: "Dogs", b: "Cats" },
  { id: "home-out", a: "Staying in", b: "Going out" },
  { id: "practical-sentimental", a: "Practical gift", b: "Sentimental gift" },
  { id: "silence-noise", a: "Total silence", b: "Background noise" },
  { id: "new-place-favorite", a: "Somewhere new", b: "Your favorite spot again" },
  { id: "list-vibes", a: "Make a list", b: "Go with the vibes" },
];

const BIZ: ThisOrThatPrompt[] = [
  { id: "startup-corporate", a: "Tiny startup", b: "Big company" },
  { id: "early-night", a: "Early bird", b: "Night owl" },
  { id: "generalist-specialist", a: "Generalist", b: "Specialist" },
  { id: "call-email", a: "Quick call", b: "Long email" },
  { id: "ship-polish", a: "Ship it now", b: "Polish it first" },
  { id: "office-home", a: "Office", b: "Home" },
  { id: "lead-build", a: "Lead the team", b: "Build the thing" },
  { id: "data-gut", a: "Data", b: "Gut" },
  { id: "deadline-early", a: "Done days early", b: "Done at the deadline" },
  { id: "money-meaning", a: "More money", b: "More meaning" },
  { id: "solo-pair", a: "Work alone", b: "Work in pairs" },
  { id: "plan-improvise", a: "Slide deck", b: "Talk it through" },
  { id: "coffee-lunch", a: "Coffee meeting", b: "Working lunch" },
  { id: "silence-noise", a: "Total silence", b: "Background noise" },
  { id: "list-vibes", a: "Make a list", b: "Go with the vibes" },
];

export const thisOrThatPrompts = (vertical: Vertical) => (vertical === "biz" ? BIZ : SOCIAL);
