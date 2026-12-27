// The full path through each vertical: real server actions against real
// Postgres with the real migrations. Only the Google session is faked.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startLocalDb } from "../scripts/local-db.mjs";

const who = vi.hoisted(() => ({ user: { id: "", email: "" } }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: who.user }), signOut: async () => {} }));

import { findMatch } from "@/app/actions/discover";
import { getFieldNotes, sendFieldNote } from "@/app/actions/field-notes";
import { acceptGame, getLiveSession, getMatchDetail, keepSuggestedGame, leaveMatch, proposeGame, signalPlayAgain, submitGameAnswers, submitStoryChainTurn, type MatchDetail } from "@/app/actions/match";
import { deleteAccount, enrollVertical, leaveVertical, savePreferences, saveProfile, saveQuiz, type EnrollmentInput } from "@/app/actions/onboarding";
import { closeRoom, createRoom, joinRoom, listRooms, myRooms } from "@/app/actions/rooms";
import { blockUserFromMatch, listAccountsToReview, listFlaggedNotes, listPastPlayers, listReports, reportUser, reviewAccount } from "@/app/actions/safety";
import { getDashboard } from "@/lib/dashboard";
import { hotTakePrompts } from "@/lib/hot-take";
import { getOnboarding } from "@/lib/onboarding";
import { thisOrThatPrompts } from "@/lib/this-or-that";
import type { LiveVertical } from "@/lib/types";
import { readVisibility } from "@/lib/visibility";
import { wavelengthPrompts } from "@/lib/wavelength";

let local: { db: { query: (q: string, p?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> }; url: string; stop: () => Promise<void> };
beforeAll(async () => {
  local = await startLocalDb();
  process.env.NEXT_PUBLIC_SUPABASE_URL = local.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "local-service";
  process.env.ADMIN_EMAILS = "admin@fieldday.test";
});
afterAll(() => local.stop());
beforeEach(() => local.db.query("truncate users, events cascade"));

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
  for (const [k, v] of Object.entries({ displayName: "Nickname", age: "30", gender: "woman", bio: "Hi there", location: "Queens", ...over })) f.set(k, v);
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

    // Connecting frees both to meet someone new, and they aren't re-paired.
    expect(await as(a, () => findMatch(v))).toHaveProperty("error");
    const c = await join(v);
    expect((await as(a, () => findMatch(v))).matchId).toBeDefined();
    expect(c.id).toBeDefined();
    expect(await as(b, () => getFieldNotes(id))).toHaveProperty("notes");

    // Disconnecting takes it all away, for both.
    expect(await as(a, () => leaveMatch(id, false))).toEqual({ success: true });
    expect((await getDashboard(b.id)).connections).toEqual([]);
    expect(await as(b, () => getFieldNotes(id))).toHaveProperty("error");
  });

  it("shows a match nothing private", async () => {
    const { a, id } = await pair(v);
    const sent = JSON.stringify(await detail(a, id));
    expect(sent).toContain("Nickname");
    for (const secret of ["Lastname", "Queens", "Explorer", "woman", "Secret Co", "realtime", "@fieldday"]) expect(sent).not.toContain(secret);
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
    expect(await as(stranger, () => leaveMatch(id, false))).toHaveProperty("error");
  });

  it("lets go of a match nobody finished in time", async () => {
    const { a, b, id } = await pair("friends");
    const c = await join("friends");
    expect(await as(c, () => findMatch("friends"))).toHaveProperty("error"); // both busy
    await local.db.query("update matches set expires_at = now() - interval '1 minute' where id = $1", [id]);
    expect(await as(b, () => getMatchDetail(id))).toHaveProperty("error");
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
    expect(await as(b, () => getMatchDetail(id))).toHaveProperty("error");
    expect((await getDashboard(b.id)).games).toEqual([]);
    expect(await as(a, () => findMatch("biz"))).toHaveProperty("error");
  });

  it("the browser key can read the game list and nothing else", async () => {
    const get = (t: string) => fetch(`${local.url}/rest/v1/${t}?select=*`, { headers: { apikey: "anon" } });
    expect((await get("games")).status).toBe(200);
    for (const t of ["users", "profiles", "biz_profiles", "vertical_enrollments", "matches", "game_sessions", "field_notes", "connections", "reports", "blocks", "events", "registrations", "match_deadlines"]) {
      expect((await get(t)).status, t).toBe(400);
    }
  });
});

const admin = { id: "x", email: "admin@fieldday.test" };
const DEFAULTS = { visibility: readVisibility({}) as Record<string, string>, defaultGame: null, nearby: false };
const idle = (p: Player, hours: number) => local.db.query(`update users set last_active_at = now() - interval '${hours} hours' where id = $1`, [p.id]);

