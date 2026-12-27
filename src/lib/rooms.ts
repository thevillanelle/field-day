import type { DbEvent } from "./types";

// No 0/O, 1/I/L: codes get read off a poster in a dark room.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function newRoomCode(): string {
  let code = "";
  while (code.length < 6) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    // Skipping the leftover range keeps every letter equally likely.
    if (byte < 256 - (256 % ALPHABET.length)) code += ALPHABET[byte % ALPHABET.length];
  }
  return code;
}

export const cleanRoomCode = (raw: unknown) => String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);

export const roomClosed = (room: Pick<DbEvent, "status" | "play_window_end">) =>
  room.status === "closed" || (room.play_window_end !== null && new Date(room.play_window_end) < new Date());
