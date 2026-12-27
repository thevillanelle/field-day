"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { findMatch, type FindOptions } from "@/app/actions/discover";
import type { LiveVertical } from "@/lib/types";

export function FindMatchButton({ vertical, label, options, quiet }: { vertical: LiveVertical; label: string; options?: FindOptions; quiet?: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClick() {
    setPending(true);
    setError(null);
    const result = await findMatch(vertical, options);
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
        variant={quiet ? "outline" : "default"}
        className={`rounded-full h-10 px-6 ${quiet ? "border-[#cfc5b8] bg-white text-[#2d1a0e]" : "bg-[#3a7d44] hover:bg-[#2e6337] text-white"}`}
      >
        {pending ? "Finding someone…" : label}
      </Button>
      {error && <p role="status" className="text-sm text-[#6b6057] sm:text-right">{error}</p>}
    </div>
  );
}
