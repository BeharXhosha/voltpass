type Point = { at: string; pct: number; by: string; ok: boolean };

/** State-of-Health over time. Each point is one anchored SOH_TEST event. */
export function SohChart({ points, claim }: { points: Point[]; claim?: number | null }) {
  if (points.length === 0) return <p className="text-sm text-slate-500">No State-of-Health tests recorded yet.</p>;
  const W = 560, H = 200, P = { l: 40, r: 40, t: 24, b: 28 };
  const t0 = new Date(points[0].at).getTime();
  const t1 = Math.max(new Date(points[points.length - 1].at).getTime(), t0 + 1);
  const yMin = 70, yMax = 100;
  const x = (t: string) => P.l + ((new Date(t).getTime() - t0) / (t1 - t0)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - yMin) / (yMax - yMin)) * (H - P.t - P.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.pct).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="State of health over time">
      {[70, 80, 90, 100].map((v) => (
        <g key={v}>
          <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="#e2e8f0" />
          <text x={P.l - 8} y={y(v) + 4} textAnchor="end" fontSize="10" fill="#64748b">{v}%</text>
        </g>
      ))}
      {claim != null && (
        <g>
          <line x1={P.l} x2={W - P.r} y1={y(claim)} y2={y(claim)} stroke="#dc2626" strokeDasharray="5 4" />
          <text x={W - P.r} y={y(claim) - 5} textAnchor="end" fontSize="10" fill="#dc2626">dealer claim {claim}%</text>
        </g>
      )}
      <path d={path} fill="none" stroke="#0b1324" strokeWidth="2" />
      {points.map((p) => (
        <g key={p.at}>
          <circle cx={x(p.at)} cy={y(p.pct)} r="5" fill={p.ok ? "#16a34a" : "#dc2626"} stroke="white" strokeWidth="2" />
          <text x={x(p.at)} y={y(p.pct) - 10} textAnchor="middle" fontSize="11" fontWeight="600" fill="#0b1324">{p.pct}%</text>
          <text x={x(p.at)} y={H - 8} textAnchor="middle" fontSize="10" fill="#64748b">{p.at.slice(0, 7)}</text>
        </g>
      ))}
    </svg>
  );
}
