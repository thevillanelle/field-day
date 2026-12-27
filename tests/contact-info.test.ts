import { describe, expect, it } from "vitest";
import { detectContactInfo } from "@/lib/contact-info";

describe("detectContactInfo", () => {
  it.each([
    ["email me: sam@example.com", "email"],
    ["sam at example dot com", "email"],
    ["call (212) 555-0142", "phone"],
    ["+44 20 7946 0958", "phone"],
    ["two one two five five five 0142", "phone"],
    ["see https://example.org/x", "link"],
    ["it's on mysite.com", "link"],
    ["I'm @samplays", "handle"],
    ["my insta is samplays", "handle"],
    ["snap: samplays", "handle"],
  ])("flags %s", (text, flag) => expect(detectContactInfo(text)).toContain(flag));

  it.each([
    "That was fun, rematch at 7:30 on 12/28?",
    "I scored 10, 9, 8, 7 and 10 on those!",
    "Oh snap, you're good at this.",
    "I took that as a signal to stop. Ha.",
    "I love it.me too",
    "One or two rounds, maybe three",
    "Born in 1994, moved in 2016",
  ])("leaves alone: %s", (text) => expect(detectContactInfo(text)).toEqual([]));
});
