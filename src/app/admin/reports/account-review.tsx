"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { reviewAccount, type listAccountsToReview } from "@/app/actions/safety";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Account = Awaited<ReturnType<typeof listAccountsToReview>>[number];

export function AccountReview({ account }: { account: Account }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const needsReview = account.blocks >= 2;

  async function decide(decision: "clear" | "pause") {
    setPending(true);
    const result = await reviewAccount(account.id, decision);
    setPending(false);
    setError(result.error ?? null);
    router.refresh();
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] p-5 gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-[#2d1a0e]">{account.name}</p>
        <Badge variant={needsReview && !account.paused ? "default" : "secondary"}>{account.paused ? "Paused" : needsReview ? "Needs review" : "Flagged"}</Badge>
      </div>
      <p className="text-sm text-[#6b6057]">{account.email} · blocked by {account.blocks} {account.blocks === 1 ? "person" : "people"} since last cleared</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => decide("clear")} className="rounded-full border-[#e0d8ce]">{account.paused ? "Unpause and clear" : "Clear"}</Button>
        {!account.paused && <Button size="sm" variant="destructive" disabled={pending} onClick={() => decide("pause")} className="rounded-full">Pause account</Button>}
      </div>
    </Card>
  );
}
