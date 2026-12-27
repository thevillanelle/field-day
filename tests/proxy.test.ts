import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Next runs a named `proxy` export in preference to the default one, which
// skips the NextAuth wrapper and sends signed-in people back to /login.
it("exports the proxy only through the NextAuth wrapper", () => {
  const source = readFileSync(new URL("../src/proxy.ts", import.meta.url), "utf8");
  expect(source).toMatch(/export default auth\(/);
  expect(source).not.toMatch(/export (async )?(function|const) proxy\b/);
});
