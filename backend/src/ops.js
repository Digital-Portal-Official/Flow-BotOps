const m = require("mongoose");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const root = path.join(require("node:os").homedir(), ".flow-botops", process.env.FLOW_RECORDING === "1" ? "recording" : "");
const signing = path.join(root, "approval.key");
const verification = path.join(root, "approval.pub");
function keys() {
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(signing) && !fs.existsSync(verification)) {
    const pair = crypto.generateKeyPairSync("ed25519");
    fs.writeFileSync(
      signing,
      pair.privateKey.export({ type: "pkcs8", format: "pem" }),
      { mode: 0o600, flag: "wx" },
    );
    fs.writeFileSync(
      verification,
      pair.publicKey.export({ type: "spki", format: "pem" }),
      { flag: "wx" },
    );
  }
  return fs.readFileSync(signing);
}
function model(name, fields, unique) {
  const schema = new m.Schema(
    { tenantId: { type: String, index: true, required: true }, ...fields },
    { timestamps: true },
  );
  if (unique) schema.index(unique, { unique: true });
  return m.model(name, schema);
}
const Bot = model(
  "Bot",
  {
    name: String,
    creator: String,
    reviewer: String,
    action: String,
    origin: String,
    version: Number,
    status: String,
    signature: String,
  },
  { tenantId: 1, name: 1, version: 1 },
);
const Run = model("Run", {
  actor: String,
  bot: String,
  credential: String,
  version: Number,
  status: String,
  due: Date,
  epoch: Number,
  started: Date,
  failureStage: { type: String, enum: ["queue","preparation","execution","recording"] },
});
const Event = model("Event", {
  actor: String,
  event: String,
  subject: String,
  alert: Boolean,
  request: String,
});
function audit(tenantId, actor, event, subject, alert = false, request) {
  return Event.create({ tenantId, actor, event, subject, alert, request });
}
const queueOptions = () => ({
  connection: {
    host: "127.0.0.1",
    password: process.env.REDIS_PASSWORD,
    port: 6379,
  },
  prefix: process.env.FLOW_QUEUE_PREFIX || "flow",
});
module.exports = {
  Bot,
  Run,
  Event,
  audit,
  queueOptions,
  keys,
  verification,
  root,
};
