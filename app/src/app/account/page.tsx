import Link from "next/link";
import { redirect } from "next/navigation";
import { currentOrg } from "@/server/auth";
import { keysOf, listApiKeys } from "@/server/orgs";
import { revokeApiKeyAction, revokeKeyAction } from "../auth-actions";
import { ThisDeviceKey } from "@/components/client/ThisDeviceKey";
import { ApiKeyCreator } from "@/components/client/ApiKeyCreator";
import { Flash } from "@/components/Flash";
import { short } from "@/components/Badge";

export const dynamic = "force-dynamic";

export default async function Account({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const org = await currentOrg();
  if (!org) redirect("/login?back=/account");
  const keys = keysOf(org);
  const apiKeys = listApiKeys(org.id);
  return (
    <div className="space-y-6">
      <Flash ok={sp.ok} error={sp.error} />
      <div>
        <p className="label">{org.role} · {org.country}</p>
        <h1 className="h1">{org.name}</h1>
        <p className="text-sm text-slate-600">
          Organization TAR <Link className="mono text-blue-700" href={`/api/tar/${encodeURIComponent(org.tar_id ?? "")}`}>{short(org.tar_id ?? "—", 22, 8)}</Link>.
          Verifiers read your public keys from it, check it against its contract, and accept an event only if one of these keys signed it.
        </p>
      </div>

      <section className="card space-y-3">
        <h2 className="h2">Signing keys</h2>
        <ThisDeviceKey orgId={org.id} registered={keys.filter((k) => !k.revokedAt).map((k) => k.address)} />
        <table className="w-full text-sm">
          <thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-2">Key</th><th>Device</th><th>Added</th><th>Status</th><th /></tr></thead>
          <tbody>
            {keys.map((k) => (
              <tr key={k.address} className="border-t border-slate-100">
                <td className="mono py-2">{short(k.address, 10, 6)}</td>
                <td>{k.label}</td>
                <td>{k.addedAt.slice(0, 10)}</td>
                <td>{k.revokedAt ? <span className="text-red-700">revoked {k.revokedAt.slice(0, 10)}</span> : <span className="text-green-700">active</span>}</td>
                <td className="text-right">
                  {!k.revokedAt && (
                    <form action={revokeKeyAction}>
                      <input type="hidden" name="address" value={k.address} />
                      <button className="btn-ghost px-2 py-1 text-xs">Revoke</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-slate-500">Revoking anchors a new Organization TAR version. Events signed before the revocation stay valid; later signatures with that key are rejected.</p>
      </section>

      <section className="card space-y-3">
        <h2 className="h2">API keys for integrations</h2>
        <p className="text-sm text-slate-600">
          For diagnostic tools, dealer systems and ERPs calling the <Link className="text-blue-700" href="/developers">VoltPass API</Link>. An API key only lets a system
          <i> ask</i> to record an event; the event must still be signed with one of the signing keys above.
        </p>
        <ApiKeyCreator />
        {apiKeys.length > 0 && (
          <table className="w-full text-sm">
            <tbody>
              {apiKeys.map((k) => (
                <tr key={k.id} className="border-t border-slate-100">
                  <td className="py-2">{k.label}</td>
                  <td className="mono">…{k.last4}</td>
                  <td>{k.created_at.slice(0, 10)}</td>
                  <td>{k.revoked_at ? <span className="text-red-700">revoked</span> : <span className="text-green-700">active</span>}</td>
                  <td className="text-right">
                    {!k.revoked_at && (
                      <form action={revokeApiKeyAction}>
                        <input type="hidden" name="id" value={k.id} />
                        <button className="btn-ghost px-2 py-1 text-xs">Revoke</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
