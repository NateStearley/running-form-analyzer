/**
 * Reference ranges used to colour metrics green / amber / red.
 *
 * There is no research-backed "correct" value for any of these metrics. Two
 * kinds of range are used, and the UI says which:
 *
 * - "population": where a value sits among other runners. Cadence, ground
 *   contact time and vertical oscillation use Garmin's published percentile
 *   bands (green = 30th percentile and better, amber = 5th to 29th,
 *   red = below the 5th). Garmin notes these depend on experience, speed and
 *   height.
 * - "provisional": no published norm exists; the cut-offs are this app's
 *   working thresholds from the tech spec, to be replaced after validation.
 */
import type { AnalysisResult, MetricKey } from "./types.js";

export type RangeStatus = "good" | "watch" | "flag";

export interface Source {
  label: string;
  url: string;
}

export interface MetricRange {
  key: MetricKey | "contactAsymmetry";
  /** Plain-language name for people who have not read the studies. */
  name: string;
  unit: string;
  /** One sentence on what the number means. */
  meaning: string;
  /** The green range in words, e.g. "163 steps/min or more". */
  typical: string;
  /** Which direction is generally better, for wording only. */
  better: "higher" | "lower" | "middle";
  /** Ordered, non-overlapping bands covering the whole axis. */
  bands: { from: number; to: number; status: RangeStatus }[];
  /** Axis drawn in the UI. Values outside are pinned to the edge. */
  scale: [number, number];
  basis: "population" | "provisional";
  caveat?: string;
  source?: Source;
  digits: number;
}

const GARMIN: Source = {
  label: "Garmin running dynamics percentiles",
  url: "https://www8.garmin.com/manuals/webhelp/epix/EN-AU/GUID-2C73735B-C792-412D-AA92-706A8647DD77.html",
};

const SPEED_CAVEAT = "Running faster raises cadence and shortens contact time, so compare runs at a similar pace.";

const INF = Number.POSITIVE_INFINITY;

export const RANGES: MetricRange[] = [
  {
    key: "cadence",
    typical: "163 steps/min or more",
    name: "Step rate",
    unit: "steps/min",
    meaning: "How many steps you take each minute. Quicker steps are usually shorter and land closer under you.",
    better: "higher",
    bands: [
      { from: -INF, to: 151, status: "flag" },
      { from: 151, to: 163, status: "watch" },
      { from: 163, to: INF, status: "good" },
    ],
    scale: [140, 195],
    basis: "population",
    caveat: `${SPEED_CAVEAT} There is no single ideal: elite runners range from about 155 to over 200.`,
    source: GARMIN,
    digits: 0,
  },
  {
    key: "groundContactTime",
    typical: "272 ms or less",
    name: "Time on the ground",
    unit: "ms",
    meaning: "How long each foot stays on the ground per step, in thousandths of a second.",
    better: "lower",
    bands: [
      { from: -INF, to: 273, status: "good" },
      { from: 273, to: 306, status: "watch" },
      { from: 306, to: INF, status: "flag" },
    ],
    scale: [180, 340],
    basis: "population",
    caveat: `${SPEED_CAVEAT} On its own it has little link to running efficiency.`,
    source: GARMIN,
    digits: 0,
  },
  {
    key: "verticalOscillation",
    typical: "10.0 cm or less",
    name: "Bounce",
    unit: "cm",
    meaning: "How far your hips rise and fall with each stride. Less bounce means more energy goes forward.",
    better: "lower",
    bands: [
      { from: -INF, to: 10.1, status: "good" },
      { from: 10.1, to: 11.9, status: "watch" },
      { from: 11.9, to: INF, status: "flag" },
    ],
    scale: [5, 14],
    basis: "population",
    caveat: "Taller runners bounce slightly more. Measured at the hips from video, so treat it as an estimate.",
    source: GARMIN,
    digits: 1,
  },
  {
    key: "overstride",
    typical: "under 12% of leg length",
    name: "Reaching ahead",
    unit: "% of leg",
    meaning: "How far ahead of your hips your foot lands. Landing far ahead acts like a brake on every step.",
    better: "lower",
    bands: [
      { from: -INF, to: 12, status: "good" },
      { from: 12, to: 20, status: "watch" },
      { from: 20, to: INF, status: "flag" },
    ],
    scale: [0, 35],
    basis: "provisional",
    caveat: "No published norm exists. These cut-offs are this app's working thresholds until validated.",
    digits: 0,
  },
  {
    key: "shankAngleAtContact",
    typical: "under 8° forward",
    name: "Shin angle at landing",
    unit: "deg",
    meaning: "How far your shin tilts forward when your foot lands. Closer to upright usually means less braking.",
    better: "lower",
    bands: [
      { from: -INF, to: 8, status: "good" },
      { from: 8, to: 15, status: "watch" },
      { from: 15, to: INF, status: "flag" },
    ],
    scale: [-10, 25],
    basis: "provisional",
    caveat: "No published norm exists. Sensitive to camera angle: film exactly side-on.",
    digits: 0,
  },
  {
    key: "trunkLean",
    typical: "2° to 12° forward",
    name: "Body lean",
    unit: "deg",
    meaning: "How far your upper body tilts forward from upright. A slight forward lean is typical.",
    better: "middle",
    bands: [
      { from: -INF, to: -2, status: "flag" },
      { from: -2, to: 2, status: "watch" },
      { from: 2, to: 12, status: "good" },
      { from: 12, to: 16, status: "watch" },
      { from: 16, to: INF, status: "flag" },
    ],
    scale: [-5, 20],
    basis: "provisional",
    caveat: "Research on ideal lean is limited; treat this as a rough guide.",
    digits: 0,
  },
  {
    key: "contactAsymmetry",
    typical: "under 5% difference",
    name: "Left/right balance",
    unit: "% difference",
    meaning: "How different your left and right legs are in time on the ground. Small differences are normal.",
    better: "lower",
    bands: [
      { from: -INF, to: 5, status: "good" },
      { from: 5, to: 10, status: "watch" },
      { from: 10, to: INF, status: "flag" },
    ],
    scale: [0, 20],
    basis: "provisional",
    caveat: "The far leg is harder to track from the side, which can exaggerate differences.",
    digits: 0,
  },
];

export const STATUS_LABEL: Record<RangeStatus, string> = {
  good: "Typical",
  watch: "Worth a look",
  flag: "Outside typical",
};

export function rangeFor(key: MetricRange["key"]): MetricRange | undefined {
  return RANGES.find((r) => r.key === key);
}

/** Bands are [from, to); the value is rounded to display precision first, so what is shown is what is rated. */
export function rate(range: MetricRange, value: number): RangeStatus {
  const f = 10 ** range.digits;
  const v = Math.round(value * f) / f;
  const band = range.bands.find((b) => v >= b.from && v < b.to);
  return band?.status ?? "flag";
}

export interface RatedMetric {
  range: MetricRange;
  value: number;
  status: RangeStatus;
}

/** Every metric that has a reference range and a value, in display order. */
export function rateResult(result: AnalysisResult): RatedMetric[] {
  const out: RatedMetric[] = [];
  for (const range of RANGES) {
    const value =
      range.key === "contactAsymmetry" ? result.asymmetryPct.groundContactTime : result.metrics[range.key]?.mean;
    if (value === undefined || !Number.isFinite(value)) continue;
    out.push({ range, value, status: rate(range, value) });
  }
  return out;
}
