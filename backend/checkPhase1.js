const assert=require("node:assert/strict");
const crypto=require("node:crypto");
const fs=require("node:fs");
require("./src/server");
const User=require("./src/models/User");
const {hashPassword}=require("./src/services/passwordService");
const {chromium}=require("playwright-core");
const url="http://127.0.0.1:5000";
const folder="../docs/phase-1";
async function main(){
  assert(require("./src/config/site").local);
  const {statistics,seconds}=await import("../frontend/metrics.mjs");
  const sample=require("./src/sampleView")();
  const stats=statistics(sample.runs,true);
  assert.equal(stats.days.length,7);
  assert.equal(stats.days.at(-1).count,2);
  assert.equal(stats.rate,"100%");
  assert.equal(stats.mean,20667);
  assert.equal(statistics([],true).rate,"—");
  assert.equal(statistics([...sample.runs,{status:"failed"}],true).rate,"50%");
  assert.equal(seconds(null),"—");
  await require("./src/config/database")();
  const email="visitor."+crypto.randomBytes(3).toString("hex")+"@example.test";
  const password=crypto.randomBytes(24).toString("hex");
  const account=await User.create({email,passwordHash:await hashPassword(password),name:"Visitor",role:"viewer",isActive:true,tenantId:"demo"});
  let browser;
  try{
    browser=await chromium.launch({channel:"msedge"});
    fs.mkdirSync(folder,{recursive:true});
    const desktop={width:1440,height:930}, mobile={width:390,height:844};
    const page=await browser.newPage({viewport:desktop});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.name));
    const button=name=>page.getByRole("button",{name,exact:true});
    async function snap(name){
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(200);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" overflow");
      await page.screenshot({path:folder+"/"+name+".png",fullPage:true});
    }
    const checkGuide=require("./checkGuide");
    await checkGuide(page,url,desktop,mobile,false);
    await page.goto(url+"/signup");
    await button("Sign up").waitFor();
    await snap("signup");
    await page.goto(url);
    await button("Continue").waitFor();
    await snap("login");
    await page.fill("[name=email]",email);
    await page.fill("[name=password]",password);
    await button("Continue").click();
    await page.getByText("Success rate",{exact:true}).waitFor();
    assert.equal(await page.locator(".bars > div").count(),7);
    await checkGuide(page,url,desktop,mobile,true);
    await snap("dashboard");
    await page.setViewportSize(mobile);
    await snap("mobile");
    await button("Inspect run").click();
    await page.getByText("Portal status verified").waitFor();
    await snap("mobile-run");
    await page.setViewportSize(desktop);
    await snap("run");
    await page.keyboard.press("Escape");
    await button("View all").click();
    const search=page.getByRole("searchbox");
    await search.fill("unmatched");
    await page.getByText("No matching runs").waitFor();
    await search.fill("sample-1");
    assert.equal(await page.locator("tbody tr").count(),1);
    await search.fill("");
    await page.getByLabel("Run status").selectOption("cancelled");
    await snap("runs");
    console.log("PASS metrics, seven dates, desktop and mobile, search and filtering");
    // Browser-only fixtures exercise long lists and network states after capturing the real UI.
    let fail=true;
    await page.route("**/api/ops/overview",route=>{
      if(fail){fail=false;return route.fulfill({status:503,json:{message:"Temporary failure"}})}
      return route.fulfill({json:{...sample,runs:Array.from({length:11},(_,i)=>({...sample.runs[0],_id:"test-"+i}))}});
    });
    await page.reload();
    await button("Retry").click();
    await button("View all").click();
    await button("Next").click();
    assert.equal(await page.locator("tbody tr").count(),1);
    await button("Previous").click();
    assert.equal(await page.locator("tbody tr").count(),10);
    await button("Sign out").click();
    await button("Continue").waitFor();
    assert.deepEqual(errors,[]);
    console.log("PASS retry, pagination and logout");
  }finally{
    await browser?.close();
    await User.deleteOne({_id:account._id,email,role:"viewer",tenantId:"demo"});
  }
}
main().catch(e=>{console.error(e.name,e.message.split("\n")[0],e.stack.split("\n").find(l=>l.includes("at main")));process.exitCode=1})
.finally(()=>require("mongoose").disconnect());
