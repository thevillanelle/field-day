// The full path through each vertical: real server actions against real
// Postgres with the real migrations. Only the Google session is faked.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startLocalDb } from "../scripts/local-db.mjs";

const who = vi.hoisted(() => ({ user: { id: "", email: "" } }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: who.user }), signOut: async () => {} }));

import { findMatch } from "@/app/actions/discover";
import { getFieldNotes, sendFieldNote } from "@/app/actions/field-notes";
import { endMatch, getLiveSession, getMatchDetail, signalPlayAgain, submitGameAnswers, submitStoryChainTurn, type MatchDetail } from "@/app/actions/match";
import { deleteAccount, enrollVertical, leaveVertical, saveProfile, saveQuiz, type EnrollmentInput } from "@/app/actions/onboarding";
import { blockUserFromMatch, listFlaggedNotes, listReports, reportUser } from "@/app/actions/safety";
import { getDashboard } from "@/lib/dashboard";
import { hotTakePrompts } from "@/lib/hot-take";
import { getOnboarding } from "@/lib/onboarding";
import { thisOrThatPrompts } from "@/lib/this-or-that";
import type { LiveVertical } from "@/lib/types";
import { wavelengthPrompts } from "@/lib/wavelength";

let local: { db: { query: (q: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }; url: string; stop: () => Promise<void> };
beforeAll(async () => {
  local = await startLocalDb();
  process.env.NEXT_PUBLIC_SUPABASE_URL = local.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "local-service";
  process.env.ADMIN_EMAILS = "admin@fieldday.test";
});
afterAll(() => local.stop());
beforeEach(() => local.db.query("truncate users cascade"));

interface Player { id: string; email: string }
let n = 0;
async function signUp(name = `Player${++n} Lastname`): Promise<Player> {
  const email = `u${++n}@fieldday.test`;
  const { rows } = await local.db.query("insert into users (email, name, google_id, email_domain) values ($1,$2,$1,'fieldday.test') returning id", [email, name]);
  return { id: rows[0].id as string, email };
}
const as = <T>(p: Player, fn: () => Promise<T>) => {
  who.user = p;
  return fn();
};
function form(over: Record<string, string> = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({ age: "30", gender: "woman", bio: "Hi there", location: "Queens", ...over })) f.set(k, v);
  f.append("interests", "Film");
  return f;
}
const ENROLL: Record<LiveVertical, EnrollmentInput> = {
  friends: { intent: "new-in-town" },
  biz: { intent: "collaborate", biz: { headline: "Sound designer", industry: "Music & audio", company: "Secret Co" } },
  dating: { intent: "open", seeking: ["women"] },
};
const EXPLORER = { trip: "trip-research", weekend: "weekend-new-place", conflict: "conflict-reframe-it", energy: "energy-plan-the-plan" };
const CREATOR = { trip: "trip-whoever-invites", weekend: "weekend-making-something", conflict: "conflict-reframe-it", energy: "energy-make-something-of-it" };
const WANDERER = { trip: "trip-wing-it", weekend: "weekend-low-key", conflict: "conflict-need-space", energy: "energy-see-what-happens" };

async function join(v: LiveVertical, quiz = EXPLORER) {
  const p = await signUp();
  await as(p, async () => {
    expect(await saveProfile(form())).toEqual({ success: true });
    expect(await enrollVertical(v, ENROLL[v])).toEqual({ success: true, next: "/onboarding/quiz" });
    expect((await saveQuiz(quiz)).error).toBeUndefined();
    expect((await getOnboarding(p.id)).nextStep).toBeNull();
  });
  return p;
}
async function pair(v: LiveVertical, quizA = EXPLORER, quizB = EXPLORER) {
  const [a, b] = [await join(v, quizA), await join(v, quizB)];
  const { matchId } = await as(a, () => findMatch(v));
  expect(matchId).toBeDefined();
  return { a, b, id: matchId! };
}
const detail = async (p: Player, id: string) => (await as(p, () => getMatchDetail(id))) as MatchDetail;
function answersFor(slug: string, v: LiveVertical) {
  if (slug === "this-or-that") return Object.fromEntries(thisOrThatPrompts(v).map((p) => [p.id, "a"]));
  if (slug === "hot-take") return Object.fromEntries(hotTakePrompts(v).map((p) => [p.id, 5]));
  return Object.fromEntries(wavelengthPrompts(v).map((p) => [p.id, 50]));
}
async function finish(v: LiveVertical, id: string, ...players: Player[]) {
  for (const p of players) {
    const { slug } = await detail(p, id);
    expect(await as(p, () => submitGameAnswers(id, answersFor(slug, v)))).toEqual({ success: true });
  }
}

