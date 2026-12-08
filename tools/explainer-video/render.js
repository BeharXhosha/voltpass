const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
const URL = "file://" + path.resolve("motion.html");
const mode = process.argv[2];
(async () => {
  const br = await chromium.launch();
  const mk = async () => { const p = await (await br.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage(); p.on("pageerror", (e) => console.log("PAGEERR", e.message)); await p.goto(URL); await p.waitForTimeout(1500); return p; };
  if (mode === "preview") {
    const p = await mk(); fs.mkdirSync("prev", { recursive: true });
    for (const t of process.argv.slice(3).map(Number)) { await p.evaluate((t) => render(t), t); await p.screenshot({ path: `prev/t${String(t).padStart(6, "0")}.jpg`, quality: 70 }); }
  } else {
    const FPS = 30; const p0 = await mk(); const dur = await p0.evaluate(() => DURATION); const N = Math.ceil(dur * FPS);
    fs.mkdirSync("frames", { recursive: true }); const W = 4; const pages = [p0, ...(await Promise.all([...Array(W - 1)].map(mk)))];
    let next = 0; const t0 = Date.now();
    await Promise.all(pages.map(async (p) => { while (true) { const i = next++; if (i >= N) break; await p.evaluate((t) => render(t), i / FPS); await p.screenshot({ path: `frames/${String(i).padStart(5, "0")}.jpg`, quality: 92 }); if (i % 300 === 0) console.log(i, "/", N, ((Date.now() - t0) / 1000).toFixed(0) + "s"); } }));
    console.log("frames", N, "dur", dur);
  }
  await br.close();
})();
