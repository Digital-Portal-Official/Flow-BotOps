require("dotenv").config({
  path: require("node:path").resolve(__dirname, "../.env"),
  quiet: true,
});
const User = require("./src/models/User");

async function enroll() {
  const [role, email] = process.argv.slice(2);
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.BOTOPS_DEMO !== "1" ||
    !["reviewer", "operator"].includes(role) ||
    !require("zod").z.email().safeParse(email).success
  )
    throw Error();
  await require("./src/config/database")();
  if (await User.exists({ email: email.toLowerCase(), tenantId: "demo" }))
    throw Error();
  const ask = (await import("@inquirer/password")).default;
  const password = await ask({
    message: "New account password (16-128 characters)",
  });
  if (password.length < 16 || password.length > 128) throw Error();
  const user = new User({
    role,
    email: email.toLowerCase(),
    name: role,
    tenantId: "demo",
    passwordHash: await require("./src/services/passwordService").hashPassword(
      password,
    ),
  });
  await user.save();
  console.clear();
  console.log("Account created. Optional authenticator setup is in Access.");
}
enroll()
  .catch(() => {
    console.error("Enrollment failed");
    process.exitCode = 1;
  })
  .finally(() => require("mongoose").disconnect());
