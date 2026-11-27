/**
 * Shared types for the analysis core.
 *
 * Keypoints use MediaPipe BlazePose's 33-landmark layout and its coordinate
 * convention: x and y are normalized to the frame (0..1), y grows downward.
 */

export interface Keypoint {
  x: number;
  y: number;
  /** 0..1 confidence that the landmark is visible. */
  visibility: number;
}

export interface PoseFrame {
  /** Media time of the frame in seconds. */
  t: number;
  /** 33 BlazePose landmarks, or null when no person was detected. */
  keypoints: Keypoint[] | null;
}

/** BlazePose landmark indices used by the analysis. */
export const KP = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFootIndex: 31,
  rightFootIndex: 32,
} as const;

export const KEYPOINT_COUNT = 33;

export type Side = "left" | "right";

export type CameraView = "side";

export interface AnalyzeOptions {
  /** Runner's standing height, used to convert pixels to centimetres. */
  heightCm: number;
  /** Source video size in pixels, needed because keypoints are normalized. */
  frameWidth: number;
  frameHeight: number;
  /** Only the side (sagittal) view is implemented so far. */
  view?: CameraView;
  /** Keypoints below this visibility are treated as missing. Default 0.5. */
  minVisibility?: number;
  /** Low-pass cutoff for keypoint smoothing. Default 12 Hz. */
  cutoffHz?: number;
  /** Lighter low-pass used only for gait event timing. Default 25 Hz. */
  eventCutoffHz?: number;
  /** Longest gap (in frames) filled by interpolation. Default 5. */
  maxGapFrames?: number;
}

export type MetricKey =
  | "cadence"
  | "groundContactTime"
  | "flightTime"
  | "dutyFactor"
  | "strideTime"
  | "overstride"
  | "overstrideCm"
  | "shankAngleAtContact"
  | "kneeFlexionAtContact"
  | "peakKneeFlexionStance"
  | "footStrikeAngle"
  | "trunkLean"
  | "verticalOscillation";

export interface MetricSummary {
  label: string;
  unit: string;
  mean: number;
  median: number;
  sd: number;
  min: number;
  max: number;
  n: number;
}

export type FootStrike = "rearfoot" | "midfoot" | "forefoot";

/** One foot contact, from initial contact through to that foot's next contact. */
export interface ContactRecord {
  side: Side;
  /** Time of initial contact (s). */
  icTime: number;
  /** Time of toe-off (s). */
  toTime: number;
  groundContactTimeMs: number;
  /** Null when this is the last contact of the foot in the clip. */
  strideTimeMs: number | null;
  flightTimeMs: number | null;
  dutyFactorPct: number | null;
  overstridePct: number;
  overstrideCm: number;
  shankAngleDeg: number;
  kneeFlexionAtContactDeg: number;
  peakKneeFlexionDeg: number;
  footStrikeAngleDeg: number;
  footStrike: FootStrike;
  verticalOscillationCm: number | null;
}

export interface AnalysisResult {
  fps: number;
  durationS: number;
  /** +1 if the runner moved right in the original frame, -1 if left. */
  direction: 1 | -1;
  cmPerPx: number;
  quality: {
    /** Share of frames with every required keypoint visible (0..1). */
    score: number;
    usableFrames: number;
    totalFrames: number;
  };
  /** Clip-wide summaries. Missing keys could not be computed. */
  metrics: Partial<Record<MetricKey, MetricSummary>>;
  perSide: Record<Side, Partial<Record<MetricKey, MetricSummary>>>;
  /** Absolute left/right difference divided by the mean, in percent. */
  asymmetryPct: Partial<Record<"groundContactTime" | "strideTime" | "peakKneeFlexionStance", number>>;
  footStrikeCounts: Record<FootStrike, number>;
  contacts: ContactRecord[];
  warnings: string[];
}

export type EvidenceLevel = "moderate" | "mixed" | "weak";

export interface Suggestion {
  id: string;
  title: string;
  detail: string;
  /** What was measured, in plain words. */
  observed: string;
  evidence: EvidenceLevel;
  source?: { label: string; url: string };
  /** Colour band of the metric behind this suggestion. */
  status?: "good" | "watch" | "flag";
  /** Higher means more important; used for ranking. */
  priority: number;
}

export interface CoachingReport {
  /** At most three suggestions, most important first. */
  suggestions: Suggestion[];
  /** Things that look fine, so the runner is not only told what is wrong. */
  positives: string[];
  /** Set when data quality is too low to coach; suggestions will be empty. */
  retakeReason?: string;
  disclaimer: string;
}
