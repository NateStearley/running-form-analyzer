import { useState } from "react";
import { contactsToCsv, summaryToCsv, toJson, type AnalysisResult, type CoachingReport } from "@rfa/core";

function download(text: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Full numbers live only here, as files for spreadsheets or other systems. */
export function ExportPanel({ result, report, fileName }: { result: AnalysisResult; report: CoachingReport; fileName: string }) {
  const [open, setOpen] = useState(false);
  const stamp = new Date().toISOString().slice(0, 10);

  if (!open) {
    return (
      <button className="secondary" onClick={() => setOpen(true)}>
        Export data
      </button>
    );
  }

  return (
    <section className="card export" aria-label="Export data">
      <h2>Export data</h2>
      <p className="muted">Download the full measurements to use in a spreadsheet, coaching platform or another app.</p>
      <div className="export-options">
        <button className="secondary" onClick={() => download(summaryToCsv(result), `running-form-summary-${stamp}.csv`, "text/csv")}>
          Summary (CSV)
          <small>One row per measurement, with left and right</small>
        </button>
        <button className="secondary" onClick={() => download(contactsToCsv(result), `running-form-steps-${stamp}.csv`, "text/csv")}>
          Every step (CSV)
          <small>One row per foot contact</small>
        </button>
        <button
          className="secondary"
          onClick={() =>
            download(toJson(result, report, { exportedAt: new Date().toISOString(), source: fileName }), `running-form-${stamp}.json`, "application/json")
          }
        >
          Everything (JSON)
          <small>For developers and APIs</small>
        </button>
      </div>
      <button className="link" onClick={() => setOpen(false)}>
        Close
      </button>
    </section>
  );
}
