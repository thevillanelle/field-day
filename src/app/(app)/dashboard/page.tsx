import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { VerticalBadge } from "@/components/vertical-badge";
import { getDashboard } from "@/lib/dashboard";
import { GAME_BY_SLUG } from "@/lib/games-data";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";

const STATE = {
  "your-turn": { label: "Your turn", className: "bg-[#3a7d44] text-white" },
  waiting: { label: "Waiting on them", className: "bg-[#f0ece4] text-[#6b6057]" },
  done: { label: "See results", className: "bg-[#f5c842] text-[#2d1a0e]" },
};

export default async function DashboardPage() {
  const userId = await pageUserId();
  const { profile, nextStep } = await getOnboarding(userId);
  if (nextStep) redirect(nextStep);

  const { games, connections } = await getDashboard(userId);

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold text-[#2d1a0e]">{profile?.display_name ? `Hey, ${profile.display_name}` : "Hey"} 👋</h1>
        <p className="text-[#6b6057] mt-1">Your games and the people you&apos;ve connected with.</p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-[#2d1a0e]">Your games</h2>
        {games.length === 0 ? (
          <Card className="border-dashed border-2 border-[#e0d8ce] rounded-2xl p-10 flex flex-col items-center gap-3 text-center">
            <div className="text-4xl" aria-hidden>🏁</div>
            <p className="font-bold text-[#2d1a0e]">No games on the go</p>
            <p className="text-sm text-[#6b6057] max-w-xs">We&apos;ll find you someone and pick a game to break the ice.</p>
            <Link href="/discover">
              <Button className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white mt-1 h-10 px-6">Find someone to play</Button>
            </Link>
          </Card>
        ) : (
          games.map((g) => (
            <Link key={g.matchId} href={`/play/${g.matchId}`}>
              <Card className="rounded-2xl border border-[#e0d8ce] p-5 flex flex-row items-center justify-between gap-3 hover:border-[#3a7d44] transition-colors">
                <div className="flex flex-col items-start gap-1.5 min-w-0">
                  <VerticalBadge vertical={g.vertical} />
                  <p className="font-bold text-[#2d1a0e]">{GAME_BY_SLUG.get(g.slug)?.name} with {g.partner}</p>
                  {(g.choosing || g.endsSoon) && (
                    <p className="text-xs text-[#6b6057]">{[g.choosing && `${g.partner} suggested another game`, g.endsSoon && "Ends soon"].filter(Boolean).join(" · ")}</p>
                  )}
                  {g.unread > 0 && <p className="text-xs font-medium text-[#3a7d44]">{g.unread} new {g.unread === 1 ? "note" : "notes"}</p>}
                </div>
                <span className={`rounded-full px-3 py-1.5 text-xs font-semibold whitespace-nowrap ${STATE[g.state].className}`}>{STATE[g.state].label}</span>
              </Card>
            </Link>
          ))
        )}
      </section>

      {connections.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-bold text-[#2d1a0e]">Your connections</h2>
          {connections.map((c) => (
            <Card key={`${c.userId}-${c.vertical}`} className="rounded-2xl border border-[#e0d8ce] p-5 flex flex-row flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col items-start gap-1.5">
                <VerticalBadge vertical={c.vertical} />
                <Link href={`/profile/${c.userId}`} className="font-bold text-[#2d1a0e] hover:underline underline-offset-2">{c.name}</Link>
              </div>
              <div className="flex gap-2">
                <Link href={`/field-notes/${c.matchId}`}>
                  <Button variant="outline" className="rounded-full border-[#e0d8ce] h-9 px-4">Notes{c.unread > 0 ? ` (${c.unread} new)` : ""}</Button>
                </Link>
                <Link href={`/live/${c.matchId}`}>
                  <Button className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-9 px-4">Play live</Button>
                </Link>
              </div>
            </Card>
          ))}
        </section>
      )}
    </div>
  );
}
