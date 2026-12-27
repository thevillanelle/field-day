import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { VerticalBadge } from "@/components/vertical-badge";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { coreDone, cleanAnswers, extrasLeft } from "@/lib/quiz";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DbConnection } from "@/lib/types";
import { genderLabel } from "@/lib/profile-options";
import { intentLabel } from "@/lib/verticals";
import { playerCard, playerName, VIBE_LABELS, type PlayerCard } from "@/lib/visibility";

const UUID = /^[0-9a-f-]{36}$/i;

// You can see your own profile, or that of someone you're connected with.
// Anyone else is a 404, so this never confirms who has an account.
export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await pageUserId();
  const isMe = id === userId;
  if (!UUID.test(id)) notFound();

  const supabase = createAdminClient();
  let shared: DbConnection[] = [];
  if (!isMe) {
    const [user1, user2] = [userId, id].sort();
    const [{ data: connections }, { data: blocks }] = await Promise.all([
      supabase.from("connections").select("*").eq("user_1_id", user1).eq("user_2_id", user2).returns<DbConnection[]>(),
      supabase.from("blocks").select("id").in("blocker_id", [userId, id]).in("blocked_id", [userId, id]),
    ]);
    if (!connections?.length || !blocks || blocks.length > 0) notFound();
    shared = connections;
  }

  const [{ data: user }, { profile, enrollments, biz }] = await Promise.all([
    supabase.from("users").select("name, avatar_url, paused_at").eq("id", id).maybeSingle(),
    getOnboarding(id),
  ]);
  if (!user || (!isMe && user.paused_at)) notFound();

  // Being connected in Friends doesn't reveal that someone is also in Dating.
  const visible = isMe ? enrollments : enrollments.filter((e) => shared.some((c) => c.vertical === e.vertical));
  const inBiz = isMe ? enrollments.some((e) => e.vertical === "biz") : shared.some((c) => c.vertical === "biz");
  // You see all of yours. A connection sees what you chose to show after a game.
  const card: PlayerCard = isMe
    ? {
        name: playerName(profile, user.name),
        photo: user.avatar_url,
        bio: profile?.bio ?? null,
        interests: profile?.interests ?? [],
        work: inBiz && biz ? `${biz.headline} · ${biz.industry}` : null,
        company: inBiz ? (biz?.company ?? null) : null,
        vibe: profile?.vibe_type ? VIBE_LABELS[profile.vibe_type] : null,
        city: profile?.location ?? null,
        age: null,
        gender: null,
      }
    : playerCard(user, profile, biz, { played: true, vertical: inBiz ? "biz" : shared[0].vertical });
  const answers = cleanAnswers(profile?.quiz_answers);

  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-6">
      <Card className="rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 gap-5">
        <div className="flex items-center gap-4">
          <Avatar size="lg">
            {card.photo && <AvatarImage src={card.photo} alt="" />}
            <AvatarFallback>{card.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <div>
            <h1 className="text-xl font-bold text-[#2d1a0e]">{card.name}</h1>
            <p className="text-sm text-[#6b6057]">
              {[card.vibe, card.city, card.age, genderLabel(card.gender)].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        {card.bio && <p className="text-[#2d1a0e]">{card.bio}</p>}
        {(card.work || card.company) && (
          <p className="text-sm font-medium text-[#2d1a0e]">{[card.work, card.company].filter(Boolean).join(" · ")}</p>
        )}
        {card.interests.length > 0 && (
          <ul className="flex flex-wrap gap-2">
            {card.interests.map((i) => <li key={i} className="rounded-full bg-[#f0ece4] px-3 py-1 text-xs font-medium text-[#2d1a0e]">{i}</li>)}
          </ul>
        )}
        {visible.length > 0 && (
          <ul className="flex flex-col gap-2">
            {visible.map((e) => (
              <li key={e.id} className="flex items-center gap-2 text-sm text-[#6b6057]">
                <VerticalBadge vertical={e.vertical} /> {intentLabel(e.vertical, e.intent)}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isMe ? (
        <>
          <p className="text-sm text-[#6b6057]">Matches see the name above. You decide what else they see, and when.</p>
          <div className="flex flex-wrap gap-5 text-sm font-medium text-[#3a7d44] underline underline-offset-2">
            <Link href="/onboarding/profile">Edit profile</Link>
            <Link href="/onboarding/vertical">Edit my fields</Link>
            <Link href="/settings">Choose what matches see</Link>
            <Link href="/onboarding/quiz">Retake the quiz</Link>
            {coreDone(answers) && extrasLeft(answers).length > 0 && <Link href="/onboarding/quiz?more=1">Answer more for better matches</Link>}
          </div>
        </>
      ) : (
        <Link href={`/field-notes/${shared[0].match_id}`} className="text-sm font-medium text-[#3a7d44] underline underline-offset-2">Leave a field note</Link>
      )}
    </div>
  );
}
