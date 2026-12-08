const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const B = "http://localhost:3000";
const SLIDES = "file://" + path.resolve("slides.html");
const N = Object.fromEntries(JSON.parse(fs.readFileSync("narration.json")).map((n) => [n.id, n]));

(async () => {
  const br = await chromium.launch();
  const ctx = await br.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: "raw", size: { width: 1280, height: 720 } } });
  await ctx.addInitScript(() => {
    const draw = () => {
      if (location.protocol === "file:") return;
      const t = sessionStorage.getItem("cap");
      let d = document.getElementById("__cap");
      if (!t) { d?.remove(); return; }
      if (!d) {
        d = document.createElement("div"); d.id = "__cap";
        d.style.cssText = "position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99999;background:rgba(11,19,36,.94);color:#fff;font:600 18px/1.3 system-ui,sans-serif;padding:10px 20px;border-radius:999px;box-shadow:0 8px 30px rgba(0,0,0,.3);border:1px solid rgba(74,222,128,.5);white-space:nowrap;pointer-events:none";
        document.body.appendChild(d);
      }
      d.innerHTML = '<span style="color:#4ade80">⚡</span> ' + t;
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
  const center = (sel) => p.locator(sel).first().evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  const spot = async (sel, pad = 10) => {
    await p.locator(sel).first().evaluate((el, pad) => {
      document.getElementById("__spot")?.remove();
      const r = el.getBoundingClientRect();
      const s = document.createElement("div"); s.id = "__spot";
      s.style.cssText = `position:absolute;left:${r.left + scrollX - pad}px;top:${r.top + scrollY - pad}px;width:${r.width + 2 * pad}px;height:${r.height + 2 * pad}px;border:3px solid #4ade80;border-radius:18px;box-shadow:0 0 0 9999px rgba(8,13,26,.5),0 0 30px rgba(74,222,128,.6);z-index:9998;pointer-events:none;opacity:0;transition:opacity .45s`;
      document.body.appendChild(s); requestAnimationFrame(() => (s.style.opacity = 1));
    }, pad);
  };
  const unspot = () => p.evaluate(() => { const s = document.getElementById("__spot"); if (s) { s.style.opacity = 0; setTimeout(() => s.remove(), 450); } });
  const segs = [];
  async function scene(id, fn, extra = 0.45) {
    const n = N[id];
    if (n.cap) { await cap(n.cap); await W(250); }
    const start = now();
    await fn();
    const left = n.dur + extra - (now() - start);
    if (left > 0) await W(left * 1000);
    segs.push({ id, start, end: now() });
    console.log(id, (now() - start).toFixed(1));
  }
  async function slide(id) {
    await p.evaluate(() => sessionStorage.removeItem("cap")).catch(() => {});
    await p.goto(`${SLIDES}?s=${id}&d=${N[id].dur}`);
    await scene(id, async () => {}, 0.6);
  }
  const signIn = async (name) => { await p.click(`text=Sign in as ${name}`); await p.waitForLoadState("networkidle"); };

  await p.goto(B + "/"); await W(800);
  const tar = await p.locator("tbody a").first().getAttribute("href").then((h) => decodeURIComponent(h.split("/p/")[1]));
  const T = encodeURIComponent(tar);

  await slide("title");
  await slide("problem");
  await slide("how");

  await p.goto(B + "/"); await cap(N.passport.cap);
  await p.goto(B + "/p/" + T);
  await scene("passport", async () => {
    await W(5200); await spot("text=Claim is", 12);
  });
  await unspot();
  await scene("blocks", async () => {
    await center("text=Proof on the blockchain"); await W(900);
    await spot("section:has-text('Proof on the blockchain')", 4);
  });
  await unspot();
  await slide("attack");

  await p.goto(B + "/console"); await cap(N.tamper.cap); await p.selectOption("select[name=tarId]", tar);
  await scene("tamper", async () => {
    await spot("text=Rewrite SoH in the Registry store", 8); await W(1300); await unspot();
    await p.click("text=Rewrite SoH in the Registry store");
    await p.waitForURL(/\/p\//); await W(400);
    await spot("text=Tampered · do not trust", 8);
  });
  await p.goto(B + "/console"); await p.click("text=Restore original records"); await p.waitForURL(/ok=/);

  await p.goto(B + "/service?id=" + T); await signIn("AutoTest"); await cap(N.workshop.cap); await center("text=State-of-Health test"); await W(900);
  await scene("workshop", async () => {
    await spot("text=Create signing key for this browser", 8); await W(900); await unspot();
    await p.locator("text=Create signing key for this browser").first().click();
    await p.waitForSelector("text=Sign & anchor test as", { timeout: 60000 }); await W(800);
    await p.setInputFiles('input[name="evidence"] >> nth=0', "ATP-26-0104-report.pdf"); await W(500);
    await center("text=Sign & anchor test as"); await W(600);
    await p.click("text=Sign & anchor test as");
    await p.waitForURL(/just=SOH_TEST/, { timeout: 60000 }); await W(800);
    await center("text=ATP-26-0104-report.pdf"); await W(700);
    await spot("li:has-text('ATP-26-0104-report.pdf')", 8);
  });

  await p.goto(B + "/console"); await cap(N.console.cap); await W(600);
  await scene("console", async () => { await spot("section:has-text('PUT')", 4).catch(() => {}); });

  await p.goto(B + "/second-life?id=" + T); await signIn("Diell"); await cap(N.secondlife.cap); await scroll(250); await W(700);
  let newTar;
  await scene("secondlife", async () => {
    await p.click("text=Create signing key for this browser");
    await p.waitForSelector("text=Sign both & link passports", { timeout: 60000 }); await W(500);
    await p.click("text=Sign both & link passports");
    await p.waitForURL(/just=/, { timeout: 90000 }); await W(500);
    newTar = decodeURIComponent(p.url().split("/p/")[1].split("?")[0]);
    await center("text=Linked passports"); await W(600);
    await spot("section:has-text('Linked passports')", 6);
  }, 0.4);

  await p.goto(B + "/recycler?id=" + encodeURIComponent(newTar)); await signIn("Rikthim"); await cap(N.recycler.cap); await center("text=Sign & anchor final version").catch(() => {}); await W(700);
  await scene("recycler", async () => {
    await p.click("text=Create signing key for this browser");
    await p.waitForSelector("text=Sign & anchor final version", { timeout: 60000 }); await W(300);
    await p.click("text=Sign & anchor final version");
    await p.waitForURL(/just=RECYCLED/, { timeout: 60000 }); await W(300);
    await center("text=Recycling efficiency"); await W(1300);
    await spot("div:has(> p:has-text('Recycling efficiency'))", 8);
  }, 1.6);

  await slide("close");
  await W(300);
  const video = p.video();
  await ctx.close(); await br.close();
  fs.writeFileSync("segs.json", JSON.stringify({ video: await video.path(), segs }, null, 1));
})().catch((e) => { console.error("ERR", e); process.exit(1); });
