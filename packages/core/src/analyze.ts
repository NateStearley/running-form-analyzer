import {
  footAngle,
  kneeFlexion,
  midpoint,
  distance,
  tiltFromVertical,
  trunkLean,
  type Point,
} from "./geometry.js";
import { describe, fillGaps, findPeaks, findTroughs, median, smooth } from "./signal.js";
import {
  KP,
  type AnalysisResult,
  type AnalyzeOptions,
  type ContactRecord,
  type FootStrike,
  type MetricKey,
  type MetricSummary,
  type PoseFrame,
  type Side,
} from "./types.js";

/**
 * Thigh + shank length as a share of standing height (Winter, Biomechanics and
 * Motor Control of Human Movement: thigh 0.245 H, leg 0.246 H).
 */
const LEG_LENGTH_RATIO = 0.491;

/**
 * Foot-strike angle thresholds (degrees, toe-up positive). Approximate values
 * adapted from Altman & Davis (2012); BlazePose heel/toe points sit on the shoe,
 * so these need checking against labelled clips.
 */
const REARFOOT_MIN_DEG = 8;
const FOREFOOT_MAX_DEG = -1.6;

const METRIC_META: Record<MetricKey, { label: string; unit: string }> = {
  cadence: { label: "Cadence", unit: "steps/min" },
  groundContactTime: { label: "Ground contact time", unit: "ms" },
  flightTime: { label: "Flight time", unit: "ms" },
  dutyFactor: { label: "Duty factor", unit: "%" },
  strideTime: { label: "Stride time", unit: "ms" },
  overstride: { label: "Overstride (ankle ahead of hip)", unit: "% leg length" },
  overstrideCm: { label: "Overstride distance", unit: "cm" },
  shankAngleAtContact: { label: "Shank angle at contact", unit: "deg" },
  kneeFlexionAtContact: { label: "Knee flexion at contact", unit: "deg" },
  peakKneeFlexionStance: { label: "Peak knee flexion in stance", unit: "deg" },
  footStrikeAngle: { label: "Foot angle at contact", unit: "deg" },
  trunkLean: { label: "Trunk lean", unit: "deg" },
  verticalOscillation: { label: "Vertical oscillation", unit: "cm" },
};

interface SideSeries {
  hip: Point[];
  knee: Point[];
  ankle: Point[];
  heel: Point[];
  toe: Point[];
}

const SIDE_INDICES: Record<Side, { hip: number; knee: number; ankle: number; heel: number; toe: number; shoulder: number }> = {
  left: {
    shoulder: KP.leftShoulder,
    hip: KP.leftHip,
    knee: KP.leftKnee,
    ankle: KP.leftAnkle,
    heel: KP.leftHeel,
    toe: KP.leftFootIndex,
  },
  right: {
    shoulder: KP.rightShoulder,
    hip: KP.rightHip,
    knee: KP.rightKnee,
    ankle: KP.rightAnkle,
    heel: KP.rightHeel,
    toe: KP.rightFootIndex,
  },
};

const REQUIRED = Object.values(SIDE_INDICES).flatMap((s) => Object.values(s));

function summarize(key: MetricKey, values: number[]): MetricSummary | undefined {
  const d = describe(values);
  if (!d) return undefined;
  return { ...METRIC_META[key], ...d };
}

function pct(a: number, b: number): number {
  return (Math.abs(a - b) / ((a + b) / 2)) * 100;
}

/**
 * Turn a sequence of pose frames from a side-view running clip into gait metrics.
 *
 * Gait events follow Zeni et al. (2008, Gait & Posture): initial contact is the
 * moment the heel is furthest ahead of the pelvis, toe-off the moment the toe is
 * furthest behind it. This works for treadmill and overground clips because it
 * is relative to the body, not the ground.
 */
