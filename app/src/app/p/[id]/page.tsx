import Link from "next/link";
import { verifyPassport } from "@/server/clients";
import { getDb } from "@/server/db";
import { config } from "@/server/config";
import { VerifiedBadge, Pill, short } from "@/components/Badge";
import { SohChart } from "@/components/SohChart";
import { Qr } from "@/components/Qr";
import { SealedSections } from "@/components/SealedSections";

export const dynamic = "force-dynamic";

const EVENT_LABEL: Record<string, string> = {
  ISSUED: "Passport issued",
  INSTALLED: "Installed in vehicle",
  SOH_TEST: "State-of-Health test",
  EXPORTED: "Exported",
  IMPORTED: "Imported (customs)",
  REPAIR: "Repair",
  REPURPOSED: "Repurposed → new passport",
  REPURPOSED_FROM: "Second life started",
  RECYCLED: "Recycled",
};

export default async function PassportPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const { id } = await params;
  const sp = await searchParams;
  const tarId = decodeURIComponent(id);
  const v = await verifyPassport(tarId);
  const p = v.latest;
  if (!p) return <div className="card">Passport {tarId} was not found in the Registry.</div>;

  const listing = getDb()
    .prepare("SELECT * FROM listings WHERE passport_id = ? ORDER BY id DESC LIMIT 1")
    .get(p.passportId) as { dealer: string; title: string; price_eur: number; claimed_soh: number } | undefined;

  // State-of-Health points: version k holds event k; a point is "ok" if its version matches the chain
  const versionOk = new Map(v.versions.map((x) => [x.version, x.matchesChain]));
  const sohPoints = p.events
    .filter((e) => e.type === "SOH_TEST")
    .map((e) => ({ at: e.at, pct: Number(e.data.sohPct), by: e.actor.name, ok: versionOk.get(e.seq) ?? false }));
  const anchoredSoh = p.stateOfHealth?.pct;
  const claimMismatch = listing && anchoredSoh != null && v.ok && Math.abs(listing.claimed_soh - anchoredSoh) >= 2;
  const url = `${config.publicUrl}/p/${encodeURIComponent(tarId)}`;

  return (
    <div className="space-y-6">
      {/* verdict banner */}
      <section className={`rounded-2xl border p-5 ${v.ok ? "border-green-200 bg-volt-soft" : "border-red-300 bg-alarm-soft"}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className={`text-xs font-semibold uppercase tracking-widest ${v.ok ? "text-green-700" : "text-red-700"}`}>
              {v.ok ? "Trusted" : "Do not trust this passport"}
            </p>
            <h1 className="mt-1 text-2xl font-semibold">{v.ok ? "Every version matches the blockchain" : "This passport was changed after it was anchored"}</h1>
            <p className="mt-1 text-sm text-slate-700">{v.summary}. Checked {new Date(v.checkedAt).toLocaleString("en-GB")}.</p>
            {!v.ok && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-red-900">
                {v.problems.map((x) => <li key={x}>{x}</li>)}
              </ul>
            )}
          </div>
          <VerifiedBadge ok={v.ok} size="lg" />
        </div>
      </section>

      {sp.just && <p className="text-sm text-slate-500">✔ Last action ({sp.just}) anchored as version {v.versions.length}.</p>}

      <div className="grid gap-6 md:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* identity */}
          <section className="card">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="h1">{p.battery.model}</h2>
              <Pill tone={p.status === "original" ? "blue" : p.status === "recycled" ? "slate" : "amber"}>{p.status}</Pill>
              <Pill>{p.battery.category}</Pill>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Passport <b>{p.passportId}</b> · serial <span className="mono">{p.battery.serial}</span>
              {p.vehicle && <> · VIN <span className="mono">{p.vehicle.vin}</span> ({p.vehicle.make} {p.vehicle.model})</>}
            </p>
            <dl className="mt-4 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
              <Fact k="State of Health" v={anchoredSoh != null ? `${anchoredSoh} %` : "—"} big />
              <Fact k="Rated capacity" v={`${p.battery.ratedCapacityKWh} kWh`} />
              <Fact k="Chemistry" v={p.battery.chemistry} />
              <Fact k="Carbon footprint" v={`${p.carbonFootprint.kgCO2ePerKWh} kg CO₂e/kWh · class ${p.carbonFootprint.performanceClass}`} />
              <Fact k="Manufacturer" v={p.manufacturer.name} />
              <Fact k="Made in" v={`${p.battery.manufacturingPlace}, ${p.battery.manufacturedAt}`} />
              <Fact k="Recycled content" v={`Co ${p.recycledContent.cobaltPct}% · Li ${p.recycledContent.lithiumPct}% · Ni ${p.recycledContent.nickelPct}%`} />
              <Fact k="Expected life" v={`${p.battery.expectedLifetimeCycles} cycles`} />
            </dl>
          </section>

          {/* dealer claim check */}
          {listing && (
            <section className={`card ${claimMismatch ? "border-red-300" : ""}`}>
              <p className="label">Market listing · {listing.dealer}</p>
              <p className="font-medium">{listing.title} · €{listing.price_eur.toLocaleString("en-GB")}</p>
              {claimMismatch ? (
                <p className="mt-2 rounded-lg bg-alarm-soft px-3 py-2 text-sm text-red-900">
                  ✖ The listing claims <b>{listing.claimed_soh} %</b> battery health. The last anchored test ({p.stateOfHealth?.by}, {p.stateOfHealth?.measuredAt.slice(0, 10)}) says <b>{anchoredSoh} %</b>.
                </p>
              ) : v.ok ? (
                <p className="mt-2 rounded-lg bg-volt-soft px-3 py-2 text-sm text-green-900">✔ The claimed {listing.claimed_soh} % matches the anchored record.</p>
              ) : (
                <p className="mt-2 rounded-lg bg-alarm-soft px-3 py-2 text-sm text-red-900">✖ The record itself fails verification, so no claim based on it can be trusted.</p>
              )}
            </section>
          )}

          {/* SoH chart */}
          <section className="card">
            <h2 className="h2">State of Health over time</h2>
            <p className="mb-3 text-sm text-slate-500">Each point is a signed test anchored as its own TAR version. Red = the version no longer matches the chain.</p>
            <SohChart points={sohPoints} claim={listing?.claimed_soh ?? null} />
          </section>

          {/* timeline */}
          <section className="card">
            <h2 className="h2 mb-3">Lifecycle · {p.events.length} signed events</h2>
            <ol className="relative space-y-4 border-l border-slate-200 pl-6">
              {p.events.map((e) => {
                const ev = v.events.find((x) => x.seq === e.seq);
                const ver = v.versions.find((x) => x.version === e.seq);
                return (
                  <li key={e.seq}>
                    <span className={`absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full ${ver?.matchesChain && ev?.signatureValid ? "bg-volt" : "bg-alarm"}`} />
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{EVENT_LABEL[e.type] ?? e.type}</span>
                      <span className="text-xs text-slate-500">{e.at.slice(0, 10)}</span>
                      <Pill tone="slate">v{e.seq}</Pill>
                      {ev?.signatureValid ? <Pill tone="green">signed by {e.actor.name}</Pill> : <Pill tone="red">signature invalid</Pill>}
                      {ver && !ver.matchesChain && <Pill tone="red">changed after anchoring</Pill>}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{describe(e.type, e.data)}</p>
                    {Array.isArray(e.data.evidence) && (e.data.evidence as { name: string; url: string; sha256: string; size: number }[]).map((f) => (
                      <a key={f.sha256} href={f.url} className="mt-1 inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-blue-700 hover:underline" title={`SHA-256 ${f.sha256} (signed and anchored)`}>
                        📎 {f.name} · {Math.max(1, Math.round(f.size / 1024))} KB · <span className="mono text-slate-500">{f.sha256.slice(0, 10)}…</span>
                      </a>
                    ))}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* versions */}
          <section className="card overflow-x-auto">
            <h2 className="h2">Proof: every version against its smart contract</h2>
            <p className="mb-3 text-sm text-slate-500">
              Recomputed = SHA-256(JCS(payload)) of what the Registry returns now. On-chain = <span className="mono">getChecksum(v-1)</span> read
              directly from the TAR contract at <span className="mono">{v.chain?.address}</span> (chain {v.chain?.chainId}).
            </p>
            <table className="w-full text-xs">
              <thead className="text-left uppercase text-slate-500">
                <tr><th className="py-1">v</th><th>Event</th><th>Recomputed from data</th><th>Anchored on-chain</th><th></th></tr>
              </thead>
              <tbody className="font-mono">
                {v.versions.map((x) => (
                  <tr key={x.version} className="border-t border-slate-100">
                    <td className="py-1.5">{x.version}</td>
                    <td className="font-sans">{x.newEvents.join(", ")}</td>
                    <td className={x.matchesChain ? "" : "text-red-700"}>{short(x.recomputed, 12, 8)}</td>
                    <td>{x.onChain ? short(x.onChain, 12, 8) : "— none —"}</td>
                    <td>{x.matchesChain ? "✔" : "✖"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        {/* sidebar */}
        <aside className="space-y-6">
          <section className="card text-center">
            <Qr value={url} size={180} />
            <p className="mt-2 text-xs text-slate-500">Scan to verify this battery</p>
          </section>
          <section className="card space-y-2 text-sm">
            <p className="label">TAR (Compellio Registry)</p>
            <p className="mono">{tarId}</p>
            <p className="text-xs text-slate-500">
              {v.versions.length} versions · contract owner <span className="mono">{v.chain ? short(v.chain.owner, 8, 4) : "?"}</span>
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a className="btn-ghost px-2 py-1 text-xs" href={`/api/v1/passports/${encodeURIComponent(tarId)}/verify`}>Verification JSON</a>
              <a className="btn-ghost px-2 py-1 text-xs" href={`/api/tar/${encodeURIComponent(tarId)}`} target="_blank">Raw TAR</a>
              {v.chain?.chainId === 127823 && (
                <a className="btn-ghost px-2 py-1 text-xs" href={`https://shadownet.explorer.etherlink.com/address/${v.chain.address}`} target="_blank">Etherlink explorer</a>
              )}
            </div>
          </section>
          {(p.links.predecessor || p.links.successor || v.chain?.transferred) && (
            <section className="card space-y-2 text-sm">
              <p className="label">Linked passports (DCAPv2)</p>
              {p.links.predecessor && (
                <p>← Previous life: <Link className="mono text-blue-700 hover:underline" href={`/p/${encodeURIComponent(p.links.predecessor)}`}>{short(p.links.predecessor)}</Link></p>
              )}
              {p.links.successor && (
                <p>→ Next life: <Link className="mono text-blue-700 hover:underline" href={`/p/${encodeURIComponent(p.links.successor)}`}>{short(p.links.successor)}</Link></p>
              )}
              {v.chain?.transferred && <p className="rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-900">🔒 Frozen on-chain: <span className="mono">successor()</span> is set, further versions revert.</p>}
            </section>
          )}
          <SealedSections tarId={tarId} sealed={p.sealed} />
        </aside>
      </div>
    </div>
  );
}

