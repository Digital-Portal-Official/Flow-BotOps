const assert = require("node:assert/strict");
const fs = require("node:fs");
const folder = "../docs/phase-2";
module.exports = async function checkGuide(page, url, desktop, mobile, signedIn) {
  fs.mkdirSync(folder,{recursive:true});
  const button = name => page.getByRole("button",{name,exact:true});
  async function capture(file) {
    await page.evaluate(()=>document.fonts.ready);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), file);
    assert.equal(await page.getByText(/try demo|request demo/i).count(),0);
    await page.screenshot({path:folder+"/"+file+".png",fullPage:true});
  }
  if (!signedIn) {
    for (const [size,suffix] of [[desktop,""],[mobile,"-mobile"]]) {
      await page.setViewportSize(size);
      for (const [path,name] of [["/","login"],["/signup","signup"]]) {
        await page.goto(url+path);
        const links = page.getByRole("navigation",{name:"Help navigation"});
        await links.waitFor();
        assert.equal(await links.getByText("Help").getAttribute("href"),"/help/");
        assert.equal(await page.getByRole("link",{name:"Product",exact:true}).count(),0);
        await capture(name+suffix);
      }
      await page.getByRole("link",{name:"Help",exact:true}).click();
      await page.getByText("Common questions").waitFor();
      await capture("help"+suffix);
      await button("Result").click();
      await button("Start again").click();
      await button("Next step").click();
      await button("Back").click();
      await page.getByText("Define the portal check").waitFor();
      await page.locator("summary").first().click();
      assert(await page.locator("details[open] p").first().isVisible());
      await page.getByRole("link",{name:"Sign in",exact:true}).click();
      await button("Continue").waitFor();
    }
    await page.setViewportSize(desktop);
    await page.goto(url+"/product/");
    await page.waitForURL(url+"/help/");
    await page.getByText("Common questions").waitFor();
    console.log("PASS old bookmark redirect, help, public walkthrough, FAQ and sign-in links");
    return;
  }
  assert.equal(await button("Product").count(),0);
  await button("Help").click();
  for (const title of ["Define the portal check","Review the version","Open an isolated browser"]) {
    await page.getByText(title,{exact:true}).waitFor();
    await button("Next step").click();
  }
  await page.getByText("Read the outcome").waitFor();
  await capture("viewer-help");
  await button("Open run details").click();
  await page.locator(".steps li").filter({hasText:"Portal status verified"}).waitFor();
  await button("Close").click();
  await button("Overview").click();
  console.log("PASS viewer walkthrough and recorded outcome");
};
