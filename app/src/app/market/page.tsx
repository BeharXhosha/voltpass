import Link from "next/link";
import { getDb } from "@/server/db";
import { listPassports } from "@/server/passports";
import { verifyPassport } from "@/server/clients";
import { listingAction } from "../actions";
import { Pill } from "@/components/Badge";
import { HealthGauge } from "@/components/HealthGauge";

export const dynamic = "force-dynamic";

type Listing = { id: number; passport_id: string; dealer: string; title: string; price_eur: number; claimed_soh: number };

export default async function Market() {
  const listings = getDb().prepare("SELECT * FROM listings ORDER BY id DESC").all() as Listing[];
  const passports = listPassports();
  const byId = new Map(passports.map((p) => [p.passport_id, p]));
  const checked = await Promise.all(
    listings.map(async (l) => {
      const row = byId.get(l.passport_id);
      const v = row ? await verifyPassport(row.tar_id) : null;
      return { l, row, v };
    }),
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="label">Step 3 · buyers, banks, insurers</p>
        <h1 className="h1">Used EV market · Kosovo</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Every listing is checked live: the passport is re-hashed version by version, compared with its TAR contract, and the battery health
          the dealer claims is compared with the last anchored test.
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {checked.length === 0 && <p className="text-sm text-slate-500">No listings yet. Run the demo from the overview.</p>}
        {checked.map(({ l, row, v }) => {
          const anchored = v?.latest?.stateOfHealth?.pct;
          const mismatch = v?.ok && anchored != null && Math.abs(anchored - l.claimed_soh) >= 2;
          const verdict = !v?.ok ? "red" : mismatch ? "amber" : "green";
          return (
            <div key={l.id} className={`card ${verdict === "red" ? "border-red-300" : verdict === "amber" ? "border-amber-300" : ""}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">{l.dealer}</p>
                  <p className="font-semibold">{l.title}</p>
                  <p className="text-lg font-semibold">€{l.price_eur.toLocaleString("en-GB")}</p>
                </div>
                <div className="grid h-16 w-16 place-items-center rounded-xl bg-slate-100 text-3xl">🚗</div>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <HealthGauge pct={anchored} size={110} broken={verdict === "red"} />
                <div className="flex-1 space-y-2 text-sm">
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"><span className="text-slate-500">Dealer says</span><b className="text-lg">{l.claimed_soh} %</b></div>
                  <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2"><span className="text-slate-500">Verified passport</span><b className="text-lg">{anchored != null ? `${anchored} %` : "—"}</b></div>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between">
                {verdict === "green" && <Pill tone="green">✔ Claim matches anchored record</Pill>}
                {verdict === "amber" && <Pill tone="amber">⚠ Claim contradicts the anchored record</Pill>}
                {verdict === "red" && <Pill tone="red">✖ Passport fails verification</Pill>}
                {row && <Link className="text-sm font-medium text-blue-700 hover:underline" href={`/p/${encodeURIComponent(row.tar_id)}`}>Scan passport →</Link>}
              </div>
            </div>
          );
        })}
      </div>
      {passports.length > 0 && (
        <form action={listingAction} className="card grid gap-3 md:grid-cols-5">
          <p className="h2 md:col-span-5">Add a listing (dealer)</p>
          <select name="tarId" className="input md:col-span-2">
            {passports.map((p) => <option key={p.tar_id} value={p.tar_id}>{p.passport_id} · {p.model}</option>)}
          </select>
          <input name="dealer" className="input" defaultValue="Auto Ylli Prizren" />
          <input name="price" className="input" defaultValue="16500" />
          <input name="claim" className="input" defaultValue="87" />
          <input name="title" className="input md:col-span-4" defaultValue="Arta E-Compact 77 · 2023 · battery certified" />
          <button className="btn">Publish listing</button>
        </form>
      )}
    </div>
  );
}
