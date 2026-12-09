"use client";
import { useState } from "react";
type Result = { ok: boolean; checks: { label: string; ok: boolean; detail: string }[]; newerTests?: { sohPct: number }[] };

/** Paste or upload a Battery Health Certificate (JSON); it is checked by the public verify API. */
export function CertVerifier({ endpoint = "/api/v1/certificates/verify", placeholder = '{"type": "BatteryHealthCertificate", …}', okText = "✓ Certificate is authentic and anchored on-chain, unchanged.", button = "Verify certificate" }: { endpoint?: string; placeholder?: string; okText?: string; button?: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | { error: string } | null>(null);
  async function run(json: string) {
    setBusy(true); setRes(null);
    try {
      const r = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: json });
      setRes(await r.json());
    } catch (e) {
      setRes({ error: (e as Error).message });
    } finally { setBusy(false); }
  }
  return (
    <div className="space-y-3">
      <input type="file" accept="application/json,.json" className="input" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const t = await f.text(); setText(t); run(t); } }} />
      <textarea className="input h-40 font-mono text-xs" placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn" disabled={busy || !text.trim()} onClick={() => run(text)}>{busy ? "Checking against the chain…" : button}</button>
      {res && "error" in res && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{res.error}</p>}
      {res && "checks" in res && (
        <div className="space-y-2">
          <div className={`rounded-xl px-4 py-3 font-semibold ${res.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
            {res.ok ? okText : "✖ Do not trust this."}
          </div>
          <ul className="space-y-1.5 text-sm">
            {res.checks.map((c) => (
              <li key={c.label} className="flex gap-2"><span className={c.ok ? "text-green-600" : "text-red-600"}>{c.ok ? "✔" : "✖"}</span><span><b>{c.label}.</b> <span className="text-slate-600">{c.detail}</span></span></li>
            ))}
          </ul>
          {!!res.newerTests?.length && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">ℹ {res.newerTests!.length} newer test(s) since this certificate; latest {res.newerTests!.at(-1)!.sohPct} %.</p>}
        </div>
      )}
    </div>
  );
}
