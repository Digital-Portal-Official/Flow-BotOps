const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const random = () => crypto.randomBytes(18).toString("hex");
const tenantId = "test-" + random();
process.env.FLOW_QUEUE_PREFIX = tenantId;
const app = require("./src/server");
const m = require("mongoose");
const User = require("./src/models/User");
const Credential = require("./src/models/Credential");
const { Bot, Run, Event, verification } = require("./src/ops");
const { verify, origin } = require("../worker/protocol");
const { generateSecret, createTOTP } = require("./src/services/mfaService");
const tokens = require("./src/services/tokenService");
const password = random();
const bodies = [];
let server, redis;
async function main() {
  await require("./src/config/database")();
  redis = app.locals.redis = await require("./src/config/redis")();
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = "http://127.0.0.1:" + server.address().port;
  const home = await fetch(url);
  assert.match(home.headers.get("content-security-policy"), /script-src 'self'/);
  assert.equal(home.headers.get("access-control-allow-origin"),null);
  for(const headers of [{},{"X-BotOps":"1",origin:"https://invalid.example"}]){
    assert.equal((await fetch(url+"/api/auth/login",{method:"POST",headers})).status,403);
  }
  console.log("PASS CSP CORS CSRF");
  async function account(role, tenant = tenantId) {
    const email = random() + "@example.com";
    const u = new User({
      tenantId: tenant,
      email,
      name: role,
      role,
      mfaEnabled: true,
      passwordHash:
        await require("./src/services/passwordService").hashPassword(password),
    });
    const secret = generateSecret();
    u.mfaSecret = require("./src/services/mfaEncryption").encryptSecret(
      secret,
      tenant,
      u._id,
    );
    await u.save();
    let cookie = "";
    async function call(path, body, expected = 200) {
      const res = await fetch(url + "/api/" + path, {
        method: body ? "POST" : "GET",
        headers: {
          cookie,
          "X-BotOps": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      bodies.push(text);
      if (res.status !== expected)
        throw Error(path + " " + res.status + " expected " + expected);
      if (res.headers.getSetCookie().length)
        cookie = res.headers
          .getSetCookie()
          .map((x) => x.split(";")[0])
          .join("; ");
      return JSON.parse(text);
    }
    const login = { email, password, tenantId: tenant };
    const token = () => createTOTP(email, secret).generate();
    await call("auth/login", login, 401);
    const otp = token();
    await call("auth/login", { ...login, otp });
    await call("auth/me");
    const old = cookie;
    await call("auth/refresh", {});
    await call("auth/me");
    async function step(action, data = {}, expected) {
      // Reset only the disposable fixture counter between independent cases.
      await User.updateOne(
        { _id: u._id, tenantId: tenant },
        { $set: { mfaLastCounter: -1 } },
      );
      return call("ops/" + action, { ...data, otp: token() }, expected);
    }
    return {
      call,
      step,
      otp,
      u,
      token,
      login,
      reuse: async () => {
        const rotated = cookie;
        cookie = old;
        await call("auth/refresh", {}, 401);
        cookie = rotated;
        await call("auth/me", undefined, 401);
      },
    };
  }
  const admin = await account("admin");
  const expired = require("jsonwebtoken").sign(
    { sub: String(admin.u._id) },
    process.env.JWT_ACCESS_SECRET,
    { expiresIn: -1, issuer: "flow-botops", audience: "botops-api" },
  );
  assert.throws(() => tokens.verifyAccessToken(expired), {
    name: "TokenExpiredError",
  });
  await admin.call("ops/vault", { otp: admin.otp }, 403);
  await admin.call("ops/vault", {}, 400);
  const reviewer = await account("reviewer");
  if (process.argv.includes("--ui")) {
    const browser = await require("playwright-core").chromium.launch({
      channel: "msedge",
    });
    try {
      const page = await browser.newPage();
      await User.updateOne(
        { _id: reviewer.u._id, tenantId },
        { $set: { mfaLastCounter: -1 } },
      );
      await page.goto(url+"/?login=staff");
      for (const [field, value] of Object.entries(reviewer.login))
        await page.fill("[name=" + field + "]", value);
      await page.getByRole("button",{name:"Continue"}).click();
      await page.fill("[name=otp]", reviewer.token());
      await page.click("button");
      await page.getByText("Total bots").waitFor();
      await page.getByRole("button", { name: "Access" }).click();
      await page.getByText("My active sessions").waitFor();
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.getByRole("heading",{name:"Sign in",exact:true}).waitFor();
      console.log("PASS Edge MFA dashboard sessions logout");
    } finally {
      await browser.close();
    }
  }
  await reviewer.call("ops/vault", {}, 403);
  const other = await account("admin", tenantId + "-b");
  const cred = { username: random(), password: random() };
  const { ref } = await admin.step("store", { name: "Fixture", ...cred });
  await other.step("delete", { id: ref }, 404);
  assert.equal((await admin.step("vault")).length, 1);
  const { ref: id } = await admin.call("ops/draft", {
    name: "Portal status check",
    action: "check-status",
  });
  await admin.call("ops/review", { id, approve: true }, 403);
  await reviewer.step("review", { id, approve: true });
  const bot = await Bot.findById(id).lean();
  const verificationKey = require("node:fs").readFileSync(verification, "utf8");
  verify(bot, verificationKey);
  assert.throws(() => verify({ ...bot, version: 2 }, verificationKey));
  await admin.call("ops/rollback", { id });
  assert.equal(await Bot.countDocuments({ tenantId }), 2);
  await admin.call("ops/overview", {});
  console.log(
    "PASS login MFA replay refresh RBAC tenant denial approvals signature version history",
  );
  const stored = await Credential.findById(ref)
    .select("+encryptedData +encryptedDEK +iv +authTag")
    .lean();
  assert(!JSON.stringify(stored).includes(cred.password));
  const pair = crypto.generateKeyPairSync("rsa", { modulusLength: 3072 });
  const seal = require("./src/services/vault");
  const credential = { tenantId, _id: ref, portalOrigin: origin };
  Object.assign(credential, seal(credential, cred, pair.publicKey));
  const second = seal(credential, cred, pair.publicKey);
  assert.notEqual(credential.iv, second.iv);
  const unwrap = (c) =>
    crypto.privateDecrypt(
      { key: pair.privateKey, oaepHash: "sha256" },
      Buffer.from(c.encryptedDEK, "base64"),
    );
  assert(!unwrap(second).equals(unwrap(credential)));
  const open = require("../worker/open");
  assert.deepEqual(open(credential, pair.privateKey), cred);
  for (const field of [
    "tenantId",
    "_id",
    "portalOrigin",
    "authTag",
    "encryptedData",
  ])
    assert.throws(() =>
      open({ ...credential, [field]: random() }, pair.privateKey),
    );
  await admin.step("rotate", { id: ref, ...cred });
  const snapshot = require("bson").serialize(stored);
  const restore = m.connection.collection("synthetic_restores");
  try {
    await restore.insertOne(require("bson").deserialize(snapshot));
    const recovered = await restore.findOne({ _id: stored._id, tenantId });
    assert.equal(recovered.encryptedData, stored.encryptedData);
    assert.equal(recovered.encryptedDEK, stored.encryptedDEK);
  } finally {
    await restore.deleteOne({ _id: stored._id, tenantId });
  }
  await other.reuse();
  console.log("PASS JWT expiry refresh reuse revocation BSON fixture restore");
  await admin.step("delete", { id: ref }, 429);
  const secondAdmin = await account("admin");
  if (process.argv.includes("--docker")) {
    const passphrase = random();
    const pem = pair.privateKey.export({
      format: "pem",
      type: "pkcs8",
      cipher: "aes-256-cbc",
      passphrase,
    });
    await Credential.updateOne({ tenantId, _id: ref }, { $set: second });
    const close = await require("./runner").start(pem, passphrase);
    try {
      const schedule = await secondAdmin.step("run", {
        id,
        credential: ref,
        delay: 1,
      });
      await secondAdmin.call("ops/cancel", { id: schedule.ref });
      assert.equal((await Run.findById(schedule.ref)).status, "cancelled");
      const job = await secondAdmin.step("run", {
        id,
        credential: ref,
        delay: process.argv.includes("--delayed") ? 1 : 0,
      });
      let status;
      for (let i = 0; i < 125; i++) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        status = (await Run.findById(job.ref)).status;
        if (["failed", "success"].includes(status)) break;
      }
      if(status!=="success") throw Error("Synthetic job ended with status "+status);
      if(process.argv.includes("--delayed")){
        const run=await Run.findById(job.ref);
        const event=await Event.findOne({tenantId,event:"run.started",subject:job.ref});
        assert(event.createdAt >= run.due);
        console.log("PASS delayed job started at or after due time");
      }
      console.log("PASS scheduling cancellation BullMQ disposable browser");
    } finally {
      await close();
      await require("./src/routes/operations").closeQueue();
    }
  }
  await secondAdmin.step("delete", { id: ref });
  await admin.call("auth/logout", {});
  await admin.call("auth/me", undefined, 401);
  for (let i = 0; i < 5; i++)
    await other.call("auth/login", { ...other.login, password: random() }, 401);
  assert((await User.findById(other.u._id)).lockUntil > Date.now());
  console.log("PASS lockout");
  const trace = JSON.stringify([bodies, await Event.find({ tenantId })]);
  for (const s of [password, cred.password, cred.username])
    assert(!trace.includes(s));
  console.log(
    "PASS vault CRUD authenticated encryption separate DEKs response and audit redaction logout",
  );
  if(process.argv.includes("--capture")){
    assert(process.argv.includes("--docker"));
    const runs=await Run.find({tenantId,bot:id}).sort({createdAt:-1});
    const approval=await Event.findOne({tenantId,event:"review.approved",subject:id});
    assert(approval && bot.reviewer!==bot.creator);
    const output=[];
    for(const run of runs){
      const subject=String(run._id);
      const started=await Event.findOne({tenantId,subject,event:"run.started"});
      const end=await Event.findOne({tenantId,subject,event:run.status==="success"?"run.success":"cancel.accepted"});
      assert(end && (run.status==="success"?started:run.status==="cancelled"));
      output.push({status:run.status,created:run.createdAt,due:run.due,started:started?.createdAt,finished:end.createdAt});
    }
    assert(output.some(x=>x.status==="success"));
    const result={version:bot.version,action:bot.action,approved:approval.createdAt,runs:output};
    require("node:fs").writeFileSync(require("node:path").join(__dirname,"src","sample.json"),JSON.stringify(result,null,2));
    console.log("PASS captured synthetic approval and run times without account or credential identifiers");
  }
}
main()
  .catch((e) => {
    console.error(e.stack.split("\n").slice(0, 3).join("\n"));
    process.exitCode = 1;
  })
  .finally(async () => {
    if (server) server.close();
    if (redis) redis.disconnect();
    if (m.connection.readyState === 1)
      for (const model of [User, Credential, Bot, Event, Run])
        await model.deleteMany({
          tenantId: { $in: [tenantId, tenantId + "-b"] },
        });
    await m.disconnect();
  });
