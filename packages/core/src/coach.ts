import { rangeFor, rate, type RangeStatus } from "./ranges.js";
import type { AnalysisResult, CoachingReport, EvidenceLevel, Suggestion } from "./types.js";

/**
 * Coaching fires off the same green / amber / red bands the UI shows
 * (see ranges.ts), so a colour and a suggestion never disagree.
 */
export const THRESHOLDS = {
  minQuality: 0.7,
  minContacts: 6,
} as const;

const EVIDENCE_WEIGHT: Record<EvidenceLevel, number> = { moderate: 3, mixed: 2, weak: 1 };
const STATUS_WEIGHT: Record<RangeStatus, number> = { good: 0, watch: 1, flag: 2 };

const SOURCES = {
  heiderscheit: {
    label: "Heiderscheit et al. 2011: quicker steps reduced hip and knee load",
    url: "https://pubmed.ncbi.nlm.nih.gov/20581720/",
  },
  overstride: {
    label: "Scientific Reports 2024: overstriding and braking",
    url: "https://www.nature.com/articles/s41598-024-56888-4",
  },
  vanHooren: {
    label: "Van Hooren et al. 2024: form and running efficiency",
    url: "https://link.springer.com/article/10.1007/s40279-024-01997-3",
  },
} as const;

export const DISCLAIMER =
  "This is coaching guidance, not medical advice. Make changes gradually. Stop and see a clinician if you have pain, numbness or swelling.";

const round = (n: number) => Math.round(n);

function status(key: Parameters<typeof rangeFor>[0], value: number | undefined): RangeStatus | undefined {
  const range = rangeFor(key);
  return range && value !== undefined && Number.isFinite(value) ? rate(range, value) : undefined;
}

const off = (s: RangeStatus | undefined): s is "watch" | "flag" => s === "watch" || s === "flag";

/** Turn analysis results into at most three ranked suggestions plus positives. */
export function coach(result: AnalysisResult): CoachingReport {
  const m = result.metrics;

  if (result.quality.score < THRESHOLDS.minQuality || result.contacts.length < THRESHOLDS.minContacts) {
    return {
      suggestions: [],
      positives: [],
      retakeReason:
        result.contacts.length < THRESHOLDS.minContacts
          ? "We couldn't see enough steps to give advice. Record 15 to 30 seconds of steady running, filmed from the side, with your whole body in frame."
          : "The video was too hard to track. Use good light, keep the camera still at hip height, and keep your whole body in frame.",
      disclaimer: DISCLAIMER,
    };
  }

  const out: Suggestion[] = [];
  const positives: string[] = [];
  const add = (s: Omit<Suggestion, "priority">) =>
    out.push({ ...s, priority: STATUS_WEIGHT[s.status ?? "watch"] * EVIDENCE_WEIGHT[s.evidence] });

  const cadence = m.cadence?.mean;
  const overstride = m.overstride?.mean;
  const shank = m.shankAngleAtContact?.mean;
  const vo = m.verticalOscillation?.mean;
  const lean = m.trunkLean?.mean;
  const asym = result.asymmetryPct.groundContactTime;

  const sCadence = status("cadence", cadence);
  const sOverstride = status("overstride", overstride);
  const sShank = status("shankAngleAtContact", shank);
  const sVo = status("verticalOscillation", vo);
  const sLean = status("trunkLean", lean);
  const sAsym = status("contactAsymmetry", asym);

  const worst = (...s: (RangeStatus | undefined)[]): RangeStatus =>
    s.includes("flag") ? "flag" : s.includes("watch") ? "watch" : "good";
  const reaching = off(sOverstride) || off(sShank);

  if (reaching) {
    const parts: string[] = [];
    if (off(sOverstride)) parts.push(`your foot lands about ${round(overstride!)}% of a leg length in front of your hips`);
    if (off(sShank)) parts.push(`your shin tilts ${round(shank!)} degrees forward as you land`);
    add({
      id: "reduce-overstride",
      title: "Land closer under your body",
      observed: `${parts.join(" and ").replace(/^y/, "Y")}.`,
      detail:
        "Try to land with your foot nearer to under your hips. Taking slightly shorter steps, rather than reaching forward, cuts the braking force on each landing.",
      evidence: "moderate",
      status: worst(sOverstride, sShank),
      source: SOURCES.overstride,
    });
  } else if (sOverstride === "good") {
    positives.push("Your foot lands nicely under your body.");
  }

  if (off(sCadence) && reaching) {
    add({
      id: "raise-cadence",
      title: "Take slightly quicker steps",
      observed: `You took about ${round(cadence!)} steps a minute, which is on the low side, while reaching ahead with each step.`,
      detail: `At the same pace, aim for about ${round(cadence! * 1.05)} steps a minute (5% more). A free metronome app helps. Build up over 2 to 4 weeks; a big jump all at once is hard to keep and can feel awkward.`,
      evidence: "moderate",
      status: sCadence,
      source: SOURCES.heiderscheit,
    });
  } else if (sCadence === "good") {
    positives.push(`Your step rate of ${round(cadence!)} a minute is typical.`);
  }

  if (off(sVo)) {
    add({
      id: "reduce-bounce",
      title: "Bounce less",
      observed: `Your hips rose and fell about ${vo!.toFixed(1)} cm with each stride, more than most runners.`,
      detail:
        'Think "run tall and glide forward" instead of pushing up. Runners who bounce less tend to use energy more efficiently.',
      evidence: "moderate",
      status: sVo,
      source: SOURCES.vanHooren,
    });
  } else if (sVo === "good") {
    positives.push(`Your bounce of ${vo!.toFixed(1)} cm is typical.`);
  }

  if (off(sAsym)) {
    add({
      id: "asymmetry",
      title: "Check your left/right balance",
      observed: `One foot stayed on the ground about ${round(asym!)}% longer than the other.`,
      detail:
        "Some difference is normal, and filming from the side makes the far leg harder to track. If it shows up again in another video, a strength and mobility check is worthwhile, and see a clinician if one side hurts.",
      evidence: "weak",
      status: sAsym,
    });
  } else if (sAsym === "good") {
    positives.push("Your left and right legs look evenly matched.");
  }

  if (off(sLean)) {
    add({
      id: "trunk-lean",
      title: lean! < 2 ? "Try a slight forward lean" : "Stand a little taller",
      observed: `Your upper body leaned about ${round(lean!)} degrees from upright.`,
      detail: "A small forward lean from the ankles, not the waist, is typical. Research here is limited, so treat this as a rough guide.",
      evidence: "weak",
      status: sLean,
    });
  }

  return {
    suggestions: out.sort((a, b) => b.priority - a.priority).slice(0, 3),
    positives,
    disclaimer: DISCLAIMER,
  };
}
