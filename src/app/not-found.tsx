import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
      <div className="text-4xl" aria-hidden>🧭</div>
      <h1 className="text-xl font-bold">Nothing on this field</h1>
      <p className="text-sm text-[#6b6057]">That page doesn&apos;t exist, or it isn&apos;t yours to see.</p>
      <Link href="/dashboard" className="text-sm font-medium text-[#3a7d44] underline underline-offset-2">Back to Field Day</Link>
    </main>
  );
}
