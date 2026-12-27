"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { saveQuiz } from "@/app/actions/onboarding";
import { CORE_QUESTIONS, EXTRA_QUESTIONS, extrasLeft, type QuizAnswers } from "@/lib/quiz";
import type { VibeType } from "@/lib/types";

const VIBE_COPY: Record<VibeType, { label: string; blurb: string }> = {
  explorer: { label: "The Explorer", blurb: "Curious first, cautious never." },
  challenger: { label: "The Challenger", blurb: "You show up to win, warmly." },
  creator: { label: "The Creator", blurb: "You'd rather make it than watch it." },
  wanderer: { label: "The Wanderer", blurb: "Low pressure, high presence." },
};

export function Quiz({ saved, startWithMore }: { saved: QuizAnswers; startWithMore: boolean }) {
  const router = useRouter();
  const [more, setMore] = useState(startWithMore);
  const [questions, setQuestions] = useState(() => (startWithMore ? extrasLeft(saved) : CORE_QUESTIONS));
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<QuizAnswers>({});
  const [result, setResult] = useState<VibeType | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const question = questions[step];
  const canGoDeeper = !more && EXTRA_QUESTIONS.some((q) => !saved[q.id]);

  function goDeeper() {
    setMore(true);
    setQuestions(extrasLeft(saved));
    setStep(0);
    setResult(null);
  }

  // Skipping (null) is only offered on the optional questions.
  async function selectAnswer(optionId: string | null) {
    const nextAnswers = optionId ? { ...answers, [question.id]: optionId } : answers;
    setAnswers(nextAnswers);

    if (step < questions.length - 1) {
      setStep(step + 1);
      return;
    }

    setPending(true);
    setError(null);
    const res = await saveQuiz(nextAnswers);
    setPending(false);
    if (res.vibeType) setResult(res.vibeType);
    else setError(res.error ?? "That didn't save. Try again.");
  }

  if (result) {
    const copy = VIBE_COPY[result];
    return (
      <div className="min-h-screen bg-[#faf8f3] flex flex-col items-center justify-center px-6 py-12">
        <Card className="w-full max-w-md rounded-2xl border border-[#e0d8ce] p-8 gap-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44]">
            Your vibe
          </p>
          <h1 className="text-3xl font-bold text-[#2d1a0e]">{copy.label}</h1>
          <p className="text-sm text-[#6b6057]">{copy.blurb}</p>
          <Button
            onClick={() => router.push("/discover")}
            className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white h-10 mt-2 self-center px-8"
          >
            Find someone to play
          </Button>
          {canGoDeeper && (
            <button type="button" onClick={goDeeper} className="text-sm text-[#3a7d44] underline underline-offset-2">
              Answer a few more for better matches
            </button>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf8f3] flex flex-col items-center justify-center px-6 py-12">
      <div className="w-full max-w-md flex flex-col gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44] mb-2">
            {more ? "A little more about you" : `Question ${step + 1} of ${questions.length}`}
          </p>
        </div>

        <Card className="rounded-2xl border border-[#e0d8ce] p-8 gap-5">
          <h1 className="text-xl font-bold text-[#2d1a0e]">{question.prompt}</h1>
          <div className="flex flex-col gap-2">
            {question.options.map((option) => (
              <button
                key={option.id}
                type="button"
                disabled={pending}
                onClick={() => selectAnswer(option.id)}
                className="text-left text-sm rounded-lg border border-[#e0d8ce] px-4 py-3 text-[#2d1a0e] hover:border-[#3a7d44] hover:bg-[#eef6f0] transition-colors disabled:opacity-50"
              >
                {option.label}
              </button>
            ))}
          </div>
          {more && (
            <button type="button" disabled={pending} onClick={() => selectAnswer(null)} className="self-start text-sm text-[#6b6057] underline underline-offset-2">
              Skip this one
            </button>
          )}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </Card>
      </div>
    </div>
  );
}
