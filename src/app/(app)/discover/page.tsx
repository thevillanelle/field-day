import { redirect } from "next/navigation";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { VerticalBadge } from "@/components/vertical-badge";
import { VERTICALS, intentLabel, verticalMeta } from "@/lib/verticals";
import { myRooms } from "@/app/actions/rooms";
import { cityKey } from "@/lib/city";
import { FindMatchButton } from "./find-match-button";
import { JoinRoom, LeaveRoom } from "./rooms";

export default async function DiscoverPage() {
  const { profile, enrollments, nextStep } = await getOnboarding(await pageUserId());
  if (nextStep) redirect(nextStep);
  const rooms = await myRooms();
  const nearby = Boolean(profile?.nearby && cityKey(profile.location));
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
              <div className="flex flex-col items-start sm:items-end gap-2">
                <FindMatchButton vertical={v.id} label={v.cta} />
                {nearby && <FindMatchButton vertical={v.id} label="Someone nearby" options={{ nearby: true }} quiet />}
              </div>
            ) : (
              <Link href={`/onboarding/vertical?vertical=${v.id}`} className="self-start sm:self-auto rounded-full border border-[#cfc5b8] bg-white px-6 py-2 text-sm font-medium text-[#2d1a0e] hover:border-[#3a7d44]">
                Join {v.label}
              </Link>
            )}
          </Card>
        );
      })}

      {!nearby && (
        <p className="text-sm text-[#6b6057]">
          Want to meet people in your city? <Link href="/settings" className="text-[#3a7d44] underline underline-offset-2">Turn on nearby matching</Link>.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-[#2d1a0e]">Event rooms</h2>
        {rooms.map((r) => (
          <Card key={r.id} className="rounded-2xl border border-[#e0d8ce] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col items-start gap-1.5">
              <VerticalBadge vertical={r.vertical} />
              <h3 className="font-bold text-[#2d1a0e]">{r.name}</h3>
              <LeaveRoom roomId={r.id} />
            </div>
            {joined.has(r.vertical) ? (
              <FindMatchButton vertical={r.vertical} label="Find someone in the room" options={{ roomId: r.id }} />
            ) : (
              <Link href={`/onboarding/vertical?vertical=${r.vertical}`} className="self-start sm:self-auto rounded-full border border-[#cfc5b8] bg-white px-6 py-2 text-sm font-medium text-[#2d1a0e] hover:border-[#3a7d44]">
                Join {verticalMeta(r.vertical).label} to play here
              </Link>
            )}
          </Card>
        ))}
        <JoinRoom />
      </section>
    </div>
  );
}
