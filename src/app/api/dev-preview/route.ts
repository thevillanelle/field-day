import { NextResponse } from "next/server";
import { signIn } from "@/auth";
import { DEV_SIGN_IN } from "@/lib/dev";

// /api/dev-preview?as=<seeded test email> — see src/lib/dev.ts.
export async function GET(req: Request) {
  if (!DEV_SIGN_IN) return NextResponse.json({ error: "not available" }, { status: 404 });
  const email = new URL(req.url).searchParams.get("as") ?? "new@fieldday.test";
  await signIn("dev", { email, redirectTo: "/dashboard" });
}
