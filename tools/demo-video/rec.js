const { chromium } = require("playwright");
const fs = require("fs");
const B = "http://localhost:3000";
const N = JSON.parse(fs.readFileSync("narration.json"));
const byId = Object.fromEntries(N.map((n) => [n.id, n]));
(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: "raw", size: { width: 1280, height: 720 } } });
  await ctx.addInitScript(() => {
    const draw = () => {
      const t = sessionStorage.getItem("cap");
      let d = document.getElementById("__cap");
      if (!t) { d?.remove(); return; }
      if (!d) {
        d = document.createElement("div"); d.id = "__cap";
        d.style.cssText = "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;background:rgba(15,23,42,.92);color:#fff;font:600 18px/1.3 system-ui,sans-serif;padding:10px 18px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.25);max-width:1100px;text-align:center;pointer-events:none";
        document.body.appendChild(d);
      }
      d.textContent = t;
    };
    window.__draw = draw;
    document.addEventListener("DOMContentLoaded", draw);
  });
  const p = await ctx.newPage();
  const t0 = Date.now();
  const now = () => (Date.now() - t0) / 1000;
  const W = (ms) => p.waitForTimeout(ms);
  const cap = (t) => p.evaluate((t) => { sessionStorage.setItem("cap", t); window.__draw?.(); }, t);
  const scroll = (y) => p.evaluate((y) => window.scrollTo({ top: y, behavior: "smooth" }), y);
  const scrollTo = (sel) => p.locator(sel).first().evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  const segs = [];
  async function scene(id, fn) {
    const n = byId[id];
    await cap(n.cap); await W(300);
    const start = now();
    await fn();
    const left = n.dur + 0.6 - (now() - start);
    if (left > 0) await W(left * 1000);
    segs.push({ id, start, end: now() });
    console.log(id, segs.at(-1));
  }
  const signIn = async (name) => { await p.click(`text=Sign in as ${name}`); await p.waitForLoadState("networkidle"); };

  await p.goto(B + "/"); await W(1500);
  const tar = await p.locator("tbody a").first().getAttribute("href").then((h) => decodeURIComponent(h.split("/p/")[1]));
  await scene("intro", async () => { await W(9000); await scroll(500); });
  await p.goto(B + "/market"); await W(800);
  await scene("market", async () => {});
  await p.goto(B + "/p/" + encodeURIComponent(tar)); await W(1000);
  await scene("passport", async () => {
    await W(6000); await scroll(330); await W(5500);
    await scrollTo("text=State of Health over time"); await W(5500);
    await scrollTo("text=signed events"); await W(6500);
    await scrollTo("text=Proof: every version");
  });
  await p.goto(B + "/console"); await W(1000);
  await scene("tamper", async () => {
    await W(2500);
    await p.selectOption("select[name=tarId]", tar); await W(800);
    await p.click("text=Rewrite SoH in the Registry store");
    await p.waitForURL(/\/p\//); await W(3500); await scroll(250);
  });
  await p.goto(B + "/console"); await p.click("text=Restore original records"); await p.waitForURL(/ok=/);
  await p.goto(B + "/service?id=" + encodeURIComponent(tar)); await signIn("AutoTest"); await scroll(380); await W(800);
  await scene("workshop", async () => {
    await W(1500);
    await p.locator("text=Create signing key for this browser").first().click();
    await p.waitForSelector("text=Sign & anchor test as", { timeout: 60000 }); await W(2500);
    await p.setInputFiles('input[name="evidence"] >> nth=0', "ATP-26-0104-report.pdf"); await W(1000);
    await scrollTo("text=Sign & anchor test as"); await W(1200);
    await p.click("text=Sign & anchor test as");
    await p.waitForURL(/just=SOH_TEST/, { timeout: 60000 }); await W(2500);
    await scrollTo("text=ATP-26-0104-report.pdf");
  });
  await p.goto(B + "/second-life?id=" + encodeURIComponent(tar)); await signIn("Diell"); await scroll(250); await W(800);
  let newTar;
  await scene("secondlife", async () => {
    await p.click("text=Create signing key for this browser");
    await p.waitForSelector("text=Sign both & link passports", { timeout: 60000 }); await W(1200);
    await p.click("text=Sign both & link passports");
    await p.waitForURL(/just=/, { timeout: 90000 }); await W(1500);
    newTar = decodeURIComponent(p.url().split("/p/")[1].split("?")[0]);
    await scrollTo("text=Linked passports");
  });
  await p.goto(B + "/recycler?id=" + encodeURIComponent(newTar)); await signIn("Rikthim"); await W(500);
  await scrollTo("text=Sealed sections"); await W(800);
  await scene("recycler", async () => {
    await W(1200);
    await p.locator("section button:has-text('Open')").first().click();
    await p.waitForSelector("text=Matches the anchored digest", { timeout: 20000 });
  });
  await p.goto(B + "/developers"); await W(1000);
  await scene("outro", async () => { await W(4000); await scrollTo("text=Record a State-of-Health test"); });
  await W(500);
  const video = p.video();
  await ctx.close(); await br.close();
  fs.writeFileSync("segs.json", JSON.stringify({ video: await video.path(), segs }, null, 1));
})().catch((e) => { console.error("ERR", e); process.exit(1); });
