"use server";

import { hoursFromNow, MATCH_HOURS } from "@/lib/activity";
import { GAME_BY_SLUG, isPlayable, playableGames } from "@/lib/games-data";
import { compareAnswers, parseAnswers, type Answers } from "@/lib/game-results";
import { detectContactInfo } from "@/lib/contact-info";
import { getMatchAccess } from "@/lib/match-access";
import type { DbBizProfile, DbGameSession, DbProfile } from "@/lib/types";
import { playerCard, playerName } from "@/lib/visibility";

const GONE = "This match isn't available anymore.";
const SWITCHED = "You two just switched games. Reload to see the new one.";
const RETRY = "That didn't save. Try again.";

interface StoryTurn {
  userId: string;
  text: string;
}

export async function getMatchDetail(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return { error: GONE };
  const { supabase, userId, match, otherUserId, isPlayer1 } = access;

  const [{ data: otherUser }, { data: otherProfile }, { data: otherBiz }, { data: session }, { data: signals }] = await Promise.all([
    supabase.from("users").select("name, avatar_url").eq("id", otherUserId).maybeSingle(),
    supabase.from("profiles").select("*").eq("user_id", otherUserId).maybeSingle<DbProfile>(),
    supabase.from("biz_profiles").select("headline, industry, company").eq("user_id", otherUserId).maybeSingle<DbBizProfile>(),
    supabase.from("game_sessions").select("status, result").eq("match_id", matchId).maybeSingle<Pick<DbGameSession, "status" | "result">>(),
    supabase.from("play_again_signals").select("from_user_id").eq("match_id", matchId),
  ]);
  if (!otherUser || !session) return { error: GONE };

  const slug = match.suggested_game;
  const result = (session.result ?? {}) as Record<string, { answers: Answers }>;
  const bothDone = session.status === "complete";
  const signaled = new Set((signals ?? []).map((s) => s.from_user_id));

  // Built by hand rather than passing rows through: everything returned here
  // reaches the browser. playerCard drops anything the partner keeps back, the
  // live-session token stays here, and nobody can peek at a partner's answers
  // before giving their own.
  return {
    vertical: match.vertical,
    slug,
    gameName: GAME_BY_SLUG.get(slug)?.name ?? "Your game",
    why: match.match_reason.why,
    partner: playerCard(otherUser, otherProfile, otherBiz, { played: bothDone, vertical: match.vertical }),
    isPlayer1,
    // Until someone starts playing, either person can put forward another game.
    choice:
      match.game_settled || session.status !== "waiting"
        ? null
        : {
            canPick: !match.picked_by.includes(userId),
            proposal: match.proposed_game
              ? { mine: match.proposed_by === userId, slug: match.proposed_game, name: GAME_BY_SLUG.get(match.proposed_game)?.name ?? "" }
              : null,
            options: playableGames(match.vertical)
              .filter((g) => g.slug !== slug && g.slug !== match.proposed_game)
              .map((g) => ({ slug: g.slug, name: g.name, description: g.description })),
          },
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
  if (!access || access.closed) return { error: GONE };
  const { supabase, userId, match, otherUserId, isPlayer1 } = access;

  const answers = parseAnswers(match.suggested_game, match.vertical, raw);
  if (!answers) return { error: "Some answers were missing. Reload and try again." };
  if (!(await settleGame(access))) return { error: SWITCHED };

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
    if (updated.length > 0) {
      if (complete) await giveTimeToDecide(access);
      return { success: true };
    }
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
  if (!access || access.closed) return { error: GONE };
  const { supabase, userId, match, isPlayer1 } = access;
  if (match.suggested_game !== "story-chain") return { error: GONE };

  const { data: session } = await supabase
    .from("game_sessions")
    .select("id, result, status")
    .eq("match_id", matchId)
    .maybeSingle<Pick<DbGameSession, "id" | "result" | "status">>();
  if (!session) return { error: GONE };
  if (session.status === "complete") return { error: "This story is already finished." };

  const turns = (session.result as { turns?: StoryTurn[] } | null)?.turns ?? [];
  if ((turns.length % 2 === 0) !== isPlayer1) return { error: "It's not your turn yet." };
  if (!(await settleGame(access))) return { error: SWITCHED };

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
  if (complete) await giveTimeToDecide(access);
  return { success: true, complete };
}

export async function signalPlayAgain(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return { error: GONE };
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

  // Connecting finishes the match: it never runs out, and both can meet
  // someone new without losing each other.
  const { error: doneError } = await supabase.from("matches").update({ status: "completed", expires_at: null }).eq("id", matchId).eq("status", "active");
  if (doneError) return { error: RETRY };
  return { bothSignaled: true };
}

// Closes the match, its notes and any connection made in it, for both players.
// Nobody is told. The one who leaves can also ask never to be matched with this
// person again, in any field.
export async function leaveMatch(matchId: string, neverAgain: boolean) {
  const access = await getMatchAccess(matchId);
  if (!access) return { error: GONE };
  const { supabase, userId, match, otherUserId } = access;

  // Already over, but someone on an open page can still say "never again".
  if (!access.closed) {
    const { error } = await supabase.from("matches").update({ status: "completed", left_by: userId }).eq("id", matchId);
    if (error) return { error: RETRY };
    const pair = [userId, otherUserId];
    const { error: dropError } = await supabase.from("connections").delete().in("user_1_id", pair).in("user_2_id", pair).eq("vertical", match.vertical);
    if (dropError) return { error: RETRY };
  }
  if (neverAgain === true) {
    const { error } = await supabase.from("matches").update({ never_again: true }).eq("id", matchId);
    if (error) return { error: RETRY };
  }
  return { success: true };
}

// ─── Choosing the game ──────────────────────────────────────────────────
// We suggest one. Each person can put forward one other. The other person
// accepts it or counters with theirs, and the suggested game is always there
// to fall back on, so nobody can get stuck.

export async function proposeGame(matchId: string, slug: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return { error: GONE };
  const { supabase, userId, match } = access;
  if (!isPlayable(slug, match.vertical) || slug === match.suggested_game) return { error: "Pick a different game." };
  if (match.game_settled) return { error: "Your game is already set." };
  if (match.picked_by.includes(userId)) return { error: "You've already put a game forward." };

  // Only applies if nobody else has moved since we looked.
  const update = supabase
    .from("matches")
    .update({ proposed_game: slug, proposed_by: userId, picked_by: [...match.picked_by, userId] })
    .eq("id", matchId)
    .eq("game_settled", false);
  const { data, error } = await (match.proposed_by ? update.eq("proposed_by", match.proposed_by) : update.is("proposed_by", null)).select("id");
  return error || data.length === 0 ? { error: RETRY } : { success: true };
}

export async function acceptGame(matchId: string, slug: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return { error: GONE };
  const { supabase, userId, match } = access;
  if (match.game_settled || match.proposed_game !== slug || match.proposed_by === userId) return { error: SWITCHED };

  const { data, error } = await supabase
    .from("matches")
    .update({
      suggested_game: slug,
      match_reason: { ...match.match_reason, game_name: GAME_BY_SLUG.get(slug)?.name ?? slug, why: "You both picked this one." },
      game_settled: true,
      proposed_game: null,
      proposed_by: null,
    })
    .eq("id", matchId)
    .eq("game_settled", false)
    .eq("proposed_game", slug)
    .select("id");
  if (error || data.length === 0) return { error: RETRY };
  await supabase.from("game_sessions").update({ game_slug: slug }).eq("match_id", matchId);
  return { success: true };
}

export async function keepSuggestedGame(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return { error: GONE };
  return (await settleGame(access)) ? { success: true } : { error: SWITCHED };
}

type Access = NonNullable<Awaited<ReturnType<typeof getMatchAccess>>>;

// Locks in the game the caller was looking at. False if it changed under them.
async function settleGame({ supabase, match }: Access): Promise<boolean> {
  if (match.game_settled) return true;
  const { data } = await supabase
    .from("matches")
    .update({ game_settled: true, proposed_game: null, proposed_by: null })
    .eq("id", match.id)
    .eq("game_settled", false)
    .select("id");
  if (data?.length) return true;
  const { data: now } = await supabase.from("matches").select("game_settled, suggested_game").eq("id", match.id).maybeSingle();
  return now?.game_settled === true && now.suggested_game === match.suggested_game;
}

// A game finished at the last minute shouldn't vanish before anyone has seen
// how they compare.
async function giveTimeToDecide({ supabase, match }: Access) {
  await supabase.from("matches").update({ expires_at: hoursFromNow(MATCH_HOURS) }).eq("id", match.id).eq("status", "active");
}

// Live sessions unlock only after both players have signaled play-again.
// The realtime_token is only ever returned here, never in a list/public
// query — see 005_realtime_token.sql for why it's the access control.
export async function getLiveSession(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return { error: GONE };
  const { supabase, userId, match, otherUserId } = access;

  const [{ data: signals }, { data: session }, { data: otherUser }, { data: otherProfile }] = await Promise.all([
    supabase.from("play_again_signals").select("from_user_id").eq("match_id", matchId),
    supabase.from("game_sessions").select("realtime_token").eq("match_id", matchId).maybeSingle(),
    supabase.from("users").select("name").eq("id", otherUserId).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("user_id", otherUserId).maybeSingle(),
  ]);
  const signaled = new Set((signals ?? []).map((s) => s.from_user_id));
  if (!signaled.has(userId) || !signaled.has(otherUserId)) return { error: "Live isn't unlocked for this match yet." };
  if (!session) return { error: GONE };

  return {
    realtimeToken: session.realtime_token as string,
    userId,
    partnerFirstName: playerName(otherProfile, otherUser?.name),
    vertical: match.vertical,
    suggestedGame: match.suggested_game,
  };
}
