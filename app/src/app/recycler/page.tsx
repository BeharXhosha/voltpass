import Link from "next/link";
import { PassportPicker } from "@/components/PassportPicker";
import { Flash } from "@/components/Flash";
import { SealedSections } from "@/components/SealedSections";
import { OrgGate } from "@/components/OrgGate";
import { SignedForm } from "@/components/client/SignedForm";
import { resolvePassport } from "@/server/resolve";
import { verifyPassport } from "@/server/clients";
import { VerifiedBadge } from "@/components/Badge";
import { getPassportRow, sealedSectionsFor } from "@/server/passports";

export const dynamic = "force-dynamic";

export default async function Recycler({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const tarId = await resolvePassport(sp);
  const v = tarId ? await verifyPassport(tarId) : null;
  const p = v?.latest;
  const row = tarId ? getPassportRow(tarId) : undefined;
  const composition = row ? sealedSectionsFor(row.passport_id).find((x) => x.section === "composition")?.data : undefined;
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div>
        <p className="label">Step 5 · recycler</p>
        <h1 className="h1">End of life</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Signed in as a recycler you may open the sealed composition and dismantling sections; your browser recomputes their digests and compares
          them with the ones the manufacturer anchored. The recovered materials are the final, signed version of the passport.
        </p>
      </div>
      <PassportPicker action="/recycler" selected={tarId} />
      {p && tarId && v && (
        <div className="grid gap-6 md:grid-cols-[1fr_340px]">
          <div className="card space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{p.battery.model}</p>
                <p className="text-sm text-slate-600">{p.passportId} · {p.battery.weightKg} kg · {p.battery.chemistry} · status {p.status}</p>
              </div>
              <VerifiedBadge ok={v.ok} />
            </div>
            {p.status === "recycled" ? (
              <p className="text-sm">Already recycled. <Link className="text-blue-700" href={`/p/${encodeURIComponent(tarId)}`}>Open passport</Link></p>
            ) : v.chain?.transferred ? (
              <p className="text-sm">This passport is frozen; the battery continues in its <Link className="text-blue-700" href={`/p/${encodeURIComponent(v.chain.successor)}`}>successor passport</Link>.</p>
            ) : (
              <OrgGate roles={["recycler"]} back={`/recycler?id=${encodeURIComponent(tarId)}`}>
                {(org) => (
                  <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint={`/api/v1/passports/${encodeURIComponent(tarId)}/events`} wrap="event" eventType="RECYCLED" submitLabel="Sign & anchor final version" className="grid gap-3 md:grid-cols-4">
                    <div className="md:col-span-4"><label className="label">Process</label><input name="process" className="input" defaultValue="Mechanical pre-treatment + hydrometallurgy" /></div>
                    <div><label className="label">Lithium kg</label><input name="n:recovered.lithium_kg" className="input" defaultValue="6.2" /></div>
                    <div><label className="label">Nickel kg</label><input name="n:recovered.nickel_kg" className="input" defaultValue="36.5" /></div>
                    <div><label className="label">Cobalt kg</label><input name="n:recovered.cobalt_kg" className="input" defaultValue="4.6" /></div>
                    <div><label className="label">Copper kg</label><input name="n:recovered.copper_kg" className="input" defaultValue="28.9" /></div>
                    {composition && <input type="hidden" name="j:input" value={composition} />}
                    <p className="text-xs text-slate-500 md:col-span-4">The input masses from the sealed composition are included in your signed record, so recovery rates can be checked against the EU targets without disclosing the composition to the public.</p>
                    <div className="md:col-span-4"><label className="label">Recycling certificate (optional)</label><input type="file" name="evidence" className="input" /></div>
                  </SignedForm>
                )}
              </OrgGate>
            )}
          </div>
          <SealedSections tarId={tarId} sealed={p.sealed} />
        </div>
      )}
    </div>
  );
}
