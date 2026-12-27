"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { compareAnswers, type Answers } from "@/lib/game-results";
import { hotTakePrompts } from "@/lib/hot-take";
import { thisOrThatPrompts } from "@/lib/this-or-that";
import type { Vertical } from "@/lib/types";
import { wavelengthPrompts } from "@/lib/wavelength";
import { useLiveRound } from "./use-live-round";

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const NAMES = { "this-or-that": "This or That", "hot-take": "Hot Take", wavelength: "Wavelength" };
export type LiveSlug = keyof typeof NAMES;

const promptsFor = (slug: LiveSlug, vertical: Vertical): { id: string }[] =>
  slug === "hot-take" ? hotTakePrompts(vertical) : slug === "wavelength" ? wavelengthPrompts(vertical) : thisOrThatPrompts(vertical);

interface Props {
  matchId: string;
  realtimeToken: string;
  userId: string;
  partnerFirstName: string;
  vertical: Vertical;
  slug: LiveSlug;
}

export function LiveGame(props: Props) {
  // A new key starts a clean round on a fresh hook.
  const [slug, setSlug] = useState(props.slug);
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Choose a live game">
        {(Object.keys(NAMES) as LiveSlug[]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={s === slug}
            onClick={() => setSlug(s)}
            className={`rounded-full border px-4 py-2 text-sm font-medium ${s === slug ? "border-[#3a7d44] bg-[#eef6f0] text-[#2d1a0e]" : "border-[#e0d8ce] bg-white text-[#6b6057]"}`}
          >
            {NAMES[s]}
          </button>
        ))}
      </div>
      <Round key={slug} {...props} slug={slug} />
    </div>
  );
}

function Round({ matchId, realtimeToken, userId, partnerFirstName, vertical, slug }: Props) {
  const prompts = promptsFor(slug, vertical);
  const round = useLiveRound<string | number>(realtimeToken, slug, userId, prompts.map((p) => p.id));
  const { step, myPick, theirPick, revealed, pick } = round;
  const picked = myPick !== undefined;

  if (round.finished) {
    const comparison = compareAnswers(slug, vertical, round.mine as Answers, round.theirs as Answers);
    return (
      <Card className="rounded-2xl border border-[#e0d8ce] p-10 flex flex-col items-center gap-3 text-center">
        <div className="text-3xl" aria-hidden>🏁</div>
        <p className="font-bold text-[#2d1a0e]">{comparison?.headline}</p>
        <Link href={`/field-notes/${matchId}`}>
          <Button className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white mt-2 h-10 px-6">Leave {partnerFirstName} a note</Button>
        </Link>
      </Card>
    );
  }

  if (!round.partnerPresent) {
    return (
      <Card className="rounded-2xl border border-[#e0d8ce] p-10 flex flex-col items-center gap-3 text-center">
        <div className="text-3xl animate-pulse" aria-hidden>📡</div>
        <p className="font-bold text-[#2d1a0e]">
          {round.connected ? `Waiting for ${partnerFirstName} to join` : "Connecting…"}
        </p>
        <p className="text-sm text-[#6b6057]">Keep this open. It starts when you&apos;re both on {NAMES[slug]}.</p>
        <Link href={`/field-notes/${matchId}`} className="text-sm text-[#3a7d44] underline underline-offset-2">
          Leave a note to set a time
        </Link>
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 gap-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44]">Live · {step + 1} of {prompts.length}</p>
      {slug === "this-or-that" && <Choice prompt={thisOrThatPrompts(vertical)[step]} {...{ picked, myPick, theirPick, pick, partnerFirstName }} />}
      {slug === "hot-take" && <Rating statement={hotTakePrompts(vertical)[step].statement} {...{ picked, myPick, theirPick, pick }} />}
      {slug === "wavelength" && <Spectrum key={step} prompt={wavelengthPrompts(vertical)[step]} {...{ picked, myPick, theirPick, pick, partnerFirstName }} />}
      <p aria-live="polite" className="text-sm text-[#6b6057] text-center min-h-5">
        {revealed && slug === "hot-take"
          ? `You said ${myPick}, ${partnerFirstName} said ${theirPick}`
          : picked && !revealed
            ? `Waiting for ${partnerFirstName}…`
            : ""}
      </p>
    </Card>
  );
}

interface PickProps {
  picked: boolean;
  myPick?: string | number;
  theirPick?: string | number;
  pick: (value: string | number) => void;
}

const tile = (on: boolean) =>
  `border font-bold text-center text-[#2d1a0e] transition-colors disabled:opacity-100 ${on ? "border-[#3a7d44] bg-[#eef6f0]" : "border-[#e0d8ce] hover:border-[#3a7d44]"}`;

function Choice({ prompt, picked, myPick, theirPick, pick, partnerFirstName }: PickProps & { prompt: { a: string; b: string }; partnerFirstName: string }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {(["a", "b"] as const).map((c) => {
        const who = [myPick === c && "You", theirPick === c && partnerFirstName].filter(Boolean).join(" and ");
        return (
          <button key={c} type="button" disabled={picked} onClick={() => pick(c)} className={`rounded-xl py-8 px-3 ${tile(Boolean(who))}`}>
            {prompt[c]}
            <span className="block text-xs font-normal text-[#6b6057] mt-1 min-h-4">{who}</span>
          </button>
        );
      })}
    </div>
  );
}

function Rating({ statement, picked, myPick, theirPick, pick }: PickProps & { statement: string }) {
  return (
    <>
      <p className="text-lg font-bold text-[#2d1a0e] text-center">{statement}</p>
      <div>
        <div className="flex justify-between text-xs text-[#6b6057] px-1 mb-2">
          <span>Hard disagree</span>
          <span>Hard agree</span>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {SCALE.map((n) => (
            <button key={n} type="button" disabled={picked} onClick={() => pick(n)} className={`rounded-lg py-3 ${tile(myPick === n || theirPick === n)}`}>
              {n}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

function Spectrum({ prompt, picked, myPick, theirPick, pick, partnerFirstName }: PickProps & { prompt: { left: string; right: string }; partnerFirstName: string }) {
  const [value, setValue] = useState(50);
  return (
    <>
      <div className="flex justify-between gap-4 text-sm font-bold text-[#2d1a0e]">
        <span>{prompt.left}</span>
        <span className="text-right">{prompt.right}</span>
      </div>
      {picked ? (
        <div className="relative h-14 mx-2">
          <div className="absolute top-4 w-full h-1.5 rounded-full bg-[#e0d8ce]" />
          {[{ at: myPick, who: "You", color: "#3a7d44", y: "top-7" }, { at: theirPick, who: partnerFirstName, color: "#c1440e", y: "-top-2" }]
            .filter((m) => m.at !== undefined)
            .map((m) => (
              <div key={m.who} className="absolute top-0 h-full -translate-x-1/2" style={{ left: `${m.at}%` }}>
                <div className="absolute top-2.5 left-1/2 -translate-x-1/2 size-4 rounded-full border-2 border-white shadow" style={{ background: m.color }} />
                <span className={`absolute ${m.y} left-1/2 -translate-x-1/2 text-xs font-medium text-[#2d1a0e] whitespace-nowrap`}>{m.who}</span>
              </div>
            ))}
        </div>
      ) : (
        <>
          <input type="range" min={0} max={100} value={value} aria-label={`${prompt.left} to ${prompt.right}`} onChange={(e) => setValue(Number(e.target.value))} className="w-full accent-[#3a7d44]" />
          <Button onClick={() => pick(value)} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white self-center px-8 h-10">Lock it in</Button>
        </>
      )}
    </>
  );
}