describe.each(["friends", "biz", "dating"] as const)("%s, start to finish", (v) => {
  it("sign-up, match, play, compare, connect, live and notes", async () => {
    const { a, b, id } = await pair(v);
    expect((await as(b, () => findMatch(v))).matchId).toBe(id);

    await finish(v, id, a);
    let seenByB = await detail(b, id);
    expect(seenByB).toMatchObject({ myDone: false, theirDone: true, bothDone: false, comparison: null });
    expect((await getDashboard(b.id)).games[0].state).toBe("your-turn");
    expect((await getDashboard(a.id)).games[0].state).toBe("waiting");
    expect(await as(a, () => sendFieldNote(id, "too soon"))).toHaveProperty("error");
    expect(await as(a, () => signalPlayAgain(id))).toHaveProperty("error");

    await finish(v, id, b);
    seenByB = await detail(b, id);
    expect(seenByB.comparison!.rows.every((r) => r.aligned)).toBe(true);

    expect(await as(a, () => getLiveSession(id))).toHaveProperty("error");
    expect(await as(a, () => signalPlayAgain(id))).toEqual({ bothSignaled: false });
    expect(await as(b, () => signalPlayAgain(id))).toEqual({ bothSignaled: true });
    const live = [await as(a, () => getLiveSession(id)), await as(b, () => getLiveSession(id))] as { realtimeToken: string }[];
    expect(live[0].realtimeToken).toBe(live[1].realtimeToken);

    expect(await as(a, () => sendFieldNote(id, "Rematch?"))).toEqual({ success: true });
    expect((await getDashboard(b.id)).connections[0]).toMatchObject({ vertical: v, unread: 1 });
    expect(await as(b, () => getFieldNotes(id))).toMatchObject({ notes: [{ text: "Rematch?", mine: false, flagged: false }] });
    expect((await getDashboard(b.id)).connections[0].unread).toBe(0);

    // Ending it frees both, keeps notes, and never pairs them again.
    expect(await as(a, () => endMatch(id))).toEqual({ success: true });
    expect(await as(a, () => findMatch(v))).toHaveProperty("error");
    expect(await as(b, () => getFieldNotes(id))).toHaveProperty("notes");
  });

  it("shows a match nothing private", async () => {
    const { a, id } = await pair(v);
    const sent = JSON.stringify(await detail(a, id));
    for (const secret of ["Lastname", "Queens", "Secret Co", "realtime", "@fieldday"]) expect(sent).not.toContain(secret);
    expect(sent.includes("Sound designer")).toBe(v === "biz");
  });
});

describe("games", () => {
  it("story chain takes turns and ends with the whole story", async () => {
    const { a, b, id } = await pair("friends", CREATOR, WANDERER);
    expect((await detail(a, id)).slug).toBe("story-chain");
    expect(await as(b, () => submitStoryChainTurn(id, "me first"))).toHaveProperty("error");
    expect(await as(a, () => submitStoryChainTurn(id, "call me 212 555 0142"))).toHaveProperty("error");
    for (let i = 0; i < 8; i++) expect(await as(i % 2 ? b : a, () => submitStoryChainTurn(id, `Line ${i}`))).toMatchObject({ complete: i === 7 });
    expect((await detail(b, id)).turns.map((t) => t.mine)).toEqual([false, true, false, true, false, true, false, true]);
  });

  it("keeps both sets of answers when two people finish together", async () => {
    const { a, b, id } = await pair("friends");
    const answers = answersFor((await detail(a, id)).slug, "friends");
    who.user = a;
    const first = submitGameAnswers(id, answers);
    who.user = b;
    const second = submitGameAnswers(id, answers);
    expect(await Promise.all([first, second])).toEqual([{ success: true }, { success: true }]);
    expect((await detail(a, id)).bothDone).toBe(true);
  });

  it("rejects incomplete answers and outsiders", async () => {
    const { a, id } = await pair("friends");
    const stranger = await join("biz");
    expect(await as(a, () => submitGameAnswers(id, { nope: 1 }))).toHaveProperty("error");
    expect(await as(stranger, () => getMatchDetail(id))).toHaveProperty("error");
    expect(await as(stranger, () => endMatch(id))).toHaveProperty("error");
  });

  it("lets go of a match nobody finished in a week", async () => {
    const { a, b, id } = await pair("friends");
    const c = await join("friends");
    expect(await as(c, () => findMatch("friends"))).toHaveProperty("error"); // both busy
    await local.db.query("update matches set expires_at = now() - interval '1 minute' where id = $1", [id]);
    expect((await detail(b, id)).over).toBe(true);
    const next = await as(a, () => findMatch("friends"));
    expect(next.matchId).toBeDefined();
    expect(next.matchId).not.toBe(id);
  });
});

