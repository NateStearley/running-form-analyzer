import { useEffect, useRef, useState } from "react";
import { analyzeRun, coach, type AnalysisResult, type CoachingReport } from "@rfa/core";
import { CaptureForm, type CaptureInput } from "./components/CaptureForm";
import { Results } from "./components/Results";
import { BlazePoseEstimator, type PoseEstimator } from "./pose";
import { extractPoseFrames } from "./video";

type State =
  | { kind: "idle" }
  | { kind: "working"; stage: string; progress: number }
  | { kind: "done"; result: AnalysisResult; report: CoachingReport; fileName: string }
  | { kind: "error"; message: string };

// Sampling above ~60 fps adds little for now and slows phones down; raise once
// slo-mo timestamps are handled (see README).
const SAMPLE_FPS = 60;
const MAX_SECONDS = 60;

export function App() {
  const [state, setState] = useState<State>({ kind: "idle" });
  const estimatorRef = useRef<PoseEstimator | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Design preview: ?demo, ?demo=retake or ?demo=working shows a screen
  // filled from the synthetic runner, with no video or model needed.
  useEffect(() => {
    const demo = new URLSearchParams(window.location.search).get("demo");
    if (demo === null) return;
    if (demo === "working") {
      setState({ kind: "working", stage: "Tracking your body", progress: 0.42 });
      return;
    }
    void import("@rfa/core/synthetic").then(({ syntheticRun, FRAME_W, FRAME_H }) => {
      const frames =
        demo === "retake"
          ? syntheticRun({ dropRate: 0.5, seed: 3 })
          : syntheticRun({ cadence: 158, landingAheadRatio: 0.24, contactTimeS: 0.27, noisePx: 1.5, verticalOscillationCm: 10.8 });
      const result = analyzeRun(frames, { heightCm: 175, frameWidth: FRAME_W, frameHeight: FRAME_H });
      setState({ kind: "done", result, report: coach(result), fileName: "demo.mp4" });
    });
  }, []);

  async function run({ file, heightCm }: CaptureInput) {
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      setState({ kind: "working", stage: "Loading pose model", progress: 0 });
      estimatorRef.current ??= await BlazePoseEstimator.create();

      setState({ kind: "working", stage: "Tracking your body", progress: 0 });
      const pose = await extractPoseFrames(file, estimatorRef.current, {
        sampleFps: SAMPLE_FPS,
        maxSeconds: MAX_SECONDS,
        signal: abort.signal,
        onProgress: (progress) => setState({ kind: "working", stage: "Tracking your body", progress }),
      });

      setState({ kind: "working", stage: "Measuring your stride", progress: 1 });
      const result = analyzeRun(pose.frames, {
        heightCm,
        frameWidth: pose.width,
        frameHeight: pose.height,
      });
      setState({ kind: "done", result, report: coach(result), fileName: file.name });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setState({ kind: "idle" });
        return;
      }
      setState({ kind: "error", message: err instanceof Error ? err.message : String(err) });
    } finally {
      abortRef.current = null;
    }
  }

  // Results live only in React state; resetting discards them for good.
  const reset = () => setState({ kind: "idle" });

  return (
    <main className="app">
      <header className="app-header">
        <h1>Running Form Analyzer</h1>
        <p className="muted">Your video is analyzed on this device and never uploaded or saved.</p>
      </header>

      {state.kind === "idle" && <CaptureForm onSubmit={run} />}

      {state.kind === "working" && (
        <section className="card working" aria-live="polite">
          <p>{state.stage}…</p>
          <progress value={state.progress} max={1} />
          <button className="secondary" onClick={() => abortRef.current?.abort()}>
            Cancel
          </button>
        </section>
      )}

      {state.kind === "error" && (
        <section className="card error" role="alert">
          <h2>Something went wrong</h2>
          <p>{state.message}</p>
          <button onClick={reset}>Try another video</button>
        </section>
      )}

      {state.kind === "done" && (
        <Results result={state.result} report={state.report} fileName={state.fileName} onReset={reset} />
      )}
    </main>
  );
}
