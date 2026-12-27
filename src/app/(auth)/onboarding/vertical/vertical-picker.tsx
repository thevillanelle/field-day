"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { enrollVertical } from "@/app/actions/onboarding";
import { INDUSTRIES, SEEKING_OPTIONS } from "@/lib/profile-options";
import type { DbBizProfile, LiveVertical } from "@/lib/types";
import { VERTICALS, verticalMeta } from "@/lib/verticals";

interface Props {
  onboarding: boolean;
  preselected: LiveVertical | null;
  hasGender: boolean;
  biz: DbBizProfile | null;
  joined: { vertical: LiveVertical; intent: string | null; seeking: string[] }[];
}

const option = (on: boolean) =>
  `text-left text-sm border transition-colors ${on ? "border-[#3a7d44] bg-[#eef6f0] text-[#2d1a0e]" : "border-[#e0d8ce] text-[#6b6057] hover:border-[#3a7d44]"}`;

export function VerticalPicker({ onboarding, preselected, hasGender, biz, joined }: Props) {
  const [selected, setSelected] = useState(preselected);

  return (
    <div className="min-h-screen bg-[#faf8f3] flex flex-col items-center px-4 sm:px-6 py-12">
      <div className="w-full max-w-3xl flex flex-col gap-6">
        <div>
          {onboarding ? (
            <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44] mb-2">Step 2 of 3</p>
          ) : (
            <Link href="/dashboard" className="text-sm text-[#3a7d44] underline underline-offset-2">Back to Field Day</Link>
          )}
          <h1 className="text-2xl font-bold text-[#2d1a0e] mt-1">Choose your field</h1>
          <p className="text-sm text-[#6b6057] mt-1">Each one is separate. Start with the one you&apos;re here for and add more any time.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {VERTICALS.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={selected === v.id}
              onClick={() => setSelected(v.id)}
              className="text-left rounded-2xl p-5 sm:p-6 border-2 transition-all cursor-pointer"
              style={{ background: v.bg, borderColor: selected === v.id ? v.color : "transparent" }}
            >
              <span className="block text-3xl mb-3" aria-hidden>{v.emoji}</span>
              <span className="block font-bold text-lg text-[#2d1a0e] mb-1">{v.label}</span>
              <span className="block text-sm font-medium" style={{ color: v.color }}>{v.tagline}</span>
              {joined.some((j) => j.vertical === v.id) && <span className="block text-xs text-[#6b6057] mt-2">Joined ✓</span>}
            </button>
          ))}
        </div>

        {selected && (
          <EnrollForm key={selected} vertical={selected} current={joined.find((j) => j.vertical === selected)} hasGender={hasGender} biz={biz} />
        )}
      </div>
    </div>
  );
}

function EnrollForm({ vertical, current, hasGender, biz }: { vertical: LiveVertical; current?: Props["joined"][number]; hasGender: boolean; biz: DbBizProfile | null }) {
  const router = useRouter();
  const meta = verticalMeta(vertical);
  const [intent, setIntent] = useState(current?.intent ?? "");
  const [seeking, setSeeking] = useState<string[]>(current?.seeking ?? []);
  const [work, setWork] = useState({ headline: biz?.headline ?? "", industry: biz?.industry ?? "", company: biz?.company ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (vertical === "dating" && !hasGender) {
    return (
      <Card className="rounded-2xl border border-[#e0d8ce] p-6 gap-3">
        <p className="text-sm text-[#2d1a0e]">Dating only matches people who are looking for each other, so we need your gender first.</p>
        <Link href="/onboarding/profile?vertical=dating" className="text-sm font-medium text-[#3a7d44] underline underline-offset-2">Add it to your profile</Link>
      </Card>
    );
  }

  function toggleSeeking(id: string) {
    setSeeking((prev) => {
      if (prev.includes(id)) return prev.filter((s) => s !== id);
      return id === "everyone" ? ["everyone"] : [...prev.filter((s) => s !== "everyone"), id];
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const result = await enrollVertical(vertical, { intent, seeking, biz: vertical === "biz" ? work : undefined });
    setPending(false);
    if (result.error) return setError(result.error);
    router.push(result.next ?? "/dashboard");
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] p-6">
      <form onSubmit={submit} className="flex flex-col gap-5">
        {vertical === "biz" && (
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="headline">What do you do?</Label>
              <Input id="headline" required maxLength={80} placeholder="Product designer for small brands" value={work.headline} onChange={(e) => setWork({ ...work, headline: e.target.value })} className="border-[#e0d8ce]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="industry">Industry</Label>
              <select id="industry" required value={work.industry} onChange={(e) => setWork({ ...work, industry: e.target.value })} className="h-9 rounded-lg border border-[#e0d8ce] bg-transparent px-2.5 text-sm">
                <option value="" disabled>Choose one</option>
                {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="company">Company <span className="font-normal text-[#6b6057]">(optional)</span></Label>
              <Input id="company" maxLength={80} value={work.company} onChange={(e) => setWork({ ...work, company: e.target.value })} className="border-[#e0d8ce]" />
            </div>
            <p className="text-xs text-[#6b6057] sm:col-span-2">Your company stays hidden until you both connect. We use it to avoid matching you with coworkers.</p>
          </div>
        )}

        <fieldset>
          <legend className="text-sm font-semibold text-[#2d1a0e] mb-2">What are you here for?</legend>
          <div className="grid sm:grid-cols-2 gap-2">
            {meta.intents.map((o) => (
              <button key={o.id} type="button" aria-pressed={intent === o.id} onClick={() => setIntent(o.id)} className={`rounded-lg px-3 py-2.5 ${option(intent === o.id)}`}>{o.label}</button>
            ))}
          </div>
        </fieldset>

        {vertical === "dating" && (
          <fieldset>
            <legend className="text-sm font-semibold text-[#2d1a0e] mb-2">Who would you like to meet?</legend>
            <div className="flex flex-wrap gap-2">
              {SEEKING_OPTIONS.map((o) => (
                <button key={o.id} type="button" aria-pressed={seeking.includes(o.id)} onClick={() => toggleSeeking(o.id)} className={`rounded-full px-3 py-2 ${option(seeking.includes(o.id))}`}>{o.label}</button>
              ))}
            </div>
          </fieldset>
        )}

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

        <Button type="submit" disabled={!intent || pending} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 self-start px-6">
          {pending ? "Saving…" : current ? "Save" : `Join ${meta.label}`}
        </Button>
      </form>
    </Card>
  );
}
