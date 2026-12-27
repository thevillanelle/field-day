import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { closeStaleMatches, hoursFromNow } from "@/lib/activity";
import { playerName } from "@/lib/visibility";
import type { DbConnection, DbGameSession, DbMatch } from "@/lib/types";

export async function getDashboard(userId: string) {
  const supabase = createAdminClient();
  await closeStaleMatches(supabase);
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
  const open = matches.filter((m) => !blocked.has(other(m.player_1_id, m.player_2_id)));
  const linked = connections.filter((c) => !blocked.has(other(c.user_1_id, c.user_2_id)));

  const people = [...new Set([...open.map((m) => other(m.player_1_id, m.player_2_id)), ...linked.map((c) => other(c.user_1_id, c.user_2_id))])];
  const [{ data: users }, { data: profiles }, { data: deadlines }, { data: sessions }] = await Promise.all([
    supabase.from("users").select("id, name, paused_at").in("id", people),
    supabase.from("profiles").select("user_id, display_name").in("user_id", people),
    supabase.from("match_deadlines").select("match_id, ends_at").in("match_id", open.map((m) => m.id)),
    supabase.from("game_sessions").select("match_id, status, result").in("match_id", open.map((m) => m.id)).returns<Pick<DbGameSession, "match_id" | "status" | "result">[]>(),
  ]);
  if (!users || !profiles) throw new Error("Couldn't load dashboard");

  const nameById = new Map(users.map((u) => [u.id as string, playerName(profiles.find((p) => p.user_id === u.id), u.name)]));
  const around = new Set(users.filter((u) => !u.paused_at).map((u) => u.id as string));
  const live = open.filter((m) => around.has(other(m.player_1_id, m.player_2_id)));
  const connected = linked.filter((c) => around.has(other(c.user_1_id, c.user_2_id)));
  const soon = new Set((deadlines ?? []).filter((d) => d.ends_at && new Date(d.ends_at) < new Date(hoursFromNow(12))).map((d) => d.match_id));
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
        partner: nameById.get(other(m.player_1_id, m.player_2_id))!,
        state: session?.status === "complete" ? ("done" as const) : myTurn ? ("your-turn" as const) : ("waiting" as const),
        choosing: m.proposed_game !== null && m.proposed_by !== userId,
        endsSoon: soon.has(m.id),
        unread: unreadByMatch.get(m.id) ?? 0,
      };
    }),
    connections: connected.map((c) => ({
      matchId: c.match_id,
      userId: other(c.user_1_id, c.user_2_id),
      vertical: c.vertical,
      name: nameById.get(other(c.user_1_id, c.user_2_id))!,
      unread: unreadByMatch.get(c.match_id) ?? 0,
    })),
  };
}
