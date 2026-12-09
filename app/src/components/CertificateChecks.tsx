import type { CertificateVerification } from "@/core/certificate";

export function CertificateChecks({ r }: { r: CertificateVerification }) {
  return (
    <div className="space-y-3">
      <div className={`rounded-xl px-4 py-3 font-semibold ${r.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
        {r.ok ? "✓ Certificate is authentic: signed by the workshop, recorded in the Compellio Registry and anchored on-chain, unchanged." : "✖ Do not trust this certificate."}
      </div>
      <ul className="space-y-1.5 text-sm">
        {r.checks.map((c) => (
          <li key={c.label} className="flex gap-2">
            <span className={c.ok ? "text-green-600" : "text-red-600"}>{c.ok ? "✔" : "✖"}</span>
            <span><b>{c.label}.</b> <span className="text-slate-600">{c.detail}</span></span>
          </li>
        ))}
      </ul>
      {r.newerTests.length > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          ℹ {r.newerTests.length} newer test{r.newerTests.length > 1 ? "s" : ""} since this certificate: latest {r.newerTests.at(-1)!.sohPct} % on {r.newerTests.at(-1)!.at.slice(0, 10)} by {r.newerTests.at(-1)!.by}.
        </p>
      )}
      {r.currentStatus && r.currentStatus !== "original" && <p className="text-sm text-slate-600">Current passport status: <b>{r.currentStatus}</b>.</p>}
    </div>
  );
}
