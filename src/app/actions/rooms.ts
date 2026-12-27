"use server";

import { auth } from "@/auth";
import { isAdminEmail } from "@/lib/admin";
import { cleanRoomCode, newRoomCode, roomClosed } from "@/lib/rooms";
import { requireUserId } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { DbEvent, LiveVertical } from "@/lib/types";
import { isLiveVertical } from "@/lib/verticals";

const RETRY = "That didn't save. Try again.";

export async function joinRoom(rawCode: string): Promise<{ roomId?: string; error?: string }> {
  const userId = await requireUserId();
  const supabase = createAdminClient();
  const code = cleanRoomCode(rawCode);
  if (!code) return { error: "Enter the code for your room." };

  const { data: room } = await supabase.from("events").select("*").eq("join_code", code).maybeSingle<DbEvent>();
  if (!room || roomClosed(room)) return { error: "We couldn't find an open room with that code." };

  const { error } = await supabase.from("registrations").upsert({ event_id: room.id, user_id: userId }, { onConflict: "event_id,user_id" });
  return error ? { error: RETRY } : { roomId: room.id };
}

export async function leaveRoom(roomId: string) {
  const userId = await requireUserId();
  const { error } = await createAdminClient().from("registrations").delete().eq("event_id", roomId).eq("user_id", userId);
  return error ? { error: RETRY } : { success: true };
}

// The open rooms someone is in. Who else is there is never listed.
export async function myRooms(): Promise<{ id: string; name: string; vertical: LiveVertical }[]> {
  const userId = await requireUserId();
  const supabase = createAdminClient();
  const { data: joined } = await supabase.from("registrations").select("event_id").eq("user_id", userId);
  if (!joined?.length) return [];
  const { data: rooms } = await supabase.from("events").select("*").in("id", joined.map((j) => j.event_id)).returns<DbEvent[]>();
  return (rooms ?? []).filter((r) => !roomClosed(r)).map((r) => ({ id: r.id, name: r.name, vertical: r.vertical }));
}

// ─── Admin ──────────────────────────────────────────────────────────────

async function requireAdmin() {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) throw new Error("Not authorized");
  return createAdminClient();
}

export async function listRooms() {
  const supabase = await requireAdmin();
  const { data: rooms } = await supabase.from("events").select("*").order("created_at", { ascending: false }).returns<DbEvent[]>();
  return (rooms ?? []).map((r) => ({ id: r.id, name: r.name, vertical: r.vertical, code: r.join_code, endsAt: r.play_window_end, closed: roomClosed(r) }));
}

export async function createRoom(input: { name: string; vertical: LiveVertical; hours: number }) {
  const supabase = await requireAdmin();
  const name = String(input.name ?? "").trim().slice(0, 80);
  if (!name) return { error: "Give the room a name." };
  if (!isLiveVertical(input.vertical)) return { error: "Pick Friends, Biz or Dating." };
  if (!Number.isInteger(input.hours) || input.hours < 1 || input.hours > 336) return { error: "Keep it open for between 1 hour and 14 days." };

  const { error } = await supabase.from("events").insert({
    name,
    vertical: input.vertical,
    status: "open",
    join_code: newRoomCode(),
    play_window_end: new Date(Date.now() + input.hours * 3_600_000).toISOString(),
  });
  return error ? { error: RETRY } : { success: true };
}

export async function closeRoom(roomId: string) {
  const supabase = await requireAdmin();
  const { error } = await supabase.from("events").update({ status: "closed" }).eq("id", roomId);
  return error ? { error: RETRY } : { success: true };
}
