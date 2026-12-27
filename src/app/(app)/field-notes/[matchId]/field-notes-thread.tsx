"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { sendFieldNote } from "@/app/actions/field-notes";
import { SafetyMenu } from "@/components/safety-menu";

interface Detail {
  partnerFirstName: string;
  notes: { id: string; mine: boolean; text: string; flagged: boolean }[];
}

export function FieldNotesThread({ matchId, initial }: { matchId: string; initial: Detail }) {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSend() {
    if (!draft.trim()) return;
    setPending(true);
    setError(null);
    const result = await sendFieldNote(matchId, draft);
    setPending(false);

    if (result?.error) {
      setError(result.error);
      return;
    }
    setDraft("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-[#3a7d44] mb-1">
          Field notes
        </p>
        <h1 className="text-xl font-bold text-[#2d1a0e]">You &amp; {initial.partnerFirstName}</h1>
      </div>

      <div className="flex flex-col gap-3">
        {initial.notes.length === 0 ? (
          <Card className="rounded-2xl border-dashed border-2 border-[#e0d8ce] p-8 text-center">
            <p className="text-sm text-[#6b6057]">
              No notes yet — leave {initial.partnerFirstName} something.
            </p>
          </Card>
        ) : (
          initial.notes.map((note) => {
            const { mine } = note;
            return (
              <div key={note.id} className={`flex flex-col gap-1 ${mine ? "items-end" : "items-start"}`}>
                <div
                  className={`rounded-2xl px-4 py-2.5 max-w-[80%] text-sm whitespace-pre-wrap break-words ${
                    mine
                      ? "bg-[#3a7d44] text-white"
                      : "bg-white border border-[#e0d8ce] text-[#2d1a0e]"
                  }`}
                >
                  {note.text}
                </div>
                {note.flagged && !mine && (
                  <p className="text-xs text-[#6b6057] max-w-[80%]">
                    This looks like contact details. Only move off Field Day if you want to, and never send money.
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      <Card className="rounded-2xl border border-[#e0d8ce] p-4 gap-3">
        <Textarea
          aria-label="Your note"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Leave a note for ${initial.partnerFirstName}…`}
          maxLength={500}
          className="border-[#e0d8ce] min-h-20"
        />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button
          onClick={handleSend}
          disabled={pending || !draft.trim()}
          className="rounded-full bg-[#3a7d44] hover:bg-[#2e6337] text-white self-end px-6"
        >
          {pending ? "Sending…" : "Send"}
        </Button>
      </Card>

      <SafetyMenu matchId={matchId} partnerFirstName={initial.partnerFirstName} />
    </div>
  );
}
