// Local-only recording environment. Run through Presenter.ps1, never on the website.
const crypto = require("node:crypto");
const path = require("node:path");
const m = require("mongoose");
const express = require("express");
const random = () => crypto.randomBytes(32).toString("hex");
require("dotenv").config({path:path.resolve(__dirname,"../.env"),quiet:true});
if(process.env.NODE_ENV!=="development" || process.env.BOTOPS_DEMO!=="1" ||
   process.env.FLOW_PUBLIC_ORIGIN) throw Error("Local development only");
Object.assign(process.env,{
  FLOW_RECORDING:"1",FLOW_QUEUE_PREFIX:"recording-"+crypto.randomUUID(),
  JWT_ACCESS_SECRET:random(),JWT_REFRESH_SECRET:random()
});
const app = require("./src/server");
const User = require("./src/models/User");
const Credential = require("./src/models/Credential");
const {Bot,Run,keys,audit,verification} = require("./src/ops");
const {origin,signed,verify} = require("../worker/protocol");

const seal = require("./src/services/vault");
const tenantId="demo";
const email="presenter@example.test";
let server, stopWorker;

async function prepare() {
  await m.connect("mongodb://127.0.0.1:27017/flow_presenter",{
    user:process.env.MONGO_USER,pass:process.env.MONGO_PASSWORD,authSource:"admin"
  });
  if(m.connection.name!=="flow_presenter") throw Error();
  const redis=app.locals.redis=await require("./src/config/redis")();
  const presenter=await User.findOne({tenantId,email,role:"operator",isActive:true});
  if(!presenter) throw Error("Existing operator required");
  const actor=String(presenter._id);
  // Fixed synthetic fixture only. Never approve a user-submitted draft.
  const name="Portal status check";
  let bot=await Bot.findOne({tenantId,name,version:1});
  if(!bot){
    bot=new Bot({tenantId,name,version:1,action:"check-status",origin,
      creator:"Sample author",reviewer:"Sample reviewer",status:"approved"});
    bot.signature=crypto.sign(null,signed(bot),keys()).toString("base64");
    await bot.save();
    await audit(tenantId,actor,"fixture.loaded",String(bot._id));
  }
  verify(bot,require("node:fs").readFileSync(verification,"utf8"));
  if(bot.action!=="check-status" || bot.reviewer!=="Sample reviewer") throw Error();
  const pair=crypto.generateKeyPairSync("rsa",{modulusLength:3072});
  const passphrase=random();
  const pem=pair.privateKey.export({format:"pem",type:"pkcs8",cipher:"aes-256-cbc",passphrase});
  const filter={tenantId,name:"Recording fixture"};
  const record=await Credential.findOne(filter) || new Credential({...filter,createdBy:presenter._id,portalOrigin:origin});
  Object.assign(record,seal(record.toObject(),{username:random(),password:random()},pair.publicKey));
  await record.save();
  // A restarted recording has a fresh queue and encryption key.
  await Run.updateMany({tenantId,actor,status:{$in:["active","scheduled","queued"]}},{$set:{status:"cancelled"}});
  app.locals.recording={actor,bot:String(bot._id),credential:String(record._id)};
  stopWorker=await require("./runner").start(pem,passphrase);
  if(await redis.get("flow:stop")) console.warn("Execution paused by global stop");
}
async function main({socketPath,internalKey}){
  const local=express();
  local.use((req,res,next)=>{
    if(req.headers["x-flow-internal"]!==internalKey) return res.sendStatus(403);
    if(!(req.method==="GET" && req.path==="/api/auth/me") &&
       !(req.method==="POST" && ["/api/auth/login","/api/auth/refresh","/api/auth/logout",
       "/api/ops/overview","/api/ops/run","/api/ops/cancel"].includes(req.path)))
      return res.status(403).json({message:"Live workspace only"});
    Object.defineProperty(req,"ip",{value:"127.0.0.1"});
    next();
  });
  local.use(app);
  await prepare();
  await new Promise((resolve,reject)=>{
    server=local.listen(socketPath,resolve);
    server.once("error",reject);
  });
  process.send("ready");
}
async function stop(){
  server?.close();
  if(stopWorker) await stopWorker();
  await require("./src/routes/operations").closeQueue();
  app.locals.redis?.disconnect();
  await m.disconnect();
}
process.once("SIGINT",()=>stop().finally(()=>process.exit()));
process.once("SIGTERM",()=>stop().finally(()=>process.exit()));
if(!process.send) throw Error("Start the main Flow BotOps server");
process.once("disconnect",()=>stop().finally(()=>process.exit()));
process.once("message",config=>main(config).catch(e=>{
  console.error("Live worker unavailable",e.name);
  process.exit(1);
}));
