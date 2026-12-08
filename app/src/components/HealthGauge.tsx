/** Ring gauge for State of Health with a plain-language grade. */
export function grade(pct: number | null | undefined) {
  if (pct == null) return { label: "Not tested yet", tone: "#94a3b8" };
  if (pct >= 90) return { label: "Excellent", tone: "#16a34a" };
  if (pct >= 80) return { label: "Good", tone: "#65a30d" };
  if (pct >= 70) return { label: "Fair", tone: "#d97706" };
  return { label: "Worn", tone: "#dc2626" };
}

export function HealthGauge({ pct, size = 168, broken }: { pct: number | null | undefined; size?: number; broken?: boolean }) {
  const g = grade(pct);
  const tone = broken ? "#dc2626" : g.tone;
  const r = 70, c = 2 * Math.PI * r;
  const frac = pct == null ? 0 : Math.max(0, Math.min(100, pct)) / 100;
  return (
    <svg viewBox="0 0 180 180" width={size} height={size} role="img" aria-label={`State of health ${pct ?? "unknown"} percent`}>
      <circle cx="90" cy="90" r={r} fill="none" stroke="rgba(148,163,184,.25)" strokeWidth="14" />
      <circle cx="90" cy="90" r={r} fill="none" stroke={tone} strokeWidth="14" strokeLinecap="round"
        strokeDasharray={`${c * frac} ${c}`} transform="rotate(-90 90 90)" className="anim-ring" />
      <text x="90" y="88" textAnchor="middle" fontSize="38" fontWeight="700" fill="currentColor">{pct ?? "—"}{pct != null && <tspan fontSize="20">%</tspan>}</text>
      <text x="90" y="114" textAnchor="middle" fontSize="13" fontWeight="600" fill={tone}>{broken ? "Not trustworthy" : g.label}</text>
    </svg>
  );
}
