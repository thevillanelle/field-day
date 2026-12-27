import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isLiveVertical } from "@/lib/verticals";
import type { DbBizProfile, DbProfile, DbVerticalEnrollment } from "@/lib/types";

export async function getOnboarding(userId: string) {
  const supabase = createAdminClient();
  const [profileRes, rowsRes, bizRes] = await Promise.all([
    supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle<DbProfile>(),
    supabase.from("vertical_enrollments").select("*").eq("user_id", userId).eq("status", "active").returns<DbVerticalEnrollment[]>(),
    supabase.from("biz_profiles").select("*").eq("user_id", userId).maybeSingle<DbBizProfile>(),
  ]);
  // An outage must show the error page, not send someone back through sign-up.
  const error = profileRes.error ?? rowsRes.error ?? bizRes.error;
  if (error) throw new Error(`Couldn't load profile: ${error.message}`);

  const profile = profileRes.data;
  const biz = bizRes.data;
  const enrollments = (rowsRes.data ?? []).filter((e) => isLiveVertical(e.vertical));

  const nextStep = !profile?.age
    ? "/onboarding/profile"
    : enrollments.length === 0
      ? "/onboarding/vertical"
      : !profile.vibe_type
        ? "/onboarding/quiz"
        : null;

  return { profile, enrollments, biz, nextStep };
}
