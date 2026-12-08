"use client";
import { useEffect, useState } from "react";

type Row = { id: number; ts: string; target: string; method: string; path: string; status: number | null; ms: number | null; note: string | null };

export function ApiLog() {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await fetch("/api/log", { cache: "no-store" });
      if (alive && r.ok) setRows(await r.json());
    };
    load();
    const t = setInterval(load, 1500);
    return () => { alive = false; clearInterval(t); };
  }, []);
  return (
    <section className="card overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <h2 className="h2">Live call log</h2>
        <span className="text-xs text-slate-500">refreshes every 1.5 s</span>
      </div>
      <div className="max-h-[640px] overflow-auto bg-ink p-3 font-mono text-[11px] leading-relaxed text-slate-200">
        {rows.length === 0 && <p className="text-slate-400">No calls yet.</p>}
        {rows.map((r) => (
          <div key={r.id} className="flex gap-2 whitespace-nowrap">
            <span className="text-slate-500">{r.ts.slice(11, 19)}</span>
            <span className={r.target === "registry" ? "text-sky-300" : "text-violet-300"}>{r.target === "registry" ? "REGISTRY" : "CHAIN   "}</span>
            <span className="w-12 text-amber-200">{r.method}</span>
            <span className={r.status && r.status < 300 ? "text-green-300" : "text-red-300"}>{r.status ?? "ERR"}</span>
            <span className="truncate">{decodeURIComponent(r.path)}</span>
            {r.note && <span className="truncate text-slate-400">· {r.note}</span>}
          </div>
        ))}
      </div>
    </section>
  );
}
