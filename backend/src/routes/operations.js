const router = require("express").Router();
const { z } = require("zod");
const crypto = require("node:crypto");
const { Queue } = require("bullmq");
const { protect, requirePermission } = require("../middleware/authMiddleware");
const { verifyUserMFA } = require("../services/mfaVerification");
const seal = require("../services/vault");
const Credential = require("../models/Credential");
const User = require("../models/User");
const { Bot, Run, Event, audit, keys, queueOptions } = require("../ops");
const { origin, signed } = require("../../../worker/protocol");
const id = z.string().regex(/^[a-f0-9]{24}$/);
const name = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9 _-]{1,60}$/);
const otp = z.string().regex(/^\d{6}$/);
const secret = {
  username: z.string().min(1).max(150),
  password: z.string().min(1).max(256),
};
const deny = (status = 409) => {
  throw Object.assign(Error(), { code: status });
};
let queue;
router.use(protect);
router.use((req,res,next)=>{
  const fixture=req.app.locals.recording;
  if (!fixture) return next();
  if (String(req.user._id)!==fixture.actor || req.user.role!=="operator" ||
      !["/overview","/run","/cancel"].includes(req.path))
    return res.status(403).json({message:"Recording access only"});
  if(req.path==="/run"){
    if(!req.body || Object.keys(req.body).some(key=>key!=="otp"))
      return res.status(400).json({message:"Only the preset check can run"});
    req.body={...req.body,id:fixture.bot,credential:fixture.credential,delay:0};
  }
  next();
});
router.use((req,res,next)=>{
  const route=req.path.slice(1);
  if(["vault","store","rotate","delete","review","run","cancel","stop","resume","revoke","access","draft","rollback"].includes(route)){
    res.once("finish",()=>{
      if(res.statusCode===403 && !res.locals.checked)
        audit(req.user.tenantId,String(req.user._id),route+".forbidden",undefined,true,req.id)
          .catch(()=>console.error("Audit unavailable"));
    });
  }
  // Deny new operations by default, even if a future handler omits its permission.
  if (req.user.role === "viewer" && (req.method !== "POST" || route !== "overview")) {
    return res.status(403).json({message:"Read-only access"});
  }
  next();
});
function post(route, permission, fields, fn) {
  router.post(
    "/" + route,
    ...(permission ? [requirePermission(permission)] : []),
    async (req, res) => {
      res.locals.checked=true;
      const { tenantId, role } = req.user,
        actor = String(req.user._id),
        redis = req.app.locals.redis;
      const log = (event, subject, alert) =>
        audit(tenantId, actor, event, subject, alert, req.id);
      try {
        const optional = !req.user.mfaEnabled && tenantId === "demo" &&
          process.env.NODE_ENV === "development" && process.env.BOTOPS_DEMO === "1";
        const schema = z.object(fields).strict();
        const parsed = (optional && fields.otp ? schema.omit({otp:true}) : schema).safeParse(req.body);
        if (!parsed.success) deny(400);
        const data = parsed.data;
        if (role === "viewer") {
          if (tenantId !== "demo" || route !== "overview") deny(403);
        } else if (!req.user.mfaEnabled && !optional) deny(403);
        if (fields.otp && !optional) {
          const result = await verifyUserMFA(actor, tenantId, data.otp, redis);
          if (!result.success) deny(result.limited ? 429 : 403);
        }
        if (route !== "overview") await log(route + ".requested", data.id);
        else if (
          await redis.set("flow:view:" + req.sessionId, "1", "EX", 60, "NX")
        )
          await log("overview.viewed");
        const result = await fn(
          { tenantId, actor, redis, role, session: req.sessionId },
          data,
        );
        if (route !== "overview")
          await log(
            route === "review"
              ? data.approve
                ? "review.approved"
                : "review.rejected"
              : route + ".accepted",
            result?.ref || data.id,
            route === "stop",
          );
        if (route === "overview" && req.app.locals.recording) result.recording=true;
        res.json(result || { ok: true });
      } catch (e) {
        await log(route + ".denied", undefined, true);
        const code = [400, 403, 404, 409, 429].includes(e.code)
          ? e.code
          : e.code === 11000
            ? 409
            : 500;
        res
          .status(code)
          .json({
            message:
              {
                400: "Check input fields",
                403: "Access denied or OTP expired or reused",
                404: "Record unavailable",
                409: "Conflict or execution paused",
                429: "Limit reached. Try later.",
              }[code] || "Operation failed",
          });
      }
    },
  );
}
post(
  "overview",
  null,
  {},
  async ({ tenantId, actor, redis, role, session }) => {
    const scope = { tenantId };
    if (role === "viewer") {
      return require("../sampleView")();
    }
    const bots = await Bot.find(scope)
      .select("-signature")
      .sort({ createdAt: -1 });
    const runs = await Run.find(scope).sort({ createdAt: -1 }).limit(100);
    const counts = await Run.aggregate([
      { $match: scope },
      { $group: { _id: "$status", n: { $sum: 1 } } },
    ]);
    const events =
      role === "operator"
        ? []
        : await Event.find(scope).sort({ createdAt: -1 }).limit(100);
    const incidents =
      role === "operator"
        ? []
        : await Event.find({ ...scope, alert: true })
            .sort({ createdAt: -1 })
            .limit(100);
    const alerts =
      role === "operator"
        ? null
        : await Event.countDocuments({ ...scope, alert: true });
    const users =
      role === "admin"
        ? await User.find(scope).select("name email role isActive mfaEnabled")
        : [];
    const sessions = [];
    for (const sid of await redis.zrevrange("userSessions:" + actor, 0, 49)) {
      const ttl = await redis.ttl("session:" + sid);
      if (ttl > 0) sessions.push({ current: sid === session, ttl });
    }
    return {
      bots,
      runs,
      events,
      incidents,
      users,
      alerts,
      sessions,
      counts: Object.fromEntries(counts.map((x) => [x._id, x.n])),
      paused: !!(await redis.get("flow:stop")),
      sessionTTL: await redis.ttl("session:" + session),
    };
  },
);
post(
  "revoke",
  "MANAGE_USERS",
  { otp, id },
  async ({ tenantId, redis, actor, session }, d) => {
    if (!(await User.exists({ tenantId, _id: d.id }))) deny(404);
    for (const sid of await redis.zrange("userSessions:" + d.id, 0, -1)) {
      if (actor === d.id && sid === session) continue;
      await redis.del("session:" + sid, "mfa:session:" + sid);
    }
  },
);
post("vault", "MANAGE_VAULT", { otp }, ({ tenantId }) =>
  Credential.find({ tenantId }).select("name updatedAt portalOrigin"),
);
post(
  "store",
  "MANAGE_VAULT",
  { otp, name, ...secret },
  async ({ tenantId, actor }, d) => {
    const c = {
      _id: new (require("mongoose").Types.ObjectId)(),
      tenantId,
      portalOrigin: origin,
    };
    await Credential.create({
      ...c,
      createdBy: actor,
      name: d.name,
      ...seal(c, { username: d.username, password: d.password }),
    });
    return { ref: String(c._id) };
  },
);
post(
  "rotate",
  "MANAGE_VAULT",
  { otp, id, ...secret },
  async ({ tenantId }, d) => {
    const c = { tenantId, _id: d.id, portalOrigin: origin };
    const result = await Credential.updateOne(c, {
      $set: seal(c, { username: d.username, password: d.password }),
    });
    if (!result.matchedCount) deny(404);
  },
);
post("delete", "MANAGE_VAULT", { otp, id }, async ({ tenantId }, d) => {
  if (!(await Credential.deleteOne({ tenantId, _id: d.id })).deletedCount)
    deny(404);
});
async function draft({ tenantId, actor }, { name, action }) {
  const prior = await Bot.findOne({ tenantId, name }).sort({ version: -1 });
  const bot = await Bot.create({
    tenantId,
    name,
    action,
    creator: actor,
    origin,
    status: "pending",
    version: (prior?.version || 0) + 1,
  });
  return { ref: String(bot._id) };
}
post(
  "draft",
  "CREATE_SCRIPT",
  { name, action: z.enum(["login", "check-status"]) },
  draft,
);
post("rollback", "CREATE_SCRIPT", { id }, async (ctx, d) => {
  const bot = await Bot.findOne({
    tenantId: ctx.tenantId,
    _id: d.id,
    status: "approved",
  });
  if (!bot) deny(404);
  return draft(ctx, bot);
});
post(
  "review",
  "APPROVE_SCRIPT",
  { id, otp, approve: z.boolean() },
  async ({ tenantId, actor }, d) => {
    const bot = await Bot.findOne({ _id: d.id, tenantId, status: "pending" });
    if (!bot) deny(404);
    if (bot.creator === actor) deny(403);
    bot.reviewer = actor;
    const signature = d.approve
      ? crypto.sign(null, signed(bot), keys()).toString("base64")
      : undefined;
    if (
      !(
        await Bot.updateOne(
          { _id: d.id, tenantId, status: "pending", __v: bot.__v },
          {
            $set: {
              reviewer: actor,
              signature,
              status: d.approve ? "approved" : "rejected",
            },
          },
        )
      ).modifiedCount
    )
      deny();
    return { ref: d.id };
  },
);
post(
  "run",
  "RUN_BOT",
  { otp, id, credential: id, delay: z.number().int().min(0).max(1440) },
  async ({ tenantId, actor, redis }, d) => {
    const bot = await Bot.findOne({ tenantId, _id: d.id, status: "approved" });
    if (
      !bot ||
      !(await Credential.exists({
        tenantId,
        _id: d.credential,
        isActive: true,
        portalOrigin: origin,
      }))
    )
      deny(404);
    const epoch = Number((await redis.get("flow:epoch")) || 0);
    if (await redis.get("flow:stop")) deny();
    const limited = await redis.eval(
      "for i=1,2 do local n=redis.call('incr',KEYS[i]); if n==1 then redis.call('expire',KEYS[i],600) end; if n>tonumber(ARGV[i]) then return 1 end end return 0",
      2,
      "flow:user:" + actor,
      "flow:tenant:" + tenantId,
      5,
      15,
    );
    if (limited) deny(429);
    const delay = d.delay * 60000;
    const run = await Run.create({
      tenantId,
      actor,
      bot: d.id,
      version: bot.version,
      credential: d.credential,
      epoch,
      status: delay ? "scheduled" : "queued",
      due: new Date(Date.now() + delay),
    });
    const ref = String(run._id);
    try {
      queue ||= new Queue("botops", queueOptions());
      await queue.add(
        "run",
        { tenantId, ref },
        { jobId: ref, delay, removeOnComplete: true, removeOnFail: 50 },
      );
    } catch (e) {
      await Run.updateOne(
        { tenantId, _id: ref },
        { $set: { status: "failed", failureStage: "queue" } },
      );
      throw e;
    }
    return { ref };
  },
);
post("cancel", "RUN_BOT", { id }, async ({ tenantId, actor, role }, d) => {
  const filter = {
    tenantId,
    _id: d.id,
    status: { $in: ["scheduled", "queued", "active"] },
  };
  if (role !== "admin") filter.actor = actor;
  if (
    !(await Run.updateOne(filter, { $set: { status: "cancelled" } }))
      .modifiedCount
  )
    deny(404);
});
post("stop", "KILL_SWITCH", {}, async ({ redis }) => {
  await redis.multi().set("flow:stop", "1").incr("flow:epoch").exec();
  await Run.updateMany(
    { status: { $in: ["scheduled", "queued", "active"] } },
    { $set: { status: "cancelled" } },
  );
});
post("resume", "KILL_SWITCH", { otp }, async ({ redis }) => {
  await redis.del("flow:stop");
});
post(
  "access",
  "MANAGE_USERS",
  { id, otp, active: z.boolean() },
  async ({ tenantId, redis }, d) => {
    if (
      !(
        await User.updateOne(
          { tenantId, _id: d.id, role: { $in: ["operator", "reviewer","viewer"] } },
          { $set: { isActive: d.active } },
        )
      ).matchedCount
    )
      deny(404);
    if (!d.active)
      for (const sid of await redis.zrange("userSessions:" + d.id, 0, -1))
        await redis.del("session:" + sid, "mfa:session:" + sid);
  },
);
router.closeQueue = async () => {
  if (queue) await queue.close();
};
module.exports = router;
