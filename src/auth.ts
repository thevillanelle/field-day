import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEV_SIGN_IN } from "@/lib/dev";

const devProvider = Credentials({
  id: "dev",
  credentials: { email: {} },
  async authorize({ email }) {
    if (!DEV_SIGN_IN) return null;
    const { data } = await createAdminClient()
      .from("users")
      .select("id, name, email")
      .eq("email", String(email))
      .maybeSingle();
    return data;
  },
});

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    ...(DEV_SIGN_IN ? [devProvider] : []),
  ],
  callbacks: {
    async jwt({ token, user, account }) {
      if (account?.provider === "dev" && user?.id) {
        token.dbUserId = user.id;
        return token;
      }

      // On first sign-in, upsert into Supabase `users` and stash the DB
      // UUID (not the Google sub) as the id everything downstream uses.
      if (user?.email && account?.providerAccountId) {
        const emailDomain = user.email.split("@")[1];
        token.emailDomain = emailDomain;

        const supabase = createAdminClient();
        const { data, error } = await supabase
          .from("users")
          .upsert(
            {
              email: user.email,
              // Never fall back to the email: the first name is shown to matches.
              name: user.name ?? "Player",
              avatar_url: user.image ?? null,
              google_id: account.providerAccountId,
              email_domain: emailDomain,
            },
            { onConflict: "google_id" }
          )
          .select("id")
          .single();

        if (error) {
          // Pages send a session with no id back to /login?error=account.
          console.error("Failed to sync user to Supabase:", error.message);
        } else {
          token.dbUserId = data.id;
        }
      }
      return token;
    },
    async session({ session, token }) {
      // Without a database id this must be empty, never the Google id.
      session.user.id = token.dbUserId ?? "";
      if (token.emailDomain) session.user.emailDomain = token.emailDomain;
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
});
