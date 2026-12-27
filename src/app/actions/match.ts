"use server";

import { GAME_BY_SLUG } from "@/lib/games-data";
import { compareAnswers, parseAnswers, type Answers } from "@/lib/game-results";
import { detectContactInfo } from "@/lib/contact-info";
import { firstName, getMatchAccess, isOver } from "@/lib/match-access";
import type { DbGameSession } from "@/lib/types";

const GONE = "This match isn't available anymore.";
const OVER = "This match has ended.";
const RETRY = "That didn't save. Try again.";

interface StoryTurn {
  userId: string;
  text: string;
}

export async function getMatchDetail(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.blocked) return { error: GONE };
  const { supabase, userId, match, otherUserId, isPlayer1 } = access;

  const [{ data: otherUser }, { data: otherProfile }, { data: otherBiz }, { data: session }, { data: signals }] = await Promise.all([
    supabase.from("users").select("name, avatar_url").eq("id", otherUserId).maybeSingle(),
    supabase.from("profiles").select("bio, interests").eq("user_id", otherUserId).maybeSingle(),
    supabase.from("biz_profiles").select("headline, industry").eq("user_id", otherUserId).maybeSingle(),
    supabase.from("game_sessions").select("status, result").eq("match_id", matchId).maybeSingle<Pick<DbGameSession, "status" | "result">>(),
    supabase.from("play_again_signals").select("from_user_id").eq("match_id", matchId),
  ]);
  if (!otherUser || !session) return { error: GONE };

  const slug = match.suggested_game;
  const result = (session.result ?? {}) as Record<string, { answers: Answers }>;
  const bothDone = session.status === "complete";
  const signaled = new Set((signals ?? []).map((s) => s.from_user_id));

  // Built by hand rather than passing rows through: everything returned here
  // reaches the browser. That means no last name, age, gender, location or
  // company, no live-session token, and no peeking at a partner's answers
  // before you've given yours.
  return {
    vertical: match.vertical,
    slug,
    gameName: GAME_BY_SLUG.get(slug)?.name ?? "Your game",
    why: match.match_reason.why,
    partner: {
      firstName: firstName(otherUser.name),
      avatarUrl: otherUser.avatar_url as string | null,
      bio: (otherProfile?.bio ?? null) as string | null,
      interests: (otherProfile?.interests ?? []) as string[],
      headline: match.vertical === "biz" && otherBiz ? `${otherBiz.headline} · ${otherBiz.industry}` : null,
    },
    isPlayer1,
    over: isOver(match),
    myDone: bothDone || Boolean(result[userId]),
    theirDone: bothDone || Boolean(result[otherUserId]),
    bothDone,
    comparison:
      bothDone && slug !== "story-chain"
        ? compareAnswers(slug, match.vertical, result[userId].answers, result[otherUserId].answers)
        : null,
    turns:
      slug === "story-chain"
        ? ((session.result as { turns?: StoryTurn[] } | null)?.turns ?? []).map((t) => ({ mine: t.userId === userId, text: t.text }))
        : [],
    myPlayAgain: signaled.has(userId),
    partnerPlayAgain: signaled.has(otherUserId),
  };
}

export type MatchDetail = Exclude<Awaited<ReturnType<typeof getMatchDetail>>, { error: string }>;

// This or That, Hot Take and Wavelength: both answer independently, then
// compare. The update only applies if the session hasn't moved since it was
// read, so two people finishing at the same moment can't erase each other.
export async function submitGameAnswers(matchId: string, raw: Record<string, unknown>) {
  const access = await getMatchAccess(matchId);
  if (!access || access.blocked) return { error: GONE };
  const { supabase, userId, match, otherUserId, isPlayer1 } = access;
  if (isOver(match)) return { error: OVER };

  const answers = parseAnswers(match.suggested_game, match.vertical, raw);
  if (!answers) return { error: "Some answers were missing. Reload and try again." };

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: session } = await supabase
      .from("game_sessions")
      .select("id, result, status")
      .eq("match_id", matchId)
      .maybeSingle<Pick<DbGameSession, "id" | "result" | "status">>();
    if (!session) return { error: GONE };

    const result = session.result ?? {};
    if (result[userId]) return { success: true };
    const complete = Boolean(result[otherUserId]);

    const { data: updated, error } = await supabase
      .from("game_sessions")
      .update({
        result: { ...result, [userId]: { answers } },
        status: complete ? "complete" : isPlayer1 ? "player1_done" : "player2_done",
        completed_at: complete ? new Date().toISOString() : null,
      })
      .eq("id", session.id)
      .eq("status", session.status)
      .select("id");
    if (error) return { error: RETRY };
    if (updated.length > 0) return { success: true };
  }
  return { error: RETRY };
}

