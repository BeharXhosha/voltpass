import Link from "next/link";
import { currentOrg } from "@/server/auth";
import { DEMO_ORGS, keysOf, type OrgAccount } from "@/server/orgs";
import { config } from "@/server/config";
import { demoLoginAction } from "@/app/auth-actions";
import type { Role } from "@/core/types";

export type GateOrg = { id: string; name: string; role: Role; keys: string[] };

export function gateOrg(o: OrgAccount): GateOrg {
  return { id: o.id, name: o.name, role: o.role, keys: keysOf(o).filter((k) => !k.revokedAt).map((k) => k.address) };
}

/**
 * Renders children only for a signed-in organisation with one of `roles`. Otherwise explains who may do
 * this and (in demo mode) offers one-click sign-in as a matching demo organisation.
 */
export async function OrgGate({ roles, back, children }: { roles: Role[]; back: string; children: (org: GateOrg) => React.ReactNode }) {
  const org = await currentOrg();
  if (org && roles.includes(org.role)) return <>{children(gateOrg(org))}</>;
  const candidates = DEMO_ORGS.filter((o) => roles.includes(o.role));
  return (
    <div className="card space-y-3 border-amber-200 bg-amber-50/40 text-sm">
      <p>
        {org ? <>You are signed in as <b>{org.name}</b> ({org.role}). </> : "You are not signed in. "}
        Only a <b>{roles.join(" or ")}</b> may do this: the server checks the role, and the event must carry a signature from one of that
        organisation&apos;s registered keys.
      </p>
      {config.demoMode ? (
        <div className="flex flex-wrap gap-2">
          {candidates.map((c) => (
            <form key={c.id} action={demoLoginAction}>
              <input type="hidden" name="org" value={c.id} />
              <input type="hidden" name="back" value={back} />
              <button className="btn">Sign in as {c.name}</button>
            </form>
          ))}
        </div>
      ) : (
        <Link className="btn" href={`/login?back=${encodeURIComponent(back)}`}>Sign in</Link>
      )}
    </div>
  );
}
