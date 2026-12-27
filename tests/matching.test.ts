import { describe, expect, it } from "vitest";
import { cityKey } from "@/lib/city";
import { GAME_BY_SLUG } from "@/lib/games-data";
import { findBestMatch, pairKey, runMatching, type MatchCandidate } from "@/lib/matching";
import { genderGroup } from "@/lib/profile-options";
import type { LiveVertical, VibeType } from "@/lib/types";
import { intentFit } from "@/lib/verticals";

let n = 0;
function player(over: { vibe?: VibeType | null; gender?: string | null; seeking?: string[]; intent?: string; interests?: string[]; domain?: string; company?: string; quiz?: Record<string, string> } = {}): MatchCandidate {
  const id = `p${++n}`;
  return {
    user: { id, email: "", name: id, avatar_url: null, google_id: id, email_domain: over.domain ?? "gmail.com", created_at: "", last_active_at: "", reviewed_at: null, paused_at: null },
    profile: { user_id: id, bio: null, age: 30, location: null, gender: over.gender ?? null, vibe_type: over.vibe === undefined ? "explorer" : over.vibe, quiz_answers: over.quiz ?? null, skills: [], interests: over.interests ?? [], hobbies: [], is_public: true, display_name: null, visibility: {}, default_game: null, nearby: false },
    seeking: over.seeking,
    intent: over.intent,
    biz: over.company ? { industry: "Tech", company: over.company } : null,
  };
}
const best = (me: MatchCandidate, pool: MatchCandidate[], v: LiveVertical, blocked?: Set<string>) => findBestMatch(me, pool, v, blocked)?.player2;

describe("every vertical", () => {
  const vibes: (VibeType | null)[] = ["explorer", "challenger", "creator", "wanderer", null];
  it.each(["friends", "biz", "dating"] as const)("%s always suggests a game that runs in the app and suits it", (v) => {
    for (const a of vibes) for (const b of vibes) {
      const open = { gender: "woman", seeking: ["everyone"] };
      const pair = findBestMatch(player({ vibe: a, ...open }), [player({ vibe: b, ...open })], v)!;
      const game = GAME_BY_SLUG.get(pair.suggested_game)!;
      expect(game.is_native).toBe(true);
      expect(game.compatible_verticals).toContain(v);
      expect(pair.score).toBeGreaterThanOrEqual(0);
      expect(pair.score).toBeLessThanOrEqual(1);
    }
  });

  it("handles empty, single and odd pools", () => {
    expect(findBestMatch(player(), [], "friends")).toBeNull();
    expect(runMatching([], "friends")).toEqual([]);
    expect(runMatching([player()], "friends")).toEqual([]);
    expect(runMatching([player(), player(), player()], "friends")).toHaveLength(1);
  });

  it("never matches a blocked pair, or someone with themselves", () => {
    const [a, b] = [player(), player()];
    expect(best(a, [b], "friends", new Set([pairKey(b.user.id, a.user.id)]))).toBeUndefined();
    expect(best(a, [a], "friends")).toBeUndefined();
  });

  it("keeps pairing the rest when one person fits nobody", () => {
    const stuck = player({ gender: null });
    const [a, b] = [player({ gender: "woman", seeking: ["women"] }), player({ gender: "woman", seeking: ["women"] })];
    expect(runMatching([stuck, a, b], "dating")).toHaveLength(1);
  });
});

describe("Friends", () => {
  it("prefers shared interests and the same reason for joining", () => {
    const me = player({ interests: ["Film", "Books"], intent: "new-in-town" });
    const alike = player({ interests: ["Film", "Books"], intent: "new-in-town" });
    expect(best(me, [player({ interests: ["Yoga"], intent: "activity-partners" }), alike], "friends")).toBe(alike);
  });
});

