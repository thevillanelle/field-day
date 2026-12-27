import { auth } from "@/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = ["/", "/login", "/games", "/api/auth", "/api/dev-preview", "/terms", "/privacy"];

function guard(req: NextRequest & { auth: unknown }) {
  const { pathname, search } = req.nextUrl;

  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || (p !== "/" && pathname.startsWith(`${p}/`))
  );

  if (!isPublic && !req.auth) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("callbackUrl", pathname + search);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

// Wrapped with NextAuth so req.auth is populated. This must be the file's only
// function export: Next prefers a named `proxy` export over the default, and
// running the bare function sends every signed-in person back to /login.
export default auth(guard as Parameters<typeof auth>[0]);

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|public).*)"],
};
