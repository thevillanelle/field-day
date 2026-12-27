"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { findBestMatch, pairKey, type MatchCandidate } from "@/lib/matching";
import { requireUserId } from "@/lib/session";
import type { DbBizProfile, DbProfile, DbUser, LiveVertical } from "@/lib/types";
import { isLiveVertical } from "@/lib/verticals";

const MATCH_DAYS = 7;
// Newest people first, capped so the id list always fits in one request.
const MAX_POOL = 200;
const NOBODY = "No one new right now. More people join every day, so check back soon.";
const FAILED = "Something went wrong on our side. Try again in a moment.";

export async function findMatch(vertical: LiveVertical): Promise<{ matchId?: string; error?: string }> {
  const userId = await requireUserId();
  if (!isLiveVertical(vertical)) return { error: "Pick Friends, Biz or Dating." };
  const supabase = createAdminClient();
  const now = new Date();

  // Matches nobody finished in time stop holding both players' places.
  await supabase.from("matches").update({ status: "expired" }).eq("vertical", vertical).eq("status", "active").lt("expires_at", now.toISOString());

  const [{ data: mine }, { data: active }, { data: enrollments }, { data: blockRows }] = await Promise.all([
    supabase.from("matches").select("id, player_1_id, player_2_id, status").eq("vertical", vertical).or(`player_1_id.eq.${userId},player_2_id.eq.${userId}`),
    supabase.from("matches").select("player_1_id, player_2_id").eq("vertical", vertical).eq("status", "active"),
    supabase.from("vertical_enrollments").select("user_id, seeking, intent").eq("vertical", vertical).eq("status", "active").order("enrolled_at", { ascending: false }),
    supabase.from("blocks").select("blocker_id, blocked_id").or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`),
  ]);
  // A failed read must not look like "no blocks" or "never met".
  if (!mine || !active || !enrollments || !blockRows) return { error: FAILED };

  const current = mine.find((m) => m.status === "active");
  if (current) return { matchId: current.id };

  const { data: self } = await supabase.from("vertical_enrollments").select("user_id, seeking, intent").eq("user_id", userId).eq("vertical", vertical).eq("status", "active").maybeSingle();
  if (!self) return { error: "Join this field before finding a match." };

  // Never the same person twice in a vertical, and nobody mid-game with
  // someone else.
  const unavailable = new Set<string>([userId]);
  for (const m of [...mine, ...active]) unavailable.add(m.player_1_id).add(m.player_2_id);

  const candidates = enrollments.filter((e) => !unavailable.has(e.user_id)).slice(0, MAX_POOL);
  if (candidates.length === 0) return { error: NOBODY };

  const ids = [userId, ...candidates.map((e) => e.user_id)];
  const [{ data: users }, { data: profiles }, { data: biz }] = await Promise.all([
    supabase.from("users").select("*").in("id", ids).returns<DbUser[]>(),
    supabase.from("profiles").select("*").in("user_id", ids).returns<DbProfile[]>(),
    supabase.from("biz_profiles").select("*").in("user_id", ids).returns<DbBizProfile[]>(),
  ]);

  const userById = new Map((users ?? []).map((u) => [u.id, u]));
  const profileById = new Map((profiles ?? []).map((p) => [p.user_id, p]));
  const bizById = new Map((biz ?? []).map((b) => [b.user_id, b]));

  const toCandidate = (e: { user_id: string; seeking: string[]; intent: string | null }): MatchCandidate[] => {
    const user = userById.get(e.user_id);
    const profile = profileById.get(e.user_id);
    if (!user || !profile) return [];
    return [{ user, profile, seeking: e.seeking, intent: e.intent, biz: bizById.get(e.user_id) ?? null }];
  };

  const [me] = toCandidate(self);
  if (!me) return { error: "Finish your profile first." };

  const blockedPairs = new Set(blockRows.map((b) => pairKey(b.blocker_id, b.blocked_id)));
  const result = findBestMatch(me, candidates.flatMap(toCandidate), vertical, blockedPairs);
  if (!result) return { error: NOBODY };

  const { data: match, error } = await supabase
    .from("matches")
    .insert({
      player_1_id: userId,
      player_2_id: result.player2.user.id,
      vertical,
      suggested_game: result.suggested_game,
      match_score: result.score.toFixed(3),
      match_reason: result.match_reason,
      status: "active",
      expires_at: new Date(now.getTime() + MATCH_DAYS * 86_400_000).toISOString(),
    })
    .select("id")
    .single();
  if (error || !match) return { error: FAILED };

  const { error: sessionError } = await supabase.from("game_sessions").insert({ match_id: match.id, game_slug: result.suggested_game, mode: "async", status: "waiting" });
  if (sessionError) {
    // A match with no game can't be opened, so don't leave one behind.
    await supabase.from("matches").delete().eq("id", match.id);
    return { error: FAILED };
  }

  return { matchId: match.id };
}
