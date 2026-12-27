import { redirect } from "next/navigation";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { isLiveVertical } from "@/lib/verticals";
import { VerticalPicker } from "./vertical-picker";

export default async function OnboardingVerticalPage({ searchParams }: { searchParams: Promise<{ vertical?: string }> }) {
  const { vertical } = await searchParams;
  const preselected = isLiveVertical(vertical) ? vertical : null;
  const { profile, enrollments, biz, nextStep } = await getOnboarding(await pageUserId());
  if (nextStep === "/onboarding/profile") redirect(preselected ? `${nextStep}?vertical=${preselected}` : nextStep);

  return (
    <VerticalPicker
      onboarding={nextStep !== null}
      preselected={preselected}
      hasGender={Boolean(profile?.gender)}
      biz={biz}
      joined={enrollments.map(({ vertical, intent, seeking }) => ({ vertical, intent, seeking }))}
    />
  );
}
