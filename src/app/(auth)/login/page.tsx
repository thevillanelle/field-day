"use client";

import { signIn } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Suspense } from "react";
import { isLiveVertical, verticalMeta } from "@/lib/verticals";

const DEV_SIGN_IN = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_BYPASS === "true";
const TEST_PLAYERS = ["new", "friend1", "friend2", "biz1", "biz2", "dating1", "dating2", "admin"];

function LoginForm() {
  const params = useSearchParams();
  const requested = params.get("vertical");
  const vertical = isLiveVertical(requested) ? verticalMeta(requested) : null;
  const callbackUrl = vertical ? `/onboarding/vertical?vertical=${vertical.id}` : (params.get("callbackUrl") ?? "/dashboard");
  const failed = params.get("error");

  const handleGoogleSignIn = () => {
    signIn("google", { callbackUrl });
  };

  return (
    <div className="min-h-screen bg-[#faf8f3] flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-sm flex flex-col items-center gap-8">
        {/* Logo */}
        <div className="text-center">
          <h1 className="text-3xl font-bold text-[#2d1a0e]">Field Day</h1>
          <p className="text-[#6b6057] mt-2 text-sm">
            {vertical
              ? `${vertical.emoji} ${vertical.label}. ${vertical.tagline}`
              : "Play first. Connect after."}
          </p>
        </div>

        {/* Sign in card */}
        <div className="w-full bg-white rounded-2xl border border-[#e0d8ce] p-8 shadow-sm flex flex-col gap-4">
          <p className="text-[#2d1a0e] font-medium text-center">
            Sign in to play
          </p>
          {failed && (
            <p role="alert" className="text-sm text-red-700 text-center">
              We couldn&apos;t sign you in. Try again in a moment.
            </p>
          )}
          <Button
            onClick={handleGoogleSignIn}
            variant="outline"
            className="w-full h-12 rounded-xl border-[#e0d8ce] flex gap-3 items-center justify-center font-medium"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z" fill="#4285F4"/>
              <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z" fill="#34A853"/>
              <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z" fill="#FBBC05"/>
              <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z" fill="#EA4335"/>
            </svg>
            Continue with Google
          </Button>
          <p className="text-xs text-center text-[#6b6057]">
            By signing in you agree to our{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-[#2d1a0e]">
              Terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-[#2d1a0e]">
              Privacy Policy
            </Link>
            . You must be 18+ to join.
          </p>
        </div>

        {DEV_SIGN_IN && (
          <div className="text-xs text-[#6b6057] flex flex-wrap justify-center gap-x-3 gap-y-1">
            Test players (local only):
            {TEST_PLAYERS.map((p) => (
              <a key={p} href={`/api/dev-preview?as=${p}@fieldday.test`} className="underline underline-offset-2">{p}</a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
