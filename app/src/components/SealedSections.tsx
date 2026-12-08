"use client";
import { useState } from "react";
import canonicalize from "canonicalize";
import type { SealedRef } from "@/lib/types";

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return "0x" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const ROLES = [
  { id: "public", label: "Public (buyer)" },
  { id: "recycler", label: "Recycler / repairer (legitimate interest)" },
  { id: "authority", label: "Market surveillance authority" },
];

const TITLE: Record<string, string> = {
  composition: "Detailed material composition",
  dismantling: "Dismantling instructions",
  dueDiligence: "Supply-chain due diligence",
};

type Opened = { data: unknown; match: boolean; digest: string } | { error: string };

/**
 * Sealed sections: only a salted digest is anchored in the TAR. An authorised reader receives the
 * section and its salt and recomputes the digest IN THE BROWSER, then compares it with the anchored one.
 */
export function SealedSections({ passportId, sealed }: { passportId: string; sealed: SealedRef[] }) {
  const [role, setRole] = useState("public");
  const [opened, setOpened] = useState<Record<string, Opened>>({});

  async function open(s: SealedRef) {
    const r = await fetch(`/api/disclose?passport=${encodeURIComponent(passportId)}&section=${s.section}&role=${role}`);
    const j = await r.json();
    if (!r.ok) return setOpened((o) => ({ ...o, [s.section]: { error: j.error } }));
    const digest = await sha256Hex(canonicalize({ data: j.data, salt: j.salt, section: s.section })!);
    setOpened((o) => ({ ...o, [s.section]: { data: j.data, digest, match: digest === s.digest } }));
  }

  return (
    <section className="card space-y-3 text-sm">
      <p className="label">Sealed sections (Annex XIII access levels)</p>
      <select className="input" value={role} onChange={(e) => { setRole(e.target.value); setOpened({}); }}>
        {ROLES.map((r) => <option key={r.id} value={r.id}>Reading as: {r.label}</option>)}
      </select>
      {sealed.map((s) => {
        const o = opened[s.section];
        return (
          <div key={s.section} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">🔒 {TITLE[s.section] ?? s.section}</span>
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => open(s)}>Open</button>
            </div>
            <p className="text-xs text-slate-500">for: {s.audience} · anchored digest <span className="mono">{s.digest.slice(0, 14)}…</span></p>
            {o && "error" in o && <p className="mt-2 text-xs text-red-700">{o.error}</p>}
            {o && "data" in o && (
              <div className="mt-2 space-y-1">
                <p className={`text-xs font-medium ${o.match ? "text-green-700" : "text-red-700"}`}>
                  {o.match ? "✔ Matches the anchored digest (checked in your browser)" : "✖ Does not match the anchored digest"}
                </p>
                <pre className="max-h-48 overflow-auto rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify(o.data, null, 2)}</pre>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