describe("choosing a game", () => {
  it("one suggests, the other counters, the first accepts", async () => {
    const { a, b, id } = await pair("friends"); // this-or-that
    expect(await as(a, () => proposeGame(id, "this-or-that"))).toHaveProperty("error");
    expect(await as(a, () => proposeGame(id, "wordle"))).toHaveProperty("error");
    expect(await as(a, () => proposeGame(id, "hot-take"))).toEqual({ success: true });
    expect((await detail(b, id)).choice).toMatchObject({ canPick: true, proposal: { mine: false, slug: "hot-take" } });
    expect((await getDashboard(b.id)).games[0].choosing).toBe(true);
    expect(await as(a, () => acceptGame(id, "hot-take"))).toHaveProperty("error"); // not your own

    expect(await as(b, () => proposeGame(id, "wavelength"))).toEqual({ success: true });
    expect(await as(a, () => proposeGame(id, "story-chain"))).toHaveProperty("error"); // one each
    expect(await as(a, () => acceptGame(id, "hot-take"))).toHaveProperty("error"); // stale
    expect(await as(a, () => acceptGame(id, "wavelength"))).toEqual({ success: true });
    expect(await detail(b, id)).toMatchObject({ slug: "wavelength", choice: null });
    await finish("friends", id, a, b);
    expect((await detail(a, id)).bothDone).toBe(true);
  });

  it("falls back on the suggested game, and playing settles it", async () => {
    const { a, b, id } = await pair("biz");
    await as(a, () => proposeGame(id, "hot-take"));
    expect(await as(b, () => keepSuggestedGame(id))).toEqual({ success: true });
    expect(await as(a, () => acceptGame(id, "hot-take"))).toHaveProperty("error");
    await finish("biz", id, a);
    expect(await as(b, () => proposeGame(id, "hot-take"))).toHaveProperty("error");
    expect((await detail(b, id)).slug).toBe("this-or-that");
  });

  it("Biz never offers a game that isn't for Biz", async () => {
    const { a, id } = await pair("biz");
    expect(await as(a, () => proposeGame(id, "story-chain"))).toHaveProperty("error");
    expect((await detail(a, id)).choice!.options.map((o) => o.slug)).not.toContain("story-chain");
  });

  it("starts from people's go-to games", async () => {
    const [a, b] = [await join("friends"), await join("friends")];
    await as(b, () => savePreferences({ ...DEFAULTS, defaultGame: "hot-take" }));
    const { matchId } = await as(a, () => findMatch("friends"));
    expect((await detail(a, matchId!)).choice!.proposal).toMatchObject({ mine: false, slug: "hot-take" });

    const [c, d] = [await join("biz"), await join("biz")];
    for (const p of [c, d]) await as(p, () => savePreferences({ ...DEFAULTS, defaultGame: "wavelength" }));
    const same = await as(c, () => findMatch("biz"));
    expect(await detail(d, same.matchId!)).toMatchObject({ slug: "wavelength", choice: null });
  });
});

describe("quiet endings", () => {
  it("ends early when someone it's waiting on stops showing up", async () => {
    const { a, b, id } = await pair("friends");
    await local.db.query("update matches set created_at = now() - interval '40 hours' where id = $1", [id]);
    expect((await detail(a, id)).myDone).toBe(false);
    await finish("friends", id, a);
    await idle(a, 40); // done their part, so being away is fine
    expect((await detail(b, id)).theirDone).toBe(true);
    await idle(b, 40);
    expect(await as(a, () => getMatchDetail(id))).toHaveProperty("error");
    // Coming back doesn't bring it back.
    expect(await as(b, () => getMatchDetail(id))).toHaveProperty("error");
  });

  it("doesn't match anyone with someone who has gone away", async () => {
    const [a, b] = [await join("friends"), await join("friends")];
    await idle(b, 24 * 20);
    expect(await as(a, () => findMatch("friends"))).toHaveProperty("error");
  });

  it("leaving, being blocked and running out of time look identical", async () => {
    const seen = [];
    for (const end of [
      (p: Player, id: string) => as(p, () => leaveMatch(id, true)),
      (p: Player, id: string) => as(p, () => blockUserFromMatch(id)),
      (_: Player, id: string) => local.db.query("update matches set expires_at = now() - interval '1 minute' where id = $1", [id]),
    ]) {
      await local.db.query("truncate users cascade");
      const { a, b, id } = await pair("dating");
      await end(a, id);
      seen.push([
        await as(b, () => getMatchDetail(id)), await as(b, () => getFieldNotes(id)), await as(b, () => submitGameAnswers(id, {})),
        await getDashboard(b.id), await as(b, () => findMatch("dating")), (await as(b, () => listPastPlayers())).map((p) => p.name),
      ]);
    }
    expect(seen[1]).toEqual(seen[0]);
    expect(seen[2]).toEqual(seen[0]);
  });

  it("people can meet again after a month, unless one said never", async () => {
    for (const never of [false, true]) {
      await local.db.query("truncate users cascade");
      const { a, b, id } = await pair("friends");
      await as(b, () => leaveMatch(id, never));
      expect(await as(a, () => findMatch("friends"))).toHaveProperty("error");
      await local.db.query("update matches set created_at = now() - interval '31 days'");
      expect("matchId" in (await as(a, () => findMatch("friends")))).toBe(!never);
    }
  });
});

