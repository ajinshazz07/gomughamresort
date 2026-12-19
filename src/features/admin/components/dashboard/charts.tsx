/** Small hand-drawn SVG charts for the dashboard (no chart library). Server-rendered, with hover text on the points. */

export const COLORS = { indigo: "#5b4fe0", violet: "#9b8cf5", lilac: "#d8d3fb", amber: "#f5a524", green: "#2fb36d", blue: "#2f6bff", teal: "#22b3a2", rose: "#f0556a" };

function smoothPath(pts: [number, number][]): string {
  if (pts.length < 2) return "";
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  return d;
}

/** A tiny trend line for a stat card. */
export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const w = 90, h = 34;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i): [number, number] => [(i / Math.max(values.length - 1, 1)) * w, h - 3 - (v / max) * (h - 8)]);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden="true" className="overflow-visible">
      <path d={smoothPath(pts)} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}

/** The big bookings-over-time chart. */
export function AreaChart({ values, labels, unit }: { values: number[]; labels: string[]; unit: string }) {
  const W = 720, H = 300, L = 40, R = 28, T = 16, B = 34;
  const max = niceMax(Math.max(...values, 0));
  const x = (i: number) => L + (i / Math.max(values.length - 1, 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const pts = values.map((v, i): [number, number] => [x(i), y(v)]);
  const line = smoothPath(pts);
  const area = `${line} L${x(values.length - 1)},${H - B} L${x(0)},${H - B} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  const step = Math.max(1, Math.ceil(values.length / 6));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Bookings per day: ${values.reduce((a, b) => a + b, 0)} in this period`} className="h-auto w-full">
      <defs>
        <linearGradient id="area-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={COLORS.indigo} stopOpacity="0.28" />
          <stop offset="100%" stopColor={COLORS.indigo} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e7e8f1" />
          <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#8a8fa8">{t}</text>
        </g>
      ))}
      <path d={area} fill="url(#area-fill)" />
      <path d={line} fill="none" stroke={COLORS.indigo} strokeWidth="2.5" strokeLinecap="round" />
      {labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? <text key={i} x={x(i)} y={H - 10} textAnchor="middle" fontSize="11" fill="#8a8fa8">{l}</text> : null))}
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r="7" fill={COLORS.indigo} fillOpacity="0" className="hover:fill-opacity-100">
          <title>{`${labels[i]}: ${v} ${unit}`}</title>
        </circle>
      ))}
    </svg>
  );
}

export type Segment = { label: string; value: number; color: string };

/** A ring chart with a headline number in the middle. */
export function Donut({ segments, centerTop, centerBottom }: { segments: Segment[]; centerTop: string; centerBottom: string }) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  const r = 52, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" width="140" height="140" role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(", ")} className="shrink-0">
      <circle cx="70" cy="70" r={r} fill="none" stroke="#eceef7" strokeWidth="16" />
      {total > 0
        ? segments.map((s) => {
            const len = (s.value / total) * c;
            const el = (
              <circle key={s.label} cx="70" cy="70" r={r} fill="none" stroke={s.color} strokeWidth="16" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)">
                <title>{`${s.label}: ${s.value}`}</title>
              </circle>
            );
            offset += len;
            return el;
          })
        : null}
      <text x="70" y="68" textAnchor="middle" fontSize="22" fontWeight="700" fill="#1b2140">{centerTop}</text>
      <text x="70" y="86" textAnchor="middle" fontSize="11" fill="#8a8fa8">{centerBottom}</text>
    </svg>
  );
}

export function Legend({ segments }: { segments: Segment[] }) {
  return (
    <ul className="grid gap-2 text-sm">
      {segments.map((s) => (
        <li key={s.label} className="flex items-center gap-2">
          <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: s.color }} />
          <span className="flex-1 text-muted-foreground">{s.label}</span>
          <span className="font-semibold">{s.value}</span>
        </li>
      ))}
    </ul>
  );
}
