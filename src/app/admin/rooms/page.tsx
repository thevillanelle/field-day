import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { listRooms } from "@/app/actions/rooms";
import { VerticalBadge } from "@/components/vertical-badge";
import { Card } from "@/components/ui/card";
import { isAdminEmail } from "@/lib/admin";
import { CloseRoom, NewRoom } from "./room-forms";

export default async function AdminRoomsPage() {
  const session = await auth();
  if (!isAdminEmail(session?.user?.email)) redirect("/dashboard");
  const rooms = await listRooms();

  return (
    <div className="max-w-3xl mx-auto w-full px-4 sm:px-6 py-10 flex flex-col gap-8">
      <Link href="/admin/reports" className="self-start text-sm text-[#3a7d44] underline underline-offset-2">Reports</Link>
      <div>
        <h1 className="text-2xl font-bold text-[#2d1a0e]">Event rooms</h1>
        <p className="text-[#6b6057] mt-1">People who enter a room&apos;s code are only matched with each other while they play there.</p>
      </div>
      <NewRoom />
      {rooms.map((r) => (
        <Card key={r.id} className="rounded-2xl border border-[#e0d8ce] p-5 flex flex-row flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col items-start gap-1.5">
            <VerticalBadge vertical={r.vertical} />
            <p className="font-semibold text-[#2d1a0e]">{r.name}</p>
            <p className="text-sm text-[#6b6057]">{r.closed ? "Closed" : r.endsAt && `Open until ${new Date(r.endsAt).toLocaleString("en-US", { timeZone: "America/New_York", timeZoneName: "short" })}`}</p>
          </div>
          {!r.closed && (
            <div className="flex flex-col items-end gap-2">
              <p className="text-2xl font-bold tracking-widest text-[#2d1a0e]">{r.code}</p>
              <CloseRoom roomId={r.id} />
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
