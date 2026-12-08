import { loginAction } from "../auth-actions";
import { DEMO_ORGS } from "@/server/orgs";
import { config } from "@/server/config";
import { Flash } from "@/components/Flash";
import { Submit } from "@/components/Submit";

export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <Flash error={sp.error} />
      <form action={loginAction} className="card space-y-3">
        <h1 className="h1">Organisation sign-in</h1>
        <p className="text-sm text-slate-600">Manufacturers, workshops, customs, repurposers and recyclers sign in to record events. Reading and verifying passports needs no account.</p>
        <input type="hidden" name="back" value={sp.back ?? "/account"} />
        <div>
          <label className="label">Organisation</label>
          <select name="org" className="input">
            {DEMO_ORGS.map((o) => <option key={o.id} value={o.id}>{o.name} · {o.role}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Password</label>
          <input name="password" type="password" className="input" required defaultValue={config.demoMode ? config.demoPassword : ""} />
        </div>
        <Submit pendingText="Signing in…">Sign in</Submit>
        {config.demoMode && <p className="text-xs text-slate-500">Demo mode: every demo organisation uses the password <span className="mono">{config.demoPassword}</span>.</p>}
      </form>
    </div>
  );
}
