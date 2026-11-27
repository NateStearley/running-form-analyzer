import type { AnalysisResult, CoachingReport, EvidenceLevel, Suggestion } from "./types.js";

/**
 * Starting thresholds from the tech spec (section 7). They are deliberately
 * kept in one place so they can be tuned once validation data exists.
 */
export const THRESHOLDS = {
  minQuality: 0.7,
  lowCadence: 165,
  highOverstridePct: 15,
  highShankAngleDeg: 15,
  highVerticalOscillationCm: 10,
  highAsymmetryPct: 10,
  trunkLeanMinDeg: 2,
  trunkLeanMaxDeg: 12,
} as const;

const EVIDENCE_WEIGHT: Record<EvidenceLevel, number> = { moderate: 3, mixed: 2, weak: 1 };

const SOURCES = {
  heiderscheit: {
    label: "Heiderscheit et al. 2011",
    url: "https://pubmed.ncbi.nlm.nih.gov/20581720/",
  },
  overstride: {
    label: "Scientific Reports 2024",
    url: "https://www.nature.com/articles/s41598-024-56888-4",
  },
  vanHooren: {
    label: "Van Hooren et al. 2024",
    url: "https://link.springer.com/article/10.1007/s40279-024-01997-3",
  },
} as const;

export const DISCLAIMER =
  "This is coaching guidance, not medical advice. Make changes gradually. Stop and see a clinician if you have pain, numbness or swelling.";

const round = (n: number) => Math.round(n);

