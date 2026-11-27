import type { AnalysisResult, CoachingReport, MetricKey, MetricSummary } from "@rfa/core";

const HEADLINE: MetricKey[] = ["cadence", "groundContactTime", "overstride", "verticalOscillation"];

const TABLE: MetricKey[] = [
  "cadence",
  "groundContactTime",
  "flightTime",
  "dutyFactor",
  "strideTime",
  "overstride",
  "overstrideCm",
  "shankAngleAtContact",
  "kneeFlexionAtContact",
  "peakKneeFlexionStance",
  "footStrikeAngle",
  "trunkLean",
  "verticalOscillation",
];

const fmt = (n: number | undefined, digits = 0) => (n === undefined ? "–" : n.toFixed(digits));
const digitsFor = (m: MetricSummary) => (m.unit === "cm" ? 1 : 0);

interface Props {
  result: AnalysisResult;
  report: CoachingReport;
  fileName: string;
  onReset: () => void;
}

export function Results({ result, report, fileName, onReset }: Props) {
  const { metrics, perSide } = result;

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), source: fileName, result, report }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "running-form-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const strikes = result.footStrikeCounts;

  return (
    <>
      <section className="card">
        <h2>Your numbers</h2>
        <div className="headline">
          {HEADLINE.map((key) => {
            const m = metrics[key];
            return (
              <div key={key} className="stat">
                <span className="stat-value">{m ? fmt(m.mean, digitsFor(m)) : "–"}</span>
                <span className="stat-unit">{m?.unit}</span>
                <span className="stat-label">{m?.label ?? key}</span>
              </div>
            );
          })}
        </div>
        <p className="muted">
          {result.contacts.length} foot contacts from {result.durationS.toFixed(1)} s of video at {Math.round(result.fps)} fps. Tracking
          quality {Math.round(result.quality.score * 100)}%. Foot strike: {strikes.rearfoot} rearfoot, {strikes.midfoot} midfoot,{" "}
          {strikes.forefoot} forefoot.
        </p>
        {result.warnings.map((w) => (
          <p key={w} className="warning">
            {w}
          </p>
        ))}
      </section>

      <section className="card">
        <h2>Suggestions</h2>
        {report.retakeReason && <p className="warning">{report.retakeReason}</p>}
        {report.suggestions.length === 0 && !report.retakeReason && <p>Nothing stands out. Keep doing what you are doing.</p>}
        <ol className="suggestions">
          {report.suggestions.map((s) => (
            <li key={s.id}>
              <h3>
                {s.title} <span className={`evidence ${s.evidence}`}>{s.evidence} evidence</span>
              </h3>
              <p className="muted">{s.observed}</p>
              <p>{s.detail}</p>
              {s.source && (
                <a href={s.source.url} target="_blank" rel="noreferrer">
                  {s.source.label}
                </a>
              )}
            </li>
          ))}
        </ol>
        {report.positives.length > 0 && (
          <>
            <h3>Looking good</h3>
            <ul>
              {report.positives.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </>
        )}
        <p className="disclaimer">{report.disclaimer}</p>
      </section>

      <section className="card">
        <h2>All metrics</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Metric</th>
                <th>Average</th>
                <th>Spread (SD)</th>
                <th>Left</th>
                <th>Right</th>
              </tr>
            </thead>
            <tbody>
              {TABLE.map((key) => {
                const m = metrics[key];
                if (!m) return null;
                const d = digitsFor(m);
                return (
                  <tr key={key}>
                    <td>
                      {m.label} <span className="muted">({m.unit})</span>
                    </td>
                    <td>{fmt(m.mean, d)}</td>
                    <td>{fmt(m.sd, d)}</td>
                    <td>{fmt(perSide.left[key]?.mean, d)}</td>
                    <td>{fmt(perSide.right[key]?.mean, d)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="muted">
          Left and right come from a side view, so the far leg is tracked less accurately. Ranges used for coaching are
          provisional until the validation study is done.
        </p>
      </section>

      <div className="actions">
        <button onClick={onReset}>Analyze another video</button>
        <button className="secondary" onClick={exportJson}>
          Save report (JSON)
        </button>
      </div>
    </>
  );
}
