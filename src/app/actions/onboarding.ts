"use server";

import { signOut } from "@/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { cityKey } from "@/lib/city";
import { detectContactInfo } from "@/lib/contact-info";
import { GAMES_SEED } from "@/lib/games-data";
import { getOnboarding } from "@/lib/onboarding";
import { INDUSTRIES, INTERESTS, MAX_INTERESTS, MIN_AGE, SEEKING_OPTIONS } from "@/lib/profile-options";
import { cleanAnswers, coreDone, vibeFrom } from "@/lib/quiz";
import { requireUserId } from "@/lib/session";
import type { LiveVertical } from "@/lib/types";
import { isLiveVertical, verticalMeta } from "@/lib/verticals";
import { readVisibility } from "@/lib/visibility";

const NO_CONTACT = "Keep phone numbers, emails, links and handles out of your profile. You can swap those once you connect.";

const text = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max) : "") || null;

export async function saveProfile(formData: FormData) {
  const userId = await requireUserId();

  const age = Number(formData.get("age"));
  if (!Number.isInteger(age) || age < 1 || age > 120) return { error: "Enter your age as a whole number." };
  if (age < MIN_AGE) return { error: `You must be at least ${MIN_AGE} to use Field Day.` };

  const bio = text(formData.get("bio"), 300);
  const displayName = text(formData.get("displayName"), 40);
  if (!displayName) return { error: "Pick a name for other players to see." };
  if ([bio, displayName].some((t) => t && detectContactInfo(t).length > 0)) return { error: NO_CONTACT };

  const choice = text(formData.get("gender"), 60);
  const gender = choice === "self-described" ? text(formData.get("genderText"), 60) : choice;
  const interests = formData.getAll("interests").filter((i): i is string => INTERESTS.includes(String(i))).slice(0, MAX_INTERESTS);

  const location = text(formData.get("location"), 80);
  const { error } = await createAdminClient()
    .from("profiles")
    .upsert(
      // No city, no nearby matching.
      { user_id: userId, display_name: displayName, age, bio, gender, interests, location, ...(cityKey(location) ? {} : { nearby: false }), updated_at: new Date().toISOString() },
      { onConflict: "user_id" }
    );
  if (error) return { error: "We couldn't save that. Try again in a moment." };

  return { success: true };
}

export interface EnrollmentInput {
  intent: string;
  seeking?: string[];
  biz?: { headline: string; industry: string; company?: string };
}

export async function enrollVertical(vertical: LiveVertical, input: EnrollmentInput) {
  const userId = await requireUserId();
  if (!isLiveVertical(vertical)) return { error: "Pick Friends, Biz or Dating." };
  if (!verticalMeta(vertical).intents.some((i) => i.id === input.intent)) return { error: "Tell us what you're here for." };

  const { profile } = await getOnboarding(userId);
  // Re-check age here too: this action can be called without the profile step.
  if (!profile?.age || profile.age < MIN_AGE) return { error: "Finish your profile first." };

  const supabase = createAdminClient();
  let seeking: string[] = [];

  if (vertical === "dating") {
    if (!profile.gender) return { error: "Add your gender to your profile first, so we only match you with people looking for you." };
    seeking = SEEKING_OPTIONS.map((o) => o.id as string).filter((id) => input.seeking?.includes(id));
    if (seeking.length === 0) return { error: "Let us know who you'd like to meet." };
  }

  if (vertical === "biz") {
    const headline = text(input.biz?.headline, 80);
    const company = text(input.biz?.company, 80);
    if (!headline) return { error: "Add a line about what you do." };
    if (!input.biz || !INDUSTRIES.includes(input.biz.industry)) return { error: "Pick your industry." };
    if (detectContactInfo(headline).length > 0) return { error: NO_CONTACT };

    const { error } = await supabase
      .from("biz_profiles")
      .upsert(
        { user_id: userId, headline, industry: input.biz.industry, company, updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
    if (error) return { error: "We couldn't save that. Try again in a moment." };
  }

  const { error } = await supabase
    .from("vertical_enrollments")
    .upsert({ user_id: userId, vertical, intent: input.intent, seeking, status: "active" }, { onConflict: "user_id,vertical" });
  if (error) return { error: "We couldn't save that. Try again in a moment." };

  return { success: true, next: profile.vibe_type ? "/discover" : "/onboarding/quiz" };
}

export async function leaveVertical(vertical: LiveVertical) {
  const userId = await requireUserId();
  if (!isLiveVertical(vertical)) return { error: "Unknown field." };
  const supabase = createAdminClient();

  const { error } = await supabase.from("vertical_enrollments").delete().eq("user_id", userId).eq("vertical", vertical);
  if (error) return { error: "We couldn't do that. Try again in a moment." };

  // Free the other player instead of leaving them waiting on someone who left.
  await supabase
    .from("matches")
    .update({ status: "completed", left_by: userId })
    .eq("vertical", vertical)
    .eq("status", "active")
    .or(`player_1_id.eq.${userId},player_2_id.eq.${userId}`);
  return { success: true };
}

export async function deleteAccount(confirmation: string) {
  const userId = await requireUserId();
  if (confirmation.trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  const { error } = await createAdminClient().from("users").delete().eq("id", userId);
  if (error) return { error: "We couldn't delete your account. Try again in a moment." };
  await signOut({ redirectTo: "/" });
}

// Saves whatever was answered on top of earlier answers, so someone can retake
// the main questions without losing the optional ones.
export async function saveQuiz(answers: Record<string, string>) {
  const userId = await requireUserId();
  const { profile } = await getOnboarding(userId);
  if (!profile) return { error: "Finish your profile first." };

  const all = { ...cleanAnswers(profile.quiz_answers), ...cleanAnswers(answers) };
  if (!coreDone(all)) return { error: "Answer every question to get your vibe." };
  const vibeType = vibeFrom(all);

  const { error } = await createAdminClient().from("profiles").update({ vibe_type: vibeType, quiz_answers: all }).eq("user_id", userId);
  if (error) return { error: "We couldn't save that. Try again in a moment." };
  return { success: true, vibeType };
}

export interface Preferences {
  visibility: Record<string, string>;
  defaultGame: string | null;
  nearby: boolean;
}

export async function savePreferences(input: Preferences) {
  const userId = await requireUserId();
  const { profile } = await getOnboarding(userId);
  if (!profile) return { error: "Finish your profile first." };
  if (input.nearby && !cityKey(profile.location)) return { error: "Add your city to your profile to be matched nearby." };

  const { error } = await createAdminClient()
    .from("profiles")
    .update({
      visibility: readVisibility(input.visibility),
      default_game: GAMES_SEED.some((g) => g.is_native && g.slug === input.defaultGame) ? input.defaultGame : null,
      nearby: input.nearby === true,
    })
    .eq("user_id", userId);
  return error ? { error: "We couldn't save that. Try again in a moment." } : { success: true };
}
