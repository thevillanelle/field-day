import { auth } from "@/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { listAccountsToReview, listFlaggedNotes, listReports } from "@/app/actions/safety";
import { Card } from "@/components/ui/card";
import { isAdminEmail } from "@/lib/admin";
import { AccountReview } from "./account-review";
import { ReportsList } from "./reports-list";

export default async function AdminReportsPage() {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) redirect("/dashboard");

  const [reports, flagged, accounts] = await Promise.all([listReports(), listFlaggedNotes(), listAccountsToReview()]);
  const open = reports.filter((r) => r.status === "open").length;

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-10 flex flex-col gap-10">
      <Link href="/admin/rooms" className="self-start text-sm text-[#3a7d44] underline underline-offset-2">Event rooms</Link>
      <section className="flex flex-col gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#2d1a0e]">Reports</h1>
          <p className="text-[#6b6057] mt-1">{open} open, {reports.length} total</p>
        </div>
        <ReportsList reports={reports} />
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#2d1a0e]">Blocked accounts</h2>
          <p className="text-[#6b6057] mt-1">One block flags an account. Two or more people blocking it means it needs your decision.</p>
        </div>
        {accounts.length === 0 && <p className="text-sm text-[#6b6057]">Nobody to look at.</p>}
        {accounts.map((a) => <AccountReview key={a.id} account={a} />)}
      </section>

      <section className="flex flex-col gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#2d1a0e]">Notes with contact details</h2>
          <p className="text-[#6b6057] mt-1">Delivered as normal. Look for one person sending the same thing to many people.</p>
        </div>
        {flagged.length === 0 && <p className="text-sm text-[#6b6057]">Nothing flagged.</p>}
        {flagged.map((n) => (
          <Card key={n.id} className="rounded-2xl border border-[#e0d8ce] p-5 gap-1">
            <p className="text-sm font-semibold text-[#2d1a0e]">{n.from} · {n.flags.join(", ")}</p>
            <p className="text-sm text-[#2d1a0e] break-words">{n.text}</p>
            <p className="text-xs text-[#6b6057]">{new Date(n.createdAt).toLocaleString("en-US")}</p>
          </Card>
        ))}
      </section>
    </div>
  );
}