export function analyzeRun(frames: PoseFrame[], options: AnalyzeOptions): AnalysisResult {
  const {
    heightCm,
    frameWidth,
    frameHeight,
    minVisibility = 0.5,
    cutoffHz = 12,
    eventCutoffHz = 25,
    maxGapFrames = 5,
  } = options;

  if (frames.length < 30) {
    throw new Error("Clip too short: need at least 30 frames of pose data.");
  }

  const times = frames.map((f) => f.t);
  const dts = times.slice(1).map((t, i) => t - times[i]!);
  const fps = 1 / median(dts);
  const durationS = times[times.length - 1]! - times[0]!;
  const warnings: string[] = [];

  // Quality: share of frames where every required keypoint is visible.
  let usableFrames = 0;
  for (const f of frames) {
    if (f.keypoints && REQUIRED.every((i) => (f.keypoints![i]?.visibility ?? 0) >= minVisibility)) {
      usableFrames++;
    }
  }
  const qualityScore = usableFrames / frames.length;

  // Build, gap-fill and smooth one pixel-space series per keypoint axis.
  const series = (index: number, axis: "x" | "y", cutoff = cutoffHz): number[] => {
    const scale = axis === "x" ? frameWidth : frameHeight;
    const raw = frames.map((f) => {
      const kp = f.keypoints?.[index];
      return kp && kp.visibility >= minVisibility ? kp[axis] * scale : NaN;
    });
    return smooth(fillGaps(raw, maxGapFrames), cutoff, fps);
  };
  const points = (index: number, dir: number, cutoff = cutoffHz): Point[] => {
    const xs = series(index, "x", cutoff);
    const ys = series(index, "y", cutoff);
    return xs.map((x, i) => ({ x: x * dir, y: ys[i]! }));
  };

  // Running direction: toes point the way the runner is going.
  const toeMinusHeel: number[] = [];
  for (const side of ["left", "right"] as const) {
    const idx = SIDE_INDICES[side];
    const tx = series(idx.toe, "x");
    const hx = series(idx.heel, "x");
    tx.forEach((x, i) => toeMinusHeel.push(x - hx[i]!));
  }
  const direction: 1 | -1 = median(toeMinusHeel) >= 0 ? 1 : -1;

  const sides: Record<Side, SideSeries> = {
    left: {
      hip: points(KP.leftHip, direction),
      knee: points(KP.leftKnee, direction),
      ankle: points(KP.leftAnkle, direction),
      heel: points(KP.leftHeel, direction),
      toe: points(KP.leftFootIndex, direction),
    },
    right: {
      hip: points(KP.rightHip, direction),
      knee: points(KP.rightKnee, direction),
      ankle: points(KP.rightAnkle, direction),
      heel: points(KP.rightHeel, direction),
      toe: points(KP.rightFootIndex, direction),
    },
  };
  const leftShoulder = points(KP.leftShoulder, direction);
  const rightShoulder = points(KP.rightShoulder, direction);
  const midHip = sides.left.hip.map((p, i) => midpoint(p, sides.right.hip[i]!));
  const midShoulder = leftShoulder.map((p, i) => midpoint(p, rightShoulder[i]!));

  // Scale: thigh + shank pixel length against an anthropometric share of height.
  const legLengths: number[] = [];
  for (const s of Object.values(sides)) {
    s.hip.forEach((hip, i) => legLengths.push(distance(hip, s.knee[i]!) + distance(s.knee[i]!, s.ankle[i]!)));
  }
  const legPx = median(legLengths);
  if (!Number.isFinite(legPx) || legPx <= 0) {
    throw new Error("Could not find the runner's legs in the clip.");
  }
  const cmPerPx = (heightCm * LEG_LENGTH_RATIO) / legPx;

  // Gait events per side.
  const halfWindow = Math.max(2, Math.round(0.2 * fps));
  const prominence = 0.1 * legPx;
  const events: Record<Side, { ic: number[]; to: number[] }> = {
    left: { ic: [], to: [] },
    right: { ic: [], to: [] },
  };
  // Events use a lighter filter: heavy smoothing rounds off the turning points
  // and pushes contact and toe-off apart, inflating contact time.
  const eventRightHip = points(KP.rightHip, direction, eventCutoffHz);
  const eventHip = points(KP.leftHip, direction, eventCutoffHz).map((p, i) => midpoint(p, eventRightHip[i]!));
  for (const side of ["left", "right"] as const) {
    const idx = SIDE_INDICES[side];
    const heel = points(idx.heel, direction, eventCutoffHz);
    const toe = points(idx.toe, direction, eventCutoffHz);
    const heelRel = heel.map((p, i) => p.x - eventHip[i]!.x);
    const toeRel = toe.map((p, i) => p.x - eventHip[i]!.x);
    events[side] = {
      ic: findPeaks(heelRel, halfWindow, prominence),
      to: findTroughs(toeRel, halfWindow, prominence),
    };
  }

  const classify = (angle: number): FootStrike =>
    angle >= REARFOOT_MIN_DEG ? "rearfoot" : angle <= FOREFOOT_MAX_DEG ? "forefoot" : "midfoot";

  const contacts: ContactRecord[] = [];
  for (const side of ["left", "right"] as const) {
    const other: Side = side === "left" ? "right" : "left";
    const s = sides[side];
    const { ic, to } = events[side];
    for (let k = 0; k < ic.length; k++) {
      const f = ic[k]!;
      const next = ic[k + 1];
      const toFrame = to.find((x) => x > f && (next === undefined || x < next));
      if (toFrame === undefined) continue;

      const ct = times[toFrame]! - times[f]!;
      if (ct < 0.08 || ct > 0.6) continue;

      let strideTimeMs: number | null = null;
      if (next !== undefined) {
        const st = times[next]! - times[f]!;
        if (st >= 0.4 && st <= 1.6) strideTimeMs = st * 1000;
      }

      let flightTimeMs: number | null = null;
      const otherIc = events[other].ic.find((x) => x > toFrame && (next === undefined || x < next));
      if (otherIc !== undefined) {
        const ft = times[otherIc]! - times[toFrame]!;
        if (ft >= 0 && ft <= 0.4) flightTimeMs = ft * 1000;
      }

      let peakKnee = -Infinity;
      for (let i = f; i <= toFrame; i++) {
        peakKnee = Math.max(peakKnee, kneeFlexion(s.hip[i]!, s.knee[i]!, s.ankle[i]!));
      }

      let vo: number | null = null;
      if (next !== undefined && strideTimeMs !== null) {
        const ys = midHip.slice(f, next + 1).map((p) => p.y);
        vo = (Math.max(...ys) - Math.min(...ys)) * cmPerPx;
      }

      const overstridePx = s.ankle[f]!.x - midHip[f]!.x;
      const angle = footAngle(s.heel[f]!, s.toe[f]!);

      contacts.push({
        side,
        icTime: times[f]!,
        toTime: times[toFrame]!,
        groundContactTimeMs: ct * 1000,
        strideTimeMs,
        flightTimeMs,
        dutyFactorPct: strideTimeMs ? ((ct * 1000) / strideTimeMs) * 100 : null,
        overstridePct: (overstridePx / legPx) * 100,
        overstrideCm: overstridePx * cmPerPx,
        shankAngleDeg: tiltFromVertical(s.knee[f]!, s.ankle[f]!),
        kneeFlexionAtContactDeg: kneeFlexion(s.hip[f]!, s.knee[f]!, s.ankle[f]!),
        peakKneeFlexionDeg: peakKnee,
        footStrikeAngleDeg: angle,
        footStrike: classify(angle),
        verticalOscillationCm: vo,
      });
    }
  }
  contacts.sort((a, b) => a.icTime - b.icTime);

  // Cadence from consecutive contacts on alternating feet.
  const stepCadences: number[] = [];
  for (let i = 1; i < contacts.length; i++) {
    const a = contacts[i - 1]!;
    const b = contacts[i]!;
    const dt = b.icTime - a.icTime;
    if (a.side !== b.side && dt >= 0.2 && dt <= 0.6) stepCadences.push(60 / dt);
  }

  const trunk = midHip.map((hip, i) => trunkLean(hip, midShoulder[i]!));

  const metricsFor = (cs: ContactRecord[], includeClipWide: boolean) => {
    const m: Partial<Record<MetricKey, MetricSummary>> = {};
    const put = (key: MetricKey, values: (number | null)[]) => {
      const summary = summarize(
        key,
        values.filter((v): v is number => v !== null),
      );
      if (summary) m[key] = summary;
    };
    if (includeClipWide) {
      put("cadence", stepCadences);
      put("trunkLean", trunk);
    }
    put("groundContactTime", cs.map((c) => c.groundContactTimeMs));
    put("flightTime", cs.map((c) => c.flightTimeMs));
    put("dutyFactor", cs.map((c) => c.dutyFactorPct));
    put("strideTime", cs.map((c) => c.strideTimeMs));
    put("overstride", cs.map((c) => c.overstridePct));
    put("overstrideCm", cs.map((c) => c.overstrideCm));
    put("shankAngleAtContact", cs.map((c) => c.shankAngleDeg));
    put("kneeFlexionAtContact", cs.map((c) => c.kneeFlexionAtContactDeg));
    put("peakKneeFlexionStance", cs.map((c) => c.peakKneeFlexionDeg));
    put("footStrikeAngle", cs.map((c) => c.footStrikeAngleDeg));
    put("verticalOscillation", cs.map((c) => c.verticalOscillationCm));
    return m;
  };

  const metrics = metricsFor(contacts, true);
  const perSide = {
    left: metricsFor(
      contacts.filter((c) => c.side === "left"),
      false,
    ),
    right: metricsFor(
      contacts.filter((c) => c.side === "right"),
      false,
    ),
  };

  const asymmetryPct: AnalysisResult["asymmetryPct"] = {};
  for (const key of ["groundContactTime", "strideTime", "peakKneeFlexionStance"] as const) {
    const l = perSide.left[key];
    const r = perSide.right[key];
    if (l && r && l.n >= 2 && r.n >= 2) asymmetryPct[key] = pct(l.mean, r.mean);
  }

  const footStrikeCounts: Record<FootStrike, number> = { rearfoot: 0, midfoot: 0, forefoot: 0 };
  contacts.forEach((c) => footStrikeCounts[c.footStrike]++);

  if (qualityScore < 0.7) {
    warnings.push("Many frames are missing body points. Check lighting, framing and that the whole body is visible.");
  }
  if (contacts.length < 6) {
    warnings.push("Fewer than 6 foot contacts were detected. Record at least 10 seconds of steady running.");
  }
  if (fps < 50) {
    warnings.push(
      `Video is about ${Math.round(fps)} fps. Contact and flight times are only accurate to about ${Math.round(1000 / fps)} ms; record at 60 fps or more.`,
    );
  }

  return {
    fps,
    durationS,
    direction,
    cmPerPx,
    quality: { score: qualityScore, usableFrames, totalFrames: frames.length },
    metrics,
    perSide,
    asymmetryPct,
    footStrikeCounts,
    contacts,
    warnings,
  };
}
