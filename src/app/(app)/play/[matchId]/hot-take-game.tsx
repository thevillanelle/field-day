"use client";

import { useState } from "react";
import { Card } from "@/components/ui/card";
import { hotTakePrompts } from "@/lib/hot-take";
import { submitGameAnswers } from "@/app/actions/match";
import type { Vertical } from "@/lib/types";

const SCALE = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function HotTakeGame({
  matchId,
  vertical,
  onComplete,
}: {
  matchId: string;
  vertical: Vertical;
  onComplete: () => void;
}) {
  const prompts = hotTakePrompts(vertical);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const prompt = prompts[step];

  async function rate(value: number) {
    const next = { ...answers, [prompt.id]: value };
    setAnswers(next);

    if (step < prompts.length - 1) {
      setStep(step + 1);
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await submitGameAnswers(matchId, next);
    setSubmitting(false);
    if (res.error) setError(res.error);
    else onComplete();
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] p-8 gap-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44]">
        Hot Take · {step + 1} of {prompts.length}
      </p>
      <p className="text-lg font-bold text-[#2d1a0e] text-center">&ldquo;{prompt.statement}&rdquo;</p>
      <div className="flex flex-col gap-2">
        <div className="flex justify-between text-xs text-[#6b6057] px-1">
          <span>Hard disagree</span>
          <span>Hard agree</span>
        </div>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
          {SCALE.map((n) => (
            <button
              key={n}
              type="button"
              disabled={submitting}
              onClick={() => rate(n)}
              className="rounded-lg border border-[#e0d8ce] py-3 text-center font-bold text-[#2d1a0e] hover:border-[#3a7d44] hover:bg-[#eef6f0] transition-colors disabled:opacity-50"
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-red-700 text-center">{error}</p>}
    </Card>
  );
}