function Fact({ k, v, big }: { k: string; v: string; big?: boolean }) {
  return (
    <div>
      <dt className="label">{k}</dt>
      <dd className={big ? "text-2xl font-semibold" : "font-medium"}>{v}</dd>
    </div>
  );
}

function describe(type: string, d: Record<string, unknown>): string {
  switch (type) {
    case "SOH_TEST":
      return `${d.sohPct} % health (${d.remainingKWh} kWh usable) · ${d.cycles} cycles · ${Number(d.odometerKm).toLocaleString("en-GB")} km · ${d.method} · report ${d.reportRef}`;
    case "INSTALLED":
      return `VIN ${d.vin} · ${d.make} ${d.vehicleModel}`;
    case "IMPORTED":
      return `From ${d.origin} · declaration ${d.declaration} · VIN ${d.vin}`;
    case "REPAIR":
      return `${d.work}${d.partsReplaced ? ` · parts: ${d.partsReplaced}` : ""}`;
    case "REPURPOSED":
      return `Battery repurposed for: ${d.application}. Continues in passport ${d.successorPassport}.`;
    case "REPURPOSED_FROM":
      return `Second life as ${d.application}, ${d.sohAtRepurposingPct} % health at repurposing. Previous passport ${d.predecessorPassport}.`;
    case "RECYCLED": {
      const r = (d.recovered ?? {}) as Record<string, number>;
      return `${d.process ?? "Recycled"} · recovered ${Object.entries(r).map(([k, v]) => `${k.replace("_kg", "")} ${v} kg`).join(", ")}`;
    }
    default:
      return String(d.note ?? "");
  }
}
