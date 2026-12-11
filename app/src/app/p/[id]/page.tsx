import Link from "next/link";
import { verifyPassport, chain } from "@/server/clients";
import { ChainProof } from "@/components/ChainProof";
import { getDb } from "@/server/db";
import { config } from "@/server/config";
import { Pill, short } from "@/components/Badge";
import { HealthGauge } from "@/components/HealthGauge";
import { ChainBlocks } from "@/components/ChainBlocks";
import { Compliance } from "@/components/Compliance";
import { SohChart } from "@/components/SohChart";
import { Qr } from "@/components/Qr";
import { SealedSections } from "@/components/SealedSections";

export const dynamic = "force-dynamic";

const EVENT_LABEL: Record<string, string> = {
  ISSUED: "Made and passport issued",
  INSTALLED: "Installed",
  SOH_TEST: "Battery health test",
  EXPORTED: "Exported",
  IMPORTED: "Imported (customs)",
  REPAIR: "Repair",
  OWNERSHIP_TRANSFER: "Ownership transferred",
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
  const history = await chain.history(tarId, config.chainFromBlock).catch(() => null);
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

  const lastTest = p.stateOfHealth;
  const recycled = p.events.find((e) => e.type === "RECYCLED")?.data as { recovered?: Record<string, number>; input?: Record<string, number> } | undefined;
  const brokenAt = v.versions.find((x) => !x.matchesChain)?.version;

  return (
    <div className="space-y-6">
      {sp.just && <div className="rounded-xl border border-green-200 bg-volt-soft px-4 py-2 text-sm text-green-900">✔ Signed and anchored as version {v.versions.length} in the Compellio Registry.</div>}

      {/* ---------------- verdict hero ---------------- */}
      <section className={`anim-rise overflow-hidden rounded-3xl text-white shadow-lg ${v.ok ? "bg-gradient-to-br from-[#0b1324] via-[#0f2a2a] to-[#0d3b26]" : "bg-gradient-to-br from-[#2a0b0b] via-[#3b0d0d] to-[#5b1010]"}`}>
        <div className="grid gap-6 p-6 md:grid-cols-[auto_1fr_auto] md:items-center md:p-8">
          <div className="mx-auto rounded-full bg-white/5 p-2 text-white">
            <HealthGauge pct={anchoredSoh} broken={!v.ok} />
          </div>
          <div>
            <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest ${v.ok ? "anim-pulse bg-green-400/15 text-green-300" : "anim-alarm bg-red-400/20 text-red-200"}`}>
              {v.ok ? "✓ Verified on-chain · trust this passport" : "✕ Tampered · do not trust this passport"}
            </div>
            <h1 className="mt-3 text-3xl font-semibold leading-tight md:text-4xl">{p.battery.model}</h1>
            <p className="mt-1 text-sm text-slate-300">
              {p.installedIn ? <>{p.installedIn.make} {p.installedIn.model} · {p.installedIn.kind === "vehicle" ? "VIN" : p.installedIn.kind === "lmt" ? "frame" : "site"} <span className="font-mono">{p.installedIn.id}</span> · </>
                : p.vehicle ? <>{p.vehicle.make} {p.vehicle.model} · VIN <span className="font-mono">{p.vehicle.vin}</span> · </> : null}
              {CAT_LABEL[p.battery.category] ?? p.battery.category} battery · 
              Passport {p.passportId} · <span className="capitalize">{p.status}</span>{p.holder ? <> · held by {p.holder}</> : null}
            </p>
            <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-slate-200">
              {v.ok ? (
                lastTest ? <>Battery health <b className="text-white">{anchoredSoh} %</b>, measured {lastTest.measuredAt.slice(0, 10)} by <b className="text-white">{lastTest.by}</b>. {v.versions.length === 1 ? "Its one version matches" : `All ${v.versions.length} versions of this passport match`} the fingerprints stored in its smart contract, and every record is signed by the organisation that made it.</>
                : <>{v.versions.length === 1 ? "Its one version matches" : `All ${v.versions.length} versions of this passport match`} the fingerprints stored in its smart contract, and every record is signed by the organisation that made it.</>
              ) : (
                <>Version {brokenAt ?? "?"} was changed after it was anchored on the blockchain. The data the Registry returns no longer matches its smart contract, so nothing on this page can be relied on.</>
              )}
            </p>
            {listing && (
              <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
                <span className="rounded-xl bg-white/10 px-3 py-2">Dealer claims <b className="text-lg">{listing.claimed_soh} %</b></span>
                <span className="text-slate-400">vs</span>
                <span className="rounded-xl bg-white/10 px-3 py-2">Verified record <b className="text-lg">{anchoredSoh ?? "—"} %</b></span>
                {claimMismatch && <span className="anim-pop rounded-xl bg-red-500/90 px-3 py-2 font-semibold">⚠ Claim is {Math.round((listing.claimed_soh - anchoredSoh!) * 10) / 10} points too high</span>}
                {v.ok && !claimMismatch && <span className="rounded-xl bg-green-500/90 px-3 py-2 font-semibold">✓ Claim matches</span>}
              </div>
            )}
          </div>
          <div className="hidden text-center md:block">
            <div className="rounded-2xl bg-white p-2"><Qr value={url} size={128} /></div>
            <p className="mt-2 text-[11px] text-slate-400">Scan to verify</p>
          </div>
        </div>
        {!v.ok && (
          <ul className="space-y-1 border-t border-white/10 bg-black/20 px-8 py-4 text-sm text-red-100">
            {v.problems.map((x) => <li key={x}>• {x}</li>)}
          </ul>
        )}
      </section>

      {/* ---------------- key facts ---------------- */}
      <section className="anim-rise grid grid-cols-2 gap-3 md:grid-cols-4" style={{ animationDelay: "150ms" }}>
        <Fact icon="🔋" k="Capacity" v={`${p.battery.ratedCapacityKWh} kWh`} sub={lastTest && p.status === "original" ? `${Math.round((p.battery.ratedCapacityKWh * (anchoredSoh ?? 100)) / 10) / 10} kWh usable today` : p.status === "original" ? p.battery.category : "usable capacity of this product"} />
        <Fact icon="⚗️" k="Chemistry" v={p.battery.chemistry} sub={p.sourcing ? `${p.battery.weightKg} kg · cells from ${p.sourcing.cellOriginCountry}${p.sourcing.cathodeOriginCountry ? `, cathode ${p.sourcing.cathodeOriginCountry}` : ""}` : `${p.battery.weightKg} kg`} />
        <Fact icon="🌍" k="Carbon footprint" v={`${p.carbonFootprint.kgCO2ePerKWh} kg CO₂e/kWh`} sub={`Performance class ${p.carbonFootprint.performanceClass}`} />
        <Fact icon="♻️" k="Recycled content" v={`Co ${p.recycledContent.cobaltPct}% · Li ${p.recycledContent.lithiumPct}% · Ni ${p.recycledContent.nickelPct}%`} sub={`Made by ${p.manufacturer.name}`} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          {/* ---------------- proof chain ---------------- */}
          <section className="card">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="h2">Proof on the blockchain</h2>
                <p className="text-sm text-slate-500">
                  Each block is one version of the passport (a TAR version in the Compellio Registry). Its fingerprint is recomputed now and compared with
                  the one stored in the TAR smart contract.
                </p>
              </div>
              <a className="btn-ghost px-3 py-1.5 text-xs" href={`/api/v1/passports/${encodeURIComponent(tarId)}/verify`}>Verification JSON</a>
            </div>
            <div className="mt-4"><ChainBlocks versions={v.versions} /></div>
            <details className="mt-3 text-xs" open>
              <summary className="cursor-pointer text-slate-500 hover:text-ink">On-chain proof: fingerprints, anchoring transactions, blocks, gas</summary>
              <div className="mt-3"><ChainProof versions={v.versions} history={history} address={v.chain?.address} chainId={v.chain?.chainId} owner={v.chain?.owner} /></div>
            </details>
          </section>

          {/* ---------------- health over time ---------------- */}
          <section className="card">
            <h2 className="h2">Battery health over time</h2>
            <p className="mb-2 text-sm text-slate-500">Every point is a signed test by a certified workshop. Red = that record no longer matches the chain.</p>
            <SohChart points={sohPoints} claim={listing?.claimed_soh ?? null} />
          </section>

          <Compliance p={p} recovered={recycled?.recovered} composition={recycled?.input} />

          {/* ---------------- journey ---------------- */}
          <section className="card">
            <h2 className="h2 mb-4">Life of this battery · {p.events.length} signed records</h2>
            <ol className="relative space-y-5 pl-10">
              <span className="absolute bottom-2 left-[15px] top-2 w-0.5 bg-slate-200" />
              {p.events.map((e) => {
                const ev = v.events.find((x) => x.seq === e.seq);
                const ver = v.versions.find((x) => x.version === e.seq);
                const ok = ver?.matchesChain && ev?.signatureValid;
                return (
                  <li key={e.seq} className="relative">
                    <span className={`absolute -left-10 grid h-8 w-8 place-items-center rounded-full border-2 bg-white text-base ${ok ? "border-green-400" : "border-red-500"}`}>{e.type === "INSTALLED" && e.data.host === "lmt" ? "🚲" : e.type === "INSTALLED" && e.data.host === "site" ? "🔋" : EVENT_ICON[e.type] ?? "•"}</span>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-semibold">{EVENT_LABEL[e.type] ?? e.type}</span>
                      <span className="text-sm text-slate-500">{fmtDate(e.at)}</span>
                    </div>
                    <p className="text-sm text-slate-700">{describe(e.type, e.data)}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-600">{e.actor.country}</span>
                      <span className="text-slate-600">{e.actor.name}</span>
                      {ev?.signatureValid ? <Pill tone="green">✓ signed</Pill> : <Pill tone="red">signature invalid</Pill>}
                      <Pill tone="slate">version {e.seq}</Pill>
                      {ver && !ver.matchesChain && <Pill tone="red">changed after anchoring</Pill>}
                      {e.type === "SOH_TEST" && ver?.matchesChain && <Link href={`/p/${encodeURIComponent(tarId)}/certificate?v=${e.seq}`} className="rounded-md bg-green-50 px-1.5 py-0.5 font-semibold text-green-800 hover:underline">📄 Certificate</Link>}
                    </div>
                    {Array.isArray(e.data.evidence) && (e.data.evidence as { name: string; url: string; sha256: string; size: number }[]).map((f) => (
                      <a key={f.sha256} href={f.url} className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-blue-700 hover:underline" title={`SHA-256 ${f.sha256} (signed and anchored)`}>
                        📎 {f.name} · {Math.max(1, Math.round(f.size / 1024))} KB · <span className="font-mono text-slate-500">sha256 {f.sha256.slice(2, 10)}…</span>
                      </a>
                    ))}
                  </li>
                );
              })}
            </ol>
          </section>
        </div>

        {/* ---------------- sidebar ---------------- */}
        <aside className="space-y-6">
          {(p.links.predecessor || p.links.successor || v.chain?.transferred) && (
            <section className="card space-y-2 text-sm">
              <p className="label">Linked passports</p>
              {p.links.predecessor && (
                <Link className="block rounded-xl border border-slate-200 p-3 hover:border-slate-400" href={`/p/${encodeURIComponent(p.links.predecessor)}`}>
                  <span className="text-xs text-slate-500">← First life</span><br /><span className="mono">{short(p.links.predecessor)}</span>
                </Link>
              )}
              {p.links.successor && (
                <Link className="block rounded-xl border border-slate-200 p-3 hover:border-slate-400" href={`/p/${encodeURIComponent(p.links.successor)}`}>
                  <span className="text-xs text-slate-500">Second life →</span><br /><span className="mono">{short(p.links.successor)}</span>
                </Link>
              )}
              {v.chain?.transferred && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">🔒 <b>Frozen on-chain.</b> DCAPv2 <span className="font-mono">replace()</span> set its successor; nobody can add versions any more.</p>}
            </section>
          )}
          <SealedSections tarId={tarId} sealed={p.sealed} />
          <section className="card space-y-2 text-sm">
            <p className="label">Compellio Registry</p>
            <p className="mono">{tarId}</p>
            <p className="text-xs text-slate-500">{v.versions.length} versions · checked {new Date(v.checkedAt).toLocaleString("en-GB")}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <a className="btn-ghost px-2 py-1 text-xs" href={`/api/tar/${encodeURIComponent(tarId)}`} target="_blank">Raw TAR</a>
              {v.chain?.chainId === 127823 && (
                <a className="btn-ghost px-2 py-1 text-xs" href={`https://shadownet.explorer.etherlink.com/address/${v.chain.address}`} target="_blank">Etherlink explorer</a>
              )}
            </div>
            <div className="pt-2 md:hidden"><Qr value={url} size={140} /></div>
          </section>
        </aside>
      </div>
    </div>
  );
}

