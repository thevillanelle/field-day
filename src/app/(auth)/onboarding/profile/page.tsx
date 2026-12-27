import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { auth } from "@/auth";
import { isLiveVertical } from "@/lib/verticals";
import { firstName } from "@/lib/visibility";
import { ProfileForm } from "./profile-form";

export default async function OnboardingProfilePage({ searchParams }: { searchParams: Promise<{ vertical?: string }> }) {
  const { vertical } = await searchParams;
  const { profile, nextStep } = await getOnboarding(await pageUserId());
  const next = isLiveVertical(vertical) ? `/onboarding/vertical?vertical=${vertical}` : null;
  const name = profile?.display_name ?? firstName((await auth())?.user?.name);
  return <ProfileForm name={name} profile={profile} editing={!nextStep} next={next ?? (nextStep ? "/onboarding/vertical" : "/dashboard")} />;
}
