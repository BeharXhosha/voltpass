"use client";
import { useDeviceKey } from "./useDeviceKey";

export function ThisDeviceKey({ orgId, registered }: { orgId: string; registered: string[] }) {
  const k = useDeviceKey(orgId, registered);
  if (!k.ready) return null;
  return (
    <div className="rounded-lg bg-slate-50 p-3 text-sm">
      {k.isRegistered ? (
        <p>✔ This browser holds registered key <span className="mono">{k.wallet!.address}</span></p>
      ) : (
        <div className="space-y-2">
          <p>This browser has no registered signing key{k.wallet ? " (a local key exists but is not published or was revoked)" : ""}.</p>
          <button className="btn" onClick={k.register} disabled={k.busy}>{k.busy ? "Publishing…" : "Create & register a key for this browser"}</button>
          {k.error && <p className="text-xs text-red-700">⚠ {k.error}</p>}
        </div>
      )}
    </div>
  );
}
