import type { PoseFrame } from "@rfa/core";
import type { PoseEstimator } from "./pose";

export interface ExtractOptions {
  /** Frames per second to sample. Higher is more accurate and slower. */
  sampleFps: number;
  /** Only the first N seconds are analyzed. */
  maxSeconds: number;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

export interface ExtractedPose {
  frames: PoseFrame[];
  width: number;
  height: number;
  durationS: number;
}

function once(target: EventTarget, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const ok = () => {
      target.removeEventListener("error", fail);
      resolve();
    };
    const fail = () => {
      target.removeEventListener(event, ok);
      reject(new Error("The video could not be read. Try an MP4 or MOV file."));
    };
    target.addEventListener(event, ok, { once: true });
    target.addEventListener("error", fail, { once: true });
  });
}

/**
 * Step through the video by seeking, running pose estimation on each sampled
 * frame. Seeking is slower than playback but analyzes every sampled frame,
 * even on slow devices, and uses the file's real media time for timestamps.
 *
 * The video lives only in memory (an object URL) and is released at the end.
 */
export async function extractPoseFrames(
  file: File,
  estimator: PoseEstimator,
  { sampleFps, maxSeconds, onProgress, signal }: ExtractOptions,
): Promise<ExtractedPose> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;

  try {
    await once(video, "loadedmetadata");
    if (!video.videoWidth || !video.videoHeight) {
      throw new Error("The video has no picture track.");
    }
    const durationS = Math.min(video.duration, maxSeconds);
    const step = 1 / sampleFps;
    const total = Math.floor(durationS / step);
    const frames: PoseFrame[] = [];

    for (let i = 0; i < total; i++) {
      if (signal?.aborted) throw new DOMException("Analysis cancelled", "AbortError");
      const t = i * step;
      video.currentTime = t;
      await once(video, "seeked");
      // MediaPipe needs strictly increasing timestamps in VIDEO mode.
      const keypoints = estimator.estimate(video, Math.round(t * 1000) + 1);
      frames.push({ t, keypoints });
      if (i % 5 === 0) onProgress?.(i / total);
    }
    onProgress?.(1);
    return { frames, width: video.videoWidth, height: video.videoHeight, durationS };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
