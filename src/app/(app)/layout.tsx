import { auth } from "@/auth";
import Link from "next/link";
import { UserMenu } from "@/components/user-menu";
import { touchActive } from "@/lib/activity";
import { pageUserId } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const LINKS = [
  { href: "/dashboard", label: "Home" },
  { href: "/discover", label: "Discover" },
  { href: "/games", label: "Games" },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const userId = await pageUserId();
  const [session] = await Promise.all([auth(), touchActive(createAdminClient(), userId)]);

  return (
    <div className="min-h-screen bg-[#faf8f3] flex flex-col">
      <nav className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3 border-b border-[#e0d8ce] bg-white">
        <Link href="/dashboard" className="text-lg sm:text-xl font-bold tracking-tight text-[#2d1a0e] whitespace-nowrap">
          Field Day
        </Link>
        <div className="flex items-center gap-0.5 sm:gap-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-lg px-2 sm:px-3 py-2 text-sm font-medium text-[#2d1a0e] hover:bg-[#f0ece4]">
              {l.label}
            </Link>
          ))}
          <UserMenu name={session?.user?.name ?? "Player"} userId={userId} />
        </div>
      </nav>
      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
