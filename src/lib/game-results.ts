import { hotTakePrompts } from "./hot-take";
import { thisOrThatPrompts } from "./this-or-that";
import type { Vertical } from "./types";
import { wavelengthPrompts } from "./wavelength";

export type Answers = Record<string, string | number>;

export const HOT_TAKE_CLOSE = 1;
export const WAVELENGTH_CLOSE = 15;

// Checks that a submission is a complete, in-range set of answers for the
// game being played, so nothing else can be written into a match's result.
export function parseAnswers(slug: string, vertical: Vertical, raw: unknown): Answers | null {
  if (!raw || typeof raw !== "object") return null;
  const given = raw as Record<string, unknown>;

  const collect = (ids: string[], valid: (v: unknown) => boolean): Answers | null => {
    const out: Answers = {};
    for (const id of ids) {
      if (!valid(given[id])) return null;
      out[id] = given[id] as string | number;
    }
    return out;
  };
  const between = (min: number, max: number) => (v: unknown) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

  if (slug === "this-or-that") return collect(thisOrThatPrompts(vertical).map((p) => p.id), (v) => v === "a" || v === "b");
  if (slug === "hot-take") return collect(hotTakePrompts(vertical).map((p) => p.id), between(1, 10));
  if (slug === "wavelength") return collect(wavelengthPrompts(vertical).map((p) => p.id), between(0, 100));
  return null;
}

export interface ComparisonRow {
  id: string;
  prompt: string;
  mine: string;
  theirs: string;
  aligned: boolean;
}

export interface Comparison {
  headline: string;
  rows: ComparisonRow[];
}

export function compareAnswers(slug: string, vertical: Vertical, mine: Answers, theirs: Answers): Comparison | null {
  let rows: ComparisonRow[];

  if (slug === "this-or-that") {
    rows = thisOrThatPrompts(vertical).map((p) => {
      const name = (v: string | number) => (v === "a" ? p.a : p.b);
      return { id: p.id, prompt: `${p.a} or ${p.b}`, mine: name(mine[p.id]), theirs: name(theirs[p.id]), aligned: mine[p.id] === theirs[p.id] };
    });
  } else if (slug === "hot-take" || slug === "wavelength") {
    const close = slug === "hot-take" ? HOT_TAKE_CLOSE : WAVELENGTH_CLOSE;
    const prompts =
      slug === "hot-take"
        ? hotTakePrompts(vertical).map((p) => ({ id: p.id, prompt: p.statement }))
        : wavelengthPrompts(vertical).map((p) => ({ id: p.id, prompt: `${p.left} → ${p.right}` }));
    rows = prompts.map(({ id, prompt }) => ({
      id,
      prompt,
      mine: String(mine[id]),
      theirs: String(theirs[id]),
      aligned: Math.abs(Number(mine[id]) - Number(theirs[id])) <= close,
    }));
  } else {
    return null;
  }

  const n = rows.filter((r) => r.aligned).length;
  const verb = slug === "this-or-that" ? "You matched on" : slug === "hot-take" ? "You were within a point on" : "You were on the same wavelength for";
  return { headline: `${verb} ${n} of ${rows.length}`, rows };
}
