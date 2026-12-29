const assert=require("node:assert/strict");
const fs=require("node:fs");
const {chromium}=require("playwright-core");
const url="http://127.0.0.1:5000";
async function test(){
 const password=fs.readFileSync(0,"utf8").trim();
 const browser=await chromium.launch({channel:"msedge"});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  page.setDefaultTimeout(30000);
  const btn=name=>page.getByRole("button",{name,exact:true});
  const post=(path,data={})=>page.request.post(url+"/api/"+path,{data,headers:{"X-BotOps":"1"}});
  const ready=await (await page.request.get(url+"/health/ready")).json();
  assert(ready.liveReady);
  await page.goto(url);
  await page.fill("[name=email]","presenter@example.test");
  await page.fill("[name=password]",password);
  await btn("Continue").click();
  await btn("Run now").waitFor();
  for(const route of ["vault","draft","review","stop","access","store","revoke","rollback"])
    assert.equal((await post("ops/"+route)).status(),403);
  assert.equal((await post("ops/run",{delay:1})).status(),400);
  const result=await (await post("ops/overview")).json();
  assert(result.recording && !result.sample && !result.paused);
  console.log("PASS presenter login and operation restrictions");
  await page.reload();
  await btn("Run now").waitFor();
  assert.equal((await post("auth/refresh")).status(),200);
  assert((await (await post("ops/overview")).json()).recording);
  if(process.argv.includes("--login-only")){
    await btn("Sign out").click();
    await btn("Continue").waitFor();
    console.log("PASS operator reload, refresh and logout on main login");
    return;
  }
  await btn("Run now").click();
  const request=page.waitForResponse(r=>r.url().endsWith("/ops/run"));
  await btn("Confirm").click();
  const response=await request;
  assert.equal(response.status(),200);
  const id=(await response.json()).ref;
  await page.getByText("Run timeline",{exact:true}).waitFor();
  await page.locator(".steps li").filter({hasText:/Run completed|Run failed/}).waitFor({timeout:90000});
  const final=await (await post("ops/overview")).json();
  const run=final.runs.find(r=>r._id===id);
  assert.equal(run.status,"success");
  assert(run.started && run.updatedAt);
  console.log("PASS live Docker browser run",Date.parse(run.updatedAt)-Date.parse(run.started),"ms");
  fs.mkdirSync("../docs/presenter",{recursive:true});
  await page.screenshot({path:"../docs/presenter/result.png",fullPage:true});
  await btn("Overview").click();
  await btn("Run now").waitFor();
  await page.screenshot({path:"../docs/presenter/dashboard.png",fullPage:true});
  await btn("Sign out").click();
  await btn("Continue").waitFor();
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e.name,e.code,e.stack.split("\n").find(l=>l.includes("at test")));process.exitCode=1});