const EVENT_ICON: Record<string, string> = {
  ISSUED: "🏭", INSTALLED: "🚗", SOH_TEST: "🩺", EXPORTED: "📤", IMPORTED: "🛃", REPAIR: "🔧", OWNERSHIP_TRANSFER: "🤝", REPURPOSED: "🔁", REPURPOSED_FROM: "☀️", RECYCLED: "♻️",
};

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function Fact({ icon, k, v, sub }: { icon: string; k: string; v: string; sub?: string }) {
  return (
    <div className="card !p-4">
      <p className="label">{icon} {k}</p>
      <p className="font-semibold leading-snug">{v}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

const CAT_LABEL: Record<string, string> = { EV: "EV", LMT: "LMT (e-bike / e-scooter)", INDUSTRIAL: "Industrial" };

function describe(type: string, d: Record<string, unknown>): string {
  switch (type) {
    case "SOH_TEST":
      return `${d.sohPct} % health (${d.remainingKWh} kWh usable) · ${d.cycles} cycles${d.odometerKm !== undefined ? ` · ${Number(d.odometerKm).toLocaleString("en-GB")} km` : ""}${d.socPct !== undefined ? ` · tested at ${d.socPct} % charge` : ""} · ${d.method} · report ${d.reportRef}`;
    case "INSTALLED":
      if (d.host === "lmt") return `E-bike / e-scooter frame ${d.hostId} · ${d.make} ${d.vehicleModel}`;
      if (d.host === "site") return `Site ${d.hostId} · ${d.make} · ${d.vehicleModel}${d.location ? ` · ${d.location}` : ""}`;
      return `Vehicle · VIN ${d.vin} · ${d.make} ${d.vehicleModel}`;
    case "IMPORTED":
      return `From ${d.origin} · declaration ${d.declaration}${d.vin ? ` · VIN ${d.vin}` : ""}`;
    case "OWNERSHIP_TRANSFER":
      return `${d.fromHolder} → ${d.toHolder} (${d.reason})${d.odometerKm !== undefined ? ` · ${Number(d.odometerKm).toLocaleString("en-GB")} km` : ""}`;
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
