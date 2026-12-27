"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { joinRoom, leaveRoom } from "@/app/actions/rooms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function JoinRoom() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const result = await joinRoom(code);
    setPending(false);
    if (result.error) return setError(result.error);
    setCode("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <Label htmlFor="room-code" className="font-normal text-[#6b6057]">At an event? Enter its code to play with the people there.</Label>
      <div className="flex gap-2">
        <Input id="room-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} autoComplete="off" autoCapitalize="characters" className="max-w-40 border-[#e0d8ce] bg-white tracking-widest" />
        <Button type="submit" disabled={pending || !code.trim()} variant="outline" className="rounded-full border-[#cfc5b8] px-5">Join room</Button>
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}

export function LeaveRoom({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await leaveRoom(roomId);
        setPending(false);
        router.refresh();
      }}
      className="text-sm text-[#6b6057] underline underline-offset-2"
    >
      Leave room
    </button>
  );
}