/** Turn analysis results into at most three ranked suggestions plus positives. */
export function coach(result: AnalysisResult): CoachingReport {
  const m = result.metrics;

  if (result.quality.score < THRESHOLDS.minQuality || result.contacts.length < 6) {
    return {
      suggestions: [],
      positives: [],
      retakeReason:
        result.contacts.length < 6
          ? "Not enough strides were detected to coach reliably. Record 15 to 30 seconds of steady running, side-on, with your whole body in frame."
          : "The video was too hard to track. Use good light, a still camera at hip height, and keep your whole body in frame.",
      disclaimer: DISCLAIMER,
    };
  }

  const out: Suggestion[] = [];
  const positives: string[] = [];
  // Priority = how far past the threshold (as a ratio) times evidence weight.
  const add = (s: Omit<Suggestion, "priority">, excess: number) =>
    out.push({ ...s, priority: Math.max(0, excess) * EVIDENCE_WEIGHT[s.evidence] });

  const cadence = m.cadence?.mean;
  const overstride = m.overstride?.mean;
  const shank = m.shankAngleAtContact?.mean;

  const overstriding =
    (overstride !== undefined && overstride > THRESHOLDS.highOverstridePct) ||
    (shank !== undefined && shank > THRESHOLDS.highShankAngleDeg);

  if (cadence !== undefined && cadence < THRESHOLDS.lowCadence && overstriding) {
    add(
      {
        id: "raise-cadence",
        title: "Try a slightly quicker step",
        observed: `Cadence averaged ${round(cadence)} steps/min, with your foot landing well ahead of your hips.`,
        detail: `Raise cadence by about 5% (to roughly ${round(cadence * 1.05)} steps/min) at the same pace, using a metronome app, for 2 to 4 weeks. In lab studies a 5 to 10% increase reduced hip and knee loading. Avoid jumping 10 to 20% at once.`,
        evidence: "moderate",
        source: SOURCES.heiderscheit,
      },
      (THRESHOLDS.lowCadence - cadence) / THRESHOLDS.lowCadence + 1,
    );
  } else if (cadence !== undefined && cadence >= THRESHOLDS.lowCadence) {
    positives.push(`Cadence of ${round(cadence)} steps/min is in a typical range.`);
  }

  if (overstriding) {
    const parts: string[] = [];
    if (overstride !== undefined && overstride > THRESHOLDS.highOverstridePct)
      parts.push(`your ankle lands about ${round(overstride)}% of leg length ahead of your hips`);
    if (shank !== undefined && shank > THRESHOLDS.highShankAngleDeg) parts.push(`your shin is tilted ${round(shank)} degrees forward at contact`);
    add(
      {
        id: "reduce-overstride",
        title: "Land closer under your body",
        observed: `At foot contact ${parts.join(" and ")}.`,
        detail:
          "Aim for the foot to land closer beneath the hips with the shin nearer vertical. Shortening the stride slightly, rather than reaching forward, reduces braking force.",
        evidence: "moderate",
        source: SOURCES.overstride,
      },
      Math.max(
        overstride !== undefined ? overstride / THRESHOLDS.highOverstridePct : 0,
        shank !== undefined ? shank / THRESHOLDS.highShankAngleDeg : 0,
      ),
    );
  } else if (overstride !== undefined) {
    positives.push("Your foot lands reasonably close beneath your body.");
  }

  const rearfoot = result.footStrikeCounts.rearfoot;
  const totalContacts = result.contacts.length;
  if (overstriding && rearfoot / totalContacts > 0.7) {
    add(
      {
        id: "soften-landing",
        title: "Run softer and quieter",
        observed: `Most contacts (${rearfoot} of ${totalContacts}) were heel-first while overstriding.`,
        detail:
          "Heel striking on its own is not a problem, and forcing a forefoot strike is not recommended if you are pain-free. Combined with overstriding it is linked to higher impact loading, so work on cadence and landing position first.",
        evidence: "mixed",
      },
      1,
    );
  }

  const vo = m.verticalOscillation?.mean;
  if (vo !== undefined && vo > THRESHOLDS.highVerticalOscillationCm) {
    add(
      {
        id: "reduce-bounce",
        title: "Reduce the bounce",
        observed: `Your hips rose and fell about ${vo.toFixed(1)} cm per stride.`,
        detail:
          'Think "run tall and glide forward" rather than up. Lower vertical oscillation is moderately associated with better running economy.',
        evidence: "moderate",
        source: SOURCES.vanHooren,
      },
      vo / THRESHOLDS.highVerticalOscillationCm,
    );
  } else if (vo !== undefined) {
    positives.push(`Vertical oscillation of ${vo.toFixed(1)} cm is in a typical range.`);
  }

  const asym = Object.entries(result.asymmetryPct).filter(([, v]) => v > THRESHOLDS.highAsymmetryPct);
  if (asym.length) {
    const [key, value] = asym.sort((a, b) => b[1] - a[1])[0]!;
    const label = result.metrics[key as keyof typeof result.metrics]?.label ?? key;
    add(
      {
        id: "asymmetry",
        title: "Check left/right balance",
        observed: `${label} differed by ${round(value)}% between legs.`,
        detail:
          "Some asymmetry is normal. A consistent difference can be worth a strength and mobility check, and a clinician visit if one side hurts. Note that side-view tracking of the far leg is less accurate.",
        evidence: "weak",
      },
      value / THRESHOLDS.highAsymmetryPct,
    );
  }

  const lean = m.trunkLean?.mean;
  if (lean !== undefined && (lean < THRESHOLDS.trunkLeanMinDeg || lean > THRESHOLDS.trunkLeanMaxDeg)) {
    add(
      {
        id: "trunk-lean",
        title: lean < THRESHOLDS.trunkLeanMinDeg ? "Try a slight forward lean" : "Stand a little taller",
        observed: `Your trunk leaned about ${round(lean)} degrees from vertical.`,
        detail:
          "A slight forward lean from the ankles is typical. This is informational only: the evidence on trunk lean has not been reviewed for this app yet.",
        evidence: "weak",
      },
      0.5,
    );
  }

  return {
    suggestions: out.sort((a, b) => b.priority - a.priority).slice(0, 3),
    positives,
    disclaimer: DISCLAIMER,
  };
}
