import { issueAction } from "../actions";
import { DEMO_BATTERY } from "@/lib/demo";
import { Submit } from "@/components/Submit";
import { Flash } from "@/components/Flash";

export const dynamic = "force-dynamic";

export default async function Manufacturer({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const d = DEMO_BATTERY;
  const serial = `CF-P77-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900000) + 100000)}`;
  return (
    <div className="space-y-6">
      <Flash error={sp.error} />
      <div>
        <p className="label">Step 1 · acting as CellForge Batteries GmbH (manufacturer)</p>
        <h1 className="h1">Issue a battery passport</h1>
        <p className="mt-1 max-w-3xl text-sm text-slate-600">
          The passport is sent to the Compellio Registry as one JCS-canonical JSON document (<span className="mono">POST /api/v1/TAR</span>).
          The Registry deploys a DCAPv2 contract for it and anchors SHA-256 of the document as version 1. Detailed composition, dismantling and
          due-diligence data are <b>sealed</b>: only their salted digests go into the TAR.
        </p>
      </div>
      <form action={issueAction} className="card grid gap-4 md:grid-cols-3">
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
        <Field name="capacity" label="Rated capacity (kWh)" value={String(d.ratedCapacityKWh)} />
        <Field name="weight" label="Weight (kg)" value={String(d.weightKg)} />
        <Field name="place" label="Manufacturing place" value={d.manufacturingPlace} />
        <Field name="carbon" label="Carbon footprint (kg CO₂e / kWh)" value={String(d.carbonKgCO2ePerKWh)} />
        <div className="grid grid-cols-3 gap-2">
          <Field name="rcCo" label="Recycled Co %" value={String(d.recycledContent.cobaltPct)} />
          <Field name="rcLi" label="Recycled Li %" value={String(d.recycledContent.lithiumPct)} />
          <Field name="rcNi" label="Recycled Ni %" value={String(d.recycledContent.nickelPct)} />
        </div>
        <div className="md:col-span-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
          🔒 Sealed with this passport: material composition (8 materials, kg), 4-step dismantling procedure, cobalt due-diligence report.
        </div>
        <div className="md:col-span-3">
          <Submit pendingText="Deploying TAR contract…">Issue passport & anchor version 1</Submit>
        </div>
      </form>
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
