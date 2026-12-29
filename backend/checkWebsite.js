// Emulate the loopback TLS gateway. No external traffic or real credentials.
const crypto=require("node:crypto");
const assert=require("node:assert/strict");
const random=()=>crypto.randomBytes(32).toString("hex");
const origin="https://preview.example.test";
const shared={email:random().slice(0,20)+"@example.test",password:random()};
Object.assign(process.env,{FLOW_DEMO_EMAIL:shared.email,FLOW_DEMO_PASSWORD:shared.password,
  FLOW_MONGO_URI:"",FLOW_REDIS_URL:"",FLOW_MANAGED_PROXY:"0",FLOW_PUBLIC_ORIGIN:origin,NODE_ENV:"production",BOTOPS_DEMO:"0",
  JWT_ACCESS_SECRET:random(),JWT_REFRESH_SECRET:random(),MFA_ENCRYPTION_KEY:random()});
const app=require("./src/server");
const User=require("./src/models/User");
const m=require("mongoose");
const {Event}=require("./src/ops");
const profile={email:random().slice(0,20)+"@example.test",password:random()};
let server,redis;
async function check(){
  await require("./src/config/database")();
  assert.equal(m.connection.name,"flow_showcase");
  redis=app.locals.redis=await require("./src/config/redis")();
  assert.equal(redis.options.db,9);
  const isolated=redis.duplicate({keyPrefix:"website-test:"+crypto.randomUUID()+":"});
  redis.disconnect();
  redis=app.locals.redis=isolated;
  await redis.connect();
  const provision=require("./src/services/showcaseAccount");
  await provision();
  delete process.env.FLOW_DEMO_PASSWORD;
  await provision();
  server=app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const headers={host:new URL(origin).host,origin,"X-Forwarded-Proto":"https","X-BotOps":"1","Content-Type":"application/json"};
  async function request(path,body,expected,extra={}){
    const http=require("node:http");
    return new Promise((resolve,reject)=>{
      const req=http.request(base+path,{headers:{...headers,...extra},method:body?"POST":"GET"},res=>{
        let text="";
        res.on("data",s=>text+=s);
        res.on("end",()=>{
          if(res.statusCode!==expected)return reject(Error(path+" got "+res.statusCode));
          const cookies=res.headers["set-cookie"];
          if(cookies && !path.includes("logout")){
            if(!cookies.every(s=>s.includes("HttpOnly")&&s.includes("Secure")&&s.includes("SameSite=Strict")))return reject(Error("Cookie flags"));
            headers.cookie=cookies.map(c=>c.split(";")[0]).join("; ");
          }
          resolve(JSON.parse(text));
        });
      });
      req.on("error",reject);
      req.end(body ? JSON.stringify(body) : undefined);
    });
  }
  await request("/health/ready",null,200);
  await request("/health/ready",null,403,{"X-Forwarded-Proto":"http"});
  await request("/api/auth/signup",profile,403,{origin:"https://other.example.test"});
  await request("/api/auth/signup",profile,403,{host:"other.example.test"});
  await request("/api/auth/signup",{...profile,role:"admin"},400);
  await request("/api/auth/login",{...profile,tenantId:"demo"},401);
  await request("/api/auth/signup",shared,409);
  await request("/api/auth/login",shared,200);
  const demo=await request("/api/auth/me",null,200);
  assert(demo.user.sharedDemo && demo.user.role==="viewer");
  assert((await request("/api/ops/overview",{},200)).sample);
  for (const route of require("./privateRoutes")) await request("/api/ops/"+route,{},403);
  for (const action of ["start","confirm","disable"]) await request("/api/auth/factor/"+action,{},403);
  await request("/api/auth/logout",{},200);
  console.log("PASS public shared login, signup reservation, sample only and private route denials");
  await request("/api/auth/signup",profile,201);
  const {user}=await request("/api/auth/me",null,200);
  assert(user.role==="viewer" && user.tenantId==="showcase");
  const overview=await request("/api/ops/overview",{},200);
  assert(overview.sample && overview.counts.success && overview.counts.cancelled);
  assert(!/credential|signature|actor|userId|reviewer|tenantId|password|@/.test(JSON.stringify(overview)));
  for(const route of require("./privateRoutes"))await request("/api/ops/"+route,{},403);
  await request("/api/auth/refresh",{},200);
  await request("/api/auth/logout",{},200);
  await request("/api/auth/me",null,401);
  await request("/api/auth/login",profile,200);
  await request("/api/auth/logout",{},200);
  console.log("PASS website signup, sign-in, viewer isolation, host, origin, proxy scheme, cookies, refresh, logout, recorded results and all private routes");
}
check().catch(e=>{console.error(e.name,e.message.slice(0,90));process.exitCode=1}).finally(async()=>{
  server?.close();
  if(m.connection.name==="flow_showcase"){
    const demo=await User.findOneAndDelete({tenantId:"showcase",role:"viewer",email:shared.email});
    if(demo)await Event.deleteMany({tenantId:"showcase",actor:String(demo._id)});
    const u=await User.findOneAndDelete({tenantId:"showcase",role:"viewer",email:profile.email});
    if(u)await Event.deleteMany({tenantId:"showcase",actor:String(u._id)});
  }
  redis?.disconnect();await m.disconnect();
});
