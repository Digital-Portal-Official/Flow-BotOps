const assert = require("node:assert/strict");
const app = require("./src/server");
const User = require("./src/models/User");
const tenantId="demo";
let server, redis, browser;
async function main(){
  await require("./src/config/database")();
  const baseRedis=await require("./src/config/redis")();
  redis=app.locals.redis=baseRedis.duplicate({keyPrefix:"client-test:"+require("node:crypto").randomUUID()+":"});
  baseRedis.disconnect();
  await redis.connect();
  server=app.listen(0,"127.0.0.1");
  await new Promise(resolve=>server.once("listening",resolve));
  browser=await require("playwright-core").chromium.launch({channel:"msedge"});
  const page=await browser.newPage();
  const url="http://127.0.0.1:"+server.address().port;
  await page.goto(url);
  assert.equal(await page.inputValue("[name=email]"),"");
  assert.equal(await page.locator("[name=tenantId]").count(),0);
  assert.equal(await page.getByText("Client demo",{exact:true}).count(),0);
  const crypto=require("node:crypto");
  const applicant={email:crypto.randomUUID()+"@example.test",password:crypto.randomBytes(6).toString("base64url")};
  const send=(route,data)=>page.request.post(url+"/api/auth/"+route,{headers:{"X-BotOps":"1"},data});
  const filter={tenantId,email:applicant.email,role:"viewer"};
  try {
    assert.equal((await send("signup",{...applicant,role:"admin"})).status(),400);
    assert.equal((await send("signup",{...applicant,password:applicant.password.slice(1)})).status(),400);
    await page.getByRole("link",{name:"Sign up",exact:true}).click();
    assert.equal(await page.locator("[name=password]").getAttribute("minlength"),"8");
    await page.fill("[name=email]",applicant.email);
    await page.fill("[name=password]",applicant.password);
    await page.fill("[name=confirm]",applicant.password);
    await page.getByRole("button",{name:"Sign up"}).click();
    await page.getByText("Total bots").waitFor({timeout:10000});
    await page.getByRole("button",{name:"Inspect run"}).click({timeout:8000});
    await page.getByText("Portal status verified").waitFor({timeout:8000});
    await page.getByRole("button",{name:"Close",exact:true}).click();
    await page.getByRole("button",{name:"Cancelled runs",exact:false}).click();
    assert.equal(await page.getByLabel("Run status").inputValue(),"cancelled");
    await page.getByRole("button",{name:/Portal status check/}).click();
    await page.getByText("Cancelled before execution").waitFor({timeout:8000});
    await page.keyboard.press("Escape");
    console.log("PASS recorded run details and cancellation filter");
    assert(await User.exists({...filter,isActive:true}));
    assert.equal((await send("signup",applicant)).status(),409);
    await page.getByRole("button",{name:"Sign out"}).click();
    await page.getByRole("heading",{name:"Sign in",exact:true}).waitFor();
    await page.fill("[name=email]",applicant.email);
    await page.fill("[name=password]",applicant.password);
    await page.getByRole("button",{name:"Continue"}).click();
    await page.getByText("Total bots").waitFor({timeout:10000});
    assert.equal((await (await page.request.get(url+"/api/auth/me")).json()).user.role,"viewer");
    assert.equal((await send("logout",{})).status(),200);
    console.log("PASS 7 rejected, 8 accepted, automatic viewer login, duplicate rejected, logout and sign in");
  } finally {await User.deleteOne(filter)}
}
main().catch(e=>{console.error("Client check failed",e.name,e.code,e.stack.split("\n").find(line=>line.includes("clientDemo.js")));process.exitCode=1})
.finally(async()=>{await browser?.close();server?.close();redis?.disconnect();await require("mongoose").disconnect()});
