const { chromium, devices } = require("playwright");
const B = "http://localhost:3000";
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  const W = (ms) => p.waitForTimeout(ms);
  const signIn = async (n) => { await p.click(`text=Sign in as ${n}`); await p.waitForLoadState("networkidle"); };
  await p.goto(B + "/");
  await p.click("text=Run the demo battery"); await p.waitForURL(/\/p\//, { timeout: 240000 }); await W(1000);
  const tar = decodeURIComponent(p.url().split("/p/")[1].split("?")[0]);
  const T = encodeURIComponent(tar); console.log("TAR", tar);
  require("fs").writeFileSync("tar.txt", tar);
  await p.goto(B + "/"); await W(2500); await p.screenshot({ path: "shots/home.png" });
  await p.goto(B + "/p/" + T); await W(3500);
  await p.screenshot({ path: "shots/passport.png" });
  await p.screenshot({ path: "shots/passport-full.png", fullPage: true });
  for (const [name, sel] of [["blocks", "section:has-text('Proof on the blockchain')"], ["chart", "section:has(svg):has-text('health')"]]) {
    const l = p.locator(sel).first(); await l.scrollIntoViewIfNeeded(); await W(1800); await l.screenshot({ path: `shots/${name}.png` }).catch((e) => console.log(name, e.message));
  }
  // phone
  const ph = await br.newContext({ ...devices["iPhone 13"] }); const q = await ph.newPage();
  await q.goto(B + "/p/" + T); await W(0); await q.waitForTimeout(3500); await q.screenshot({ path: "shots/phone.png" }); await q.screenshot({ path: "shots/phone-long.png", fullPage: true });
  // tamper
  await p.goto(B + "/console"); await p.selectOption("select[name=tarId]", tar);
  await p.click("text=Rewrite SoH in the Registry store"); await p.waitForURL(/\/p\//); await W(3500);
  await p.evaluate(() => scrollTo(0, 0)); await W(500);
  await p.screenshot({ path: "shots/tampered.png" });
  await q.goto(B + "/p/" + T); await q.waitForTimeout(3500); await q.screenshot({ path: "shots/phone-tampered.png" });
  await p.goto(B + "/console"); await p.click("text=Restore original records"); await p.waitForURL(/ok=/);
  // second life
  await p.goto(B + "/second-life?id=" + T); await signIn("Diell");
  await p.click("text=Create signing key for this browser");
  await p.waitForSelector("text=Sign both & link passports", { timeout: 60000 });
  await p.click("text=Sign both & link passports"); await p.waitForURL(/just=/, { timeout: 90000 }); await W(3000);
  const nt = decodeURIComponent(p.url().split("/p/")[1].split("?")[0]);
  await p.goto(B + "/p/" + encodeURIComponent(nt)); await W(3500); await p.screenshot({ path: "shots/second.png" });
  await p.locator("section:has-text('Linked passports')").first().screenshot({ path: "shots/linked.png" }).catch((e) => console.log(e.message));
  await p.goto(B + "/p/" + T); await W(3500); await p.screenshot({ path: "shots/frozen.png" });
  // recycle
  await p.goto(B + "/recycler?id=" + encodeURIComponent(nt)); await signIn("Rikthim");
  await p.click("text=Create signing key for this browser");
  await p.waitForSelector("text=Sign & anchor final version", { timeout: 60000 });
  await p.click("text=Sign & anchor final version"); await p.waitForURL(/just=RECYCLED/, { timeout: 60000 }); await W(2000);
  const c = p.locator("section:has-text('EU Battery Regulation check')").first(); await c.scrollIntoViewIfNeeded(); await W(2500);
  await c.screenshot({ path: "shots/compliance.png" });
  await p.goto(B + "/console"); await W(1500); await p.screenshot({ path: "shots/console.png" });
  await br.close();
})().catch((e) => { console.error("ERR", e); process.exit(1); });
