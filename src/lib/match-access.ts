import "server-only";
import { closeStaleMatches, touchActive } from "@/lib/activity";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUserId } from "@/lib/session";
import type { DbMatch } from "@/lib/types";

// Every read or write on a match goes through here: it checks the caller is
// one of the two players, and whether the match is still open to them.
export async function getMatchAccess(matchId: string) {
  const userId = await requireUserId();
  const supabase = createAdminClient();
  await touchActive(supabase, userId);
  await closeStaleMatches(supabase, matchId);

  const { data: match } = await supabase.from("matches").select("*").eq("id", matchId).maybeSingle<DbMatch>();
  if (!match || (match.player_1_id !== userId && match.player_2_id !== userId)) return null;

  const isPlayer1 = match.player_1_id === userId;
  const otherUserId = isPlayer1 ? match.player_2_id : match.player_1_id;

  const [{ data: blocks }, { data: users }] = await Promise.all([
    supabase.from("blocks").select("id").in("blocker_id", [userId, otherUserId]).in("blocked_id", [userId, otherUserId]),
    supabase.from("users").select("id, paused_at").in("id", [userId, otherUserId]),
  ]);

  // Left, blocked, run out of time or paused all look the same from outside, so
  // nobody can tell they were blocked. If a check fails, stay closed.
  const closed =
    !blocks || blocks.length > 0 || !users || users.length < 2 || users.some((u) => u.paused_at) ||
    match.left_by !== null || isOver(match);

  return { supabase, userId, match, otherUserId, isPlayer1, closed };
}

// "completed" is a pair who connected: their notes and live games stay open.
export const isOver = (match: Pick<DbMatch, "status" | "expires_at">) =>
  match.status === "expired" || (match.status === "active" && match.expires_at !== null && new Date(match.expires_at) < new Date());
