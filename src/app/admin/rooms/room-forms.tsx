"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { closeRoom, createRoom } from "@/app/actions/rooms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LiveVertical } from "@/lib/types";
import { VERTICALS } from "@/lib/verticals";

export function NewRoom() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [vertical, setVertical] = useState<LiveVertical>("friends");
  const [hours, setHours] = useState("6");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const result = await createRoom({ name, vertical, hours: Number(hours) });
    setPending(false);
    setError(result.error ?? null);
    if (!result.error) setName("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="room-name">Event name</Label>
        <Input id="room-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="border-[#e0d8ce] bg-white" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="room-field">Field</Label>
        <select id="room-field" value={vertical} onChange={(e) => setVertical(e.target.value as LiveVertical)} className="h-8 rounded-lg border border-[#e0d8ce] bg-white px-2.5 text-sm">
          {VERTICALS.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="room-hours">Hours open</Label>
        <Input id="room-hours" type="number" min={1} max={336} required value={hours} onChange={(e) => setHours(e.target.value)} className="w-24 border-[#e0d8ce] bg-white" />
      </div>
      <Button type="submit" disabled={pending} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white px-5">Open a room</Button>
      {error && <p role="alert" className="w-full text-sm text-red-700">{error}</p>}
    </form>
  );
}

export function CloseRoom({ roomId }: { roomId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await closeRoom(roomId);
        setPending(false);
        router.refresh();
      }}
      className="rounded-full border-[#e0d8ce]"
    >
      Close room
    </Button>
  );
}