describe("Biz", () => {
  it("pairs mentors with mentees and hiring with job hunting", () => {
    const mentor = player({ intent: "be-mentor" });
    expect(best(player({ intent: "find-mentor" }), [player({ intent: "find-mentor" }), player({ intent: "network" }), mentor], "biz")).toBe(mentor);
    expect(intentFit("biz", "hiring", "job-hunting")).toBe(1);
  });

  it("avoids coworkers unless there is nobody else", () => {
    const me = player({ domain: "acme.test", intent: "collaborate" });
    const coworker = player({ domain: "acme.test", intent: "collaborate" });
    const outsider = player({ domain: "other.test", intent: "network" });
    expect(best(me, [coworker, outsider], "biz")).toBe(outsider);
    expect(best(me, [coworker], "biz")).toBe(coworker);
  });

  it("goes by company name, and doesn't treat two Gmail users as coworkers", () => {
    const me = player({ company: "Acme", intent: "collaborate" });
    const coworker = player({ company: " acme ", intent: "collaborate" });
    const gmail = player({ company: "Other", intent: "network" });
    expect(best(me, [coworker, gmail], "biz")).toBe(gmail);
  });
});

describe("Dating", () => {
  it("only matches when both want each other", () => {
    const woman = player({ gender: "woman", seeking: ["men"] });
    expect(best(woman, [player({ gender: "man", seeking: ["men"] })], "dating")).toBeUndefined();
    expect(best(woman, [player({ gender: "woman", seeking: ["women"] })], "dating")).toBeUndefined();
    const yes = player({ gender: "man", seeking: ["women"] });
    expect(best(woman, [yes], "dating")).toBe(yes);
  });

  it("understands gender however it was written", () => {
    for (const g of ["Woman", "female", " F ", "trans woman"]) expect(genderGroup(g)).toBe("women");
    for (const g of ["Non-binary", "nonbinary", "enby"]) expect(genderGroup(g)).toBe("nonbinary");
    expect(genderGroup("Male")).toBe("men");
  });

  it("shows unrecognised genders only to people open to everyone, and fails closed on missing data", () => {
    const own = player({ gender: "two-spirit", seeking: ["everyone"] });
    expect(best(own, [player({ gender: "man", seeking: ["women"] })], "dating")).toBeUndefined();
    expect(best(own, [player({ gender: "man", seeking: ["everyone"] })], "dating")).toBeDefined();
    expect(best(own, [player({ gender: null, seeking: ["everyone"] })], "dating")).toBeUndefined();
    expect(best(own, [player({ gender: "man", seeking: [] })], "dating")).toBeUndefined();
  });

  it("ranks casual and serious apart", () => {
    const me = player({ gender: "man", seeking: ["everyone"], intent: "serious" });
    const casual = player({ gender: "man", seeking: ["everyone"], intent: "casual" });
    const serious = player({ gender: "man", seeking: ["everyone"], intent: "serious" });
    expect(best(me, [casual, serious], "dating")).toBe(serious);
  });
});

describe("optional quiz answers", () => {
  const night = { clock: "clock-night", crowd: "crowd-one", winning: "winning-none" };
  it("prefer the person who answered alike, and count for nothing when unanswered", () => {
    const alike = player({ quiz: night });
    const opposite = player({ quiz: { clock: "clock-morning", crowd: "crowd-many", winning: "winning-lots" } });
    expect(best(player({ quiz: night }), [opposite, alike], "friends")).toBe(alike);
    const score = (a: MatchCandidate, b: MatchCandidate) => findBestMatch(a, [b], "friends")!.score;
    expect(score(player({ quiz: night }), player())).toBe(score(player(), player()));
    expect(score(player({ quiz: night }), alike)).toBeLessThanOrEqual(1);
  });

  it("someone who likes quick games isn't given a long one", () => {
    const quick = player({ vibe: "creator", quiz: { pace: "pace-quick" } });
    expect(findBestMatch(quick, [player({ vibe: "creator" })], "friends")!.suggested_game).toBe("hot-take");
  });
});

describe("cities", () => {
  it("treats the ways people write a city as one place", () => {
    for (const c of ["NYC", "New York City, NY", "new york", "Queens", "N.Y.C."]) expect(cityKey(c)).toBe("new york");
    expect(cityKey("  ")).toBeNull();
    expect(cityKey("Paris, France")).not.toBe(cityKey("NYC"));
  });
});
