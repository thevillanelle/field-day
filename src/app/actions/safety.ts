"use server";

import { auth } from "@/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAdminEmail } from "@/lib/admin";
import { getMatchAccess } from "@/lib/match-access";
import { REPORT_REASONS, REPORT_STATUSES } from "@/lib/report-options";
import type { DbFieldNote, DbReport } from "@/lib/types";

type Access = NonNullable<Awaited<ReturnType<typeof getMatchAccess>>>;
const GONE = "This match isn't available anymore.";
const RETRY = "That didn't save. Try again.";

async function blockPair({ supabase, userId, otherUserId }: Access) {
  const { error } = await supabase
    .from("blocks")
    .upsert({ blocker_id: userId, blocked_id: otherUserId }, { onConflict: "blocker_id,blocked_id" });
  if (error) return { error: RETRY };

  // Ends every active match between the two, in any vertical, and drops the
  // connection. getMatchAccess keeps both out of old matches and notes.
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
