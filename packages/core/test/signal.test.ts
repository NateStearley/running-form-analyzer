import { describe, expect, it } from "vitest";
import { describe as stats, fillGaps, findPeaks, smooth } from "../src/signal.js";
import { angleAt, kneeFlexion, trunkLean } from "../src/geometry.js";

describe("fillGaps", () => {
  it("fills short gaps linearly and leaves long ones", () => {
    expect(fillGaps([0, NaN, NaN, 3], 2)).toEqual([0, 1, 2, 3]);
    const long = fillGaps([0, NaN, NaN, NaN, 4], 2);
    expect(Number.isNaN(long[2]!)).toBe(true);
  });

  it("does not extrapolate at the edges", () => {
    const out = fillGaps([NaN, 1, 2, NaN], 3);
    expect(Number.isNaN(out[0]!)).toBe(true);
    expect(Number.isNaN(out[3]!)).toBe(true);
  });
});

describe("smooth", () => {
  const fs = 120;
  const sine = Array.from({ length: 600 }, (_, i) => Math.sin((2 * Math.PI * 1.5 * i) / fs));

  it("keeps a slow signal without phase lag", () => {
    const out = smooth(sine, 12, fs);
    for (let i = 60; i < 540; i++) expect(out[i]!).toBeCloseTo(sine[i]!, 2);
  });

  it("removes high-frequency noise", () => {
    const noisy = sine.map((v, i) => v + 0.2 * Math.sin((2 * Math.PI * 40 * i) / fs));
    const out = smooth(noisy, 12, fs);
    const err = out.slice(60, 540).reduce((a, v, i) => a + Math.abs(v - sine[i + 60]!), 0) / 480;
    expect(err).toBeLessThan(0.02);
  });
});

describe("findPeaks", () => {
  it("finds one index per peak, ignoring the edges", () => {
    const fs = 100;
    const wave = Array.from({ length: 500 }, (_, i) => Math.sin((2 * Math.PI * 2 * i) / fs));
    const peaks = findPeaks(wave, 10, 0.5);
    // True peaks sit at 12.5, 62.5, ...; either neighbouring sample is fine.
    expect(peaks).toHaveLength(10);
    peaks.forEach((p, k) => expect(Math.abs(p - (12.5 + 50 * k))).toBeLessThanOrEqual(0.5));
  });
});

describe("geometry", () => {
  it("computes joint angles", () => {
    expect(angleAt({ x: 0, y: 1 }, { x: 0, y: 0 }, { x: 1, y: 0 })).toBeCloseTo(90);
    expect(kneeFlexion({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 })).toBeCloseTo(0);
    expect(trunkLean({ x: 0, y: 10 }, { x: 1, y: 0 })).toBeGreaterThan(0);
  });

  it("summarizes values", () => {
    expect(stats([1, 2, 3, NaN])).toMatchObject({ mean: 2, median: 2, n: 3, min: 1, max: 3 });
  });
});
