# Field Day

The first meet is a game. Field Day matches two people, gives them a short game to play on their own time, then lets them decide if there's a second round.

Three fields, joined separately: **Friends**, **Biz** and **Dating**. They are defined in `src/lib/verticals.ts`. The launch bar is in [RUBRIC.md](RUBRIC.md).

## Run it locally

```bash
npm install
npm run dev:local
```

This starts the app on http://localhost:3000 with a throwaway in-memory database, built from the real migrations and filled with test players. It never touches a real database, and it needs no keys. The login page lists the test players. Data lasts until you stop it.

## Check it

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

## Go live

1. Create a Supabase project and run every file in `supabase/migrations` in order.
2. Create a Google OAuth client with the redirect `https://<your-domain>/api/auth/callback/google`.
3. Set every variable in `.env.example` in Vercel, for Production. Leave `NEXT_PUBLIC_DEV_BYPASS` out.
4. Merge to `main`. Vercel deploys it.
