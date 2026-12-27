"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveProfile } from "@/app/actions/onboarding";
import { GENDERS, INTERESTS, MAX_INTERESTS, MIN_AGE } from "@/lib/profile-options";
import type { DbProfile } from "@/lib/types";

const FIELD = "border-[#e0d8ce]";

export function ProfileForm({ name, profile, editing, next }: { name: string; profile: DbProfile | null; editing: boolean; next: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);

  const savedIsOption = GENDERS.some((g) => g.id === profile?.gender);
  const [gender, setGender] = useState(!profile?.gender ? "" : savedIsOption ? profile.gender : "self-described");

  // onSubmit rather than a form action: an action resets the fields, which
  // would wipe what someone typed whenever the server returns an error.
  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    for (const i of interests) formData.append("interests", i);
    setPending(true);
    setError(null);
    const result = await saveProfile(formData);
    setPending(false);
    if (result.error) return setError(result.error);
    router.push(next);
  }

  const toggle = (i: string) =>
    setInterests((prev) => (prev.includes(i) ? prev.filter((x) => x !== i) : prev.length < MAX_INTERESTS ? [...prev, i] : prev));

  return (
    <div className="min-h-screen bg-[#faf8f3] flex flex-col items-center justify-center px-4 sm:px-6 py-12">
      <Card className="w-full max-w-lg rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 gap-6">
        <div>
          {!editing && <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44] mb-2">Step 1 of 3</p>}
          <h1 className="text-2xl font-bold text-[#2d1a0e]">{editing ? "Edit your profile" : "Tell us a little about you"}</h1>
          <p className="text-sm text-[#6b6057] mt-1">This shapes who you get matched with, so keep it real.</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="displayName">Name</Label>
            <Input id="displayName" name="displayName" maxLength={40} required defaultValue={name} autoComplete="off" className={FIELD} />
            <p className="text-xs text-[#6b6057]">What other players call you. It doesn&apos;t have to be your real name.</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="age">Age</Label>
            <Input id="age" name="age" type="number" inputMode="numeric" min={MIN_AGE} max={120} required defaultValue={profile?.age ?? ""} className={FIELD} />
            <p className="text-xs text-[#6b6057]">Field Day is {MIN_AGE} and over. Your age stays private unless you choose to show it in Settings.</p>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="gender">Gender <span className="font-normal text-[#6b6057]">(needed for Dating)</span></Label>
            <select id="gender" name="gender" value={gender} onChange={(e) => setGender(e.target.value)} className="h-9 rounded-lg border border-[#e0d8ce] bg-transparent px-2.5 text-sm">
              <option value="">Prefer not to say</option>
              {GENDERS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
            {gender === "self-described" && (
              <>
                <Input name="genderText" aria-label="Describe your gender" maxLength={60} defaultValue={savedIsOption ? "" : (profile?.gender ?? "")} className={FIELD} />
                <p className="text-xs text-[#6b6057]">In Dating, you&apos;ll be matched with people open to everyone.</p>
              </>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="location">City</Label>
            <Input id="location" name="location" maxLength={80} defaultValue={profile?.location ?? ""} className={FIELD} />
          </div>

          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium mb-2">What are you into? <span className="font-normal text-[#6b6057]">({interests.length} of {MAX_INTERESTS})</span></legend>
            <div className="flex flex-wrap gap-2">
              {INTERESTS.map((i) => {
                const on = interests.includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && interests.length >= MAX_INTERESTS}
                    onClick={() => toggle(i)}
                    className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-40 ${on ? "border-[#3a7d44] bg-[#eef6f0] text-[#2d1a0e]" : "border-[#e0d8ce] text-[#6b6057] hover:border-[#3a7d44]"}`}
                  >
                    {i}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="bio">Bio</Label>
            <Textarea id="bio" name="bio" maxLength={300} defaultValue={profile?.bio ?? ""} placeholder="A couple of sentences. Save the rest for the games." className={`${FIELD} min-h-24`} />
          </div>

          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

          <Button type="submit" disabled={pending} className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 mt-2">
            {pending ? "Saving…" : editing ? "Save" : "Continue"}
          </Button>
        </form>
      </Card>
    </div>
  );
}
