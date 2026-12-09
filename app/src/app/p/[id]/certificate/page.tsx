import Link from "next/link";
import { certificateFor, chain, verifyHealthCertificate } from "@/server/clients";
import { config } from "@/server/config";
import { Qr } from "@/components/Qr";
import { short } from "@/components/Badge";
import { CertificateChecks } from "@/components/CertificateChecks";
import { TxLink } from "@/components/TxLink";
import { PrintButton } from "@/components/client/PrintButton";

export const dynamic = "force-dynamic";

export default async function CertificatePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const tarId = decodeURIComponent((await params).id);
  const sp = await searchParams;
  let cert;
  try {
    cert = await certificateFor(tarId, sp.v ? Number(sp.v) : undefined);
  } catch (e) {
    return <div className="card">{(e as Error).message}</div>;
  }
  const r = await verifyHealthCertificate(cert);
  const tx = (await chain.history(tarId, config.chainFromBlock).catch(() => [])).find((h) => h.kind === "version" && h.version === cert.anchor.tarVersion);
  const d = cert.result as Record<string, string | number | undefined>;
  const api = `/api/v1/passports/${encodeURIComponent(tarId)}/certificate?version=${cert.anchor.tarVersion}`;
  const verifyUrl = `${config.publicUrl}/certificate?tar=${encodeURIComponent(tarId)}&v=${cert.anchor.tarVersion}`;
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/p/${encodeURIComponent(tarId)}`} className="text-sm text-slate-600 hover:underline">← Back to passport</Link>
        <div className="flex gap-2">
          <a href={api} className="btn-ghost">⬇ Download certificate (JSON)</a>
          <PrintButton />
        </div>
      </div>
      <article className="card relative overflow-hidden !p-0">
        <div className="bg-gradient-to-r from-ink to-[#0f2c22] px-8 py-6 text-white">
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-green-300">Battery Health Certificate</p>
          <h1 className="mt-1 text-2xl font-bold">{cert.passport.model}</h1>
          <p className="text-sm text-white/70">Serial {cert.passport.serial}{cert.passport.vin ? ` · VIN ${cert.passport.vin}` : ""} · Passport {cert.passport.passportId}</p>
        </div>
        <div className="grid gap-6 p-8 md:grid-cols-[1fr_auto]">
          <div className="space-y-5">
            <div className="flex items-end gap-4">
              <p className="text-6xl font-extrabold text-volt">{d.sohPct} %</p>
              <p className="pb-2 text-slate-600">State of Health<br /><span className="text-sm">{d.remainingKWh} kWh usable · {d.cycles} cycles{d.odometerKm !== undefined ? ` · ${Number(d.odometerKm).toLocaleString("en-GB")} km` : ""}</span></p>
            </div>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <dt className="text-slate-500">Measured</dt><dd>{String(d.measuredAt).slice(0, 16).replace("T", " ")} UTC</dd>
              <dt className="text-slate-500">Tested by</dt><dd className="font-semibold">{cert.issuer.name}</dd>
              <dt className="text-slate-500">Method</dt><dd>{d.method}</dd>
              {d.socPct !== undefined && <><dt className="text-slate-500">State of charge at test</dt><dd>{d.socPct} %</dd></>}
              <dt className="text-slate-500">Report</dt><dd>{d.reportRef}</dd>
              <dt className="text-slate-500">Signing key</dt><dd className="mono text-xs">{short(cert.issuer.signer, 10, 6)}</dd>
              <dt className="text-slate-500">Anchored as</dt><dd>TAR version {cert.anchor.tarVersion} · chain {cert.anchor.chainId}</dd>
              <dt className="text-slate-500">Contract</dt><dd className="mono text-xs">{short(cert.anchor.contract, 10, 6)}</dd>
              <dt className="text-slate-500">On-chain checksum</dt><dd className="mono text-xs">{short(cert.anchor.checksum, 14, 8)}</dd>
              {tx && <><dt className="text-slate-500">Transaction</dt><dd className="text-xs"><TxLink hash={tx.txHash} /> · block {tx.blockNumber}</dd></>}
            </dl>
          </div>
          <div className="text-center">
            <Qr value={verifyUrl} size={170} />
            <p className="mt-1 text-xs text-slate-500">Scan to verify</p>
          </div>
        </div>
        <div className="border-t border-slate-100 px-8 py-6">
          <p className="label mb-2">Live verification</p>
          <CertificateChecks r={r} />
        </div>
      </article>
      <p className="text-xs text-slate-500 print:hidden">The JSON certificate carries the workshop&apos;s signed event and where it is anchored. A bank or buyer can check it at <Link href="/certificate" className="underline">/certificate</Link>, through <span className="mono">POST /api/v1/certificates/verify</span>, or with their own code against the Registry and any chain RPC.</p>
    </div>
  );
}
