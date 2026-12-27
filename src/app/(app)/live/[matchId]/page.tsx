import { redirect } from "next/navigation";
import { getLiveSession } from "@/app/actions/match";
import { LiveGame } from "./live-game";

export default async function LiveMatchPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const session = await getLiveSession(matchId);
  if ("error" in session) redirect(`/play/${matchId}`);

  // Both players open on the same game: the one they already know, unless it
  // was Story Chain, which has no live version.
  const { suggestedGame } = session;
  const slug = suggestedGame === "hot-take" || suggestedGame === "wavelength" ? suggestedGame : "this-or-that";

  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-5">
      <h1 className="text-xl font-bold text-[#2d1a0e]">Live with {session.partnerFirstName}</h1>
      <LiveGame
        matchId={matchId}
        realtimeToken={session.realtimeToken}
        userId={session.userId}
        partnerFirstName={session.partnerFirstName}
        vertical={session.vertical}
        slug={slug}
      />
    </div>
  );
}
