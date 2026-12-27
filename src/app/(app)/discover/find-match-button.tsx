"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { findMatch } from "@/app/actions/discover";
import type { LiveVertical } from "@/lib/types";

export function FindMatchButton({ vertical, label }: { vertical: LiveVertical; label: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    const result = await findMatch(vertical);
    setPending(false);

    if (result?.error) {
      setError(result.error);
      return;
    }
    if (result?.matchId) router.push(`/play/${result.matchId}`);
  }

  return (
    <div className="flex flex-col items-start sm:items-end gap-2 sm:max-w-56">
      <Button
        onClick={handleClick}
        disabled={pending}
        className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 px-6"
      >
        {pending ? "Finding someone…" : label}
      </Button>
      {error && <p role="status" className="text-sm text-[#6b6057] sm:text-right">{error}</p>}
    </div>
  );
}
