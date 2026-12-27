import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";

// For server actions: throws, because the UI never calls these signed out.
export async function requireUserId(): Promise<string> {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not signed in");
  return session.user.id;
}

// For pages: sends people to sign in instead of an error screen.
export async function pageUserId(): Promise<string> {
  const session = await auth();
  if (!session) redirect("/login");
  if (!session.user?.id) redirect("/login?error=account");
  return session.user.id;
}
