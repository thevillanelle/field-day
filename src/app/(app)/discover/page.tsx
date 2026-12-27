import { redirect } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { VERTICALS, intentLabel } from "@/lib/verticals";
import { FindMatchButton } from "./find-match-button";

export default async function DiscoverPage() {
  const { enrollments, nextStep } = await getOnboarding(await pageUserId());
  if (nextStep) redirect(nextStep);
  const joined = new Map(enrollments.map((e) => [e.vertical, e]));

  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[#2d1a0e]">Discover</h1>
        <p className="text-[#6b6057] mt-1">Pick a field. We&apos;ll find you someone and a game to break the ice.</p>
      </div>

      {VERTICALS.map((v) => {
        const enrollment = joined.get(v.id);
        return (
          <Card key={v.id} className="rounded-2xl border border-[#e0d8ce] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4" style={{ background: v.bg }}>
            <div>
              <div className="text-2xl mb-1" aria-hidden>{v.emoji}</div>
              <h2 className="font-bold text-[#2d1a0e]">{v.label}</h2>
              <p className="text-sm font-medium" style={{ color: v.color }}>
                {(enrollment && intentLabel(v.id, enrollment.intent)) ?? v.tagline}
              </p>
            </div>
            {enrollment ? (
              <FindMatchButton vertical={v.id} label={v.cta} />
            ) : (
              <Link href={`/onboarding/vertical?vertical=${v.id}`} className="self-start sm:self-auto rounded-full border border-[#cfc5b8] bg-white px-6 py-2 text-sm font-medium text-[#2d1a0e] hover:border-[#3a7d44]">
                Join {v.label}
              </Link>
            )}
          </Card>
        );
      })}
    </div>
  );
}
