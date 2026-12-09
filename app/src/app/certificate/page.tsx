import Link from "next/link";
import { certificateFor, verifyHealthCertificate } from "@/server/clients";
import { CertificateChecks } from "@/components/CertificateChecks";
import { CertVerifier } from "@/components/client/CertVerifier";

export const dynamic = "force-dynamic";

/** Verify a Battery Health Certificate: scanned from a printed certificate (?tar&v) or uploaded as JSON. */
export default async function VerifyCertificatePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  let scanned = null;
  if (sp.tar && sp.v) {
    try {
      const cert = await certificateFor(sp.tar, Number(sp.v));
      scanned = { cert, r: await verifyHealthCertificate(cert) };
    } catch (e) {
      scanned = { error: (e as Error).message };
    }
  }
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-volt">For banks, buyers and insurers</p>
        <h1 className="text-3xl font-bold">Verify a Battery Health Certificate</h1>
        <p className="mt-1 text-slate-600">Checks the workshop&apos;s signature, that the test is recorded in the Compellio Registry, and that the record matches the checksum in the battery&apos;s smart contract. No account needed.</p>
      </div>
      {scanned && (
        <section className="card space-y-3">
          {"error" in scanned ? <p className="text-red-700">{scanned.error}</p> : (
            <>
              <p className="font-semibold">{scanned.cert.passport.model} · {String(scanned.cert.result.sohPct)} % on {String(scanned.cert.result.measuredAt).slice(0, 10)} by {scanned.cert.issuer.name}</p>
              <CertificateChecks r={scanned.r} />
              <Link href={`/p/${encodeURIComponent(scanned.cert.passport.tarId)}/certificate?v=${scanned.cert.anchor.tarVersion}`} className="text-sm underline">Open the certificate</Link>
            </>
          )}
        </section>
      )}
      <section className="card">
        <h2 className="h2 mb-3">Check a certificate file</h2>
        <CertVerifier />
      </section>
      <section className="card">
        <h2 className="h2">Check a selective-disclosure proof</h2>
        <p className="mb-3 text-sm text-slate-500">An authorised organisation can share one field of a sealed section (for example the cobalt mass) with a Merkle proof. You learn that field and that it is part of what the manufacturer anchored, and nothing else.</p>
        <CertVerifier endpoint="/api/v1/proofs/verify" placeholder='{"type": "SelectiveDisclosureProof", …}' okText="✓ This field is part of the sealed section anchored in the passport." button="Verify proof" />
      </section>
    </div>
  );
}
