# Running Form Analyzer

Upload or record a side-view running video and get gait metrics (cadence, ground contact time, overstride, vertical oscillation and more), averages with left/right splits, and evidence-labelled suggestions for improving form.

Pose estimation runs **on the device** with [MediaPipe BlazePose](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker). Videos are never uploaded or stored: they are read from memory, analyzed, and discarded. The only export is an optional JSON report of the numbers.

> Coaching guidance, not medical advice. Metric ranges and coaching thresholds are provisional until validated against reference data (see `docs/tech-spec.md`).

## Repo layout

```
apps/web/          React + TypeScript + Vite app (deploys as a static site)
packages/core/     Pure TypeScript analysis: keypoints → gait events → metrics → coaching
python/            Keypoint extraction for validation and research
docs/              Tech spec summary
```

The analysis core has no DOM or native dependencies, so the same code runs in the browser, in a future Capacitor/React Native iOS build, and in Node tests.

## Getting started

Requires Node 20+.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # core unit tests (synthetic runner with known gait parameters)
npm run typecheck
npm run build      # outputs apps/web/dist
```

To test on your phone during development, run `npm run dev -- --host` and open the network URL. Camera capture needs HTTPS on phones, so a deployed preview URL is usually easier.

## Deploying

The app is a static site. On [Vercel](https://vercel.com/new): import this repo and deploy; `vercel.json` already sets the build command and output folder. Every push to `main` redeploys, and every pull request gets a preview URL. Cloudflare Pages or Netlify work the same way (build `npm run build`, output `apps/web/dist`).

On iPhone, open the site in Safari and use Share → Add to Home Screen. A native App Store build is planned via Capacitor.

## How analysis works

1. **Frames:** the video is stepped through at 60 fps by seeking, using the file's real media time.
2. **Pose:** BlazePose returns 33 landmarks per frame (including heel and toe).
3. **Clean-up:** short gaps are interpolated; series are smoothed with a zero-lag Butterworth filter (12 Hz for angles and positions, 25 Hz for event timing).
4. **Gait events:** foot contact = heel furthest ahead of the pelvis; toe-off = toe furthest behind it (Zeni et al. 2008).
5. **Metrics:** computed per contact, then summarized as mean, median, SD, min/max and left/right.
6. **Coaching:** a transparent rule table in `packages/core/src/coach.ts` picks at most three suggestions, ranked by how far a metric is from range and the strength of the evidence.

## Python keypoint extraction

Use this to run the same analysis on clips outside the browser, e.g. for validation against motion capture.

```bash
python3.12 -m venv python/.venv          # MediaPipe needs Python 3.10–3.12
python/.venv/bin/pip install -r python/requirements.txt
python/.venv/bin/python python/extract_keypoints.py clip.mp4 -o keypoints.json
npm run analyze -- keypoints.json --height 175
```

## Known limitations

- Side view only; rear-view metrics (pelvic drop, crossover) are not built yet.
- Pose inference runs on the main thread; moving it to a Web Worker is a planned improvement.
- iPhone slo-mo clips: the app samples at most 60 fps. Check that slo-mo exports keep real-time timestamps before trusting contact times from them.
- BlazePose sometimes swaps left and right legs in side view; per-side numbers should be treated with care.
- No real-footage validation has been done yet. Tests use a synthetic runner.
