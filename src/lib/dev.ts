// Sign in as a seeded test player without Google. Only ever true under
// `next dev`: a production or preview build has NODE_ENV=production, so the
// provider and the route below don't exist there whatever the env vars say.
export const DEV_SIGN_IN =
  process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DEV_BYPASS === "true";
