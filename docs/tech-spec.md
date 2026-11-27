# Tech spec (summary)

The full specification, with the research review, metric catalog, model comparison, architecture diagram, coaching rules and validation plan, lives in a Claude Doc. This file records the decisions the code follows.

## Decisions

| Area | Choice | Reason |
| --- | --- | --- |
| Pose model | MediaPipe BlazePose (on-device) | Runs in browsers and on iOS, Apache 2.0, includes heel and toe landmarks |
| Upgrade path | RTMPose (Halpe-26) behind the same `PoseEstimator` interface | Higher accuracy, server-side |
| Client | React + TypeScript, Capacitor for iOS | One codebase; fastest App Store path |
| Inference location | Device by default; optional stateless Python service later | Video never leaves the phone |
| Storage | None | Requirement: no persistent video or results |
| Coaching | Deterministic rule table with evidence labels | Explainable; evidence is mostly correlational |
| Capture | File input with `capture` (native camera) for v1 | Native camera records 60–240 fps; browser live camera is often 30 fps on iOS |

## Research basis for coaching

- Raising step rate 5–10% lowers hip and knee loading at the same speed: [Heiderscheit et al. 2011](https://pubmed.ncbi.nlm.nih.gov/20581720/).
- Evidence that changing step rate changes injury risk or performance is insufficient: [Sports Medicine – Open 2022](https://pmc.ncbi.nlm.nih.gov/articles/PMC9441414).
- Landing further ahead of the hips increases braking force: [Scientific Reports 2024](https://www.nature.com/articles/s41598-024-56888-4).
- Lower vertical oscillation is moderately associated with better economy; ground contact time is not: [Van Hooren et al. 2024](https://link.springer.com/article/10.1007/s40279-024-01997-3).
- Foot strike pattern: neither style is better overall: [PubMed 26243741](https://pubmed.ncbi.nlm.nih.gov/26243741/).

## Next steps

1. Validation study against reference data; replace provisional ranges and thresholds.
2. Move inference into a Web Worker.
3. Rear-view metrics.
4. Capacitor iOS build with native camera and frame-rate control.
