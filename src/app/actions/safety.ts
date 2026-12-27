"use server";

import { auth } from "@/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/admin";
import { getMatchAccess } from "@/lib/match-access";
import { REPORT_REASONS, REPORT_STATUSES } from "@/lib/report-options";
import { requireUserId } from "@/lib/session";
import type { DbFieldNote, DbReport, DbUser, LiveVertical } from "@/lib/types";
import { playerName } from "@/lib/visibility";

type Access = NonNullable<Awaited<ReturnType<typeof getMatchAccess>>>;
const GONE = "This match isn't available anymore.";
const RETRY = "That didn't save. Try again.";

async function blockPair({ supabase, userId, otherUserId }: Access) {
  const { error } = await supabase
    .from("blocks")
    .upsert({ blocker_id: userId, blocked_id: otherUserId }, { onConflict: "blocker_id,blocked_id" });
  if (error) return { error: RETRY };

  // Ends every active match between the two, in any vertical, and drops the
  // connection. getMatchAccess keeps both out of old matches and notes. The
  // blocked person sees what they'd see if the match had simply run out.
  const pair = [userId, otherUserId];
  await Promise.all([
    supabase.from("matches").update({ status: "expired" }).in("player_1_id", pair).in("player_2_id", pair).eq("status", "active"),
    supabase.from("connections").delete().in("user_1_id", pair).in("user_2_id", pair),
  ]);
  return { success: true };
}

export async function reportUser(matchId: string, reason: string, details: string, alsoBlock: boolean) {
  if (!REPORT_REASONS.includes(reason)) return { error: "Choose a reason." };
  const access = await getMatchAccess(matchId);
  if (!access) return { error: GONE };

  const { error } = await access.supabase.from("reports").insert({
    reporter_id: access.userId,
    reported_user_id: access.otherUserId,
    match_id: matchId,
    reason,
    details: details.trim().slice(0, 1000) || null,
  });
  if (error) return { error: RETRY };
  return alsoBlock ? blockPair(access) : { success: true };
}

export async function blockUserFromMatch(matchId: string) {
  const access = await getMatchAccess(matchId);
  return access ? blockPair(access) : { error: GONE };
}

// People from matches that are over, so someone who vanished can still be
// reported. It lists every ending alike and never says how one ended.
export async function listPastPlayers(): Promise<{ matchId: string; name: string; vertical: LiveVertical }[]> {
  const userId = await requireUserId();
  const supabase = createAdminClient();
  const { data: matches } = await supabase
    .from("matches")
    .select("id, player_1_id, player_2_id, vertical")
    .or(`player_1_id.eq.${userId},player_2_id.eq.${userId}`)
    .neq("status", "active")
    .order("created_at", { ascending: false })
    .limit(20);
  if (!matches?.length) return [];

  const other = (m: { player_1_id: string; player_2_id: string }) => (m.player_1_id === userId ? m.player_2_id : m.player_1_id);
  const ids = matches.map(other);
  const [{ data: users }, { data: profiles }] = await Promise.all([
    supabase.from("users").select("id, name").in("id", ids),
    supabase.from("profiles").select("user_id, display_name").in("user_id", ids),
  ]);
  return matches.map((m) => ({
    matchId: m.id,
    vertical: m.vertical,
    name: playerName(profiles?.find((p) => p.user_id === other(m)), users?.find((u) => u.id === other(m))?.name),
  }));
}

// ─── Admin ──────────────────────────────────────────────────────────────

async function requireAdmin() {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) throw new Error("Not authorized");
  return createAdminClient();
}

export async function listReports() {
  const supabase = await requireAdmin();

  const { data: reports } = await supabase
    .from("reports")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<DbReport[]>();

  if (!reports || reports.length === 0) return [];

  const userIds = [...new Set(reports.flatMap((r) => [r.reporter_id, r.reported_user_id]).filter((id) => id !== null))];
  const { data: users } = await supabase.from("users").select("id, name, email").in("id", userIds);
  const userById = new Map((users ?? []).map((u) => [u.id, u]));

  return reports.map((r) => ({
    ...r,
    reporter: userById.get(r.reporter_id ?? "") ?? null,
    reportedUser: userById.get(r.reported_user_id ?? "") ?? null,
  }));
}

export async function updateReportStatus(reportId: string, status: string) {
  const supabase = await requireAdmin();
  if (!REPORT_STATUSES.includes(status)) return { error: "Unknown status." };
  const { error } = await supabase.from("reports").update({ status }).eq("id", reportId);
  if (error) return { error: error.message };
  return { success: true };
}

// Notes that looked like they shared contact details, newest first.
export async function listFlaggedNotes() {
  const supabase = await requireAdmin();
  const { data } = await supabase
    .from("field_notes")
    .select("*")
    .neq("flags", "{}")
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<DbFieldNote[]>();
  if (!data?.length) return [];

  const { data: users } = await supabase.from("users").select("id, name").in("id", [...new Set(data.map((n) => n.from_user_id))]);
  const nameById = new Map((users ?? []).map((u) => [u.id, u.name as string]));
  return data.map((n) => ({
    id: n.id,
    from: nameById.get(n.from_user_id) ?? "Unknown",
    text: String(n.content?.text ?? ""),
    flags: n.flags,
    createdAt: n.created_at,
  }));
}

// One block flags an account; two or more ask for a person to look. Counted by
// different blockers since the last time an admin cleared the account.
export async function listAccountsToReview() {
  const supabase = await requireAdmin();
  const { data: blocks } = await supabase.from("blocks").select("blocked_id, created_at").order("created_at", { ascending: false }).limit(1000);
  const { data: paused } = await supabase.from("users").select("id").not("paused_at", "is", null);
  const ids = [...new Set([...(blocks ?? []).map((b) => b.blocked_id as string), ...(paused ?? []).map((u) => u.id as string)])];
  if (ids.length === 0) return [];

  const { data: users } = await supabase.from("users").select("*").in("id", ids).returns<DbUser[]>();
  return (users ?? [])
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      paused: u.paused_at !== null,
      blocks: (blocks ?? []).filter((b) => b.blocked_id === u.id && (!u.reviewed_at || new Date(b.created_at) > new Date(u.reviewed_at))).length,
    }))
    .filter((u) => u.paused || u.blocks > 0)
    .sort((a, b) => b.blocks - a.blocks);
}

export async function reviewAccount(accountId: string, decision: "clear" | "pause") {
  const supabase = await requireAdmin();
  const now = new Date().toISOString();
  if (decision !== "clear" && decision !== "pause") return { error: "Unknown decision." };

  const { error } = await supabase
    .from("users")
    .update(decision === "pause" ? { paused_at: now } : { reviewed_at: now, paused_at: null })
    .eq("id", accountId);
  if (error) return { error: error.message };

  // Free whoever they were playing.
  if (decision === "pause") {
    await supabase.from("matches").update({ status: "expired" }).eq("status", "active").or(`player_1_id.eq.${accountId},player_2_id.eq.${accountId}`);
  }
  return { success: true };
}
