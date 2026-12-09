import { DEMO_BATTERY } from "@/server/demo";
import { OrgGate } from "@/components/OrgGate";
import { SignedForm } from "@/components/client/SignedForm";

export const dynamic = "force-dynamic";

export default async function Manufacturer() {
  const d = DEMO_BATTERY;
  const serial = `CF-P77-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900000) + 100000)}`;
  return (
    <div className="space-y-6">
      <div>
        <p className="label">Step 1 · manufacturer</p>
        <h1 className="h1">Issue a battery passport</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          Your browser signs the ISSUED event with your organisation&apos;s device key; the server checks it against your Organization TAR and sends the
          passport to the Compellio Registry as one JCS-canonical JSON document (<span className="mono">POST /api/v1/TAR</span>). The Registry deploys a
          DCAPv2 contract for it and anchors SHA-256 of the document as version 1. Composition, dismantling and due-diligence data are <b>sealed</b>:
          only salted digests go into the TAR.
        </p>
      </div>
      <OrgGate roles={["manufacturer"]} back="/manufacturer">
        {(org) => (
          <SignedForm orgId={org.id} registeredKeys={org.keys} endpoint="/api/v1/passports" wrap="input" eventType="ISSUED" submitLabel="Sign & issue passport (anchor version 1)" className="card grid gap-4 md:grid-cols-3">
            <Field name="serial" label="Serial number" value={serial} />
            <Field name="model" label="Model" value={d.model} />
            <div>
              <label className="label">Category</label>
              <select name="category" className="input" defaultValue="EV">
                <option value="EV">EV battery</option>
                <option value="LMT">LMT (e-bike, e-scooter)</option>
                <option value="INDUSTRIAL">Industrial &gt; 2 kWh</option>
              </select>
            </div>
            <Field name="chemistry" label="Chemistry" value={d.chemistry} />
            <Field name="n:ratedCapacityKWh" label="Rated capacity (kWh)" value={String(d.ratedCapacityKWh)} />
            <Field name="n:nominalVoltageV" label="Nominal voltage (V)" value={String(d.nominalVoltageV)} />
            <Field name="n:weightKg" label="Weight (kg)" value={String(d.weightKg)} />
            <Field name="n:expectedLifetimeCycles" label="Expected lifetime (cycles)" value={String(d.expectedLifetimeCycles)} />
            <Field name="manufacturingPlace" label="Manufacturing place" value={d.manufacturingPlace} />
            <Field name="sourcing.cellSupplier" label="Cell supplier" value={d.sourcing?.cellSupplier ?? ""} />
            <div className="grid grid-cols-2 gap-2">
              <Field name="sourcing.cellOriginCountry" label="Cell origin (ISO)" value={d.sourcing?.cellOriginCountry ?? ""} />
              <Field name="sourcing.cathodeOriginCountry" label="Cathode origin (ISO)" value={d.sourcing?.cathodeOriginCountry ?? ""} />
            </div>
            <Field name="n:carbonKgCO2ePerKWh" label="Carbon footprint (kg CO₂e / kWh)" value={String(d.carbonKgCO2ePerKWh)} />
            <div className="grid grid-cols-4 gap-2 md:col-span-2">
              <Field name="n:recycledContent.cobaltPct" label="Recycled Co %" value={String(d.recycledContent.cobaltPct)} />
              <Field name="n:recycledContent.lithiumPct" label="Recycled Li %" value={String(d.recycledContent.lithiumPct)} />
              <Field name="n:recycledContent.nickelPct" label="Recycled Ni %" value={String(d.recycledContent.nickelPct)} />
              <Field name="n:recycledContent.leadPct" label="Recycled Pb %" value={String(d.recycledContent.leadPct)} />
            </div>
            <input type="hidden" name="j:hazardousSubstances" value={JSON.stringify(d.hazardousSubstances)} />
            <details className="md:col-span-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              <summary className="cursor-pointer">🔒 Sealed sections (only salted digests are anchored): composition, dismantling, due diligence. Edit as JSON…</summary>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                <Json name="j:composition" label="Composition (kg)" value={d.composition} />
                <Json name="j:dismantling" label="Dismantling steps" value={d.dismantling} />
                <Json name="j:dueDiligence" label="Supply-chain due diligence" value={d.dueDiligence} />
              </div>
            </details>
          </SignedForm>
        )}
      </OrgGate>
    </div>
  );
}

function Field({ name, label, value }: { name: string; label: string; value: string }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} defaultValue={value} className="input" required />
    </div>
  );
}

function Json({ name, label, value }: { name: string; label: string; value: unknown }) {
  return (
    <div>
      <label className="label">{label}</label>
      <textarea name={name} defaultValue={JSON.stringify(value, null, 1)} rows={8} className="input mono text-[11px]" />
    </div>
  );
}
