/**
 * Run the analysis on a keypoints file produced by python/extract_keypoints.py.
 *
 *   npm run analyze -- keypoints.json --height 175
 */
import { readFileSync } from "node:fs";
import { analyzeRun } from "./analyze.js";
import { coach } from "./coach.js";
import type { PoseFrame } from "./types.js";

interface KeypointFile {
  width: number;
  height: number;
  fps: number;
  frames: PoseFrame[];
}

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const heightIdx = args.indexOf("--height");
const heightCm = heightIdx >= 0 ? Number(args[heightIdx + 1]) : NaN;
const asJson = args.includes("--json");

if (!file || !Number.isFinite(heightCm)) {
  console.error("Usage: npm run analyze -- <keypoints.json> --height <cm> [--json]");
  process.exit(1);
}

const data = JSON.parse(readFileSync(file, "utf8")) as KeypointFile;
const result = analyzeRun(data.frames, {
  heightCm,
  frameWidth: data.width,
  frameHeight: data.height,
});
const report = coach(result);

if (asJson) {
  console.log(JSON.stringify({ result, report }, null, 2));
} else {
  console.log(`Clip: ${result.durationS.toFixed(1)} s at ${Math.round(result.fps)} fps, quality ${(result.quality.score * 100).toFixed(0)}%`);
  console.log(`Contacts detected: ${result.contacts.length}\n`);
  for (const m of Object.values(result.metrics)) {
    if (!m) continue;
    console.log(`${m.label.padEnd(34)} ${m.mean.toFixed(1).padStart(7)} ${m.unit.padEnd(14)} (sd ${m.sd.toFixed(1)}, n ${m.n})`);
  }
  if (result.warnings.length) console.log(`\nWarnings:\n- ${result.warnings.join("\n- ")}`);
  console.log("\nSuggestions:");
  if (report.retakeReason) console.log(`- Retake: ${report.retakeReason}`);
  for (const s of report.suggestions) console.log(`- ${s.title} [${s.evidence}]: ${s.observed} ${s.detail}`);
  for (const p of report.positives) console.log(`+ ${p}`);
}
