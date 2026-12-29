const app=require("./src/server");
const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const m=require("mongoose");
const User=require("./src/models/User");
const {Event}=require("./src/ops");
const {generateSecret,createTOTP}=require("./src/services/mfaService");
let browser,server,redis;
const id=new m.Types.ObjectId();
async function test(){
  await m.connect("mongodb://127.0.0.1:27017/flow_security_tests",{
    user:process.env.MONGO_USER,pass:process.env.MONGO_PASSWORD,authSource:"admin"
  });
  redis=app.locals.redis=await require("./src/config/redis")();
  const email=crypto.randomUUID()+"@example.test",password=crypto.randomUUID(),secret=generateSecret();
  await User.create({_id:id,tenantId:"demo",email,name:"Preview fixture",role:"admin",
    passwordHash:await require("./src/services/passwordService").hashPassword(password),
    mfaEnabled:true,mfaSecret:require("./src/services/mfaEncryption").encryptSecret(secret,"demo",id)});
  server=app.listen(0,"127.0.0.1");
  browser=await require("playwright-core").chromium.launch({channel:"msedge"});
  const page=await browser.newPage();
  const url="http://127.0.0.1:"+server.address().port;
  const post=(path,data={})=>page.request.post(url+"/api/"+path,{headers:{"X-BotOps":"1"},data});
  await page.goto(url+"/?login=staff");
  const signIn=async()=>{
    await page.fill("[name=email]",email);
    await page.fill("[name=password]",password);
    await page.getByRole("button",{name:"Continue"}).click();
  };
  await signIn();
  await page.fill("[name=otp]",createTOTP(email,secret).generate());
  await page.getByRole("button",{name:"Continue"}).click();
  await page.getByText("Total bots").waitFor({timeout:10000});
  assert.equal(await page.getByText("Unlock admin controls").count(),0);
  assert.equal((await post("auth/unlock")).status(),404);
  assert.equal((await post("ops/vault")).status(),400);
  await User.updateOne({_id:id},{$set:{mfaLastCounter:-1}});
  await page.getByRole("button",{name:"Access",exact:true}).click();
  await page.getByRole("button",{name:"Disable authenticator"}).click();
  await page.fill("[name=password]",password);
  await page.fill("[name=otp]",createTOTP(email,secret).generate());
  await page.getByRole("button",{name:"Confirm",exact:true}).click();
  await page.getByText(/Security settings updated/).waitFor({timeout:8000});
  assert.equal((await post("auth/refresh")).status(),401);
  assert.equal((await User.findById(id).select("+mfaSecret")).mfaSecret,null);
  await signIn();
  await page.getByText("Total bots").waitFor({timeout:8000});
  assert.equal((await post("ops/vault")).status(),200);
  await page.getByRole("button",{name:"Access",exact:true}).click();
  await page.getByRole("button",{name:"Set up authenticator"}).click();
  await page.fill("[name=password]",password);
  const pending=page.waitForResponse(r=>r.url().endsWith("/factor/start"));
  await page.getByRole("button",{name:"Confirm",exact:true}).click();
  const uri=(await (await pending).json()).uri;
  await page.locator('[role=dialog] svg').waitFor({timeout:8000});
  const fresh=new URL(uri).searchParams.get("secret");
  assert(fresh && fresh!==secret);
  await page.fill("[name=otp]",createTOTP(email,fresh).generate());
  await page.getByRole("button",{name:"Confirm",exact:true}).click();
  await page.getByText(/Security settings updated/).waitFor({timeout:8000});
  assert.equal((await post("auth/login",{email,password})).status(),401);
  assert.equal((await post("auth/refresh")).status(),401);
  console.log("PASS optional setup and disable, QR, session revocation, password-only demo and protected MFA flow");
}
test().catch(e=>{console.error(e.name,e.code,e.stack.split("\n").find(l=>l.includes("checkPreview.js")));process.exitCode=1}).finally(async()=>{
  await browser?.close();server?.close();redis?.disconnect();
  if(m.connection.name==="flow_security_tests"){
    await User.deleteOne({_id:id,tenantId:"demo"});
    await Event.deleteMany({actor:String(id),tenantId:"demo"});
  }
  await m.disconnect();
});
