const SAME: Record<string, string> = {
  nyc: "new york", ny: "new york", manhattan: "new york", brooklyn: "new york", queens: "new york", bronx: "new york", "the bronx": "new york", "staten island": "new york",
  la: "los angeles", sf: "san francisco", dc: "washington", "washington dc": "washington",
};

// "Queens", "NYC" and "New York City, NY" are all the same place. Field Day
// only ever knows a city, never an address, so it can't tell who is next door.
export function cityKey(location: string | null | undefined): string | null {
  const city = (location ?? "").split(",")[0].toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim().replace(/ city$/, "");
  return city ? (SAME[city] ?? city) : null;
}
