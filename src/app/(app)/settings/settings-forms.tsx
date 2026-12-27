"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteAccount, leaveVertical } from "@/app/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LiveVertical } from "@/lib/types";
import { VERTICALS } from "@/lib/verticals";

export function FieldList({ joined }: { joined: LiveVertical[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<LiveVertical | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function leave(id: LiveVertical) {
    setPending(true);
    const result = await leaveVertical(id);
    setPending(false);
    setError(result.error ?? null);
    setConfirming(null);
    router.refresh();
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] px-5 py-2 gap-0 divide-y divide-[#f0ece4]">
      {VERTICALS.map((v) => (
        <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <span className="font-medium text-[#2d1a0e]"><span aria-hidden>{v.emoji}</span> {v.label}</span>
          {!joined.includes(v.id) ? (
            <Link href={`/onboarding/vertical?vertical=${v.id}`} className="text-sm font-medium text-[#3a7d44] underline underline-offset-2">Join</Link>
          ) : confirming === v.id ? (
            <span className="flex items-center gap-2 text-sm">
              Any open game ends.
              <Button size="sm" variant="destructive" disabled={pending} onClick={() => leave(v.id)} className="rounded-full">Leave {v.label}</Button>
              <Button size="sm" variant="outline" onClick={() => setConfirming(null)} className="rounded-full">Stay</Button>
            </span>
          ) : (
            <span className="flex gap-4 text-sm">
              <Link href={`/onboarding/vertical?vertical=${v.id}`} className="text-[#3a7d44] underline underline-offset-2">Edit</Link>
              <button type="button" onClick={() => setConfirming(v.id)} className="text-[#6b6057] underline underline-offset-2">Leave</button>
            </span>
          )}
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-red-700 py-2">{error}</p>}
    </Card>
  );
}

export function DeleteAccount() {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit() {
    setPending(true);
    const result = await deleteAccount(text);
    setPending(false);
    if (result?.error) setError(result.error);
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-[#6b6057]">This permanently removes your profile, matches, games, notes and connections. It can&apos;t be undone.</p>
      <Label htmlFor="confirm">Type DELETE to confirm</Label>
      <Input id="confirm" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" className="max-w-60 border-[#e0d8ce] bg-white" />
      {error && <p role="alert" className="text-red-700">{error}</p>}
      <Button variant="destructive" disabled={pending || text.trim().toUpperCase() !== "DELETE"} onClick={submit} className="self-start rounded-full px-5">
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
    </div>
  );
}
