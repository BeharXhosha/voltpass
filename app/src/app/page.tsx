import Link from "next/link";
import { listPassports } from "@/server/passports";
import { profileIds } from "@/server/profiles";
import { listOrgs } from "@/server/orgs";
import { seedCategoriesAction, seedDemoAction, setupAction } from "./actions";
import { Submit } from "@/components/Submit";
import { Flash } from "@/components/Flash";
import { HealthGauge } from "@/components/HealthGauge";
import { short } from "@/components/Badge";

export const dynamic = "force-dynamic";

const DEADLINE = new Date("2027-02-18T00:00:00Z");

const STEPS = [
  { n: "1", icon: "📝", title: "Record", text: "A certified workshop measures the battery's health and signs the result on its own device." },
  { n: "2", icon: "🔏", title: "Fingerprint", text: "The whole passport version gets a SHA-256 fingerprint. Change one digit and the fingerprint changes." },
  { n: "3", icon: "⛓️", title: "Anchor", text: "The Compellio Registry stores the version as a TAR and writes its fingerprint into the passport's own smart contract." },
  { n: "4", icon: "✅", title: "Anyone checks", text: "A buyer scans the QR code. Every version is re-fingerprinted and compared with the chain, not with our server." },
];

const ROLES = [
  { href: "/manufacturer", icon: "🏭", who: "Manufacturer", what: "Issues the passport. Composition and dismantling data are sealed.", api: "POST /TAR" },
  { href: "/service", icon: "🩺", who: "Workshops & customs", what: "Add signed health tests, imports and repairs.", api: "PUT /TAR/{id}" },
  { href: "/market", icon: "🚗", who: "Buyers & banks", what: "Check a car's battery before paying. Dealer claims are compared live.", api: "GET /TAR/version + getChecksum" },
  { href: "/second-life", icon: "☀️", who: "Second life", what: "A new passport linked to the old one; the old one is frozen on-chain.", api: "replace()" },
  { href: "/recycler", icon: "♻️", who: "Recyclers", what: "Open sealed composition data, verified against the anchored digest.", api: "PUT /TAR/{id}" },
];

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const passports = listPassports();
  const profiles = profileIds();
  const orgs = listOrgs();
  const days = Math.max(0, Math.ceil((DEADLINE.getTime() - Date.now()) / 86400000));

  return (
    <div className="space-y-12">
      <Flash error={sp.error} ok={sp.ok} />

      {/* hero */}
      <section className="anim-rise overflow-hidden rounded-3xl bg-gradient-to-br from-[#0b1324] via-[#0f2a2a] to-[#0d3b26] text-white shadow-lg">
        <div className="grid items-center gap-8 p-8 md:grid-cols-[1.3fr_1fr] md:p-12">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-green-300">EU Battery Regulation 2023/1542 · Art. 77</p>
            <h1 className="mt-3 text-4xl font-semibold leading-[1.1] md:text-5xl">
              Battery passports you can <span className="text-green-300">check</span>,<br />not just read.
            </h1>
            <p className="mt-4 max-w-xl text-lg leading-relaxed text-slate-300">
              Is that used electric car&apos;s battery really at 96 %? VoltPass records every battery health test as a signed, blockchain-anchored
              version of the battery&apos;s EU passport, so a buyer can verify it in seconds.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <form action={seedDemoAction}>
                <Submit className="btn bg-green-400 px-5 py-3 text-base text-ink hover:bg-green-300" pendingText="Anchoring 6 versions on-chain…">▶ Run the demo battery</Submit>
              </form>
              <Link href="/scan" className="btn border border-white/20 bg-white/10 px-5 py-3 text-base hover:bg-white/20">📷 Verify a battery</Link>
            </div>
          </div>
          {/* product preview */}
          <div className="anim-pop mx-auto w-full max-w-sm rounded-2xl bg-white p-5 text-ink shadow-2xl" style={{ animationDelay: "300ms" }}>
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-volt-soft px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-green-800">✓ Verified on-chain</span>
              <span className="text-xs text-slate-400">6 versions</span>
            </div>
            <div className="mt-2 flex items-center gap-4">
              <HealthGauge pct={86.9} size={120} />
              <div>
                <p className="font-semibold">Arta E-Compact 77</p>
                <p className="text-xs text-slate-500">CellForge P77 · 77 kWh</p>
                <p className="mt-2 rounded-lg bg-alarm-soft px-2 py-1 text-xs font-semibold text-red-800">Dealer says 96 % ✕</p>
              </div>
            </div>
            <div className="mt-3 flex gap-1">
              {[1, 2, 3, 4, 5, 6].map((v) => <div key={v} className="anim-pop h-2 flex-1 rounded-full bg-volt" style={{ animationDelay: `${600 + v * 150}ms` }} title={`v${v} matches chain`} />)}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">Each bar = one passport version matching its smart contract</p>
          </div>
        </div>
        <div className="grid border-t border-white/10 text-center md:grid-cols-3">
          <Stat big={`${days} days`} small="until battery passports are mandatory in the EU (18 Feb 2027)" />
          <Stat big="30–40 %" small="of a used EV's value is its battery, and its health cannot be checked today" />
          <Stat big="1.88 M" small="new battery-electric cars registered in the EU in 2025, +30 % in a year (ACEA): tomorrow's used EVs" />
        </div>
      </section>

      {/* how it works */}
      <section>
        <p className="label">How it works</p>
        <h2 className="text-2xl font-semibold">From a workshop test to a fact anyone can check</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-4">
          {STEPS.map((s, i) => (
            <div key={s.n} className="anim-rise card relative" style={{ animationDelay: `${200 + i * 150}ms` }}>
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink text-xl">{s.icon}</span>
                <span className="text-lg font-semibold">{s.n}. {s.title}</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{s.text}</p>
              {i < STEPS.length - 1 && <span className="absolute -right-3 top-1/2 z-10 hidden h-6 w-6 -translate-y-1/2 place-items-center rounded-full bg-volt text-xs font-bold text-white md:grid">→</span>}
            </div>
          ))}
        </div>
      </section>

      {/* regulation data */}
      <section>
        <p className="label">What the EU Battery Regulation demands</p>
        <h2 className="text-2xl font-semibold">Every number below has to be provable, for 15 years</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="card">
            <p className="text-sm font-semibold text-slate-500">Art. 77 · Battery passport</p>
            <p className="mt-1 text-3xl font-semibold">18 Feb 2027</p>
            <p className="mt-2 text-sm text-slate-600">Mandatory for every EV battery, light-means-of-transport battery (e-bikes, e-scooters) and industrial battery above 2 kWh placed on the EU market. Reachable by QR code.</p>
          </div>
          <div className="card">
            <p className="text-sm font-semibold text-slate-500">Art. 8 · Recycled content in new batteries, from 2031</p>
            <div className="mt-3 space-y-2">
              {[["Cobalt", 16], ["Lithium", 6], ["Nickel", 6], ["Lead", 85]].map(([m, v]) => (
                <div key={m} className="flex items-center gap-3 text-sm">
                  <span className="w-16 text-slate-600">{m}</span>
                  <div className="h-2.5 flex-1 rounded-full bg-slate-100"><div className="anim-bar h-2.5 rounded-full bg-volt" style={{ width: `${v}%` }} /></div>
                  <b className="w-10 text-right">{v} %</b>
                </div>
              ))}
            </div>
          </div>
          <div className="card">
            <p className="text-sm font-semibold text-slate-500">Art. 71 · Material recovery by recyclers</p>
            <div className="mt-3 space-y-2">
              {[["Lithium", 50, 80], ["Cobalt", 90, 95], ["Nickel", 90, 95], ["Copper", 90, 95]].map(([m, a, b]) => (
                <div key={m as string} className="flex items-center gap-3 text-sm">
                  <span className="w-16 text-slate-600">{m}</span>
                  <div className="relative h-2.5 flex-1 rounded-full bg-slate-100">
                    <div className="anim-bar absolute h-2.5 rounded-full bg-green-200" style={{ width: `${b}%` }} />
                    <div className="anim-bar absolute h-2.5 rounded-full bg-volt" style={{ width: `${a}%` }} />
                  </div>
                  <b className="w-20 whitespace-nowrap text-right">{a}→{b} %</b>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">End-2027 → end-2031 targets</p>
          </div>
        </div>
      </section>

      {/* categories */}
      <section>
        <p className="label">Every battery Art. 77 covers</p>
        <h2 className="text-2xl font-semibold">One passport model, three battery categories</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          {CATEGORIES.map((c) => (
            <div key={c.cat} className="card">
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink text-xl">{c.icon}</span>
                <div>
                  <p className="font-semibold">{c.title}</p>
                  <p className="mono text-slate-400">category {c.cat}</p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{c.text}</p>
              <p className="mt-2 text-xs text-slate-500"><b>Installed in:</b> {c.host}</p>
            </div>
          ))}
        </div>
        <form action={seedCategoriesAction} className="mt-4">
          <Submit className="btn-ghost" pendingText="Anchoring an e-bike and a storage battery…">＋ Add the e-bike and solar-storage example batteries</Submit>
        </form>
      </section>

      {/* roles */}
      <section>
        <p className="label">One battery, many readers, one source of truth</p>
        <h2 className="text-2xl font-semibold">Follow a battery through its whole life</h2>
        <div className="mt-5 grid gap-4 md:grid-cols-5">
          {ROLES.map((r) => (
            <Link key={r.href} href={r.href} className="card group block transition hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-md">
              <span className="text-3xl">{r.icon}</span>
              <p className="mt-2 font-semibold group-hover:text-green-700">{r.who}</p>
              <p className="mt-1 text-sm text-slate-600">{r.what}</p>
              <p className="mono mt-3 text-slate-400">{r.api}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* passports */}
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="h2">Passports on this node</h2>
          <span className="text-xs text-slate-500">
            {passports.length} passports · {orgs.filter((o) => o.tar_id).length} organisations · profile {profiles.battery ? <span className="mono">{short(profiles.battery, 16, 6)}</span> : "not registered"}
          </span>
        </div>
        {!profiles.battery && (
          <form action={setupAction} className="mb-3">
            <Submit className="btn-ghost" pendingText="Registering…">Register profiles & organisations</Submit>
          </form>
        )}
        {passports.length === 0 ? (
          <p className="text-sm text-slate-500">No passports yet. Run the demo battery or issue one.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-slate-500">
              <tr><th className="py-2">Passport</th><th>Battery</th><th>Serial / VIN / host ID</th><th>TAR</th></tr>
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

const CATEGORIES = [
  { cat: "EV", icon: "🚗", title: "Electric vehicles", host: "a vehicle, identified by VIN", text: "The highest-value case: the pack is 30–40 % of the car's value and is resold several times. Buyers, dealers and banks check its health before a sale or a loan." },
  { cat: "LMT", icon: "🚲", title: "E-bikes and e-scooters", host: "a frame, identified by frame number", text: "Covered whatever their size. Cheap, high-volume and often resold or refurbished: a verified health record and safe-handling data matter for repair shops and recyclers." },
  { cat: "INDUSTRIAL", icon: "🔋", title: "Industrial storage > 2 kWh", host: "a site, identified by site / asset ID", text: "Home and grid storage, including second-life EV packs. Installers and insurers need the history; the passport links a repurposed pack back to its first life." },
];

function Stat({ big, small }: { big: string; small: string }) {
  return (
    <div className="border-white/10 px-6 py-5 md:border-l md:first:border-l-0">
      <p className="text-2xl font-semibold text-green-300">{big}</p>
      <p className="mt-1 text-xs text-slate-400">{small}</p>
    </div>
  );
}
