"use client";
import { useActionState } from "react";
import { createApiKeyAction } from "@/app/auth-actions";

export function ApiKeyCreator() {
  const [state, action, pending] = useActionState(createApiKeyAction, {});
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <input name="label" className="input" placeholder="e.g. Diagnostic bench #2" required />
        <button className="btn whitespace-nowrap" disabled={pending}>Create API key</button>
      </div>
      {state.token && (
        <div className="rounded-lg border border-green-200 bg-volt-soft p-2 text-xs">
          <p className="font-medium">Copy it now, it is shown only once (only its hash is stored):</p>
          <p className="mono mt-1 break-all">{state.token}</p>
        </div>
      )}
      {state.error && <p className="text-xs text-red-700">{state.error}</p>}
    </form>
  );
}