const STORY_CHAIN_TURNS = 8;

export async function submitStoryChainTurn(matchId: string, text: string) {
  const trimmed = text.trim();
  if (!trimmed) return { error: "Write something first." };
  if (trimmed.length > 280) return { error: "Keep each line under 280 characters." };
  if (detectContactInfo(trimmed).length > 0) return { error: "Keep contact details out of the story. You can leave a field note after the game." };

  const access = await getMatchAccess(matchId);
  if (!access || access.blocked) return { error: GONE };
  const { supabase, userId, match, isPlayer1 } = access;
  if (match.suggested_game !== "story-chain") return { error: GONE };
  if (isOver(match)) return { error: OVER };

  const { data: session } = await supabase
    .from("game_sessions")
    .select("id, result, status")
    .eq("match_id", matchId)
    .maybeSingle<Pick<DbGameSession, "id" | "result" | "status">>();
  if (!session) return { error: GONE };
  if (session.status === "complete") return { error: "This story is already finished." };

  const turns = (session.result as { turns?: StoryTurn[] } | null)?.turns ?? [];
  if ((turns.length % 2 === 0) !== isPlayer1) return { error: "It's not your turn yet." };

  const nextTurns = [...turns, { userId, text: trimmed }];
  const complete = nextTurns.length >= STORY_CHAIN_TURNS;

  // Status flips with every line, so matching on it stops a double tap from
  // adding the same line twice.
  const { data: updated, error } = await supabase
    .from("game_sessions")
    .update({
      result: { turns: nextTurns },
      status: complete ? "complete" : isPlayer1 ? "player1_done" : "player2_done",
      completed_at: complete ? new Date().toISOString() : null,
    })
    .eq("id", session.id)
    .eq("status", session.status)
    .select("id");
  if (error || updated.length === 0) return { error: RETRY };
  return { success: true, complete };
}

export async function signalPlayAgain(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.blocked) return { error: GONE };
  const { supabase, userId, match, otherUserId } = access;

  const { data: session } = await supabase.from("game_sessions").select("status").eq("match_id", matchId).maybeSingle();
  if (session?.status !== "complete") return { error: "Finish the game first." };

  const { error } = await supabase
    .from("play_again_signals")
    .upsert({ match_id: matchId, from_user_id: userId }, { onConflict: "match_id,from_user_id" });
  if (error) return { error: RETRY };

  const { data: signals } = await supabase.from("play_again_signals").select("from_user_id").eq("match_id", matchId);
  if (!(signals ?? []).some((s) => s.from_user_id === otherUserId)) return { bothSignaled: false };

  const [user1, user2] = [userId, otherUserId].sort();
  const { error: connectError } = await supabase
    .from("connections")
    .upsert({ user_1_id: user1, user_2_id: user2, vertical: match.vertical, match_id: matchId }, { onConflict: "user_1_id,user_2_id,vertical" });
  if (connectError) return { error: RETRY };
  return { bothSignaled: true };
}

// Closes the match for both players so each can be matched again. Notes and
// connections made in it stay.
export async function endMatch(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access) return { error: GONE };
  const { error } = await access.supabase.from("matches").update({ status: "completed" }).eq("id", matchId).eq("status", "active");
  return error ? { error: RETRY } : { success: true };
}

// Live sessions unlock only after both players have signaled play-again.
// The realtime_token is only ever returned here, never in a list/public
// query — see 005_realtime_token.sql for why it's the access control.
export async function getLiveSession(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.blocked) return { error: GONE };
  const { supabase, userId, match, otherUserId } = access;

  const [{ data: signals }, { data: session }, { data: otherUser }] = await Promise.all([
    supabase.from("play_again_signals").select("from_user_id").eq("match_id", matchId),
    supabase.from("game_sessions").select("realtime_token").eq("match_id", matchId).maybeSingle(),
    supabase.from("users").select("name").eq("id", otherUserId).maybeSingle(),
  ]);
  const signaled = new Set((signals ?? []).map((s) => s.from_user_id));
  if (!signaled.has(userId) || !signaled.has(otherUserId)) return { error: "Live isn't unlocked for this match yet." };
  if (!session) return { error: GONE };

  return {
    realtimeToken: session.realtime_token as string,
    userId,
    partnerFirstName: firstName(otherUser?.name),
    vertical: match.vertical,
    suggestedGame: match.suggested_game,
  };
}
