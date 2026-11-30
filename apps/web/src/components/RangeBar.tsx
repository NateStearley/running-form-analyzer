import { STATUS_LABEL, rate, type MetricRange } from "@rfa/core";

/**
 * A horizontal track split into green / amber / red bands, with a marker at
 * the runner's value. Values beyond the axis are pinned to the edge.
 */
export function RangeBar({ range, value }: { range: MetricRange; value: number }) {
  const [lo, hi] = range.scale;
  const pos = (v: number) => ((Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo)) * 100;
  const segments = range.bands
    .map((b) => ({ ...b, left: pos(b.from), right: pos(b.to) }))
    .filter((b) => b.right > b.left);
  const edges = segments.slice(1).map((s) => s.from);
  const fmt = (n: number) => (range.digits ? n.toFixed(1) : String(Math.round(n)));
  const status = rate(range, value);

  return (
    <div
      className="range-bar"
      role="img"
      aria-label={`${range.name}: ${fmt(value)} ${range.unit}, ${STATUS_LABEL[status].toLowerCase()}. Typical is ${range.typical}.`}
    >
      <div className="range-track">
        {segments.map((s, i) => (
          <span key={i} className={`range-seg ${s.status}`} style={{ left: `${s.left}%`, width: `${s.right - s.left}%` }} />
        ))}
        <span className={`range-marker ${status}`} style={{ left: `${pos(value)}%` }} />
      </div>
      <div className="range-ticks" aria-hidden="true">
        {edges.map((e) => (
          <span key={e} style={{ left: `${pos(e)}%` }}>
            {fmt(e)}
          </span>
        ))}
      </div>
    </div>
  );
}
