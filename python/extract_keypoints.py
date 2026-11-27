"""Extract BlazePose keypoints from a running video into JSON.

The output matches the `PoseFrame` format used by packages/core, so the same
TypeScript analysis can run on it:

    python python/extract_keypoints.py clip.mp4 -o keypoints.json
    npm run analyze -- keypoints.json --height 175

This is the reference path for validation work: run it on clips that also have
motion-capture or high-speed reference data and compare the metrics.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

import cv2
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python.vision import PoseLandmarker, PoseLandmarkerOptions, RunningMode

MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/pose_landmarker/"
    "pose_landmarker_{variant}/float16/latest/pose_landmarker_{variant}.task"
)
MODELS_DIR = Path(__file__).parent / "models"


def model_path(variant: str) -> Path:
    path = MODELS_DIR / f"pose_landmarker_{variant}.task"
    if not path.exists():
        MODELS_DIR.mkdir(exist_ok=True)
        print(f"Downloading {variant} pose model...", file=sys.stderr)
        urllib.request.urlretrieve(MODEL_URL.format(variant=variant), path)
    return path


def extract(video: Path, variant: str, max_seconds: float) -> dict:
    cap = cv2.VideoCapture(str(video))
    if not cap.isOpened():
        raise SystemExit(f"Could not open {video}")
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS)

    options = PoseLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(model_path(variant))),
        running_mode=RunningMode.VIDEO,
        num_poses=1,
        min_pose_detection_confidence=0.5,
        min_pose_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )

    frames = []
    last_ms = -1
    with PoseLandmarker.create_from_options(options) as landmarker:
        while True:
            ok, bgr = cap.read()
            if not ok:
                break
            # Use the container's timestamp, not frame index / fps: phones record
            # variable frame rates and slo-mo files carry real timing here.
            t_ms = int(round(cap.get(cv2.CAP_PROP_POS_MSEC)))
            if t_ms <= last_ms:
                t_ms = last_ms + 1
            last_ms = t_ms
            if t_ms / 1000 > max_seconds:
                break
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            result = landmarker.detect_for_video(image, t_ms)
            keypoints = None
            if result.pose_landmarks:
                keypoints = [
                    {"x": p.x, "y": p.y, "visibility": p.visibility if p.visibility is not None else 0.0}
                    for p in result.pose_landmarks[0]
                ]
            frames.append({"t": t_ms / 1000, "keypoints": keypoints})
    cap.release()
    return {"source": video.name, "width": width, "height": height, "fps": fps, "frames": frames}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("video", type=Path)
    parser.add_argument("-o", "--output", type=Path, default=Path("keypoints.json"))
    parser.add_argument("--model", choices=["lite", "full", "heavy"], default="full")
    parser.add_argument("--max-seconds", type=float, default=60)
    args = parser.parse_args()

    data = extract(args.video, args.model, args.max_seconds)
    args.output.write_text(json.dumps(data))
    detected = sum(1 for f in data["frames"] if f["keypoints"])
    print(
        f"Wrote {args.output}: {len(data['frames'])} frames, person found in {detected}, "
        f"{data['width']}x{data['height']} at {data['fps']:.1f} fps",
        file=sys.stderr,
    )


if __name__ == "__main__":
    main()
