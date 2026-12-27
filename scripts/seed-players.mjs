// Made-up players for local development and tests. Reserved .test addresses.
const VIBES = ["explorer", "challenger", "creator", "wanderer"];
const NAMES = ["Ada Test", "Ben Test", "Cleo Test", "Dev Test", "Esme Test", "Finn Test", "Gia Test", "Hugo Test", "Ines Test", "Jude Test", "Kira Test", "Leo Test"];
const INTERESTS = [["Film", "Coffee", "Hiking"], ["Coffee", "Startups", "Running"], ["Film", "Live music", "Cooking"], ["Hiking", "Books", "Film"]];
const INDUSTRIES = ["Tech", "Design", "Finance", "Music & audio"];
const GENDERS = ["woman", "man", "Female", "nonbinary"];
const SEEKING = [["men"], ["women"], ["everyone"], ["everyone"]];
const INTENTS = {
  friends: ["new-in-town", "expand-circle", "activity-partners"],
  biz: ["find-mentor", "be-mentor", "collaborate", "network", "hiring", "job-hunting"],
  dating: ["casual", "serious", "open"],
};

export async function seedPlayers(db, perVertical = 12) {
  const addUser = async (email, name) =>
    (await db.query("insert into users (email, name, google_id, email_domain) values ($1, $2, $1, $3) returning id", [email, name, email.split("@")[1]])).rows[0].id;

  await addUser("new@fieldday.test", "Nova Test");
  const admin = await addUser("admin@fieldday.test", "Admin Test");
  await db.query("insert into profiles (user_id, age, vibe_type) values ($1, 30, 'creator')", [admin]);
  await db.query("insert into vertical_enrollments (user_id, vertical, intent) values ($1, 'friends', 'new-in-town')", [admin]);

  for (const vertical of ["friends", "biz", "dating"]) {
    for (let i = 0; i < perVertical; i++) {
      const id = await addUser(`${vertical.replace("friends", "friend")}${i + 1}@fieldday.test`, NAMES[i % NAMES.length]);
      await db.query(
        "insert into profiles (user_id, age, bio, location, gender, vibe_type, interests) values ($1, $2, $3, 'New York', $4, $5, $6)",
        [id, 24 + i, "Here for the games.", GENDERS[i % 4], VIBES[i % 4], INTERESTS[i % 4]]
      );
      await db.query("insert into vertical_enrollments (user_id, vertical, intent, seeking) values ($1, $2, $3, $4)", [
        id, vertical, INTENTS[vertical][i % INTENTS[vertical].length], vertical === "dating" ? SEEKING[i % 4] : [],
      ]);
      if (vertical === "biz") {
        await db.query("insert into biz_profiles (user_id, headline, industry, company) values ($1, $2, $3, $4)", [
          id, `Runs a small ${INDUSTRIES[i % 4].toLowerCase()} studio`, INDUSTRIES[i % 4], `Company ${i % 6}`,
        ]);
      }
    }
  }
}
