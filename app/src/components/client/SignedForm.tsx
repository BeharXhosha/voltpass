"use client";
/**
 * A form whose submission becomes a signed, anchored passport event:
 *   1. PREPARE  POST <endpoint>               → event draft + exact payload to sign
 *   2. SIGN     with this browser's device key (EIP-191), the key never leaves the browser
 *   3. COMMIT   POST /api/v1/ops/{opId}/commit → server checks the signature against the
 *               organisation's keys in its Organization TAR, then anchors a new TAR version
 *
 * Field names: "n:path" → number, "j:path" → JSON, "path" → string; dots build nested objects.
 * A file input named "evidence" is uploaded first and attached as content-addressed evidence.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useDeviceKey } from "./useDeviceKey";

type Prepared = { opId: string; request: { id: string; draft: Record<string, unknown>; payload: string } };
type Committed = { done: true; tarId: string; version: number } | { done: false; next: Prepared; tarId: string };

function setPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split(".");
  let o = obj;
  for (const p of parts.slice(0, -1)) o = (o[p] ??= {}) as Record<string, unknown>;
  o[parts.at(-1)!] = value;
}

async function api<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? `HTTP ${r.status}`);
  return j as T;
}

export function SignedForm({
  orgId,
  registeredKeys,
  endpoint,
  wrap,
  eventType,
  submitLabel,
  ghost,
  className = "card space-y-3",
  children,
}: {
  orgId: string;
  registeredKeys: string[];
  endpoint: string;
  wrap: "input" | "event" | "none";
  eventType?: string;
  submitLabel: string;
  ghost?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const key = useDeviceKey(orgId, registeredKeys);
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [signed, setSigned] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!key.wallet) return;
    setError(null);
    try {
      const fd = new FormData(e.currentTarget);
      const data: Record<string, unknown> = {};
      const evidence: unknown[] = [];
      for (const [name, value] of fd.entries()) {
        if (value instanceof File) {
          if (name === "evidence" && value.size > 0) {
            setStep(`Uploading ${value.name}…`);
            const up = new FormData();
            up.append("file", value);
            const r = await fetch("/api/v1/evidence", { method: "POST", body: up });
            const j = await r.json();
            if (!r.ok) throw new Error(j.error);
            evidence.push(j);
          }
          continue;
        }
        const v = String(value).trim();
        if (name.startsWith("n:")) { if (v !== "") setPath(data, name.slice(2), Number(v.replace(",", "."))); }
        else if (name.startsWith("j:")) setPath(data, name.slice(2), JSON.parse(v));
        else if (v !== "") setPath(data, name, v);
      }
      if (evidence.length) data.evidence = evidence;
      const body = wrap === "input" ? { input: data } : wrap === "event" ? { type: eventType, data } : data;

      setStep("Preparing the event draft…");
      let p = await api<Prepared>(endpoint, body);
      let last: Committed;
      for (;;) {
        setStep(`Signing with this device's key ${key.wallet.address.slice(0, 8)}…`);
        setSigned(p.request.payload);
        const signature = await key.wallet.signMessage(p.request.payload);
        setStep("Anchoring a new TAR version in the Compellio Registry…");
        last = await api<Committed>(`/api/v1/ops/${p.opId}/commit`, { signature });
        if (last.done) break;
        p = last.next;
      }
      setStep("Done, opening the passport…");
      router.push(`/p/${encodeURIComponent(last.tarId)}?just=${eventType ?? "anchored"}`);
    } catch (err) {
      setError((err as Error).message);
      setStep(null);
    }
  }

  return (
    <form onSubmit={onSubmit} className={className}>
      {children}
      {error && <p className="rounded-lg bg-alarm-soft p-2 text-xs text-red-900">⚠ {error}</p>}
      {!key.ready ? null : key.isRegistered ? (
        <div className="space-y-1">
          <button type="submit" className={ghost ? "btn-ghost" : "btn"} disabled={!!step}>{step ?? submitLabel}</button>
          <p className="text-[11px] text-slate-500">🔑 Signed in this browser with device key <span className="mono">{key.wallet!.address.slice(0, 10)}…</span> (never leaves this device)</p>
          {signed && step && <pre className="max-h-24 overflow-auto rounded bg-slate-50 p-1 text-[10px] text-slate-500">{signed}</pre>}
        </div>
      ) : (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <p className="mb-2">
            This browser has no registered signing key for your organisation yet. Create one: it is generated here, stays here, and only its
            public address is published in your Organization TAR (a new anchored version).
          </p>
          <button type="button" className="btn" onClick={key.register} disabled={key.busy}>
            {key.busy ? "Generating & publishing key…" : "Create signing key for this browser"}
          </button>
          {key.error && <p className="mt-2 text-red-800">⚠ {key.error}</p>}
        </div>
      )}
    </form>
  );
}
