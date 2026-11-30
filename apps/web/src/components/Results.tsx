import { STATUS_LABEL, rateResult, type AnalysisResult, type CoachingReport, type RangeStatus, type RatedMetric } from "@rfa/core";
import { ExportPanel } from "./ExportPanel";
import { RangeBar } from "./RangeBar";

const ORDER: Record<RangeStatus, number> = { flag: 0, watch: 1, good: 2 };

function StatusPill({ status }: { status: RangeStatus }) {
  return <span className={`pill ${status}`}>{STATUS_LABEL[status]}</span>;
}

function MetricCard({ item }: { item: RatedMetric }) {
  const { range, value, status } = item;
  return (
    <article className={`metric ${status}`}>
      <header className="metric-head">
        <h3>{range.name}</h3>
        <StatusPill status={status} />
      </header>
      <p className="metric-value">
        <strong>{range.digits ? value.toFixed(1) : Math.round(value)}</strong> <span>{range.unit}</span>
      </p>
      <RangeBar range={range} value={value} />
      <p className="metric-typical">
        Typical: {range.typical}
      </p>
      <p className="metric-meaning">{range.meaning}</p>
      <details className="why">
        <summary>About this range</summary>
        <p>
          {range.basis === "population" ? (
            <>
              Green covers roughly the middle and better 70% of runners; amber the next 25%; red the last 5%. Based on{" "}
              <a href={range.source!.url} target="_blank" rel="noreferrer">
                {range.source!.label}
              </a>
              .
            </>
          ) : (
            <>This is a provisional range set by this app, not a published standard.</>
          )}{" "}
          {range.caveat}
        </p>
      </details>
    </article>
  );
}

interface Props {
  result: AnalysisResult;
  report: CoachingReport;
  fileName: string;
  onReset: () => void;
}

export function Results({ result, report, fileName, onReset }: Props) {
  const rated = rateResult(result).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
  const count = (s: RangeStatus) => rated.filter((r) => r.status === s).length;
  const toWork = count("flag") + count("watch");

  const headline = report.retakeReason
    ? "We need a clearer video"
    : toWork === 0
      ? "Your form looks typical across the board"
      : `${toWork} of ${rated.length} measurements could be better`;

  return (
    <>
      <section className="card summary">
        <h2>{headline}</h2>
        {!report.retakeReason && (
          <ul className="tally" aria-label="Summary">
            <li className="good">
              <span className="dot" /> {count("good")} typical
            </li>
            <li className="watch">
              <span className="dot" /> {count("watch")} worth a look
            </li>
            <li className="flag">
              <span className="dot" /> {count("flag")} outside typical
            </li>
          </ul>
        )}
        {report.retakeReason && <p>{report.retakeReason}</p>}
        {result.warnings.map((w) => (
          <p key={w} className="note">
            {w}
          </p>
        ))}
      </section>

      {report.suggestions.length > 0 && (
        <section>
          <h2 className="section-title">What to try</h2>
          {report.suggestions.map((s, i) => (
            <article key={s.id} className={`card suggestion ${s.status ?? "watch"}`}>
              <p className="eyebrow">Tip {i + 1}</p>
              <h3>{s.title}</h3>
              <p className="observed">{s.observed}</p>
              <p>
                <strong>Try this:</strong> {s.detail}
              </p>
              <details className="why">
                <summary>Why?</summary>
                <p>
                  Evidence: <strong>{s.evidence}</strong>.{" "}
                  {s.evidence === "moderate"
                    ? "Lab studies show the effect, but long-term injury benefits are not proven."
                    : s.evidence === "mixed"
                      ? "Studies disagree, so treat this as something to experiment with."
                      : "There is little research on this, so treat it as a rough guide."}{" "}
                  {s.source && (
                    <a href={s.source.url} target="_blank" rel="noreferrer">
                      {s.source.label}
                    </a>
                  )}
                </p>
              </details>
            </article>
          ))}
        </section>
      )}

      {rated.length > 0 && (
        <section>
          <h2 className="section-title">Your measurements</h2>
          <div className="metrics">
            {rated.map((item) => (
              <MetricCard key={item.range.key} item={item} />
            ))}
          </div>
          <p className="footnote">
            Colours compare you with other recreational runners. They are not a diagnosis, and many good runners sit outside
            typical on one measure.
          </p>
        </section>
      )}

      {report.positives.length > 0 && (
        <section className="card positives">
          <h2>Going well</h2>
          <ul>
            {report.positives.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      )}

      <p className="disclaimer">{report.disclaimer}</p>

      <div className="actions">
        <button onClick={onReset}>Analyze another video</button>
        <ExportPanel result={result} report={report} fileName={fileName} />
      </div>
    </>
  );
}
