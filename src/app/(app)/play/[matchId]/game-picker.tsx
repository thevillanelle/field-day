"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { acceptGame, keepSuggestedGame, proposeGame, type MatchDetail } from "@/app/actions/match";

type Choice = NonNullable<MatchDetail["choice"]>;

export function GamePicker({ matchId, name, suggested, choice }: { matchId: string; name: string; suggested: string; choice: Choice }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { proposal, canPick, options } = choice;

  async function run(action: () => Promise<{ error?: string }>) {
    setPending(true);
    setError(null);
    const result = await action();
    setPending(false);
    if (result.error) setError(result.error);
    else setOpen(false);
    router.refresh();
  }

  const picker = open && (
    <ul className="flex flex-col gap-2 w-full">
      {options.map((g) => (
        <li key={g.slug}>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => proposeGame(matchId, g.slug))}
            className="w-full text-left rounded-lg border border-[#e0d8ce] bg-white px-4 py-3 hover:border-[#3a7d44] hover:bg-[#eef6f0] transition-colors disabled:opacity-50"
          >
            <span className="block text-sm font-bold text-[#2d1a0e]">{g.name}</span>
            <span className="block text-xs text-[#6b6057]">{g.description}</span>
          </button>
        </li>
      ))}
    </ul>
  );
  const toggle = canPick && options.length > 0 && (
    <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="text-sm text-[#3a7d44] underline underline-offset-2">
      {open ? "Never mind" : proposal ? "Suggest a different one" : "Suggest a different game"}
    </button>
  );
  const problem = error && <p role="alert" className="text-sm text-red-700">{error}</p>;

  if (!proposal) {
    if (!toggle) return null;
    return <div className="flex flex-col items-start gap-3">{toggle}{picker}{problem}</div>;
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 flex flex-col items-center gap-3 text-center">
      {proposal.mine ? (
        <>
          <p className="font-bold text-[#2d1a0e]">You suggested {proposal.name}</p>
          <p className="text-sm text-[#6b6057]">We&apos;ll start as soon as {name} says yes.</p>
          <Button variant="outline" disabled={pending} onClick={() => router.refresh()} className="rounded-full border-[#e0d8ce] h-10 px-6">Check again</Button>
        </>
      ) : (
        <>
          <p className="font-bold text-[#2d1a0e]">{name} would rather play {proposal.name}</p>
          <Button disabled={pending} onClick={() => run(() => acceptGame(matchId, proposal.slug))} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 px-6">
            Play {proposal.name}
          </Button>
          {toggle}
          {picker}
        </>
      )}
      <button type="button" disabled={pending} onClick={() => run(() => keepSuggestedGame(matchId))} className="text-sm text-[#6b6057] underline underline-offset-2 hover:text-[#2d1a0e]">
        Just play {suggested}
      </button>
      {problem}
    </Card>
  );
}
