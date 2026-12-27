import type { MatchDetail } from "@/app/actions/match";
import { Card } from "@/components/ui/card";

export function GameResults({ detail }: { detail: MatchDetail }) {
  const { comparison, turns, partner } = detail;

  if (!comparison) {
    return (
      <Card className="rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 gap-4">
        <h2 className="font-bold text-[#2d1a0e]">The story you wrote together</h2>
        <p className="text-[#2d1a0e] leading-relaxed">
          {turns.map((t, i) => (
            <span key={i} className={t.mine ? "font-medium text-[#2e6337]" : ""}>{t.text} </span>
          ))}
        </p>
        <p className="text-xs text-[#6b6057]">Your lines are in green.</p>
      </Card>
    );
  }

  return (
    <Card className="rounded-2xl border border-[#e0d8ce] p-6 sm:p-8 gap-4">
      <h2 className="text-lg font-bold text-[#2d1a0e]">{comparison.headline}</h2>
      <ul className="flex flex-col divide-y divide-[#f0ece4]">
        {comparison.rows.map((r) => (
          <li key={r.id} className="py-3 flex flex-col gap-1 text-sm">
            <span className="text-[#6b6057]">{r.prompt}</span>
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-[#2d1a0e]">
              <span>You: <b>{r.mine}</b></span>
              <span>{partner.firstName}: <b>{r.theirs}</b></span>
              {r.aligned && <span className="font-medium text-[#2e6337]">In sync ✓</span>}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
