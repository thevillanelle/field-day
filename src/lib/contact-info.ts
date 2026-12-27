export type ContactFlag = "email" | "phone" | "link" | "handle";

const AT = /\s*(?:@|\(at\)|\[at\]|\sat\s)\s*/.source;
const DOT = /\s*(?:\.|\(dot\)|\[dot\]|\sdot\s)\s*/.source;
const TLD = "(?:com|net|org|io|co|me|edu|gov|app|dev|us|uk|ca|fr)";

// Bare domains leave out endings that are also words, so a missing space after
// a full stop ("love it.me too") isn't read as a link.
const BARE_TLD = "(?:com|net|org|io|co|edu|gov|app|dev|uk|ca|fr)";

const PATTERNS: [ContactFlag, RegExp][] = [
  ["email", new RegExp(`[a-z0-9._%+-]+${AT}[a-z0-9-]+${DOT}${TLD}\\b`, "i")],
  ["link", new RegExp(`(?:https?://|www\\.)\\S+|(?<![@\\w])[a-z0-9-]+\\.${BARE_TLD}(?:/\\S*)?(?!\\w)`, "i")],
  ["handle", /(?<!\w)@[a-z0-9_.]{3,}/i],
  // "my insta is foo", "snap: foo", "whatsapp me". The bare word "signal" or
  // "snap" on its own is ordinary English, so those need a separator after.
  ["handle", /\b(?:insta(?:gram)?|snapchat|whats\s?app|telegram|wechat|tiktok|discord|kik)\b/i],
  ["handle", /\b(?:ig|snap|signal)\s*(?::|=|\bis\b)\s*\S{3,}/i],
];

const DIGIT_WORDS: Record<string, string> = {
  zero: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};

function hasPhoneNumber(text: string): boolean {
  const digits = text
    .toLowerCase()
    .replace(/\b(?:zero|one|two|three|four|five|six|seven|eight|nine)\b/g, (w) => DIGIT_WORDS[w]);
  // 9 to 15 digits joined only by phone-style separators.
  return /(?<!\d)\+?\d(?:[\s().-]{0,3}\d){8,14}(?!\d)/.test(digits);
}

// Best effort by design: flags the obvious ways people move a chat off the
// app so it can be shown to the recipient and reviewed. It never blocks.
export function detectContactInfo(text: string): ContactFlag[] {
  const found = new Set<ContactFlag>();
  if (hasPhoneNumber(text)) found.add("phone");
  for (const [flag, pattern] of PATTERNS) if (pattern.test(text)) found.add(flag);
  if (found.has("email")) found.delete("link");
  return [...found];
}