describe("safety", () => {
  it("turns away under-18s and contact details in profiles", async () => {
    const p = await signUp();
    await as(p, async () => {
      expect((await saveProfile(form({ age: "17" }))).error).toMatch(/18/);
      expect(await saveProfile(form({ age: "" }))).toHaveProperty("error");
      expect(await saveProfile(form({ bio: "text 212-555-0142" }))).toHaveProperty("error");
      expect(await enrollVertical("dating", ENROLL.dating)).toHaveProperty("error");
    });
    await expect(local.db.query("insert into profiles (user_id, age) values ($1, 17)", [p.id])).rejects.toThrow();
  });

  it("needs gender for Dating and work details for Biz", async () => {
    const p = await signUp();
    await as(p, async () => {
      await saveProfile(form({ gender: "" }));
      expect((await enrollVertical("dating", ENROLL.dating)).error).toMatch(/gender/);
      expect(await enrollVertical("biz", { intent: "network" })).toHaveProperty("error");
      expect(await enrollVertical("school" as LiveVertical, { intent: "network" })).toHaveProperty("error");
    });
  });

  it("delivers a note with contact details, flagged for the reader and admin only", async () => {
    const { a, b, id } = await pair("friends");
    await finish("friends", id, a, b);
    expect(await as(a, () => sendFieldNote(id, "text me 212-555-0142"))).toEqual({ success: true });
    expect(await as(b, () => getFieldNotes(id))).toMatchObject({ notes: [{ flagged: true }] });
    await expect(as(b, () => listFlaggedNotes())).rejects.toThrow("Not authorized");
    const admin = { id: "x", email: "admin@fieldday.test" };
    expect(await as(admin, () => listFlaggedNotes())).toMatchObject([{ flags: ["phone"] }]);
  });

  it("report and block shuts every door between two people", async () => {
    const { a, b, id } = await pair("dating");
    await finish("dating", id, a, b);
    await as(a, () => signalPlayAgain(id));
    await as(b, () => signalPlayAgain(id));
    expect(await as(b, () => reportUser(id, "Harassment", "", true))).toEqual({ success: true });
    for (const p of [a, b]) {
      expect(await as(p, () => getMatchDetail(id))).toHaveProperty("error");
      expect(await as(p, () => sendFieldNote(id, "hello?"))).toHaveProperty("error");
      expect(await as(p, () => getLiveSession(id))).toHaveProperty("error");
      expect(await as(p, () => findMatch("dating"))).toHaveProperty("error");
      expect(await getDashboard(p.id)).toEqual({ games: [], connections: [] });
    }
    expect(await as(a, () => blockUserFromMatch(id))).toEqual({ success: true });
  });

  it("deleting an account erases it but keeps the report", async () => {
    const { a, b, id } = await pair("dating");
    await as(b, () => reportUser(id, "Fake profile", "", false));
    expect(await as(a, () => deleteAccount("nope"))).toHaveProperty("error");
    await as(a, () => deleteAccount("DELETE"));
    expect((await local.db.query("select id from users where id = $1", [a.id])).rows).toEqual([]);
    expect((await local.db.query("select id from matches where id = $1", [id])).rows).toEqual([]);
    const reports = await as({ id: "x", email: "admin@fieldday.test" }, () => listReports());
    expect(reports).toMatchObject([{ reason: "Fake profile", reportedUser: null }]);
  });

  it("leaving a field frees the other player", async () => {
    const { a, b, id } = await pair("biz");
    await as(a, () => leaveVertical("biz"));
    expect((await detail(b, id)).over).toBe(true);
    expect(await as(a, () => findMatch("biz"))).toHaveProperty("error");
  });

  it("the browser key can read the game list and nothing else", async () => {
    const get = (t: string) => fetch(`${local.url}/rest/v1/${t}?select=*`, { headers: { apikey: "anon" } });
    expect((await get("games")).status).toBe(200);
    for (const t of ["users", "profiles", "biz_profiles", "vertical_enrollments", "matches", "game_sessions", "field_notes", "connections", "reports", "blocks"]) {
      expect((await get(t)).status, t).toBe(400);
    }
  });
});
