import type { VibeType, Vertical, DbBizProfile, DbProfile, DbUser } from "./types";
import { GAME_BY_SLUG, LONG_GAMES } from "./games-data";
import { genderGroup } from "./profile-options";
import { cleanAnswers, habitsFit } from "./quiz";
import { intentFit } from "./verticals";

// ─── Vibe type compatibility matrix ──────────────────────────────────────────
// Ported from api/matching.py — scores range 0.2–1.0
const VIBE_COMPAT: Record<VibeType, Record<VibeType, number>> = {
  explorer:   { explorer: 0.8, challenger: 0.6, creator: 0.7, wanderer: 0.6 },
  challenger: { explorer: 0.6, challenger: 0.9, creator: 0.7, wanderer: 0.5 },
  creator:    { explorer: 0.7, challenger: 0.7, creator: 0.8, wanderer: 0.8 },
  wanderer:   { explorer: 0.6, challenger: 0.5, creator: 0.8, wanderer: 0.7 },
};

// ─── Game suggestion per vibe pairing ────────────────────────────────────────
type VibeCombo = `${VibeType}+${VibeType}`;

// Always a game that runs inside Field Day, so both answers come back to the
// match and there is something to compare. External games live on /games.
const GAME_SUGGESTIONS: Record<VibeCombo, { slug: string; why: string }> = {
  "explorer+explorer":     { slug: "this-or-that", why: "Two curious people, fifteen quick choices. Find out where you split." },
  "challenger+challenger": { slug: "hot-take",     why: "Two strong opinions. Neither of you is backing down." },
  "creator+creator":       { slug: "story-chain",  why: "Two makers, one story. It will go somewhere strange." },
  "wanderer+wanderer":     { slug: "this-or-that", why: "Low stakes, low pressure, and surprisingly revealing." },
  "explorer+challenger":   { slug: "hot-take",     why: "Curiosity meets conviction. Someone's mind might change." },
  "challenger+explorer":   { slug: "hot-take",     why: "Curiosity meets conviction. Someone's mind might change." },
  "explorer+creator":      { slug: "wavelength",   why: "See if your minds map the world the same way." },
  "creator+explorer":      { slug: "wavelength",   why: "See if your minds map the world the same way." },
  "explorer+wanderer":     { slug: "this-or-that", why: "One plans the detour, one enjoys it. See what you agree on." },
  "wanderer+explorer":     { slug: "this-or-that", why: "One plans the detour, one enjoys it. See what you agree on." },
  "challenger+creator":    { slug: "wavelength",   why: "Precision meets imagination. How close can you land?" },
  "creator+challenger":    { slug: "wavelength",   why: "Precision meets imagination. How close can you land?" },
  "challenger+wanderer":   { slug: "hot-take",     why: "One of you will rate everything a 10. Guess who." },
  "wanderer+challenger":   { slug: "hot-take",     why: "One of you will rate everything a 10. Guess who." },
  "creator+wanderer":      { slug: "story-chain",  why: "You'll build something weird and wonderful together." },
  "wanderer+creator":      { slug: "story-chain",  why: "You'll build something weird and wonderful together." },
};

// ─── Types ───────────────────────────────────────────────────────────────────

export interface MatchCandidate {
  user: DbUser;
  profile: DbProfile;
  // Who this candidate wants to be matched with, for this vertical's
  // enrollment (vertical_enrollments.seeking). Required to clear the dating
  // hard filter below — missing data excludes the candidate from Dating
  // pairing rather than defaulting to "compatible with anyone".
  seeking?: string[];
  // Why they joined this vertical (vertical_enrollments.intent).
  intent?: string | null;
  biz?: Pick<DbBizProfile, "industry" | "company"> | null;
  preferNoDrawing?: boolean;
}

const wantsShort = (c: MatchCandidate) => c.profile.quiz_answers?.pace === "pace-quick";

export interface MatchPair {
  player1: MatchCandidate;
  player2: MatchCandidate;
  score: number;
  suggested_game: string;
  match_reason: {
    score: number;
    game_name: string;
    game_url: string | null;
    why: string;
    type_combo: string;
  };
}

// ─── Scoring weights (tunable per vertical) ───────────────────────────────────

interface ScoringWeights {
  vibeCompat: number;
  intent: number;
  interests: number;
  differentOrg: number;
  drawingCompat: number;
  durationCompat: number;
}

