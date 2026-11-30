import { describe, expect, it } from "vitest";
import { RANGES, analyzeRun, contactsToCsv, rangeFor, rate, rateResult, summaryToCsv } from "../src/index.js";
import { FRAME_H, FRAME_W, syntheticRun } from "./synthetic.js";

describe("ranges", () => {
  it("bands cover the whole axis with no gaps or overlaps", () => {
    for (const r of RANGES) {
      for (let i = 1; i < r.bands.length; i++) expect(r.bands[i]!.from).toBe(r.bands[i - 1]!.to);
      expect(r.bands[0]!.from).toBe(-Infinity);
      expect(r.bands.at(-1)!.to).toBe(Infinity);
    }
  });

  it("rates cadence against Garmin percentile bands", () => {
    const cadence = rangeFor("cadence")!;
    expect(rate(cadence, 170)).toBe("good");
    expect(rate(cadence, 163)).toBe("good");
    expect(rate(cadence, 158)).toBe("watch");
    expect(rate(cadence, 148)).toBe("flag");
  });

  it("rates both sides of a middle-is-best metric", () => {
    const lean = rangeFor("trunkLean")!;
    expect(rate(lean, 6)).toBe("good");
    expect(rate(lean, 1)).toBe("watch");
    expect(rate(lean, 14)).toBe("watch");
    expect(rate(lean, 20)).toBe("flag");
  });

  it("rates a whole result", () => {
    const rated = rateResult(analyzeRun(syntheticRun(), { heightCm: 175, frameWidth: FRAME_W, frameHeight: FRAME_H }));
    expect(rated.find((r) => r.range.key === "cadence")?.status).toBe("good");
    expect(rated.find((r) => r.range.key === "verticalOscillation")?.status).toBe("good");
  });
});

describe("export", () => {
  const result = analyzeRun(syntheticRun(), { heightCm: 175, frameWidth: FRAME_W, frameHeight: FRAME_H });

  it("writes one CSV row per contact", () => {
    const lines = contactsToCsv(result).trim().split("\n");
    expect(lines[0]).toMatch(/^side,icTime,toTime,groundContactTimeMs/);
    expect(lines).toHaveLength(result.contacts.length + 1);
  });

  it("writes a summary CSV", () => {
    const csv = summaryToCsv(result);
    expect(csv).toMatch(/^metric,unit,mean/);
    expect(csv).toContain("cadence,steps/min,");
  });
});
