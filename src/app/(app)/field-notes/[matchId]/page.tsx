import { redirect } from "next/navigation";
import { getFieldNotes } from "@/app/actions/field-notes";
import { FieldNotesThread } from "./field-notes-thread";

export default async function FieldNotesPage({ params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const detail = await getFieldNotes(matchId);
  if ("error" in detail) redirect("/dashboard");

  return (
    <div className="max-w-2xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10">
      <FieldNotesThread matchId={matchId} initial={detail} />
    </div>
  );
}
