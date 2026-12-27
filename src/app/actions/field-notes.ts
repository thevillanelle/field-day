"use server";

import { detectContactInfo } from "@/lib/contact-info";
import { getMatchAccess } from "@/lib/match-access";
import type { DbFieldNote } from "@/lib/types";
import { playerName } from "@/lib/visibility";

const LOCKED = "Finish the game together to unlock field notes.";

// Play first, connect after: notes open once the pair's game is complete,
// and close when the match does, unless the two connected.
async function getNotesAccess(matchId: string) {
  const access = await getMatchAccess(matchId);
  if (!access || access.closed) return null;
  const { data: session } = await access.supabase.from("game_sessions").select("status").eq("match_id", matchId).maybeSingle();
  return session?.status === "complete" ? access : null;
}

export async function getFieldNotes(matchId: string) {
  const access = await getNotesAccess(matchId);
  if (!access) return { error: LOCKED };
  const { supabase, userId, otherUserId } = access;

  const [{ data: notes }, { data: partner }, { data: partnerProfile }] = await Promise.all([
    supabase.from("field_notes").select("*").eq("match_id", matchId).order("created_at", { ascending: true }).returns<DbFieldNote[]>(),
    supabase.from("users").select("name").eq("id", otherUserId).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("user_id", otherUserId).maybeSingle(),
  ]);

  // Mark anything sent to me as read now that I've opened the thread.
  await supabase.from("field_notes").update({ is_read: true }).eq("match_id", matchId).eq("to_user_id", userId).eq("is_read", false);

  return {
    partnerFirstName: playerName(partnerProfile, partner?.name),
    notes: (notes ?? []).map((n) => ({
      id: n.id,
      mine: n.from_user_id === userId,
      text: typeof n.content?.text === "string" ? n.content.text : "",
      flagged: n.flags.length > 0,
    })),
  };
}

export async function sendFieldNote(matchId: string, text: string) {
  const trimmed = text.trim();
  if (!trimmed) return { error: "Note can't be empty." };
  if (trimmed.length > 500) return { error: "Keep it under 500 characters." };

  const access = await getNotesAccess(matchId);
  if (!access) return { error: LOCKED };

  const { error } = await access.supabase.from("field_notes").insert({
    match_id: matchId,
    from_user_id: access.userId,
    to_user_id: access.otherUserId,
    type: "message",
    content: { text: trimmed },
    flags: detectContactInfo(trimmed),
  });
  return error ? { error: "That didn't send. Try again." } : { success: true };
}
