import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireUserId } from "@/lib/session";
import type { DbMatch } from "@/lib/types";

// Every read or write on a match goes through here: it checks the caller is
// one of the two players, and whether either has blocked the other.
export async function getMatchAccess(matchId: string) {
  const userId = await requireUserId();
  const supabase = createAdminClient();

  const { data: match } = await supabase.from("matches").select("*").eq("id", matchId).maybeSingle<DbMatch>();
  if (!match || (match.player_1_id !== userId && match.player_2_id !== userId)) return null;

  const isPlayer1 = match.player_1_id === userId;
  const otherUserId = isPlayer1 ? match.player_2_id : match.player_1_id;

  const { data: blocks } = await supabase
    .from("blocks")
    .select("id")
    .in("blocker_id", [userId, otherUserId])
    .in("blocked_id", [userId, otherUserId]);

  return { supabase, userId, match, otherUserId, isPlayer1, blocked: (blocks ?? []).length > 0 };
}

export const firstName = (name: string | null | undefined) => name?.trim().split(/\s+/)[0] || "Your match";

export const isOver = (match: Pick<DbMatch, "status" | "expires_at">) =>
  match.status !== "active" || (match.expires_at !== null && new Date(match.expires_at) < new Date());
