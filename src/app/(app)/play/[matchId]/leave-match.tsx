"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { leaveMatch } from "@/app/actions/match";

export function LeaveMatch({ matchId, name, connected }: { matchId: string; name: string; connected: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [never, setNever] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function leave() {
    setPending(true);
    const result = await leaveMatch(matchId, never);
    setPending(false);
    if (result.error) setError(result.error);
    else router.push("/discover");
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-start text-sm text-[#6b6057] underline underline-offset-2 hover:text-[#2d1a0e]">
        {connected ? `Disconnect from ${name}` : "Leave this match"}
      </button>
    );
  }
  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-[#2d1a0e]">
        {`${connected ? `Disconnect from ${name}?` : "Leave this match?"} It disappears for both of you, notes included. ${name} won't get a message about it.`}
      </p>
      <label className="flex items-center gap-2 text-[#2d1a0e]">
        <input type="checkbox" checked={never} onChange={(e) => setNever(e.target.checked)} />
        Never match me with {name} again
      </label>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <div className="flex gap-2">
        <Button size="sm" disabled={pending} onClick={leave} className="rounded-full">{connected ? "Yes, disconnect" : "Yes, leave"}</Button>
        <Button size="sm" variant="outline" onClick={() => setOpen(false)} className="rounded-full border-[#e0d8ce]">Stay</Button>
      </div>
    </div>
  );
}
