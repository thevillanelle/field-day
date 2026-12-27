import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { VerticalBadge } from "@/components/vertical-badge";
import { GAMES_SEED } from "@/lib/games-data";

export const metadata: Metadata = { title: "The games | Field Day" };

const native = GAMES_SEED.filter((g) => g.is_native);
const external = GAMES_SEED.filter((g) => !g.is_native);

export default function GamesPage() {
  return (
    <div className="min-h-screen bg-[#faf8f3]">
      <nav className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[#e0d8ce] bg-white">
        <Link href="/" className="text-xl font-bold tracking-tight text-[#2d1a0e]">Field Day</Link>
        <Link href="/dashboard" className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] px-5 py-2 text-sm font-medium text-white">Play</Link>
      </nav>
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-10 flex flex-col gap-10">
        <section className="flex flex-col gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#2d1a0e]">The games</h1>
            <p className="text-[#6b6057] mt-1">Every match starts with one of these, picked for how the two of you play.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {native.map((g) => (
              <Card key={g.slug} className="rounded-2xl border border-[#e0d8ce] p-6 gap-3">
                <h2 className="font-bold text-lg text-[#2d1a0e]">{g.name}</h2>
                <p className="text-sm text-[#6b6057]">{g.description}</p>
                <p className="text-xs text-[#6b6057]">{g.duration_min} to {g.duration_max} minutes</p>
                <div className="flex flex-wrap gap-2">{g.compatible_verticals.map((v) => <VerticalBadge key={v} vertical={v} />)}</div>
              </Card>
            ))}
          </div>
        </section>
        <section className="flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-bold text-[#2d1a0e]">Once you&apos;ve connected</h2>
            <p className="text-[#6b6057] mt-1">Good second rounds on other sites. Swap scores in your field notes.</p>
          </div>
          <ul className="grid sm:grid-cols-2 gap-x-8 divide-y divide-[#e0d8ce] sm:divide-y-0">
            {external.map((g) => (
              <li key={g.slug} className="py-3 sm:border-b border-[#e0d8ce]">
                <a href={g.external_url ?? undefined} target="_blank" rel="noopener noreferrer" className="font-medium text-[#2d1a0e] hover:underline underline-offset-2">{g.name} ↗</a>
                <p className="text-sm text-[#6b6057]">{g.description}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
