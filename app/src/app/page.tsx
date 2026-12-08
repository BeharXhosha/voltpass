import Link from "next/link";
import { listPassports } from "@/server/passports";
import { profileIds } from "@/server/profiles";
import { listOrgs } from "@/server/orgs";
import { seedDemoAction, setupAction } from "./actions";
import { Submit } from "@/components/Submit";
import { Flash } from "@/components/Flash";
import { short } from "@/components/Badge";

export const dynamic = "force-dynamic";

const DEADLINE = new Date("2027-02-18T00:00:00Z");

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const passports = listPassports();
  const profiles = profileIds();
  const orgs = listOrgs();
  const days = Math.max(0, Math.ceil((DEADLINE.getTime() - Date.now()) / 86400000));

  return (
    <div className="space-y-8">
      <Flash error={sp.error} ok={sp.ok} />
      <section className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div className="card border-ink bg-ink text-white">
          <p className="text-xs uppercase tracking-widest text-green-300">EU Battery Regulation · Art. 77</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight">Battery passports you can <span className="text-green-300">check</span>, not just read.</h1>
          <p className="mt-3 text-slate-300">
            From 18 February 2027 every EV, e-bike and industrial battery sold in the EU needs a digital passport. Its most valuable field,
            the <b>State of Health</b>, keeps changing for 15 years. VoltPass anchors every version of the passport as a TAR in the Compellio
            Registry and lets any buyer, workshop or recycler verify it against the blockchain, not against us.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <form action={seedDemoAction}>
              <Submit className="btn bg-green-500 text-ink hover:bg-green-400" pendingText="Registering 6 versions on-chain…">▶ Run the demo battery</Submit>
            </form>
            <Link href="/manufacturer" className="btn-ghost text-ink">Issue a new passport</Link>
          </div>
        </div>
        <div className="card flex flex-col justify-between">
          <div>
            <p className="label">Passport becomes mandatory in</p>
            <p className="text-5xl font-semibold">{days} <span className="text-xl font-normal text-slate-500">days</span></p>
            <p className="mt-2 text-sm text-slate-600">EV, LMT (e-bike, e-scooter) and industrial batteries &gt; 2 kWh placed on the EU market.</p>
          </div>
          <div className="mt-4 space-y-1 text-xs text-slate-500">
            <p>Battery Passport profile TAR: {profiles.battery ? <span className="mono">{short(profiles.battery)}</span> : "not registered yet"}</p>
            <p>Organisations registered: {orgs.filter((o) => o.tar_id).length} / 6</p>
            {!profiles.battery && (
              <form action={setupAction} className="pt-2">
                <Submit className="btn-ghost" pendingText="Registering…">Register profiles & organisations</Submit>
              </form>
            )}
          </div>
        </div>
      </section>

      <section>
        <h2 className="h2 mb-3">One battery, six readers, one source of truth</h2>
        <div className="grid gap-3 md:grid-cols-5">
          {[
            ["1", "Manufacturer", "Issues the passport: chemistry, capacity, carbon footprint, recycled content, sealed composition.", "/manufacturer", "POST /TAR"],
            ["2", "Workshop & Customs", "Add signed State-of-Health tests, import and repairs. Each one is a new anchored version.", "/service", "PUT /TAR/{id}"],
            ["3", "Buyer", "Scans the QR. Every version is re-hashed and compared with the TAR contract. Dealer claims are checked.", "/market", "GET /TAR/version + getChecksum"],
            ["4", "Second life", "A new passport linked to the original. The original is frozen on-chain with DCAPv2.replace().", "/second-life", "POST + PUT + replace()"],
            ["5", "Recycler", "Opens the sealed composition, checks it against the anchored digest, logs recovered materials.", "/recycler", "PUT /TAR/{id}"],
          ].map(([n, t, d, href, api]) => (
            <Link key={n} href={href} className="card block transition hover:border-slate-400">
              <p className="text-xs font-semibold text-volt">STEP {n}</p>
              <p className="font-semibold">{t}</p>
              <p className="mt-1 text-sm text-slate-600">{d}</p>
              <p className="mono mt-3 text-slate-400">{api}</p>
            </Link>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="h2">Passports</h2>
          <span className="text-xs text-slate-500">{passports.length} registered</span>
        </div>
        {passports.length === 0 ? (
          <p className="text-sm text-slate-500">No passports yet. Run the demo battery or issue one.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Passport</th><th>Battery</th><th>Serial / VIN</th><th>TAR</th></tr>
            </thead>
            <tbody>
              {passports.map((p) => (
                <tr key={p.tar_id} className="border-t border-slate-100">
                  <td className="py-2"><Link className="font-medium text-blue-700 hover:underline" href={`/p/${encodeURIComponent(p.tar_id)}`}>{p.passport_id}</Link></td>
                  <td>{p.model}</td>
                  <td className="mono">{p.serial}{p.vin ? ` · ${p.vin}` : ""}</td>
                  <td className="mono text-slate-500">{short(p.tar_id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
