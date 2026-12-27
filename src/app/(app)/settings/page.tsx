import Link from "next/link";
import { getOnboarding } from "@/lib/onboarding";
import { pageUserId } from "@/lib/session";
import { DeleteAccount, FieldList } from "./settings-forms";

export default async function SettingsPage() {
  const userId = await pageUserId();
  const { enrollments } = await getOnboarding(userId);

  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 flex flex-col gap-8">
      <h1 className="text-2xl font-bold text-[#2d1a0e]">Settings</h1>

      <section className="flex flex-col gap-3">
        <h2 className="font-bold text-[#2d1a0e]">My fields</h2>
        <FieldList joined={enrollments.map((e) => e.vertical)} />
      </section>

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
