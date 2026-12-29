// Synthetic, disposable identities only. This test never connects to flow_botops.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const m = require("mongoose");
const Redis = require("ioredis");
const {chromium} = require("playwright-core");
const app = require("./src/server");
const site = require("./src/config/site");
const User = require("./src/models/User");
const {Event} = require("./src/ops");
const router = require("./src/routes/operations");
const {hashPassword} = require("./src/services/passwordService");
const {verifyAccessToken} = require("./src/services/tokenService");
const expected = require("./privateRoutes");
const prefix = "viewer-test:"+crypto.randomUUID()+":";
const tenantId = "demo";
const ids = [];
let browser, redis, server;

async function check(){
  assert(site.local && !site.publicSite);
  const routes = router.stack.filter(layer=>layer.route)
    .map(layer=>layer.route.path.slice(1)).filter(path=>path!=="overview");
  assert.deepEqual(routes.sort(),[...expected].sort());
  await m.connect("mongodb://127.0.0.1:27017/flow_security_tests",{
    user:process.env.MONGO_USER,pass:process.env.MONGO_PASSWORD,authSource:"admin"
  });
  assert.equal(m.connection.name,"flow_security_tests");
  redis=app.locals.redis=new Redis({host:"127.0.0.1",password:process.env.REDIS_PASSWORD,keyPrefix:prefix});
  server=app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  const url="http://127.0.0.1:"+server.address().port;
  browser=await chromium.launch({channel:"msedge"});
  const page=await browser.newPage({viewport:{width:1355,height:740}});
  page.setDefaultTimeout(7000);
  const post=(path,data={})=>page.request.post(url+"/api/"+path,{headers:{"X-BotOps":"1"},data});
  const button=name=>page.getByRole("button",{name,exact:true});
  for(const shared of [true,false]){
    const email = shared ? site.sharedEmail : crypto.randomUUID()+"@example.test";
    const password=crypto.randomUUID();
    const user=await User.create({name:"Fixture",tenantId,email,role:shared?"admin":"viewer",
      passwordHash:await hashPassword(password),isActive:true});
    ids.push(user._id);
    await page.goto(url);
    await page.fill("[name=email]",email);
    await page.fill("[name=password]",password);
    await button("Continue").click();
    await button("Inspect run").waitFor();
    for(const label of ["Vault","Audit","Alerts","Emergency stop"])
      assert.equal(await button(label).count(),0);
    assert.equal(await button("Access").count(),shared?0:1);
    await button("Help").click();
    await button("Overview").click();
    await page.reload();
    await button("Inspect run").waitFor();
    assert.equal((await post("auth/refresh")).status(),200);
    const me=await (await page.request.get(url+"/api/auth/me")).json();
    assert.equal(me.user.role,"viewer");
    assert.equal(me.user.sharedDemo,shared);
    const cookie=(await page.context().cookies()).find(c=>c.name==="accessToken");
    assert.equal(verifyAccessToken(cookie.value).role,"viewer");
    const overview=await post("ops/overview");
    assert.equal(overview.status(),200);
    assert.deepEqual(await overview.json(),require("./src/sampleView")());
    assert.equal((await post("ops/overview",{tenantId:"other"})).status(),400);
    for(const route of routes) assert.equal((await post("ops/"+route)).status(),403,route);
    if(shared){
      for(const action of ["start","confirm","disable"])
        assert.equal((await post("auth/factor/"+action)).status(),403);
      assert.equal((await User.findById(user._id)).role,"admin");
    }
    await button("Sign out").click();
    await button("Continue").waitFor();
    assert.equal((await post("ops/overview")).status(),401);
    console.log("PASS",shared?"shared login":"personal viewer",routes.length,"private routes, sample projection, refresh, UI and logout");
  }
  for(const [route,limit,used] of [["login",15,2],["signup",5,0]]){
    for(let i=used;i<limit;i++) assert.equal((await post("auth/"+route)).status(),400);
    const limited=await post("auth/"+route);
    assert.equal(limited.status(),429);
    assert(Number(limited.headers()["retry-after"])>0);
    console.log("PASS",route,"rate limit and Retry-After");
  }
}
check().catch(e=>{
  console.error(e.name,e.code,e.stack.split("\n").find(l=>l.includes("checkDemoSafety.js")));
  process.exitCode=1;
}).finally(async()=>{
  await browser?.close();
  server?.close();
  if(m.connection.name==="flow_security_tests" && ids.length){
    await User.deleteMany({tenantId,_id:{$in:ids}});
    await Event.deleteMany({tenantId,actor:{$in:ids.map(String)}});
  }
  if(redis){
    for(const key of await redis.keys(prefix+"*"))
      if(key.startsWith(prefix))await redis.del(key.slice(prefix.length));
    redis.disconnect();
  }
  await m.disconnect();
});
