import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Keypoint } from "@rfa/core";

/**
 * Anything that can turn a video frame into 33 BlazePose-layout keypoints.
 * Swapping models (RTMPose via a server, Apple Vision on iOS) means adding
 * another implementation of this interface; the analysis code does not change.
 */
export interface PoseEstimator {
  estimate(video: HTMLVideoElement, timestampMs: number): Keypoint[] | null;
  close(): void;
}

// Keep in step with the exact @mediapipe/tasks-vision version in package.json.
const MEDIAPIPE_VERSION = "0.10.35";
const WASM_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIAPIPE_VERSION}/wasm`;
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task";

export class BlazePoseEstimator implements PoseEstimator {
  private constructor(private landmarker: PoseLandmarker) {}

  static async create(): Promise<BlazePoseEstimator> {
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    const options = (delegate: "GPU" | "CPU") => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: "VIDEO" as const,
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minPosePresenceConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
    try {
      return new BlazePoseEstimator(await PoseLandmarker.createFromOptions(fileset, options("GPU")));
    } catch {
      // Some browsers (and iOS WebViews) lack WebGL2 support for the GPU delegate.
      return new BlazePoseEstimator(await PoseLandmarker.createFromOptions(fileset, options("CPU")));
    }
  }

  estimate(video: HTMLVideoElement, timestampMs: number): Keypoint[] | null {
    const result = this.landmarker.detectForVideo(video, timestampMs);
    const pose = result.landmarks[0];
    if (!pose) return null;
    return pose.map((p) => ({ x: p.x, y: p.y, visibility: p.visibility ?? 0 }));
  }

  close(): void {
    this.landmarker.close();
  }
}
