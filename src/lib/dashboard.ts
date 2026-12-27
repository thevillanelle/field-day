import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { firstName, isOver } from "@/lib/match-access";
import type { DbConnection, DbGameSession, DbMatch } from "@/lib/types";

export async function getDashboard(userId: string) {
  const supabase = createAdminClient();
  const mine = `player_1_id.eq.${userId},player_2_id.eq.${userId}`;

  const [{ data: matches }, { data: connections }, { data: blocks }, { data: unread }] = await Promise.all([
    supabase.from("matches").select("*").eq("status", "active").or(mine).order("created_at", { ascending: false }).returns<DbMatch[]>(),
    supabase.from("connections").select("*").or(`user_1_id.eq.${userId},user_2_id.eq.${userId}`).order("connected_at", { ascending: false }).returns<DbConnection[]>(),
    supabase.from("blocks").select("blocker_id, blocked_id").or(`blocker_id.eq.${userId},blocked_id.eq.${userId}`),
    supabase.from("field_notes").select("match_id").eq("to_user_id", userId).eq("is_read", false),
  ]);

  if (!matches || !connections || !blocks || !unread) throw new Error("Couldn't load dashboard");

  const blocked = new Set(blocks.flatMap((b) => [b.blocker_id, b.blocked_id]));
  const other = (a: string, b: string) => (a === userId ? b : a);
  const live = matches.filter((m) => !isOver(m) && !blocked.has(other(m.player_1_id, m.player_2_id)));
  const connected = connections.filter((c) => !blocked.has(other(c.user_1_id, c.user_2_id)));

  const people = [...new Set([...live.map((m) => other(m.player_1_id, m.player_2_id)), ...connected.map((c) => other(c.user_1_id, c.user_2_id))])];
  const [{ data: users }, { data: sessions }] = await Promise.all([
    supabase.from("users").select("id, name, avatar_url").in("id", people),
    supabase.from("game_sessions").select("match_id, status, result").in("match_id", live.map((m) => m.id)).returns<Pick<DbGameSession, "match_id" | "status" | "result">[]>(),
  ]);
  const userById = new Map((users ?? []).map((u) => [u.id, u]));
  const sessionByMatch = new Map((sessions ?? []).map((s) => [s.match_id, s]));
  const unreadByMatch = new Map<string, number>();
  for (const n of unread) unreadByMatch.set(n.match_id, (unreadByMatch.get(n.match_id) ?? 0) + 1);

  return {
    games: live.map((m) => {
      const session = sessionByMatch.get(m.id);
      const result = (session?.result ?? {}) as Record<string, unknown> & { turns?: unknown[] };
      const myTurn =
        m.suggested_game === "story-chain"
          ? ((result.turns?.length ?? 0) % 2 === 0) === (m.player_1_id === userId)
          : !result[userId];
      return {
        matchId: m.id,
        vertical: m.vertical,
        slug: m.suggested_game,
        partner: firstName(userById.get(other(m.player_1_id, m.player_2_id))?.name),
        state: session?.status === "complete" ? ("done" as const) : myTurn ? ("your-turn" as const) : ("waiting" as const),
        unread: unreadByMatch.get(m.id) ?? 0,
      };
    }),
    connections: connected.map((c) => ({
      matchId: c.match_id,
      userId: other(c.user_1_id, c.user_2_id),
      vertical: c.vertical,
      name: (userById.get(other(c.user_1_id, c.user_2_id))?.name ?? "Player") as string,
      unread: unreadByMatch.get(c.match_id) ?? 0,
    })),
  };
}
