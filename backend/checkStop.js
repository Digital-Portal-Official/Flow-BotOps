// Dedicated Mongo database and Redis key prefix keep the global stop test off the demo.
const app = require("./src/server");
const m = require("mongoose");
const Redis = require("ioredis");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const User = require("./src/models/User");
const { Bot, Run, Event } = require("./src/ops");
const Credential = require("./src/models/Credential");
const {
  createSession,
  verifyAccessToken,
} = require("./src/services/tokenService");
const { generateSecret, createTOTP } = require("./src/services/mfaService");
const { encryptSecret } = require("./src/services/mfaEncryption");
const prefix = "stoptest" + crypto.randomUUID().replaceAll("-", "");
const tenantId = prefix;
let redis, server;
async function check() {
  await m.connect("mongodb://127.0.0.1:27017/flow_security_tests", {
    user: process.env.MONGO_USER,
    pass: process.env.MONGO_PASSWORD,
    authSource: "admin",
  });
  if (m.connection.name !== "flow_security_tests") throw Error();
  redis = app.locals.redis = new Redis({
    host: "127.0.0.1",
    password: process.env.REDIS_PASSWORD,
    keyPrefix: prefix + ":",
  });
  server = app.listen(0, "127.0.0.1");
  const secret = generateSecret();
  const user = new User({
    name: "Synthetic",
    role: "admin",
    email: prefix + "@example.com",
    tenantId,
    passwordHash: await require("./src/services/passwordService").hashPassword(
      crypto.randomUUID(),
    ),
    mfaEnabled: true,
  });
  user.mfaSecret = encryptSecret(secret, tenantId, user._id);
  await user.save();
  let { accessToken } = await createSession(user, redis);
  await redis.set(
    "mfa:session:" + verifyAccessToken(accessToken).sid,
    String(user._id),
    "EX",
    300,
  );
  const request = async (route, data, expected) => {
    const response = await fetch(
      "http://127.0.0.1:" + server.address().port + "/api/ops/" + route,
      {
        method: "POST",
        headers: {
          Cookie: "accessToken=" + accessToken,
          "X-BotOps": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(data),
      },
    );
    assert.equal(response.status, expected);
  };
  for (const status of ["active", "queued", "scheduled"])
    await Run.create({ tenantId, status });
  await request("stop", {}, 200);
  assert.equal(await Run.countDocuments({ tenantId, status: "cancelled" }), 3);
  assert.equal(await redis.get("flow:stop"), "1");
  const bot = await Bot.create({
    tenantId,
    name: "Fixture",
    version: 1,
    status: "approved",
  });
  const id = new m.Types.ObjectId();
  await Credential.create({
    _id: id,
    tenantId,
    name: "Fixture",
    createdBy: user._id,
    portalOrigin: require("../worker/protocol").origin,
    ...require("./src/services/vault")(
      { _id: id, tenantId, portalOrigin: require("../worker/protocol").origin },
      { username: crypto.randomUUID(), password: crypto.randomUUID() },
    ),
  });
  const token = () => createTOTP(user.email, secret).generate();
  await request(
    "run",
    { id: bot._id, credential: id, delay: 0, otp: token() },
    409,
  );
  await User.updateOne(
    { _id: user._id, tenantId },
    { $set: { mfaLastCounter: -1 } },
  );
  await request("resume", { otp: token() }, 200);
  assert.equal(await redis.get("flow:stop"), null);
  assert.equal(await redis.get("flow:epoch"), "1");
  await User.updateOne(
    { _id: user._id, tenantId },
    { $set: { role: "reviewer", mfaLastCounter: -1 } },
  );
  const own = await Bot.create({
    tenantId,
    name: "Own",
    creator: String(user._id),
    status: "pending",
    version: 1,
  });
  await request("review", { id: own._id, approve: true, otp: token() }, 401);
  const reviewer = await User.findOne({_id:user._id,tenantId});
  accessToken=(await createSession(reviewer,redis)).accessToken;
  await redis.set("mfa:session:"+verifyAccessToken(accessToken).sid,String(user._id),"EX",300);
  await request("review", { id: own._id, approve: true, otp: token() }, 403);
  assert(await Event.exists({ tenantId, alert: true }));
  console.log(
    "PASS stop cancellation new run denial resume self-approval denial alerts",
  );
}
check()
  .catch((e) => {
    console.error(e.name, e.code,e.stack.split("\n").find(l=>l.includes("checkStop.js")));
    process.exitCode = 1;
  })
  .finally(async () => {
    if (server) server.close();
    if (redis) {
      for (const key of await redis.keys(prefix + ":*"))
        if (key.startsWith(prefix + ":"))
          await redis.del(key.slice(prefix.length + 1));
      redis.disconnect();
    }
    if (m.connection.name === "flow_security_tests")
      for (const model of [User, Bot, Event, Credential, Run])
        await model.deleteMany({ tenantId });
    await m.disconnect();
  });
