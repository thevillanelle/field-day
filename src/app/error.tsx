"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function Error({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => console.error(error), [error]);

  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <h1 className="text-xl font-bold">That didn&apos;t load</h1>
      <p className="text-sm text-[#6b6057]">Something went wrong on our side. Your games and notes are safe.</p>
      <Button onClick={() => unstable_retry()} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 px-6">Try again</Button>
    </main>
  );
}
