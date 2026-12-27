import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#faf8f3] px-6 py-12">
      <div className="max-w-2xl mx-auto flex flex-col gap-6">
        <Link href="/" className="text-sm text-[#3a7d44] underline underline-offset-2">
          ← Field Day
        </Link>
        <h1 className="text-2xl font-bold text-[#2d1a0e]">Privacy Policy</h1>
        <p className="text-sm text-[#6b6057]">Last updated: this is an early build — expect changes.</p>

        <div className="flex flex-col gap-4 text-sm text-[#2d1a0e] leading-relaxed">
          <section>
            <h2 className="font-bold mb-1">What we collect</h2>
            <p>
              When you sign in with Google, we receive your name, email address, and profile photo. We store what
              you add to your profile (the name you go by, bio, age, city, gender, interests, quiz answers, and your headline,
              industry and company if you join Biz), the matches, game results, and field notes generated as you use the
              app, any event rooms you join, and when you were last here, so a match isn&apos;t left waiting.
            </p>
          </section>

          <section>
            <h2 className="font-bold mb-1">What we don&apos;t do</h2>
            <p>
              We don&apos;t sell your data. A match sees the name you picked, never the full name on your Google account.
              For everything else (photo, bio, interests, city, vibe type, age, gender, and your work details in Biz) you
              choose in Settings whether matches see it right away, after you&apos;ve finished a game together, or never.
              Age and gender are never shown unless you turn them on.
            </p>
          </section>

          <section>
            <h2 className="font-bold mb-1">How matching uses your data</h2>
            <p>
              Your profile and the preferences you set in each field are used to find and score compatible matches. For Dating, who
              you&apos;re matched with is filtered by the preferences you set — we never match outside
              what you&apos;ve told us you&apos;re looking for. Nearby matching is off until you turn it on, and uses only the
              city you typed. We don&apos;t track your location.
            </p>
          </section>

          <section>
            <h2 className="font-bold mb-1">Reports and safety</h2>
            <p>
              If you report or block someone, we store that so our team can review it. We don&apos;t tell the other
              person. An account that several people block is looked at by a person and may be paused. Field notes are checked automatically for contact details like phone numbers and
              links. Those notes are still delivered, and our team can review them to catch scams.
            </p>
          </section>

          <section>
            <h2 className="font-bold mb-1">Your data, your control</h2>
            <p>You can update your profile at any time, and delete your account and data yourself in Settings. If you were part of a safety report, we keep the report without your account attached.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