// Each row adds up to 1, so scores are comparable and stay between 0 and 1.
const VERTICAL_WEIGHTS: Record<Vertical, ScoringWeights> = {
  friends: { vibeCompat: 0.30, intent: 0.20, interests: 0.40, differentOrg: 0,    drawingCompat: 0.05, durationCompat: 0.05 },
  biz:     { vibeCompat: 0.15, intent: 0.40, interests: 0.20, differentOrg: 0.15, drawingCompat: 0.05, durationCompat: 0.05 },
  dating:  { vibeCompat: 0.25, intent: 0.30, interests: 0.35, differentOrg: 0,    drawingCompat: 0.05, durationCompat: 0.05 },
};

const MAX_HABITS_SHARE = 0.25;

// ─── Same company check ───────────────────────────────────────────────────────
// Most people sign in with a personal address, so a shared public email domain
// says nothing about where they work.
const PUBLIC_EMAIL_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "live.com", "yahoo.com",
  "icloud.com", "me.com", "mac.com", "aol.com", "proton.me", "protonmail.com",
]);

function sameOrg(a: MatchCandidate, b: MatchCandidate): boolean {
  const domain = a.user.email_domain?.toLowerCase();
  if (domain && domain === b.user.email_domain?.toLowerCase() && !PUBLIC_EMAIL_DOMAINS.has(domain)) return true;
  const company = a.biz?.company?.trim().toLowerCase();
  return Boolean(company) && company === b.biz?.company?.trim().toLowerCase();
}

// ─── Pair scoring ─────────────────────────────────────────────────────────────

function scorePair(
  a: MatchCandidate,
  b: MatchCandidate,
  vertical: Vertical
): number {
  const w = VERTICAL_WEIGHTS[vertical];

  // Vibe compatibility
  const vibeA = a.profile.vibe_type ?? "wanderer";
  const vibeB = b.profile.vibe_type ?? "wanderer";
  const vibeScore = VIBE_COMPAT[vibeA][vibeB] * w.vibeCompat;

  const intentScore = intentFit(vertical, a.intent, b.intent) * w.intent;
  const orgScore = sameOrg(a, b) ? 0 : w.differentOrg;

  // Interest overlap (Jaccard similarity)
  const ia = new Set(a.profile.interests ?? []);
  const ib = new Set(b.profile.interests ?? []);
  const intersection = [...ia].filter((x) => ib.has(x)).length;
  const union = new Set([...ia, ...ib]).size;
  const interestScore = union === 0 ? 0 : (intersection / union) * w.interests;

  // Drawing compatibility
  const bothOk = !a.preferNoDrawing && !b.preferNoDrawing;
  const drawScore = bothOk ? w.drawingCompat : 0;

  // Duration compatibility
  const durationScore = wantsShort(a) === wantsShort(b) ? w.durationCompat : 0;

  const base = vibeScore + intentScore + orgScore + interestScore + drawScore + durationScore;

  // The optional quiz answers take over up to a quarter of the score, in step
  // with how many of them both people have given.
  const habits = habitsFit(cleanAnswers(a.profile.quiz_answers), cleanAnswers(b.profile.quiz_answers));
  const share = MAX_HABITS_SHARE * habits.known;
  return base * (1 - share) + habits.fit * share;
}

// ─── Game suggestion ──────────────────────────────────────────────────────────

function suggestGame(
  a: MatchCandidate,
  b: MatchCandidate,
  vertical: Vertical
): { slug: string; why: string } {
  const vibeA = a.profile.vibe_type ?? "wanderer";
  const vibeB = b.profile.vibe_type ?? "wanderer";

  const comboKey: VibeCombo = `${vibeA}+${vibeB}`;
  let suggestion = GAME_SUGGESTIONS[comboKey];

  // Override: not every game suits every vertical
  if (!GAME_BY_SLUG.get(suggestion.slug)?.compatible_verticals.includes(vertical)) {
    suggestion = { slug: "wavelength", why: "The fastest way to find out if you think alike." };
  }

  // Override: short session + long game
  const wantShort = wantsShort(a) || wantsShort(b);
  if (wantShort && LONG_GAMES.has(suggestion.slug)) {
    suggestion = { slug: "hot-take", why: "Quick, punchy, revealing. Perfect for a short session." };
  }

  return suggestion;
}

// ─── Canonical pair key, for blocked-pair lookups ─────────────────────────

export function pairKey(userIdA: string, userIdB: string): string {
  return [userIdA, userIdB].sort().join(":");
}

// ─── Dating hard filter ────────────────────────────────────────────────────
// Gender/seeking compatibility is a hard gate, not a scoring weight — an
// incompatible pair must never be matched, regardless of how well their
// vibes/interests score. Fails closed: if either side is missing gender or
// seeking data, the pair is excluded rather than assumed compatible.

