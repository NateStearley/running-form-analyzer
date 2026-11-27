/**
 * Geometry on 2D points in pixel space, with x pointing in the running
 * direction and y pointing down (image convention).
 */

export interface Point {
  x: number;
  y: number;
}

const DEG = 180 / Math.PI;

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/** Interior angle at `b` formed by a-b-c, in degrees (0..180). */
export function angleAt(a: Point, b: Point, c: Point): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const mag = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (mag === 0) return NaN;
  return Math.acos(Math.max(-1, Math.min(1, dot / mag))) * DEG;
}

/** Knee flexion: 0 when the leg is straight, larger when bent. */
export function kneeFlexion(hip: Point, knee: Point, ankle: Point): number {
  return 180 - angleAt(hip, knee, ankle);
}

/**
 * Tilt of the segment from `upper` down to `lower`, from vertical.
 * Positive when `lower` sits ahead of `upper` (e.g. shank with ankle ahead of knee).
 */
export function tiltFromVertical(upper: Point, lower: Point): number {
  return Math.atan2(lower.x - upper.x, lower.y - upper.y) * DEG;
}

/** Trunk lean: positive when shoulders sit ahead of hips. */
export function trunkLean(hip: Point, shoulder: Point): number {
  return Math.atan2(shoulder.x - hip.x, hip.y - shoulder.y) * DEG;
}

/** Foot angle from horizontal: positive when the toe is higher than the heel. */
export function footAngle(heel: Point, toe: Point): number {
  return Math.atan2(heel.y - toe.y, toe.x - heel.x) * DEG;
}
