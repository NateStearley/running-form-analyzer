import { describe, expect, it } from "vitest";
import { analyzeRun, coach } from "../src/index.js";
import { FRAME_H, FRAME_W, syntheticRun } from "./synthetic.js";

const opts = { heightCm: 175, frameWidth: FRAME_W, frameHeight: FRAME_H };

describe("analyzeRun on a clean synthetic runner", () => {
  const result = analyzeRun(syntheticRun(), opts);
  const m = result.metrics;

  it("recovers frame rate and scale", () => {
    expect(result.fps).toBeCloseTo(120, 0);
    expect(result.cmPerPx).toBeCloseTo(1 / 3, 2);
    expect(result.direction).toBe(1);
    expect(result.quality.score).toBe(1);
  });

  it("finds every foot contact", () => {
    // 10 s at 170 steps/min is about 28 steps; edge contacts are skipped.
    expect(result.contacts.length).toBeGreaterThanOrEqual(24);
    expect(result.contacts.filter((c) => c.side === "left").length).toBeGreaterThanOrEqual(12);
  });

  it("measures temporal metrics", () => {
    expect(m.cadence!.mean).toBeCloseTo(170, 0);
    // True values: contact 250 ms, flight 103 ms, duty factor 35.4%. The
    // synthetic foot path has sharp turning points, so filtering stretches
    // contact by roughly 2 to 3 frames; real-video bias must come from validation.
    expect(m.groundContactTime!.mean).toBeGreaterThan(245);
    expect(m.groundContactTime!.mean).toBeLessThan(280);
    expect(m.flightTime!.mean).toBeGreaterThan(75);
    expect(m.flightTime!.mean).toBeLessThan(110);
    expect(m.dutyFactor!.mean).toBeGreaterThan(34);
    expect(m.dutyFactor!.mean).toBeLessThan(40);
  });

  it("measures spatial metrics", () => {
    expect(m.overstride!.mean).toBeGreaterThan(13);
    expect(m.overstride!.mean).toBeLessThan(17);
    expect(m.verticalOscillation!.mean).toBeGreaterThan(5.5);
    expect(m.verticalOscillation!.mean).toBeLessThan(6.5);
    expect(m.trunkLean!.mean).toBeCloseTo(6, 0);
    // The synthetic leg is not anatomically tuned, so only check it is computed.
    expect(Number.isFinite(m.shankAngleAtContact!.mean)).toBe(true);
    expect(m.kneeFlexionAtContact!.mean).toBeGreaterThan(0);
  });

  it("classifies a flat foot as midfoot", () => {
    expect(result.footStrikeCounts.midfoot).toBe(result.contacts.length);
  });

  it("reports no meaningful asymmetry", () => {
    expect(result.asymmetryPct.groundContactTime!).toBeLessThan(3);
  });
});

describe("analyzeRun robustness", () => {
  it("handles a runner moving right to left", () => {
    const result = analyzeRun(syntheticRun({ direction: -1 }), opts);
    expect(result.direction).toBe(-1);
    expect(result.metrics.cadence!.mean).toBeCloseTo(170, 0);
    expect(result.metrics.overstride!.mean).toBeGreaterThan(13);
  });

  it("tolerates keypoint noise and dropped frames", () => {
    const result = analyzeRun(syntheticRun({ noisePx: 2, dropRate: 0.03, seed: 7 }), opts);
    expect(Math.abs(result.metrics.cadence!.mean - 170)).toBeLessThan(3);
    expect(Math.abs(result.metrics.groundContactTime!.mean - 250)).toBeLessThan(40);
  });

  it("warns about low frame rates", () => {
    const result = analyzeRun(syntheticRun({ fps: 30 }), opts);
    expect(result.warnings.some((w) => w.includes("fps"))).toBe(true);
    expect(Math.abs(result.metrics.cadence!.mean - 170)).toBeLessThan(4);
  });

  it("rejects clips that are too short", () => {
    expect(() => analyzeRun(syntheticRun({ durationS: 0.1 }), opts)).toThrow(/too short/);
  });
});

describe("coach", () => {
  it("suggests cadence and landing changes for a slow, overstriding runner", () => {
    const result = analyzeRun(syntheticRun({ cadence: 155, landingAheadRatio: 0.25, contactTimeS: 0.28 }), opts);
    const report = coach(result);
    const ids = report.suggestions.map((s) => s.id);
    expect(ids).toContain("raise-cadence");
    expect(ids).toContain("reduce-overstride");
    expect(report.suggestions.length).toBeLessThanOrEqual(3);
  });

  it("has little to say about a typical runner", () => {
    const report = coach(analyzeRun(syntheticRun(), opts));
    expect(report.suggestions.map((s) => s.id)).not.toContain("raise-cadence");
    expect(report.positives.length).toBeGreaterThan(0);
  });

  it("asks for a retake when tracking is poor", () => {
    const result = analyzeRun(syntheticRun({ dropRate: 0.5, seed: 3 }), opts);
    const report = coach(result);
    expect(report.retakeReason).toBeDefined();
    expect(report.suggestions).toHaveLength(0);
  });
});
