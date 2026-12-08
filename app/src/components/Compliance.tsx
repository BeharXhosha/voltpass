/**
 * EU Battery Regulation (EU) 2023/1542 checks that are relevant to a passport reader.
 * Art. 8: minimum recycled content in new EV / industrial batteries from 18 Aug 2031 (Co 16 %, Li 6 %, Ni 6 %, Pb 85 %).
 * Art. 71 + Annex XII Part C: material recovery targets for recyclers, by 31 Dec 2027 / 31 Dec 2031
 * (Li 50 % / 80 %; Co, Ni, Cu 90 % / 95 %).
 */
import type { BatteryPassport } from "@/core/types";

const RECYCLED_MIN_2031 = [
  { k: "cobaltPct", label: "Cobalt", min: 16 },
  { k: "lithiumPct", label: "Lithium", min: 6 },
  { k: "nickelPct", label: "Nickel", min: 6 },
] as const;

const RECOVERY = [
  { k: "lithium_kg", label: "Lithium", t2027: 50, t2031: 80 },
  { k: "cobalt_kg", label: "Cobalt", t2027: 90, t2031: 95 },
  { k: "nickel_kg", label: "Nickel", t2027: 90, t2031: 95 },
  { k: "copper_kg", label: "Copper", t2027: 90, t2031: 95 },
];

function Bar({ value, max = 100, marks, tone }: { value: number; max?: number; marks: { at: number; label: string }[]; tone: string }) {
  return (
    <div className="relative mt-1 h-3 rounded-full bg-slate-100">
      <div className={`anim-bar h-3 rounded-full ${tone}`} style={{ width: `${Math.min(100, (value / max) * 100)}%` }} />
      {marks.map((m) => (
        <div key={m.label} className="absolute -top-1 h-5 w-0.5 bg-ink" style={{ left: `${(m.at / max) * 100}%` }} title={m.label} />
      ))}
    </div>
  );
}

export function Compliance({ p, recovered, composition }: { p: BatteryPassport; recovered?: Record<string, number> | null; composition?: Record<string, number> | null }) {
  const rc = p.recycledContent as unknown as Record<string, number>;
  return (
    <section className="card space-y-4">
      <div>
        <h2 className="h2">EU Battery Regulation check</h2>
        <p className="text-sm text-slate-500">What a market-surveillance officer or a fleet buyer would ask, computed from the anchored passport. Indicative only: this is not a conformity assessment.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <div>
          <p className="label">Recycled content vs. 2031 minimum (Art. 8)</p>
          <div className="space-y-2.5">
            {RECYCLED_MIN_2031.map((r) => {
              const v = rc[r.k] ?? 0;
              const ok = v >= r.min;
              return (
                <div key={r.k}>
                  <div className="flex justify-between text-sm"><span>{r.label}</span><span className={ok ? "font-semibold text-green-700" : "font-semibold text-amber-700"}>{v} % {ok ? "✓" : `(needs ${r.min} %)`}</span></div>
                  <Bar value={v} max={30} marks={[{ at: r.min, label: `minimum ${r.min} %` }]} tone={ok ? "bg-volt" : "bg-amber-500"} />
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Black marker = minimum share required from 18 Aug 2031.</p>
        </div>
        <div className="space-y-3">
          <div>
            <p className="label">Carbon footprint (Art. 7)</p>
            <div className="flex items-center gap-3">
              <div className="flex gap-1">
                {["A", "B", "C", "D", "E"].map((c) => (
                  <span key={c} className={`grid h-8 w-8 place-items-center rounded-md text-sm font-bold ${c === p.carbonFootprint.performanceClass ? "bg-volt text-white ring-2 ring-green-300" : "bg-slate-100 text-slate-400"}`}>{c}</span>
                ))}
              </div>
              <span className="text-sm">{p.carbonFootprint.kgCO2ePerKWh} kg CO₂e per kWh</span>
            </div>
          </div>
          <div>
            <p className="label">Passport data (Art. 77 · Annex XIII)</p>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              <li>✓ Public: model, chemistry, capacity</li>
              <li>✓ Public: carbon, recycled content</li>
              <li>✓ Dynamic: State of Health</li>
              <li>🔒 Sealed: composition, dismantling</li>
            </ul>
          </div>
        </div>
      </div>
      {recovered && composition && (
        <div className="border-t border-slate-100 pt-4">
          <p className="label">Recycling efficiency vs. targets (Art. 71, Annex XII)</p>
          <div className="grid gap-3 md:grid-cols-2">
            {RECOVERY.filter((r) => recovered[r.k] != null && composition[r.k]).map((r) => {
              const pct = Math.round((recovered[r.k] / composition[r.k]) * 1000) / 10;
              const ok = pct >= r.t2031;
              return (
                <div key={r.k}>
                  <div className="flex justify-between text-sm">
                    <span>{r.label} <span className="text-slate-500">{recovered[r.k]} of {composition[r.k]} kg</span></span>
                    <span className={`font-semibold ${ok ? "text-green-700" : pct >= r.t2027 ? "text-lime-700" : "text-amber-700"}`}>{pct} % {ok ? "✓ 2031" : pct >= r.t2027 ? "✓ 2027" : ""}</span>
                  </div>
                  <Bar value={pct} marks={[{ at: r.t2027, label: `2027 target ${r.t2027} %` }, { at: r.t2031, label: `2031 target ${r.t2031} %` }]} tone={ok ? "bg-volt" : "bg-lime-500"} />
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-slate-500">Markers = recovery targets for end-2027 and end-2031. Recovered mass from the recycler&apos;s signed record; input mass from the manufacturer&apos;s sealed composition.</p>
        </div>
      )}
    </section>
  );
}
