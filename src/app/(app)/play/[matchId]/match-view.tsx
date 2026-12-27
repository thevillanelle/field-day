"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { SafetyMenu } from "@/components/safety-menu";
import { VerticalBadge } from "@/components/vertical-badge";
import { verticalMeta } from "@/lib/verticals";
import { endMatch, signalPlayAgain, type MatchDetail } from "@/app/actions/match";
import { ThisOrThatGame } from "./this-or-that-game";
import { HotTakeGame } from "./hot-take-game";
import { WavelengthGame } from "./wavelength-game";
import { StoryChainGame } from "./story-chain-game";
import { GameResults } from "./game-results";

const PANEL = "rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 flex flex-col items-center gap-3 text-center";
const PRIMARY = "rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 px-6";

export function MatchView({ matchId, detail }: { matchId: string; detail: MatchDetail }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const { partner, vertical, slug, gameName, over, myDone, bothDone, myPlayAgain, partnerPlayAgain } = detail;
  const noun = verticalMeta(vertical).partnerNoun;

  async function run(action: () => Promise<{ error?: string }>, then: () => void) {
    setPending(true);
    setError(null);
    const result = await action();
    setPending(false);
    if (result.error) setError(result.error);
    else then();
  }
  const refresh = () => router.refresh();
  const end = () => run(() => endMatch(matchId), () => router.push("/discover"));

  function game() {
    const shared = { matchId, vertical, onComplete: refresh };
    if (slug === "hot-take") return <HotTakeGame {...shared} />;
    if (slug === "wavelength") return <WavelengthGame {...shared} />;
    if (slug === "story-chain") {
      return (
        <StoryChainGame matchId={matchId} isPlayer1={detail.isPlayer1} partnerFirstName={partner.firstName} initialTurns={detail.turns} onComplete={refresh} />
      );
    }
    return <ThisOrThatGame {...shared} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="rounded-2xl border border-[#e0d8ce] p-6 flex flex-row items-start gap-4">
        <Avatar size="lg">
          {partner.avatarUrl && <AvatarImage src={partner.avatarUrl} alt="" />}
          <AvatarFallback>{partner.firstName.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col items-start gap-1.5 min-w-0">
          <VerticalBadge vertical={vertical} />
          <p className="font-bold text-[#2d1a0e]">{partner.firstName}</p>
          {partner.headline && <p className="text-sm font-medium text-[#2d1a0e]">{partner.headline}</p>}
          {partner.bio && <p className="text-sm text-[#6b6057]">{partner.bio}</p>}
          {partner.interests.length > 0 && <p className="text-xs text-[#6b6057]">Into {partner.interests.join(", ")}</p>}
        </div>
      </Card>

      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44] mb-1">Your game</p>
        <h1 className="text-xl font-bold text-[#2d1a0e]">{gameName}</h1>
        <p className="text-sm text-[#6b6057] mt-1">{detail.why}</p>
      </div>

      {bothDone ? (
        <>
          <GameResults detail={detail} />
          <Card className={PANEL}>
            {myPlayAgain && partnerPlayAgain ? (
              <>
                <p className="font-bold text-[#2d1a0e]">You&apos;re connected! You both want another round.</p>
                <Link href={`/live/${matchId}`}><Button className={PRIMARY}>Play live</Button></Link>
              </>
            ) : myPlayAgain ? (
              <p className="text-sm text-[#6b6057]">We&apos;ll connect you if {partner.firstName} wants another round too.</p>
            ) : (
              <>
                <p className="font-bold text-[#2d1a0e]">Want another round with {partner.firstName}?</p>
                <p className="text-sm text-[#6b6057]">If you both say yes, you&apos;re connected and can play live.</p>
                <Button onClick={() => run(() => signalPlayAgain(matchId), refresh)} disabled={pending} className={PRIMARY}>Yes, play again</Button>
              </>
            )}
            <Link href={`/field-notes/${matchId}`} className="text-sm text-[#3a7d44] underline underline-offset-2 mt-1">
              Leave {partner.firstName} a field note
            </Link>
          </Card>
        </>
      ) : over ? (
        <Card className={PANEL}>
          <p className="font-bold text-[#2d1a0e]">This match has ended</p>
          <p className="text-sm text-[#6b6057]">No hard feelings. It&apos;s just a game.</p>
        </Card>
      ) : myDone ? (
        <Card className={PANEL}>
          <div className="text-3xl" aria-hidden>⏳</div>
          <p className="font-bold text-[#2d1a0e]">You&apos;re done!</p>
          <p className="text-sm text-[#6b6057]">You&apos;ll see how you compare once {partner.firstName} plays.</p>
          <Button variant="outline" onClick={refresh} className="rounded-full border-[#e0d8ce] h-10 px-6">Check again</Button>
        </Card>
      ) : (
        game()
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      {over ? (
        <Link href="/discover" className="self-center"><Button className={PRIMARY}>Meet a new {noun}</Button></Link>
      ) : confirmEnd ? (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-[#2d1a0e]">
            {bothDone ? "End this match and find someone new? Your notes stay." : `End this match? The game closes for ${partner.firstName} too, and you won't be matched again.`}
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={pending} onClick={end} className="rounded-full">Yes, end it</Button>
            <Button size="sm" variant="outline" onClick={() => setConfirmEnd(false)} className="rounded-full border-[#e0d8ce]">Keep playing</Button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmEnd(true)} className="self-start text-sm text-[#6b6057] underline underline-offset-2 hover:text-[#2d1a0e]">
          End this match and meet someone new
        </button>
      )}

      <SafetyMenu matchId={matchId} partnerFirstName={partner.firstName} />
    </div>
  );
}
