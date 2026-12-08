type Point = { at: string; pct: number; by: string; ok: boolean };

/** State-of-Health over time. Each point is one anchored, signed SOH_TEST event. */
export function SohChart({ points, claim }: { points: Point[]; claim?: number | null }) {
  if (points.length === 0) return <p className="text-sm text-slate-500">No battery health tests recorded yet.</p>;
  const W = 640, H = 230, P = { l: 44, r: 24, t: 28, b: 30 };
  const t0 = new Date(points[0].at).getTime();
  const t1 = Math.max(new Date(points[points.length - 1].at).getTime(), t0 + 1);
  const yMin = 60, yMax = 100;
  const single = points.length === 1;
  const x = (t: string) => (single ? (W + P.l - P.r) / 2 : P.l + 20 + ((new Date(t).getTime() - t0) / (t1 - t0)) * (W - P.l - P.r - 40));
  const y = (v: number) => P.t + (1 - (v - yMin) / (yMax - yMin)) * (H - P.t - P.b);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.pct).toFixed(1)}`).join(" ");
  const area = `${line} L${x(points.at(-1)!.at).toFixed(1)},${y(yMin)} L${x(points[0].at).toFixed(1)},${y(yMin)} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Battery health over time">
      <defs>
        <linearGradient id="sohArea" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#16a34a" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#16a34a" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[60, 70, 80, 90, 100].map((v) => (
        <g key={v}>
          <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="#eef2f7" />
          <text x={P.l - 10} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#94a3b8">{v}%</text>
        </g>
      ))}
      <line x1={P.l} x2={W - P.r} y1={y(70)} y2={y(70)} stroke="#f59e0b" strokeDasharray="3 4" />
      <text x={P.l + 6} y={y(70) - 6} fontSize="11" fill="#b45309">typical warranty limit 70 %</text>
      {claim != null && (
        <g>
          <line x1={P.l} x2={W - P.r} y1={y(claim)} y2={y(claim)} stroke="#dc2626" strokeDasharray="6 4" strokeWidth="1.5" />
          <text x={W - P.r} y={y(claim) - 6} textAnchor="end" fontSize="11" fontWeight="600" fill="#dc2626">dealer claim {claim} %</text>
        </g>
      )}
      {!single && <path d={area} fill="url(#sohArea)" />}
      <path d={line} fill="none" stroke="#0b1324" strokeWidth="2.5" strokeLinejoin="round" />
      {points.map((p) => (
        <g key={p.at}>
          <circle cx={x(p.at)} cy={y(p.pct)} r="6" fill={p.ok ? "#16a34a" : "#dc2626"} stroke="white" strokeWidth="2.5" />
          <text x={x(p.at)} y={y(p.pct) + 22} textAnchor="middle" fontSize="12" fontWeight="700" fill="#0b1324">{p.pct}%</text>
          <text x={x(p.at)} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">{new Date(p.at).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</text>
        </g>
      ))}
    </svg>
  );
}
