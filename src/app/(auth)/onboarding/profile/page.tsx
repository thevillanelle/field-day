import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { isLiveVertical } from "@/lib/verticals";
import { ProfileForm } from "./profile-form";

export default async function OnboardingProfilePage({ searchParams }: { searchParams: Promise<{ vertical?: string }> }) {
  const { vertical } = await searchParams;
  const { profile, nextStep } = await getOnboarding(await pageUserId());
  const next = isLiveVertical(vertical) ? `/onboarding/vertical?vertical=${vertical}` : null;
  return <ProfileForm profile={profile} editing={!nextStep} next={next ?? (nextStep ? "/onboarding/vertical" : "/dashboard")} />;
}
