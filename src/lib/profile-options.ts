export const MIN_AGE = 18;

export const GENDERS = [
  { id: "woman", label: "Woman" },
  { id: "man", label: "Man" },
  { id: "nonbinary", label: "Nonbinary" },
  { id: "self-described", label: "I'd rather describe it myself" },
] as const;

// A listed option by its label, or whatever someone wrote for themselves.
export const genderLabel = (gender: string | null) => GENDERS.find((g) => g.id === gender)?.label ?? gender;

export const SEEKING_OPTIONS = [
  { id: "women", label: "Women" },
  { id: "men", label: "Men" },
  { id: "nonbinary", label: "Nonbinary people" },
  { id: "everyone", label: "Everyone" },
] as const;

// What someone typed or picked for gender, mapped to the group the other
// side's "seeking" list uses. Unrecognised answers return null, which means
// they are only shown to people open to everyone, never guessed at.
const GENDER_GROUPS: Record<string, "women" | "men" | "nonbinary"> = {
  woman: "women", women: "women", female: "women", f: "women", girl: "women",
  "trans woman": "women", "transgender woman": "women", "cis woman": "women",
  man: "men", men: "men", male: "men", m: "men", guy: "men",
  "trans man": "men", "transgender man": "men", "cis man": "men",
  nonbinary: "nonbinary", "non binary": "nonbinary", nb: "nonbinary", enby: "nonbinary",
  genderqueer: "nonbinary", genderfluid: "nonbinary", agender: "nonbinary",
};

export function genderGroup(gender: string | null | undefined) {
  if (!gender) return null;
  return GENDER_GROUPS[gender.trim().toLowerCase().replace(/[-_]+/g, " ").replace(/\s+/g, " ")] ?? null;
}

export const INTERESTS = [
  "Art", "Board games", "Books", "Coffee", "Comedy", "Cooking", "Cycling", "Dancing",
  "Design", "Fashion", "Film", "Fitness", "Food", "Gaming", "Hiking", "History",
  "Languages", "Live music", "Making music", "Museums", "Pets", "Photography",
  "Podcasts", "Politics", "Reality TV", "Running", "Science", "Sports", "Startups",
  "Tech", "Theater", "Travel", "Volunteering", "Wellness", "Writing", "Yoga",
];
export const MAX_INTERESTS = 8;

export const INDUSTRIES = [
  "Architecture & real estate", "Arts & entertainment", "Beauty & fashion", "Consulting",
  "Design", "Education", "Engineering", "Finance", "Food & hospitality", "Government",
  "Health", "Law", "Marketing & PR", "Media & publishing", "Music & audio", "Nonprofit",
  "Retail", "Sales", "Science & research", "Tech", "Trades", "Other",
];