describe("block review", () => {
  it("flags at one block, asks for review at two, and can pause or clear", async () => {
    const bad = await join("friends");
    for (const expected of [1, 2]) {
      const p = await join("friends");
      const { matchId } = await as(p, () => findMatch("friends"));
      await as(p, () => blockUserFromMatch(matchId!));
      await as(p, () => leaveVertical("friends")); // so the next person can only meet the same one
      expect(await as(admin, () => listAccountsToReview())).toMatchObject([{ id: bad.id, blocks: expected, paused: false }]);
    }
    await expect(as(bad, () => listAccountsToReview())).rejects.toThrow("Not authorized");
    await expect(as(bad, () => reviewAccount(bad.id, "clear"))).rejects.toThrow("Not authorized");

    await as(admin, () => reviewAccount(bad.id, "pause"));
    const fresh = await join("friends");
    expect((await as(bad, () => findMatch("friends"))).error).toMatch(/paused/);
    await as(admin, () => reviewAccount(bad.id, "clear"));
    expect(await as(admin, () => listAccountsToReview())).toEqual([]);
    expect(fresh.id).toBeDefined();
    expect(await as(bad, () => findMatch("friends"))).toHaveProperty("matchId");
  });

  it("someone who vanished can still be reported", async () => {
    const { a, b, id } = await pair("dating");
    await as(b, () => blockUserFromMatch(id));
    const [past] = await as(a, () => listPastPlayers());
    expect(await as(a, () => reportUser(past.matchId, "Harassment", "", false))).toEqual({ success: true });
  });
});

describe("profile choices", () => {
  it("shows each detail when its owner said to", async () => {
    const { a, b, id } = await pair("biz");
    await as(b, () => savePreferences({ ...DEFAULTS, visibility: { ...DEFAULTS.visibility, bio: "after", interests: "never", age: "first", company: "after" } }));
    expect((await detail(a, id)).partner).toMatchObject({ bio: null, interests: [], age: 30, company: null, city: null });
    await finish("biz", id, a, b);
    expect((await detail(a, id)).partner).toMatchObject({ bio: "Hi there", interests: [], age: 30, company: "Secret Co", city: "Queens" });
  });

  it("needs a name, and keeps contact details out of it", async () => {
    const p = await signUp();
    expect(await as(p, () => saveProfile(form({ displayName: " " })))).toHaveProperty("error");
    expect(await as(p, () => saveProfile(form({ displayName: "212-555-0142" })))).toHaveProperty("error");
  });

  it("keeps optional quiz answers through a retake", async () => {
    const p = await join("friends");
    await as(p, () => saveQuiz({ pace: "pace-quick", talk: "nonsense" }));
    await as(p, () => saveQuiz(CREATOR));
    expect((await getOnboarding(p.id)).profile!.quiz_answers).toEqual({ ...CREATOR, pace: "pace-quick" });
  });
});

describe("nearby and rooms", () => {
  it("nearby needs both people opted in and in one city", async () => {
    const [a, b] = [await join("friends"), await join("friends")];
    expect(await as(a, () => findMatch("friends", { nearby: true }))).toHaveProperty("error");
    await as(a, () => savePreferences({ ...DEFAULTS, nearby: true }));
    expect(await as(a, () => findMatch("friends", { nearby: true }))).toHaveProperty("error");
    await as(b, () => savePreferences({ ...DEFAULTS, nearby: true }));
    await local.db.query("update profiles set location = 'Paris' where user_id = $1", [b.id]);
    expect(await as(a, () => findMatch("friends", { nearby: true }))).toHaveProperty("error");
    await local.db.query("update profiles set location = 'NYC' where user_id = $1", [b.id]);
    expect(await as(a, () => findMatch("friends", { nearby: true }))).toHaveProperty("matchId");
  });

  it("a room only matches the people in it, and only admins run them", async () => {
    const [a, b, outsider] = [await join("friends"), await join("friends"), await join("friends")];
    await expect(as(a, () => createRoom({ name: "Mine", vertical: "friends", hours: 3 }))).rejects.toThrow("Not authorized");
    await expect(as(a, () => listRooms())).rejects.toThrow("Not authorized");
    expect(await as(admin, () => createRoom({ name: "Launch", vertical: "friends", hours: 3 }))).toEqual({ success: true });
    const [room] = await as(admin, () => listRooms());

    expect(await as(a, () => joinRoom("WRONG1"))).toHaveProperty("error");
    expect(await as(a, () => joinRoom(` ${room.code!.toLowerCase()} `))).toEqual({ roomId: room.id });
    expect(await as(a, () => findMatch("friends", { roomId: room.id }))).toHaveProperty("error"); // alone in there
    expect(await as(outsider, () => findMatch("friends", { roomId: room.id }))).toHaveProperty("error");
    await as(b, () => joinRoom(room.code!));

    const { matchId } = await as(a, () => findMatch("friends", { roomId: room.id }));
    expect((await as(b, () => findMatch("friends", { roomId: room.id }))).matchId).toBe(matchId);
    expect((await as(outsider, () => findMatch("friends"))).matchId).not.toBe(matchId);

    await as(admin, () => closeRoom(room.id));
    expect(await as(a, () => myRooms())).toEqual([]);
    expect(await as(outsider, () => joinRoom(room.code!))).toHaveProperty("error");
  });
});
