import type { SamplingStats } from "../types";

const Z_95 = 1.959963984540054;

/** Unbiased sample variance S^2 = sum((x - mean)^2) / (n - 1). */
export function sampleVariance(values: readonly number[]): number {
  const n = values.length;
  if (n < 2) return 0;

  let sum = 0;
  for (const v of values) sum += v;
  const mean = sum / n;

  let sumSq = 0;
  for (const v of values) {
    const diff = v - mean;
    sumSq += diff * diff;
  }
  return sumSq / (n - 1);
}

/** Deville-Tillé variance estimator for unequal-probability WOR sampling. */
export function devilleVariance(htTerms: readonly number[], pis: readonly number[]): number {
  const m = htTerms.length;
  if (m < 2) return 0;

  const oneMinusPi: number[] = [];
  let sumOneMinusPi = 0;
  for (const pi of pis) {
    const v = Math.max(0, 1 - pi);
    oneMinusPi.push(v);
    sumOneMinusPi += v;
  }

  if (sumOneMinusPi <= 1e-12) return 0;

  let sumD2 = 0;
  let tTilde = 0;
  for (let i = 0; i < m; i++) {
    const d = oneMinusPi[i] / sumOneMinusPi;
    sumD2 += d * d;
    tTilde += d * htTerms[i];
  }

  const denom = 1 - sumD2;
  if (denom <= 1e-12) return 0;

  let sumSq = 0;
  for (let i = 0; i < m; i++) {
    const diff = htTerms[i] - tTilde;
    sumSq += oneMinusPi[i] * diff * diff;
  }

  return sumSq / denom;
}

export function buildStats(
  total: number,
  varianceTotalRaw: number,
  populationN: number,
  populationM: number,
  sampleSize: number,
  populationYs: readonly number[]
): SamplingStats {
  const varianceTotal = Math.max(0, varianceTotalRaw);
  const mean = populationN > 0 ? total / populationN : 0;
  const varianceMean = populationN > 0 ? varianceTotal / (populationN * populationN) : 0;
  const seTotal = Math.sqrt(varianceTotal);
  const seMean = Math.sqrt(varianceMean);

  const cv = Math.abs(total) > 1e-12 ? (seTotal / Math.abs(total)) * 100 : null;
  const marginTotal = Z_95 * seTotal;
  const marginMean = Z_95 * seMean;

  let deff: number | null = null;
  if (populationN > 1 && sampleSize > 0 && populationYs.length >= 2) {
    const popS2 = sampleVariance(populationYs);
    const nEff = Math.min(sampleSize, populationN);
    const srsVarMean = (1 - nEff / populationN) * (popS2 / nEff);
    if (srsVarMean > 1e-12) {
      deff = varianceMean / srsVarMean;
    }
  }

  return {
    total,
    mean,
    varianceTotal,
    varianceMean,
    seTotal,
    seMean,
    cv,
    ci95Total: [total - marginTotal, total + marginTotal],
    ci95Mean: [mean - marginMean, mean + marginMean],
    deff,
    sampleSize,
    populationN,
    populationM,
  };
}