function datingCompatible(a: MatchCandidate, b: MatchCandidate): boolean {
  const genderA = a.profile.gender;
  const genderB = b.profile.gender;
  const seekingA = a.seeking ?? [];
  const seekingB = b.seeking ?? [];

  if (!genderA || !genderB || seekingA.length === 0 || seekingB.length === 0) {
    return false;
  }

  const wants = (seeking: string[], gender: string) => {
    if (seeking.includes("everyone")) return true;
    const group = genderGroup(gender);
    return group !== null && seeking.includes(group);
  };
  return wants(seekingA, genderB) && wants(seekingB, genderA);
}

// ─── Shared eligibility check ──────────────────────────────────────────────
// Hard constraints that apply regardless of batch (runMatching) or on-demand
// (findBestMatch) matching: never matched, no exceptions.

function isEligiblePair(
  a: MatchCandidate,
  b: MatchCandidate,
  vertical: Vertical,
  blockedPairs: Set<string>
): boolean {
  if (a.user.id === b.user.id) return false;
  if (blockedPairs.has(pairKey(a.user.id, b.user.id))) return false;
  if (vertical === "dating" && !datingCompatible(a, b)) return false;
  return true;
}

// Biz is for meeting people outside your own company. Colleagues are only
// paired when there is nobody else.
function colleaguesInBiz(a: MatchCandidate, b: MatchCandidate, vertical: Vertical): boolean {
  return vertical === "biz" && sameOrg(a, b);
}

function buildMatchResult(
  a: MatchCandidate,
  b: MatchCandidate,
  score: number,
  vertical: Vertical
): MatchPair {
  const game = suggestGame(a, b, vertical);
  const vibeA = a.profile.vibe_type ?? "wanderer";
  const vibeB = b.profile.vibe_type ?? "wanderer";

  return {
    player1: a,
    player2: b,
    score,
    suggested_game: game.slug,
    match_reason: {
      score,
      game_name: GAME_BY_SLUG.get(game.slug)?.name ?? game.slug,
      game_url: GAME_BY_SLUG.get(game.slug)?.external_url ?? null,
      why: game.why,
      type_combo: `${vibeA}+${vibeB}`,
    },
  };
}

// ─── On-demand single match (Discover) ─────────────────────────────────────
// Finds the single best candidate for one user against a candidate pool,
// rather than pairing up an entire batch. Used by the Discover flow, where
// a user asks to be matched right now rather than waiting for a scheduled
// batch drop.

export function findBestMatch(
  user: MatchCandidate,
  pool: MatchCandidate[],
  vertical: Vertical,
  blockedPairs: Set<string> = new Set()
): MatchPair | null {
  for (const allowColleagues of [false, true]) {
    let best: MatchCandidate | null = null;
    let bestScore = -1;

    for (const candidate of pool) {
      if (!isEligiblePair(user, candidate, vertical, blockedPairs)) continue;
      if (!allowColleagues && colleaguesInBiz(user, candidate, vertical)) continue;

      const s = scorePair(user, candidate, vertical);
      if (s > bestScore) {
        bestScore = s;
        best = candidate;
      }
    }

    if (best) return buildMatchResult(user, best, bestScore, vertical);
  }

  return null;
}

// ─── Greedy batch matching (Hungarian is overkill for <1000 candidates) ────

export function runMatching(
  pool: MatchCandidate[],
  vertical: Vertical,
  blockedPairs: Set<string> = new Set()
): MatchPair[] {
  const unmatched = [...pool];
  const pairs: MatchPair[] = [];

  while (unmatched.length >= 2) {
    const a = unmatched.shift()!;
    let bestScore = -1;
    let bestIdx = -1;

    for (const allowColleagues of [false, true]) {
      for (let i = 0; i < unmatched.length; i++) {
        const b = unmatched[i];
        if (!isEligiblePair(a, b, vertical, blockedPairs)) continue;
        if (!allowColleagues && colleaguesInBiz(a, b, vertical)) continue;

        const s = scorePair(a, b, vertical);
        if (s > bestScore) {
          bestScore = s;
          bestIdx = i;
        }
      }
      if (bestIdx !== -1) break;
    }

    // Nobody fits this person. Leave them out and keep pairing the rest.
    if (bestIdx === -1) continue;

    const b = unmatched.splice(bestIdx, 1)[0];
    pairs.push(buildMatchResult(a, b, bestScore, vertical));
  }

  return pairs;
}
