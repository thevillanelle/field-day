import type { LiveVertical } from "@/lib/types";
import { verticalMeta } from "@/lib/verticals";

export function VerticalBadge({ vertical }: { vertical: LiveVertical }) {
  const v = verticalMeta(vertical);
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ background: v.bg, color: v.color }}>
      <span aria-hidden>{v.emoji}</span> {v.label}
    </span>
  );
}
