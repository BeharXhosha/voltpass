import { listPassports } from "@/server/passports";

/** GET form that selects a passport by TAR id, serial or VIN. */
export function PassportPicker({ action, selected, hint }: { action: string; selected?: string; hint?: string }) {
  const passports = listPassports();
  return (
    <form action={action} method="get" className="card flex flex-wrap items-end gap-3">
      <div className="min-w-64 flex-1">
        <label className="label">Battery passport</label>
        <select name="id" defaultValue={selected ?? ""} className="input">
          <option value="" disabled>Select a passport…</option>
          {passports.map((p) => (
            <option key={p.tar_id} value={p.tar_id}>{p.passport_id} · {p.model} · {p.vin ?? p.serial}</option>
          ))}
        </select>
      </div>
      <div className="min-w-48">
        <label className="label">…or find in the Registry by VIN / serial</label>
        <input name="q" placeholder="XKVP0EV23A0000417" className="input" />
      </div>
      <button className="btn-ghost">Open</button>
      {hint && <p className="w-full text-xs text-slate-500">{hint}</p>}
    </form>
  );
}
