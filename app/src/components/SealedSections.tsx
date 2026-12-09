"use client";
import { useState } from "react";
import canonicalize from "canonicalize";
import type { SealedRef } from "@/core/types";

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return "0x" + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const TITLE: Record<string, string> = {
  composition: "Detailed material composition",
  dismantling: "Dismantling instructions",
  dueDiligence: "Supply-chain due diligence",
};

type Opened = { data: unknown; match: boolean; digest: string; to: string } | { error: string };

/**
 * Sealed sections: only a salted digest is anchored in the TAR. An authorised organisation (signed in)
 * receives the section and its salt and recomputes the digest IN THE BROWSER, then compares it with the
 * anchored one. The public sees that the section exists and has not changed, but not its content.
 */
export function SealedSections({ tarId, sealed }: { tarId: string; sealed: SealedRef[] }) {
  const [opened, setOpened] = useState<Record<string, Opened>>({});

  async function open(s: SealedRef) {
    const r = await fetch(`/api/v1/passports/${encodeURIComponent(tarId)}/sealed/${s.section}`);
    const j = await r.json();
    if (!r.ok) return setOpened((o) => ({ ...o, [s.section]: { error: j.error } }));
    const digest = await sha256Hex(canonicalize({ data: j.data, salt: j.salt, section: s.section })!);
    setOpened((o) => ({ ...o, [s.section]: { data: j.data, digest, match: digest === s.digest, to: j.disclosedTo } }));
  }

  return (
    <section className="card space-y-3 text-sm">
      <p className="label">Sealed sections (Annex XIII access levels)</p>
      {sealed.map((s) => {
        const o = opened[s.section];
        return (
          <div key={s.section} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium">🔒 {TITLE[s.section] ?? s.section}</span>
              <button className="btn-ghost px-2 py-1 text-xs" onClick={() => open(s)}>Open</button>
            </div>
            <p className="text-xs text-slate-500">for: {s.audience} · anchored digest <span className="mono">{s.digest.slice(0, 14)}…</span>{s.merkleRoot && <> · Merkle root <span className="mono">{s.merkleRoot.slice(0, 10)}…</span> ({s.fields} fields)</>}</p>
            {o && "error" in o && <p className="mt-2 text-xs text-red-700">{o.error}</p>}
            {o && "data" in o && (
              <div className="mt-2 space-y-1">
                <p className={`text-xs font-medium ${o.match ? "text-green-700" : "text-red-700"}`}>
                  {o.match ? "✔ Matches the anchored digest (checked in your browser)" : "✖ Does not match the anchored digest"}
                </p>
                <p className="text-[11px] text-slate-500">Disclosed to {o.to}</p>
                {s.merkleRoot && o.data && typeof o.data === "object" ? (
                  <div className="max-h-56 overflow-auto rounded bg-slate-50 p-2">
                    <p className="mb-1 text-[11px] text-slate-500">Share one field with a proof, without revealing the rest:</p>
                    <table className="w-full text-[11px]">
                      <tbody>
                        {Object.entries(o.data as Record<string, unknown>).map(([k, val]) => (
                          <tr key={k} className="border-t border-slate-200/70">
                            <td className="py-1 pr-2 font-mono text-slate-500">{k}</td>
                            <td className="pr-2">{typeof val === "string" ? val : JSON.stringify(val)}</td>
                            <td className="text-right">
                              <a className="whitespace-nowrap text-blue-700 hover:underline" href={`/api/v1/passports/${encodeURIComponent(tarId)}/sealed/${s.section}/proof?field=${encodeURIComponent(k)}`} download>🔗 proof</a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <pre className="max-h-48 overflow-auto rounded bg-slate-50 p-2 text-[11px]">{JSON.stringify(o.data, null, 2)}</pre>
                )}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
