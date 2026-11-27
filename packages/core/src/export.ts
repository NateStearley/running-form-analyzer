/** Serialize results for other systems (spreadsheets, coaching platforms, APIs). */
import type { AnalysisResult, CoachingReport, ContactRecord } from "./types.js";

const CONTACT_COLUMNS: (keyof ContactRecord)[] = [
  "side",
  "icTime",
  "toTime",
  "groundContactTimeMs",
  "strideTimeMs",
  "flightTimeMs",
  "dutyFactorPct",
  "overstridePct",
  "overstrideCm",
  "shankAngleDeg",
  "kneeFlexionAtContactDeg",
  "peakKneeFlexionDeg",
  "footStrikeAngleDeg",
  "footStrike",
  "verticalOscillationCm",
];

const cell = (v: unknown) => {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return Number.isFinite(v) ? String(Math.round(v * 1000) / 1000) : "";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per foot contact, with a header row. */
export function contactsToCsv(result: AnalysisResult): string {
  const rows = [CONTACT_COLUMNS.join(",")];
  for (const c of result.contacts) rows.push(CONTACT_COLUMNS.map((k) => cell(c[k])).join(","));
  return rows.join("\n") + "\n";
}

/** One row per metric: clip-wide summary plus left and right means. */
export function summaryToCsv(result: AnalysisResult): string {
  const rows = ["metric,unit,mean,median,sd,min,max,n,left_mean,right_mean"];
  for (const [key, m] of Object.entries(result.metrics)) {
    if (!m) continue;
    const k = key as keyof typeof result.metrics;
    rows.push(
      [key, m.unit, m.mean, m.median, m.sd, m.min, m.max, m.n, result.perSide.left[k]?.mean, result.perSide.right[k]?.mean]
        .map(cell)
        .join(","),
    );
  }
  return rows.join("\n") + "\n";
}

export function toJson(result: AnalysisResult, report: CoachingReport, meta: Record<string, unknown> = {}): string {
  return JSON.stringify({ schema: "running-form-analyzer/v1", ...meta, result, report }, null, 2);
}
