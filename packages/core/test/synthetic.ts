/**
 * Synthetic side-view runner with known gait parameters, used to check that
 * the pipeline recovers what was put in.
 */
import { KEYPOINT_COUNT, KP, type Keypoint, type PoseFrame } from "../src/types.js";

export interface SyntheticOptions {
  heightCm?: number;
  pxPerCm?: number;
  fps?: number;
  durationS?: number;
  cadence?: number;
  contactTimeS?: number;
  /** Ankle ahead of hip at contact, as a share of leg length. */
  landingAheadRatio?: number;
  /** Total hip rise and fall per step, in cm. */
  verticalOscillationCm?: number;
  trunkLeanDeg?: number;
  /** +1 runs toward the right of the frame, -1 toward the left. */
  direction?: 1 | -1;
  /** Gaussian noise on every keypoint, in pixels. */
  noisePx?: number;
  /** Share of frames with no detection. */
  dropRate?: number;
  seed?: number;
}

export const FRAME_W = 1920;
export const FRAME_H = 1080;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

export function syntheticRun(opts: SyntheticOptions = {}): PoseFrame[] {
  const {
    heightCm = 175,
    pxPerCm = 3,
    fps = 120,
    durationS = 10,
    cadence = 170,
    contactTimeS = 0.25,
    landingAheadRatio = 0.15,
    verticalOscillationCm = 6,
    trunkLeanDeg = 6,
    direction = 1,
    noisePx = 0,
    dropRate = 0,
    seed = 1,
  } = opts;

  const rand = rng(seed);
  const gauss = () => {
    const u = Math.max(rand(), 1e-12);
    const v = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const thigh = 0.245 * heightCm * pxPerCm;
  const shank = 0.246 * heightCm * pxPerCm;
  const leg = thigh + shank;
  const trunk = 0.3 * heightCm * pxPerCm;
  const groundY = 1000;
  const hipX = FRAME_W / 2;
  const stepT = 60 / cadence;
  const strideT = 2 * stepT;
  const duty = contactTimeS / strideT;
  const front = landingAheadRatio * leg;
  const back = 0.45 * leg;
  const lift = 0.25 * leg;
  const voAmp = (verticalOscillationCm * pxPerCm) / 2;
  const lean = (trunkLeanDeg * Math.PI) / 180;

  const footRel = (t: number, offset: number) => {
    const p = ((((t - offset) / strideT) % 1) + 1) % 1;
    if (p < duty) return { x: front - (front + back) * (p / duty), lift: 0 };
    const u = (p - duty) / (1 - duty);
    return { x: -back + (front + back) * ((1 - Math.cos(Math.PI * u)) / 2), lift: lift * Math.sin(Math.PI * u) };
  };

  const knee = (hx: number, hy: number, ax: number, ay: number) => {
    const d = Math.min(Math.hypot(ax - hx, ay - hy), thigh + shank - 1e-6);
    const a = Math.acos((thigh ** 2 + d ** 2 - shank ** 2) / (2 * thigh * d));
    const theta = Math.atan2(ay - hy, ax - hx);
    return { x: hx + thigh * Math.cos(theta - a), y: hy + thigh * Math.sin(theta - a) };
  };

  const frames: PoseFrame[] = [];
  const n = Math.round(durationS * fps);
  for (let i = 0; i < n; i++) {
    const t = i / fps;
    if (rand() < dropRate) {
      frames.push({ t, keypoints: null });
      continue;
    }
    const hipY = groundY - 0.88 * leg + voAmp * Math.cos((2 * Math.PI * t) / stepT);
    const pts: { x: number; y: number }[] = Array.from({ length: KEYPOINT_COUNT }, () => ({ x: hipX, y: hipY }));

    const shoulder = { x: hipX + trunk * Math.sin(lean), y: hipY - trunk * Math.cos(lean) };
    pts[KP.leftShoulder] = shoulder;
    pts[KP.rightShoulder] = shoulder;
    pts[KP.nose] = { x: shoulder.x + 0.05 * leg, y: shoulder.y - 0.25 * leg };
    pts[KP.leftHip] = { x: hipX, y: hipY };
    pts[KP.rightHip] = { x: hipX, y: hipY };

    for (const [side, offset] of [
      ["left", 0],
      ["right", stepT],
    ] as const) {
      const f = footRel(t, offset);
      const ankle = { x: hipX + f.x, y: groundY - f.lift };
      const k = knee(hipX, hipY, ankle.x, ankle.y);
      const heel = { x: ankle.x - 0.06 * leg, y: ankle.y + 0.03 * leg };
      const toe = { x: ankle.x + 0.12 * leg, y: ankle.y + 0.03 * leg };
      if (side === "left") {
        pts[KP.leftKnee] = k;
        pts[KP.leftAnkle] = ankle;
        pts[KP.leftHeel] = heel;
        pts[KP.leftFootIndex] = toe;
      } else {
        pts[KP.rightKnee] = k;
        pts[KP.rightAnkle] = ankle;
        pts[KP.rightHeel] = heel;
        pts[KP.rightFootIndex] = toe;
      }
    }

    const keypoints: Keypoint[] = pts.map((p) => {
      const x = direction === 1 ? p.x : FRAME_W - p.x;
      return {
        x: (x + noisePx * gauss()) / FRAME_W,
        y: (p.y + noisePx * gauss()) / FRAME_H,
        visibility: 0.99,
      };
    });
    frames.push({ t, keypoints });
  }
  return frames;
}
