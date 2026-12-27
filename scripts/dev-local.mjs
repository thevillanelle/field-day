// `npm run dev:local`: the whole app on this machine with made-up players and
// a throwaway database. Needs no accounts or keys, and overrides .env.local so
// it can't touch a real database. Restarting wipes everything.
import { spawn } from "node:child_process";
import { startLocalDb } from "./local-db.mjs";
import { seedPlayers } from "./seed-players.mjs";

const port = process.env.PORT ?? "3000";
const local = await startLocalDb({ port: 54329 });
await seedPlayers(local.db);

const next = spawn("npx", ["next", "dev", "-p", port], {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_DEV_BYPASS: "true",
    NEXT_PUBLIC_SUPABASE_URL: local.url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-anon",
    SUPABASE_SERVICE_ROLE_KEY: "local-service",
    AUTH_SECRET: "local-development-only",
    AUTH_URL: `http://localhost:${port}`,
    AUTH_TRUST_HOST: "true",
    GOOGLE_CLIENT_ID: "local",
    GOOGLE_CLIENT_SECRET: "local",
    ADMIN_EMAILS: "admin@fieldday.test",
  },
});
const stop = () => next.kill("SIGTERM");
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
next.on("exit", async (code) => {
  await local.stop();
  process.exit(code ?? 0);
});
