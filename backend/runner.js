const path = require("node:path");
require("dotenv").config({
  path: path.resolve(__dirname, "../.env"),
  quiet: true,
});
const fs = require("node:fs");
const crypto = require("node:crypto");
const { spawn, execFile } = require("node:child_process");
const { Worker, Queue } = require("bullmq");
const { verify, origin } = require("../worker/protocol");
const {
  Bot,
  Run,
  audit,
  root,
  verification,
  queueOptions,
} = require("./src/ops");
const Credential = require("./src/models/Credential");
const User = require("./src/models/User");
function execute(payload, allowed) {
  const name = "flow-" + crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const child = spawn(
      "docker",
      [
        "run",
        "--rm",
        "-i",
        "--name",
        name,
        "--network=none",
        "--user=1000:1000",
        "--read-only",
        "--tmpfs=/tmp:rw,nosuid,nodev,noexec,size=192m,mode=1777",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges",
        "--memory=768m",
        "--memory-swap=768m",
        "--cpus=1",
        "--pids-limit=160",
        "--init",
        "--log-driver=none",
        "--pull=never",
        "flow-local:1",
      ],
      { stdio: ["pipe", "ignore", "ignore"], windowsHide: true },
    );
    let stopped = false,
      busy = false;
    const start = Date.now();
    const timer = setInterval(async () => {
      if (busy && Date.now() - start <= 45000) return;
      busy = true;
      try {
        if (Date.now() - start > 45000 || !(await allowed())) stopped = true;
      } catch {
        stopped = true;
      }
      if (stopped)
        execFile(
          "docker",
          ["kill", name],
          { windowsHide: true, timeout: 3000 },
          () => {},
        );
      busy = false;
    }, 500);
    child.stdin.on("error", () => {});
    child.on("error", () => {
      clearInterval(timer);
      reject(Error());
    });
    child.on("close", (code) => {
      clearInterval(timer);
      if(code!==0 || stopped) console.error("Worker stopped", {code,stopped,elapsed:Date.now()-start});
      code === 0 && !stopped ? resolve() : reject(Error());
    });
    child.stdin.end(JSON.stringify(payload));
  });
}
async function start(pem, passphrase) {
  if (!require("mongoose").connection.readyState)
    await require("./src/config/database")();
  const redis = await require("./src/config/redis")();
  const queue = new Queue("botops", queueOptions());
  await queue.setGlobalConcurrency(1);
  const worker = new Worker(
    "botops",
    async (job) => {
      const { tenantId, ref } = job.data;
      const filter = { _id: ref, tenantId };
      const run = await Run.findOneAndUpdate(
        { ...filter, status: { $in: ["queued", "scheduled"] } },
        { $set: { status: "active", started: new Date() } },
        { returnDocument: "after" },
      );
      if (!run) return;
      const active = { ...filter, status: "active" };
      async function allowed() {
        const [stop, epoch] = await redis.mget("flow:stop", "flow:epoch");
        return (
          !stop &&
          Number(epoch || 0) === run.epoch &&
          (await Run.exists(active)) &&
          (await User.exists({
            _id: run.actor,
            ...(tenantId === "demo" ? {email: {$ne: require("./src/config/site").sharedEmail}} : {}),
            tenantId,
            isActive: true,
            ...(tenantId === "demo" && process.env.NODE_ENV === "development" &&
              process.env.BOTOPS_DEMO === "1" ? {} : {mfaEnabled:true}),
            role: { $in: ["admin", "operator"] },
          })) &&
          (await Credential.exists({
            _id: run.credential,
            tenantId,
            isActive: true,
            portalOrigin: origin,
          }))
        );
      }
      let status = "failed";
      let failureStage = "preparation";
      try {
        const bot = await Bot.findOne({
          _id: run.bot,
          tenantId,
          status: "approved",
          version: run.version,
        }).lean();
        const verificationKey = fs.readFileSync(verification, "utf8");
        verify(bot, verificationKey);
        const credential = await Credential.findOne({
          _id: run.credential,
          tenantId,
          isActive: true,
        })
          .select("+encryptedData +encryptedDEK +iv +authTag")
          .lean();
        if (!credential || !(await allowed())) throw Error();
        await audit(tenantId, run.actor, "run.started", ref);
        failureStage = "execution";
        await execute(
          {
            bot,
            credential,
            verificationKey,
            version: run.version,
            pem,
            passphrase,
          },
          allowed,
        );
        failureStage = "recording";
        await Credential.updateOne(
          { _id: run.credential, tenantId },
          { $set: { lastUsedAt: new Date() } },
        );
        status = "success";
      } catch (error) {console.error("Run failed",error.name)}
      if ((await Run.updateOne(active, { $set: status === "failed" ? { status, failureStage } : { status } })).modifiedCount)
        await audit(
          tenantId,
          run.actor,
          "run." + status,
          ref,
          status === "failed",
        );
    },
    { ...queueOptions(), concurrency: 1, limiter: { max: 5, duration: 60000 } },
  );
  worker.on("error", () => console.error("Queue error"));
  console.log("Runner ready");
  return async () => {
    await worker.close();
    await queue.close();
    redis.disconnect();
  };
}
if (require.main === module)
  (async () => {
    const pem = fs.readFileSync(
      path.join(root, "worker-secrets", "vault-private.pem"),
      "utf8",
    );
    const passphrase = await (
      await import("@inquirer/password")
    ).default({ message: "Worker passphrase" });
    await start(pem, passphrase);
  })().catch(() => {
    console.error("Runner startup failed");
    process.exit(1);
  });
module.exports = { execute, start };
