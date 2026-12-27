"use server";

import { closeStaleMatches, hoursFromNow, MATCH_HOURS, touchActive } from "@/lib/activity";
import { cityKey } from "@/lib/city";
import { isPlayable } from "@/lib/games-data";
import { createAdminClient } from "@/lib/supabase/admin";
import { findBestMatch, pairKey, type MatchCandidate, type MatchPair } from "@/lib/matching";
import { roomClosed } from "@/lib/rooms";
import { requireUserId } from "@/lib/session";
import type { DbBizProfile, DbProfile, DbUser, LiveVertical } from "@/lib/types";
import { isLiveVertical } from "@/lib/verticals";

// People who left without asking "never again" can meet once more after this.
const REMATCH_DAYS = 30;
// Nobody is matched with someone who has stopped opening the app.
const AROUND_DAYS = 14;
// Newest people first, capped so the id list always fits in one request.
const MAX_POOL = 200;
const NOBODY = "No one new right now. More people join every day, so check back soon.";
const FAILED = "Something went wrong on our side. Try again in a moment.";

export interface FindOptions {
  // Only people in the same city who also turned nearby matching on.
  nearby?: boolean;
  // Only people in this event room.
  roomId?: string;
}

export async function findMatch(vertical: LiveVertical, { nearby, roomId }: FindOptions = {}): Promise<{ matchId?: string; error?: string }> {
  const userId = await requireUserId();
  if (!isLiveVertical(vertical)) return { error: "Pick Friends, Biz or Dating." };
  const supabase = createAdminClient();

  // Matches nobody finished in time stop holding both players' places.
  await touchActive(supabase, userId);
  await closeStaleMatches(supabase);

  let room: Set<string> | null = null;
  if (roomId) {
    const [{ data: event }, { data: members }] = await Promise.all([
      supabase.from("events").select("vertical, status, play_window_end").eq("id", roomId).maybeSingle(),
      supabase.from("registrations").select("user_id").eq("event_id", roomId),
    ]);
    room = new Set((members ?? []).map((m) => m.user_id as string));
    if (!event || !room.has(userId) || event.vertical !== vertical) return { error: "Join this room with its code first." };
    if (roomClosed(event)) return { error: "This room has closed. Thanks for playing!" };
  }

  const [{ data: mine }, { data: active }, { data: enrollments }, { data: blockRows }] = await Promise.all([
    supabase.from("matches").select("id, player_1_id, player_2_id, status, vertical, event_id, never_again, created_at").or(`player_1_id.eq.${userId},player_2_id.eq.${userId}`),
    supabase.from("matches").select("player_1_id, player_2_id, event_id").eq("vertical", vertical).eq("status", "active"),
    supabase.from("vertical_enrollments").select("user_id, seeking, intent").eq("vertical", vertical).eq("status", "active").order("enrolled_at", { ascending: false }),
    supabase.from("blocks").select("blocker_id, blocked_id").or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`),
  ]);
  // A failed read must not look like "no blocks" or "never met".
  if (!mine || !active || !enrollments || !blockRows) return { error: FAILED };

  // One game at a time in each field, and one more in each room.
  const here = (m: { event_id: string | null }) => m.event_id === (roomId ?? null);
  const current = mine.find((m) => m.status === "active" && m.vertical === vertical && here(m));
  if (current) return { matchId: current.id };

  const { data: self } = await supabase.from("vertical_enrollments").select("user_id, seeking, intent").eq("user_id", userId).eq("vertical", vertical).eq("status", "active").maybeSingle();
  if (!self) return { error: "Join this field before finding a match." };

  const { data: connections } = await supabase.from("connections").select("user_1_id, user_2_id").eq("vertical", vertical).or(`user_1_id.eq.${userId},user_2_id.eq.${userId}`);
  if (!connections) return { error: FAILED };

  // Leaves out people mid-game with someone else, anyone met recently or
  // already connected, and anyone either side asked never to meet again.
  const recent = Date.now() - REMATCH_DAYS * 86_400_000;
  const unavailable = new Set<string>([userId]);
  for (const m of mine) {
    if (m.never_again || (m.vertical === vertical && (m.status === "active" || new Date(m.created_at).getTime() > recent))) unavailable.add(m.player_1_id).add(m.player_2_id);
  }
  for (const m of active.filter(here)) unavailable.add(m.player_1_id).add(m.player_2_id);
  for (const c of connections) unavailable.add(c.user_1_id).add(c.user_2_id);

  const candidates = enrollments.filter((e) => !unavailable.has(e.user_id) && (!room || room.has(e.user_id))).slice(0, MAX_POOL);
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
  if (me.user.paused_at) return { error: "Your account is paused while we look into a safety concern." };

  const myCity = cityKey(me.profile.location);
  if (nearby && (!me.profile.nearby || !myCity)) return { error: "Add your city and turn on nearby matching in Settings first." };
  const since = Date.now() - AROUND_DAYS * 86_400_000;
  const pool = candidates.flatMap(toCandidate).filter(
    ({ user, profile }) =>
      !user.paused_at &&
      new Date(user.last_active_at).getTime() > since &&
      (!nearby || (profile.nearby && cityKey(profile.location) === myCity))
  );

  const blockedPairs = new Set(blockRows.map((b) => pairKey(b.blocker_id, b.blocked_id)));
  const result = findBestMatch(me, pool, vertical, blockedPairs);
  if (!result) return { error: nearby ? "No one new nearby right now. Try the whole field, or check back soon." : room ? "Everyone in the room is mid-game. Try again in a minute." : NOBODY };

  const { data: match, error } = await supabase
    .from("matches")
    .insert({
      player_1_id: userId,
      player_2_id: result.player2.user.id,
      vertical,
      event_id: roomId ?? null,
      match_score: result.score.toFixed(3),
      status: "active",
      expires_at: hoursFromNow(MATCH_HOURS),
      ...openingGame(me, result.player2, result, vertical),
    })
    .select("id, suggested_game")
    .single();
  if (error || !match) return { error: FAILED };

  const { error: sessionError } = await supabase.from("game_sessions").insert({ match_id: match.id, game_slug: match.suggested_game, mode: "async", status: "waiting" });
  if (sessionError) {
    // A match with no game can't be opened, so don't leave one behind.
    await supabase.from("matches").delete().eq("id", match.id);
    return { error: FAILED };
  }

  return { matchId: match.id };
}

// Our suggestion, unless someone has a favourite. The same favourite is settled
// straight away; otherwise it goes in as that person's pick, for the other to
// accept or counter.
function openingGame(me: MatchCandidate, them: MatchCandidate, { suggested_game, match_reason }: MatchPair, vertical: LiveVertical) {
  const favourite = (c: MatchCandidate) => (isPlayable(c.profile.default_game, vertical) ? c.profile.default_game : null);
  const mine = favourite(me);
  const theirs = favourite(them);

  if (mine && mine === theirs) {
    return { suggested_game: mine, match_reason: { ...match_reason, why: "It's a favourite for both of you." }, game_settled: true };
  }
  const picker = mine && mine !== suggested_game ? me : !mine && theirs && theirs !== suggested_game ? them : null;
  if (!picker) return { suggested_game, match_reason };
  return { suggested_game, match_reason, proposed_game: favourite(picker), proposed_by: picker.user.id, picked_by: [picker.user.id] };
}
