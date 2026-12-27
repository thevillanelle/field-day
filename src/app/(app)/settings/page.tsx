import Link from "next/link";
import { cityKey } from "@/lib/city";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { listPastPlayers } from "@/app/actions/safety";
import { SafetyMenu } from "@/components/safety-menu";
import { VerticalBadge } from "@/components/vertical-badge";
import { readVisibility } from "@/lib/visibility";
import { PreferencesForm } from "./preferences-form";
import { DeleteAccount, FieldList } from "./settings-forms";

export default async function SettingsPage() {
  const userId = await pageUserId();
  const [{ profile, enrollments }, past] = await Promise.all([getOnboarding(userId), listPastPlayers()]);

  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-[#2d1a0e]">Settings</h1>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-[#2d1a0e]">My fields</h2>
        <FieldList joined={enrollments.map((e) => e.vertical)} />
      </section>

      {profile && (
        <PreferencesForm visibility={readVisibility(profile.visibility)} defaultGame={profile.default_game} nearby={profile.nearby} hasCity={Boolean(cityKey(profile.location))} />
      )}

      {past.length > 0 && (
        <section className="flex flex-col gap-3">
          <div>
            <h2 className="font-bold text-[#2d1a0e]">People you&apos;ve played</h2>
            <p className="text-sm text-[#6b6057]">If someone made you uncomfortable, you can still tell us after a match is gone.</p>
          </div>
          <details>
            <summary className="cursor-pointer text-sm font-medium text-[#3a7d44]">Show past matches</summary>
            <ul className="mt-3 flex flex-col divide-y divide-[#f0ece4]">
              {past.map((p) => (
                <li key={p.matchId} className="flex flex-col items-start gap-2 py-3">
                  <span className="flex items-center gap-2 font-medium text-[#2d1a0e]"><VerticalBadge vertical={p.vertical} /> {p.name}</span>
                  <SafetyMenu matchId={p.matchId} partnerFirstName={p.name} />
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}

      <section className="flex flex-col gap-2 text-sm">
        <h2 className="font-bold text-base text-[#2d1a0e]">Profile and privacy</h2>
        <Link href={`/profile/${userId}`} className="text-[#3a7d44] underline underline-offset-2">My profile</Link>
        <Link href="/privacy" className="text-[#3a7d44] underline underline-offset-2">Privacy Policy</Link>
        <Link href="/terms" className="text-[#3a7d44] underline underline-offset-2">Terms of Service</Link>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-[#2d1a0e]">Delete my account</h2>
        <DeleteAccount />
      </section>
    </div>
  );
}
