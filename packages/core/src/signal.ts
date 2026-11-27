/** Signal helpers: gap filling, zero-lag Butterworth smoothing, peak finding, stats. */

/** Linearly interpolate NaN runs no longer than `maxGap`; longer runs stay NaN. */
export function fillGaps(values: number[], maxGap: number): number[] {
  const out = values.slice();
  let i = 0;
  while (i < out.length) {
    if (!Number.isNaN(out[i]!)) {
      i++;
      continue;
    }
    const start = i;
    while (i < out.length && Number.isNaN(out[i]!)) i++;
    const end = i; // first non-NaN after the gap, or length
    const gap = end - start;
    if (start === 0 || end === out.length || gap > maxGap) continue;
    const a = out[start - 1]!;
    const b = out[end]!;
    for (let k = 0; k < gap; k++) {
      out[start + k] = a + ((b - a) * (k + 1)) / (gap + 1);
    }
  }
  return out;
}

/** Second-order Butterworth low-pass, one direction. */
function biquadLowPass(x: number[], cutoffHz: number, fs: number): number[] {
  const wc = Math.tan((Math.PI * cutoffHz) / fs);
  const k = wc * wc;
  const norm = 1 + Math.SQRT2 * wc + k;
  const b0 = k / norm;
  const b1 = 2 * b0;
  const b2 = b0;
  const a1 = (2 * (k - 1)) / norm;
  const a2 = (1 - Math.SQRT2 * wc + k) / norm;

  const y = new Array<number>(x.length);
  let x1 = x[0]!;
  let x2 = x[0]!;
  let y1 = x[0]!;
  let y2 = x[0]!;
  for (let n = 0; n < x.length; n++) {
    const xn = x[n]!;
    const yn = b0 * xn + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    y[n] = yn;
    x2 = x1;
    x1 = xn;
    y2 = y1;
    y1 = yn;
  }
  return y;
}

/** Zero-lag (forward-backward) Butterworth on one contiguous, NaN-free segment. */
function filtfilt(x: number[], cutoffHz: number, fs: number): number[] {
  const pad = Math.min(x.length - 1, Math.round(fs / cutoffHz) * 3);
  // Odd reflection at both ends reduces start-up transients.
  const first = x[0]!;
  const last = x[x.length - 1]!;
  const head: number[] = [];
  for (let i = pad; i >= 1; i--) head.push(2 * first - x[i]!);
  const tail: number[] = [];
  for (let i = 1; i <= pad; i++) tail.push(2 * last - x[x.length - 1 - i]!);
  const padded = [...head, ...x, ...tail];

  const fwd = biquadLowPass(padded, cutoffHz, fs);
  const back = biquadLowPass(fwd.reverse(), cutoffHz, fs).reverse();
  return back.slice(pad, pad + x.length);
}

/**
 * Smooth a series that may contain NaN gaps. Each NaN-free run of at least
 * `minRun` samples is filtered separately; shorter runs are left as they are.
 */
export function smooth(values: number[], cutoffHz: number, fs: number, minRun = 12): number[] {
  if (cutoffHz >= fs * 0.45) return values.slice();
  const out = values.slice();
  let i = 0;
  while (i < values.length) {
    if (Number.isNaN(values[i]!)) {
      i++;
      continue;
    }
    const start = i;
    while (i < values.length && !Number.isNaN(values[i]!)) i++;
    if (i - start >= minRun) {
      const seg = filtfilt(values.slice(start, i), cutoffHz, fs);
      for (let k = 0; k < seg.length; k++) out[start + k] = seg[k]!;
    }
  }
  return out;
}

/**
 * Indices of local maxima: the sample is the largest within +/- `halfWindow`
 * samples, and rises at least `minProminence` above the lowest sample in that
 * window. NaN samples never count as peaks.
 */
export function findPeaks(values: number[], halfWindow: number, minProminence: number): number[] {
  const peaks: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (Number.isNaN(v)) continue;
    let isMax = true;
    let lo = v;
    const from = Math.max(0, i - halfWindow);
    const to = Math.min(values.length - 1, i + halfWindow);
    // Peaks touching the clip edge are unreliable.
    if (i - halfWindow < 0 || i + halfWindow > values.length - 1) continue;
    for (let j = from; j <= to; j++) {
      const w = values[j]!;
      if (Number.isNaN(w)) {
        isMax = false;
        break;
      }
      // Strictly greater on the left, >= on the right: one index per plateau.
      if ((j < i && w >= v) || (j > i && w > v)) {
        isMax = false;
        break;
      }
      if (w < lo) lo = w;
    }
    if (isMax && v - lo >= minProminence) peaks.push(i);
  }
  return peaks;
}

export function findTroughs(values: number[], halfWindow: number, minProminence: number): number[] {
  return findPeaks(
    values.map((v) => -v),
    halfWindow,
    minProminence,
  );
}

export function median(values: number[]): number {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return NaN;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid]! : (v[mid - 1]! + v[mid]!) / 2;
}

export function describe(values: number[]) {
  const v = values.filter((x) => Number.isFinite(x));
  const n = v.length;
  if (n === 0) return null;
  const mean = v.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return {
    mean,
    median: median(v),
    sd,
    min: Math.min(...v),
    max: Math.max(...v),
    n,
  };
}
