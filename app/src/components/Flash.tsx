export function Flash({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <div className="rounded-xl border border-red-200 bg-alarm-soft px-4 py-3 text-sm text-red-900">⚠ {error}</div>;
  if (ok) return <div className="rounded-xl border border-green-200 bg-volt-soft px-4 py-3 text-sm text-green-900">✔ {ok}</div>;
  return null;
}
