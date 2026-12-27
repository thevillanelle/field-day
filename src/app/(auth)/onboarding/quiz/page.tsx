import { redirect } from "next/navigation";
import { getOnboarding } from "@/lib/onboarding";
import { cleanAnswers, coreDone, extrasLeft } from "@/lib/quiz";
import { pageUserId } from "@/lib/session";
import { Quiz } from "./quiz";

export default async function OnboardingQuizPage({ searchParams }: { searchParams: Promise<{ more?: string }> }) {
  const { more } = await searchParams;
  const { profile } = await getOnboarding(await pageUserId());
  if (!profile) redirect("/onboarding/profile");
  const saved = cleanAnswers(profile.quiz_answers);
  return <Quiz saved={saved} startWithMore={more === "1" && coreDone(saved) && extrasLeft(saved).length > 0} />;
}
