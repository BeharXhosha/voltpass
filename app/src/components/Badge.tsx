export function VerifiedBadge({ ok, size = "sm" }: { ok: boolean; size?: "sm" | "lg" }) {
  const base = size === "lg" ? "px-3 py-1.5 text-sm" : "px-2 py-0.5 text-xs";
  return ok ? (
    <span className={`inline-flex items-center gap-1 rounded-full bg-volt-soft font-medium text-green-800 ${base}`}>✔ Verified on-chain</span>
  ) : (
    <span className={`inline-flex items-center gap-1 rounded-full bg-alarm-soft font-medium text-red-800 ${base}`}>✖ Does not match chain</span>
  );
}

export function Pill({ children, tone = "slate" }: { children: React.ReactNode; tone?: "slate" | "green" | "red" | "amber" | "blue" }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-volt-soft text-green-800",
    red: "bg-alarm-soft text-red-800",
    amber: "bg-amber-100 text-amber-800",
    blue: "bg-blue-100 text-blue-800",
  };
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>;
}

export function short(id: string, head = 22, tail = 6) {
  return id.length > head + tail + 1 ? `${id.slice(0, head)}…${id.slice(-tail)}` : id;
}
