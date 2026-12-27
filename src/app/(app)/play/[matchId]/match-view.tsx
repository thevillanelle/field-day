"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { SafetyMenu } from "@/components/safety-menu";
import { VerticalBadge } from "@/components/vertical-badge";
import { genderLabel } from "@/lib/profile-options";
import { verticalMeta } from "@/lib/verticals";
import { signalPlayAgain, type MatchDetail } from "@/app/actions/match";
import { ThisOrThatGame } from "./this-or-that-game";
import { HotTakeGame } from "./hot-take-game";
import { WavelengthGame } from "./wavelength-game";
import { GamePicker } from "./game-picker";
import { LeaveMatch } from "./leave-match";
import { StoryChainGame } from "./story-chain-game";
import { GameResults } from "./game-results";

const PANEL = "rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 flex flex-col items-center gap-3 text-center";
const PRIMARY = "rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 px-6";

export function MatchView({ matchId, detail }: { matchId: string; detail: MatchDetail }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { partner, vertical, slug, gameName, choice, myDone, bothDone, myPlayAgain, partnerPlayAgain } = detail;
  const noun = verticalMeta(vertical).partnerNoun;

  async function run(action: () => Promise<{ error?: string }>, then: () => void) {
    setPending(true);
    setError(null);
    const result = await action();
    setPending(false);
    if (result.error) setError(result.error);
    else then();
  }
  const facts = [partner.vibe, partner.city, partner.age, genderLabel(partner.gender)].filter(Boolean);
  const refresh = () => router.refresh();
  const connected = myPlayAgain && partnerPlayAgain;

  function game() {
    const shared = { matchId, vertical, onComplete: refresh };
    if (slug === "hot-take") return <HotTakeGame {...shared} />;
    if (slug === "wavelength") return <WavelengthGame {...shared} />;
    if (slug === "story-chain") {
      return (
        <StoryChainGame matchId={matchId} isPlayer1={detail.isPlayer1} partnerFirstName={partner.name} initialTurns={detail.turns} onComplete={refresh} />
      );
    }
    return <ThisOrThatGame {...shared} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="rounded-2xl border border-[#e0d8ce] p-6 flex flex-row items-start gap-4">
        <Avatar size="lg">
          {partner.photo && <AvatarImage src={partner.photo} alt="" />}
          <AvatarFallback>{partner.name.charAt(0)}</AvatarFallback>
        </Avatar>
        <div className="flex flex-col items-start gap-1.5 min-w-0">
          <VerticalBadge vertical={vertical} />
          <p className="font-bold text-[#2d1a0e]">{partner.name}</p>
          {(partner.work || partner.company) && <p className="text-sm font-medium text-[#2d1a0e]">{[partner.work, partner.company].filter(Boolean).join(" · ")}</p>}
          {facts.length > 0 && <p className="text-sm text-[#6b6057]">{facts.join(" · ")}</p>}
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
            {connected ? (
              <>
                <p className="font-bold text-[#2d1a0e]">You&apos;re connected! You both want another round.</p>
                <Link href={`/live/${matchId}`}><Button className={PRIMARY}>Play live</Button></Link>
                <Link href="/discover" className="text-sm text-[#3a7d44] underline underline-offset-2">Meet a new {noun}</Link>
              </>
            ) : myPlayAgain ? (
              <p className="text-sm text-[#6b6057]">We&apos;ll connect you if {partner.name} wants another round too.</p>
            ) : (
              <>
                <p className="font-bold text-[#2d1a0e]">Want another round with {partner.name}?</p>
                <p className="text-sm text-[#6b6057]">If you both say yes, you&apos;re connected and can play live.</p>
                <Button onClick={() => run(() => signalPlayAgain(matchId), refresh)} disabled={pending} className={PRIMARY}>Yes, play again</Button>
              </>
            )}
            <Link href={`/field-notes/${matchId}`} className="text-sm text-[#3a7d44] underline underline-offset-2 mt-1">
              Leave {partner.name} a field note
            </Link>
          </Card>
        </>
      ) : myDone ? (
        <Card className={PANEL}>
          <div className="text-3xl" aria-hidden>⏳</div>
          <p className="font-bold text-[#2d1a0e]">You&apos;re done!</p>
          <p className="text-sm text-[#6b6057]">You&apos;ll see how you compare once {partner.name} plays.</p>
          <Button variant="outline" onClick={refresh} className="rounded-full border-[#e0d8ce] h-10 px-6">Check again</Button>
        </Card>
      ) : (
        <>
          {choice && <GamePicker matchId={matchId} name={partner.name} suggested={gameName} choice={choice} />}
          {!choice?.proposal && game()}
        </>
      )}

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <LeaveMatch matchId={matchId} name={partner.name} connected={connected} />
      <SafetyMenu matchId={matchId} partnerFirstName={partner.name} />
    </div>
  );
}
