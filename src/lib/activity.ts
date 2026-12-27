import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type Admin = ReturnType<typeof createAdminClient>;

export const MATCH_HOURS = 72;
export const hoursFromNow = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

// Closes matches whose time is up, including early because someone it was
// waiting on stopped showing up. Returns false if the check itself failed.
export async function closeStaleMatches(supabase: Admin, matchId?: string): Promise<boolean> {
  let query = supabase.from("match_deadlines").select("match_id").lt("ends_at", new Date().toISOString()).order("ends_at");
  if (matchId) query = query.eq("match_id", matchId);
  const { data: due, error } = await query;
  if (error) return false;
  if (due.length === 0) return true;
  const ids = due.slice(0, 200).map((d) => d.match_id);
  const { error: failed } = await supabase.from("matches").update({ status: "expired" }).in("id", ids).eq("status", "active");
  return !failed;
}

// Records that someone is here, at most every ten minutes. Anything that ended
// while they were away is closed first, so coming back can't revive it.
export async function touchActive(supabase: Admin, userId: string) {
  const cutoff = hoursFromNow(-1 / 6);
  const { data: user } = await supabase.from("users").select("last_active_at").eq("id", userId).maybeSingle();
  if (!user || new Date(user.last_active_at) > new Date(cutoff)) return;
  if (!(await closeStaleMatches(supabase))) return;
  await supabase.from("users").update({ last_active_at: new Date().toISOString() }).eq("id", userId);
}
