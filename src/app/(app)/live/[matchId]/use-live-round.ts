"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

type Picks<T> = Record<string, T>;
const REVEAL_MS = 1600;

// Keeps two players in step over a realtime channel. Every message carries
// all of the sender's picks so far, keyed by prompt, plus the picks they have
// seen from the other side. A message that lands early, late or twice can't
// leave the two screens waiting on each other, and someone who reloads gets
// their own picks back from their partner. The first pick for a prompt stands.
export function useLiveRound<T>(token: string, slug: string, userId: string, promptIds: string[]) {
  const [connected, setConnected] = useState(true);
  const [partnerPresent, setPartnerPresent] = useState(false);
  const [mine, setMine] = useState<Picks<T>>({});
  const [theirs, setTheirs] = useState<Picks<T>>({});
  const [step, setStep] = useState(0);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedRef = useRef(false);
  const mineRef = useRef<Picks<T>>({});
  const theirsRef = useRef<Picks<T>>({});
  const idsRef = useRef(promptIds);

  const share = useCallback(
    (reply: boolean) => {
      // Anything picked while offline goes out with the next presence sync.
      if (!joinedRef.current) return;
      channelRef.current?.send({
        type: "broadcast",
        event: "picks",
        payload: { from: userId, picks: mineRef.current, seen: theirsRef.current, reply },
      });
    },
    [userId]
  );

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase.channel(`live:${token}:${slug}`, { config: { presence: { key: userId } } });
    channelRef.current = channel;

    channel
      .on("presence", { event: "sync" }, () => {
        const here = Object.keys(channel.presenceState()).some((key) => key !== userId);
        setPartnerPresent(here);
        if (here) share(true);
      })
      .on("broadcast", { event: "picks" }, ({ payload }) => {
        if (payload.from === userId) return;
        theirsRef.current = { ...payload.picks, ...theirsRef.current };
        setTheirs(theirsRef.current);
        if (Object.keys(payload.seen).some((id) => !(id in mineRef.current))) {
          mineRef.current = { ...mineRef.current, ...payload.seen };
          setMine(mineRef.current);
          const next = idsRef.current.findIndex((id) => !(id in mineRef.current && id in theirsRef.current));
          setStep(next === -1 ? idsRef.current.length : next);
        }
        // They just joined or came back, so they need mine.
        if (payload.reply) share(false);
      })
      .subscribe(async (status) => {
        joinedRef.current = status === "SUBSCRIBED";
        setConnected(joinedRef.current);
        if (status === "SUBSCRIBED") await channel.track({ userId });
      });

    return () => {
      joinedRef.current = false;
      supabase.removeChannel(channel);
    };
  }, [token, slug, userId, share]);

  const promptId = promptIds[step];
  const revealed = promptId !== undefined && promptId in mine && promptId in theirs;

  useEffect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => setStep((s) => s + 1), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [revealed, step]);

  const pick = useCallback(
    (value: T) => {
      if (promptId === undefined || promptId in mineRef.current) return;
      mineRef.current = { ...mineRef.current, [promptId]: value };
      setMine(mineRef.current);
      share(false);
    },
    [promptId, share]
  );

  return {
    connected,
    partnerPresent,
    step,
    finished: step >= promptIds.length,
    myPick: promptId === undefined ? undefined : mine[promptId],
    // Hidden until both have chosen.
    theirPick: revealed ? theirs[promptId] : undefined,
    revealed,
    pick,
    mine,
    theirs,
  };
}
