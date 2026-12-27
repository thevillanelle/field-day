"use client";

import Link from "next/link";
import { useState } from "react";
import { savePreferences } from "@/app/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { GAMES_SEED } from "@/lib/games-data";
import { DETAILS, WHEN_OPTIONS, type Visibility, type When } from "@/lib/visibility";

const SELECT = "h-9 rounded-lg border border-[#e0d8ce] bg-white px-2.5 text-sm";

export function PreferencesForm(props: { visibility: Visibility; defaultGame: string | null; nearby: boolean; hasCity: boolean }) {
  const [visibility, setVisibility] = useState(props.visibility);
  const [defaultGame, setDefaultGame] = useState(props.defaultGame ?? "");
  const [nearby, setNearby] = useState(props.nearby);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    const result = await savePreferences({ visibility, defaultGame: defaultGame || null, nearby });
    setPending(false);
    setMessage(result.error ? { ok: false, text: result.error } : { ok: true, text: "Saved." });
  }

  return (
    <form onSubmit={save} onChange={() => setMessage(null)} className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-bold text-[#2d1a0e]">What matches see</h2>
          <p className="text-sm text-[#6b6057]">They always see the name you picked. Choose when they see the rest.</p>
        </div>
        <Card className="rounded-2xl border border-[#e0d8ce] px-5 py-2 gap-0 divide-y divide-[#f0ece4]">
          {DETAILS.map((d) => (
            <div key={d.id} className="flex items-center justify-between gap-3 py-2.5">
              <Label htmlFor={`see-${d.id}`}>{d.label}</Label>
              <select id={`see-${d.id}`} value={visibility[d.id]} onChange={(e) => setVisibility({ ...visibility, [d.id]: e.target.value as When })} className={SELECT}>
                {WHEN_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
          ))}
        </Card>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-bold text-[#2d1a0e]">Games and matching</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="default-game">My go-to game</Label>
          <select id="default-game" value={defaultGame} onChange={(e) => setDefaultGame(e.target.value)} className={`${SELECT} self-start`}>
            <option value="">Suggest one for us</option>
            {GAMES_SEED.filter((g) => g.is_native).map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
          </select>
          <p className="text-xs text-[#6b6057]">We&apos;ll offer it to new matches. They can say yes or suggest their own.</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-2 text-sm font-medium text-[#2d1a0e]">
            <input type="checkbox" checked={nearby} disabled={!props.hasCity && !nearby} onChange={(e) => setNearby(e.target.checked)} />
            Match me with people nearby
          </label>
          <p className="text-xs text-[#6b6057]">
            {props.hasCity
              ? "Only with people in your city who turned this on too. We never know or share your address."
              : <><Link href="/onboarding/profile" className="text-[#3a7d44] underline underline-offset-2">Add your city</Link> to turn this on.</>}
          </p>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 px-6">{pending ? "Saving…" : "Save choices"}</Button>
        {message && <p role={message.ok ? "status" : "alert"} className={`text-sm ${message.ok ? "text-[#2e6337]" : "text-red-700"}`}>{message.text}</p>}
      </div>
    </form>
  );
}
