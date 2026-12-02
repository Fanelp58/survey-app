import type {
  PopulationUnit,
  SampledUnit,
  SamplingMethod,
  SamplingResult,
} from "../types";
import { buildStats, devilleVariance, sampleVariance } from "./math";
import { Rng } from "./rng";

export const METHOD_LABELS: Record<SamplingMethod, string> = {
  sas: "Sondage Aléatoire Simple (SAS)",
  stratification: "Sondage Stratifié",
  grappes: "Sondage par Grappes",
  deux_degres: "Sondage à Deux Degrés",
  pps: "Probabilités Proportionnelles à la Taille (PPS)",
  stratif_pps: "Stratifié à Deux Degrés (PPS)",
};

export interface SasParams {
  n: number;
  remise: boolean;
}

export interface StratifiedParams {
  tailles: Record<string, number>;
  remise: boolean;
}

export interface ClusterParams {
  m: number;
  remise: boolean;
}

export interface TwoStageParams {
  m: number;
  k: number;
  remUP: boolean;
  remUS: boolean;
}

export interface PpsParams {
  m: number;
  remise: boolean;
}

export interface StratifiedPpsParams {
  clusters: Record<string, number>;
  units: Record<string, number>;
  remUP: boolean;
  remUS: boolean;
}

export type SamplingParams =
  | SasParams
  | StratifiedParams
  | ClusterParams
  | TwoStageParams
  | PpsParams
  | StratifiedPpsParams;

function sum(nums: readonly number[]): number {
  let s = 0;
  for (const n of nums) s += n;
  return s;
}

function countClusters(units: readonly PopulationUnit[]): number {
  return new Set(units.map((u) => u.Grappe)).size;
}

function groupBy<T>(items: readonly T[], keyFn: (item: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const key = keyFn(item);
    const list = map.get(key);
    if (list) {
      list.push(item);
    } else {
      map.set(key, [item]);
    }
  }
  return map;
}

interface ClusterGroup {
  id: string;
  size: number;
  units: PopulationUnit[];
}

function drawPpsWithReplacement(
  clusters: readonly ClusterGroup[],
  totalSize: number,
  m: number,
  rng: Rng
): ClusterGroup[] {
  const cumulative: number[] = [];
  let running = 0;
  for (const c of clusters) {
    running += c.size;
    cumulative.push(running);
  }

  const selected: ClusterGroup[] = [];
  for (let i = 0; i < m; i++) {
    const r = rng.int(1, totalSize);
    let chosen = clusters[clusters.length - 1];
    for (let idx = 0; idx < cumulative.length; idx++) {
      if (cumulative[idx] >= r) {
        chosen = clusters[idx];
        break;
      }
    }
    selected.push(chosen);
  }
  return selected;
}

function drawPpsSystematic(
  clusters: readonly ClusterGroup[],
  totalSize: number,
  m: number,
  rng: Rng
): ClusterGroup[] {
  const shuffled = rng.shuffle(clusters);
  const step = totalSize / m;
  const start = rng.float() * step;

  const selected: ClusterGroup[] = [];
  let cum = 0;
  let targetIdx = 0;

  for (const c of shuffled) {
    cum += c.size;
    while (targetIdx < m) {
      const point = start + targetIdx * step;
      if (point <= cum + 1e-12) {
        selected.push(c);
        targetIdx++;
      } else {
        break;
      }
    }
    if (targetIdx >= m) break;
  }

  return selected;
}

function sampleSas(
  populationUnits: readonly PopulationUnit[],
  params: SasParams,
  rng: Rng
): SamplingResult {
  const N = populationUnits.length;
  const n = Math.trunc(params.n || 0);
  const remise = Boolean(params.remise);

  if (N === 0) throw new Error("La population est vide.");
  if (n < 1) throw new Error("La taille de l'échantillon (n) doit être au moins 1.");
  if (!remise && n > N) {
    throw new Error(`La taille demandée (${n}) dépasse la taille de la population (${N}).`);
  }

  const drawn = remise
    ? rng.sampleWithReplacement(populationUnits, n)
    : rng.sampleWithoutReplacement(populationUnits, n);

  const pi = remise ? 1 / N : n / N;
  const weight = N / n;

  const sampleUnits: SampledUnit[] = drawn.map((unit, idx) => ({
    ...unit,
    pi,
    weight,
    draw_index: idx + 1,
  }));

  const ys = sampleUnits.map((u) => u.Y);
  const total = weight * sum(ys);
  const s2 = sampleVariance(ys);
  const varTotal = remise ? N * N * (s2 / n) : N * N * (1 - n / N) * (s2 / n);

  return {
    method: "sas",
    methodLabel: METHOD_LABELS.sas,
    params: { n, remise },
    seed: rng.seed,
    units: sampleUnits,
    stats: buildStats(
      total,
      varTotal,
      N,
      countClusters(populationUnits),
      n,
      populationUnits.map((u) => u.Y)
    ),
  };
}

function sampleStratified(
  populationUnits: readonly PopulationUnit[],
  params: StratifiedParams,
  rng: Rng
): SamplingResult {
  const N = populationUnits.length;
  if (N === 0) throw new Error("La population est vide.");

  const tailles = params.tailles ?? {};
  const remise = Boolean(params.remise);
  const byStratum = groupBy(populationUnits, (u) => u.Strate);

  let totalSampleRequested = 0;
  for (const [strate, nhRaw] of Object.entries(tailles)) {
    const nh = Math.trunc(nhRaw || 0);
    if (nh < 0) throw new Error(`Taille négative pour la strate '${strate}'.`);
    if (nh === 0) continue;
    const stratumUnits = byStratum.get(strate);
    if (!stratumUnits) {
      throw new Error(`La strate '${strate}' n'existe pas dans la population.`);
    }
    const Nh = stratumUnits.length;
    if (!remise && nh > Nh) {
      throw new Error(`Taille trop grande pour la strate '${strate}' (${nh} > ${Nh}).`);
    }
    totalSampleRequested += nh;
  }

  if (totalSampleRequested < 1) {
    throw new Error("Veuillez sélectionner au moins 1 unité au total dans les strates.");
  }

  const sampleUnits: SampledUnit[] = [];
  let totalEst = 0;
  let varTotal = 0;
  let drawIdx = 1;

  for (const [strate, stratumUnits] of byStratum.entries()) {
    const nh = Math.trunc(tailles[strate] ?? 0);
    if (nh <= 0) continue;

    const Nh = stratumUnits.length;
    const drawn = remise
      ? rng.sampleWithReplacement(stratumUnits, nh)
      : rng.sampleWithoutReplacement(stratumUnits, nh);

    const pi = remise ? 1 / Nh : nh / Nh;
    const weight = Nh / nh;

    const ys: number[] = [];
    for (const unit of drawn) {
      sampleUnits.push({
        ...unit,
        pi,
        weight,
        draw_index: drawIdx++,
      });
      ys.push(unit.Y);
    }

    totalEst += weight * sum(ys);
    const sh2 = sampleVariance(ys);
    varTotal += remise ? Nh * Nh * (sh2 / nh) : Nh * Nh * (1 - nh / Nh) * (sh2 / nh);
  }

  return {
    method: "stratification",
    methodLabel: METHOD_LABELS.stratification,
    params: { tailles, remise },
    seed: rng.seed,
    units: sampleUnits,
    stats: buildStats(
      totalEst,
      varTotal,
      N,
      countClusters(populationUnits),
      sampleUnits.length,
      populationUnits.map((u) => u.Y)
    ),
  };
}

function sampleCluster(
  populationUnits: readonly PopulationUnit[],
  params: ClusterParams,
  rng: Rng
): SamplingResult {
  const N = populationUnits.length;
  if (N === 0) throw new Error("La population est vide.");

  const m = Math.trunc(params.m || 0);
  const remise = Boolean(params.remise);
  const byCluster = groupBy(populationUnits, (u) => u.Grappe);
  const clusterIds = Array.from(byCluster.keys());
  const M = clusterIds.length;

  if (m < 1) throw new Error("Le nombre de grappes (m) doit être au moins 1.");
  if (!remise && m > M) {
    throw new Error(
      `Le nombre de grappes demandé (${m}) dépasse le nombre de grappes disponibles (${M}).`
    );
  }

  const selectedClusters = remise
    ? rng.sampleWithReplacement(clusterIds, m)
    : rng.sampleWithoutReplacement(clusterIds, m);

  const pi = remise ? 1 / M : m / M;
  const weight = M / m;

  const sampleUnits: SampledUnit[] = [];
  const clusterTotals: number[] = [];
  let drawIdx = 1;

  for (const clusterId of selectedClusters) {
    let cTotal = 0;
    for (const unit of byCluster.get(clusterId) ?? []) {
      sampleUnits.push({
        ...unit,
        pi,
        weight,
        draw_index: drawIdx,
      });
      cTotal += unit.Y;
    }
    clusterTotals.push(cTotal);
    drawIdx++;
  }

  const totalEst = weight * sum(clusterTotals);
  const sT2 = sampleVariance(clusterTotals);
  const varTotal = remise ? M * M * (sT2 / m) : M * M * (1 - m / M) * (sT2 / m);

  return {
    method: "grappes",
    methodLabel: METHOD_LABELS.grappes,
    params: { m, remise },
    seed: rng.seed,
    units: sampleUnits,
    stats: buildStats(
      totalEst,
      varTotal,
      N,
      M,
      sampleUnits.length,
      populationUnits.map((u) => u.Y)
    ),
  };
}

function sampleTwoStage(
  populationUnits: readonly PopulationUnit[],
  params: TwoStageParams,
  rng: Rng
): SamplingResult {
  const N = populationUnits.length;
  if (N === 0) throw new Error("La population est vide.");

  const m = Math.trunc(params.m || 0);
  const k = Math.trunc(params.k || 0);
  const remUP = Boolean(params.remUP);
  const remUS = Boolean(params.remUS);

  const byCluster = groupBy(populationUnits, (u) => u.Grappe);
  const clusterIds = Array.from(byCluster.keys());
  const M = clusterIds.length;

  if (m < 1) throw new Error("Le nombre d'unités primaires (UP) doit être au moins 1.");
  if (k < 1) throw new Error("Le nombre d'unités secondaires (US) doit être au moins 1.");
  if (!remUP && m > M) {
    throw new Error(
      `Le nombre d'UP demandé (${m}) dépasse le nombre de grappes disponibles (${M}).`
    );
  }

  const selectedClusters = remUP
    ? rng.sampleWithReplacement(clusterIds, m)
    : rng.sampleWithoutReplacement(clusterIds, m);

  const piUP = remUP ? 1 / M : m / M;
  const weightUP = M / m;

  const sampleUnits: SampledUnit[] = [];
  const clusterEstTotals: number[] = [];
  const withinVars: number[] = [];
  let drawIdx = 1;

  for (const clusterId of selectedClusters) {
    const clusterUnits = byCluster.get(clusterId) ?? [];
    const Nc = clusterUnits.length;

    if (!remUS && k > Nc) {
      throw new Error(
        `La grappe '${clusterId}' ne contient que ${Nc} unité(s), impossible d'en tirer ${k} sans remise.`
      );
    }

    const drawnUnits = remUS
      ? rng.sampleWithReplacement(clusterUnits, k)
      : rng.sampleWithoutReplacement(clusterUnits, k);

    const piUS = remUS ? 1 / Nc : k / Nc;
    const weightUS = Nc / k;
    const weightTotal = weightUP * weightUS;
    const piTotal = piUP * piUS;

    const ys: number[] = [];
    for (const unit of drawnUnits) {
      sampleUnits.push({
        ...unit,
        pi: piTotal,
        weight: weightTotal,
        draw_index: drawIdx,
      });
      ys.push(unit.Y);
    }

    const tHatC = weightUS * sum(ys);
    clusterEstTotals.push(tHatC);

    const sc2 = sampleVariance(ys);
    const varWithinC = remUS
      ? Nc * Nc * (sc2 / k)
      : Nc * Nc * (1 - k / Nc) * (sc2 / k);
    withinVars.push(varWithinC);
    drawIdx++;
  }

  const totalEst = weightUP * sum(clusterEstTotals);
  const sT2 = sampleVariance(clusterEstTotals);
  const varTotal = remUP
    ? M * M * (sT2 / m)
    : M * M * (1 - m / M) * (sT2 / m) + (M / m) * sum(withinVars);

  return {
    method: "deux_degres",
    methodLabel: METHOD_LABELS.deux_degres,
    params: { m, k, remUP, remUS },
    seed: rng.seed,
    units: sampleUnits,
    stats: buildStats(
      totalEst,
      varTotal,
      N,
      M,
      sampleUnits.length,
      populationUnits.map((u) => u.Y)
    ),
  };
}

function samplePps(
  populationUnits: readonly PopulationUnit[],
  params: PpsParams,
  rng: Rng
): SamplingResult {
  const N = populationUnits.length;
  if (N === 0) throw new Error("La population est vide.");

  const m = Math.trunc(params.m || 0);
  const remise = Boolean(params.remise);
  const byCluster = groupBy(populationUnits, (u) => u.Grappe);
  const M = byCluster.size;

  if (m < 1) throw new Error("Le nombre de grappes (m) doit être au moins 1.");
  if (!remise && m > M) {
    throw new Error(
      `Le nombre de grappes demandé (${m}) dépasse le nombre de grappes disponibles (${M}).`
    );
  }

  const clusters: ClusterGroup[] = Array.from(byCluster.entries()).map(([id, units]) => ({
    id,
    size: units.length,
    units,
  }));

  const popYs = populationUnits.map((u) => u.Y);

  if (remise) {
    const selected = drawPpsWithReplacement(clusters, N, m, rng);
    const sampleUnits: SampledUnit[] = [];
    const zs: number[] = [];

    selected.forEach((chosen, draw) => {
      const p = chosen.size / N;
      const weight = 1 / (m * p);
      let cTotal = 0;

      for (const unit of chosen.units) {
        sampleUnits.push({
          ...unit,
          pi: p,
          weight,
          draw_index: draw + 1,
        });
        cTotal += unit.Y;
      }
      zs.push(cTotal / p);
    });

    const totalEst = sum(zs) / m;
    const varTotal = m >= 2 ? sampleVariance(zs) / m : 0;

    return {
      method: "pps",
      methodLabel: METHOD_LABELS.pps,
      params: { m, remise: true },
      seed: rng.seed,
      units: sampleUnits,
      stats: buildStats(totalEst, varTotal, N, M, sampleUnits.length, popYs),
    };
  }

  for (const c of clusters) {
    if (m * c.size > N) {
      throw new Error(
        `En PPS sans remise, la grappe '${c.id}' (taille ${c.size}) dépasse le seuil maximal (${N}/${m}). Réduisez m ou activez 'Avec remise'.`
      );
    }
  }

  const selected = drawPpsSystematic(clusters, N, m, rng);
  const sampleUnits: SampledUnit[] = [];
  const htTerms: number[] = [];
  const pis: number[] = [];

  selected.forEach((c, idx) => {
    const pi = (m * c.size) / N;
    const weight = 1 / pi;
    let cTotal = 0;

    for (const unit of c.units) {
      sampleUnits.push({
        ...unit,
        pi,
        weight,
        draw_index: idx + 1,
      });
      cTotal += unit.Y;
    }

    htTerms.push(cTotal / pi);
    pis.push(pi);
  });

  const totalEst = sum(htTerms);
  const varTotal = devilleVariance(htTerms, pis);

  return {
    method: "pps",
    methodLabel: METHOD_LABELS.pps,
    params: { m, remise: false },
    seed: rng.seed,
    units: sampleUnits,
    stats: buildStats(totalEst, varTotal, N, M, sampleUnits.length, popYs),
  };
}

function sampleStratifiedPps(
  populationUnits: readonly PopulationUnit[],
  params: StratifiedPpsParams,
  rng: Rng
): SamplingResult {
  const N = populationUnits.length;
  if (N === 0) throw new Error("La population est vide.");

  const clustersReq = params.clusters ?? {};
  const unitsReq = params.units ?? {};
  const remUP = Boolean(params.remUP);
  const remUS = Boolean(params.remUS);

  // Group strictly by Strate -> Grappe so identical cluster IDs across strata never collide
  const byStratumCluster = new Map<string, Map<string, PopulationUnit[]>>();
  for (const unit of populationUnits) {
    let clusterMap = byStratumCluster.get(unit.Strate);
    if (!clusterMap) {
      clusterMap = new Map<string, PopulationUnit[]>();
      byStratumCluster.set(unit.Strate, clusterMap);
    }
    const list = clusterMap.get(unit.Grappe);
    if (list) {
      list.push(unit);
    } else {
      clusterMap.set(unit.Grappe, [unit]);
    }
  }

  let totalClustersRequested = 0;
  for (const [strate, mhRaw] of Object.entries(clustersReq)) {
    const mh = Math.trunc(mhRaw || 0);
    const kh = Math.trunc(unitsReq[strate] ?? 0);
    if (mh < 0 || kh < 0) {
      throw new Error(`Valeur négative pour la strate '${strate}'.`);
    }
    if (mh === 0 && kh === 0) continue;
    if (mh > 0 && kh < 1) {
      throw new Error(
        `Veuillez indiquer le nombre d'US par grappe pour la strate '${strate}'.`
      );
    }
    if (kh > 0 && mh < 1) {
      throw new Error(`Veuillez indiquer le nombre de grappes pour la strate '${strate}'.`);
    }
    const stratumClusters = byStratumCluster.get(strate);
    if (!stratumClusters) {
      throw new Error(`La strate '${strate}' n'existe pas.`);
    }
    const Mh = stratumClusters.size;
    if (!remUP && mh > Mh) {
      throw new Error(
        `Trop de grappes demandées dans la strate '${strate}' (${mh} > ${Mh}).`
      );
    }
    totalClustersRequested += mh;
  }

  if (totalClustersRequested < 1) {
    throw new Error(
      "Veuillez sélectionner au moins 1 grappe dans au moins une strate."
    );
  }

  const sampleUnits: SampledUnit[] = [];
  let totalEst = 0;
  let varTotal = 0;
  let drawIdx = 1;

  for (const [strate, clustersMap] of byStratumCluster.entries()) {
    const mh = Math.trunc(clustersReq[strate] ?? 0);
    const kh = Math.trunc(unitsReq[strate] ?? 0);
    if (mh < 1 || kh < 1) continue;

    let Nh = 0;
    const clusters: ClusterGroup[] = [];
    for (const [id, cUnits] of clustersMap.entries()) {
      Nh += cUnits.length;
      clusters.push({ id, size: cUnits.length, units: cUnits });
    }

    if (!remUP) {
      for (const c of clusters) {
        if (mh * c.size > Nh) {
          throw new Error(
            `En PPS sans remise (strate '${strate}'), la grappe '${c.id}' (taille ${c.size}) dépasse ${Nh}/${mh}.`
          );
        }
      }
    }

    const selected = remUP
      ? drawPpsWithReplacement(clusters, Nh, mh, rng)
      : drawPpsSystematic(clusters, Nh, mh, rng);

    const stratumHtTerms: number[] = [];
    const stratumPis: number[] = [];
    const stratumWithinVars: number[] = [];
    const stratumZs: number[] = [];

    for (const c of selected) {
      const Nci = c.size;
      if (!remUS && kh > Nci) {
        throw new Error(
          `La grappe '${c.id}' (strate '${strate}') n'a que ${Nci} unité(s), impossible d'en tirer ${kh} sans remise.`
        );
      }

      const drawnUS = remUS
        ? rng.sampleWithReplacement(c.units, kh)
        : rng.sampleWithoutReplacement(c.units, kh);

      const piUP = remUP ? Nci / Nh : (mh * Nci) / Nh;
      const weightUP = remUP ? 1 / (mh * piUP) : 1 / piUP;
      const piUS = remUS ? 1 / Nci : kh / Nci;
      const weightUS = Nci / kh;

      const piTotal = piUP * piUS;
      const weightTotal = weightUP * weightUS;

      const ys: number[] = [];
      for (const unit of drawnUS) {
        sampleUnits.push({
          ...unit,
          pi: piTotal,
          weight: weightTotal,
          draw_index: drawIdx,
        });
        ys.push(unit.Y);
      }

      const tHatC = weightUS * sum(ys);
      const sc2 = sampleVariance(ys);
      const varWithinC = remUS
        ? Nci * Nci * (sc2 / kh)
        : Nci * Nci * (1 - kh / Nci) * (sc2 / kh);

      if (remUP) {
        stratumZs.push(tHatC / piUP);
      } else {
        stratumHtTerms.push(tHatC / piUP);
        stratumPis.push(piUP);
        stratumWithinVars.push(varWithinC / piUP);
      }
      drawIdx++;
    }

    if (remUP) {
      totalEst += sum(stratumZs) / mh;
      varTotal += mh >= 2 ? sampleVariance(stratumZs) / mh : 0;
    } else {
      totalEst += sum(stratumHtTerms);
      const varBetween = devilleVariance(stratumHtTerms, stratumPis);
      const varWithin = sum(stratumWithinVars);
      varTotal += varBetween + varWithin;
    }
  }

  return {
    method: "stratif_pps",
    methodLabel: METHOD_LABELS.stratif_pps,
    params: { clusters: clustersReq, units: unitsReq, remUP, remUS },
    seed: rng.seed,
    units: sampleUnits,
    stats: buildStats(
      totalEst,
      varTotal,
      N,
      countClusters(populationUnits),
      sampleUnits.length,
      populationUnits.map((u) => u.Y)
    ),
  };
}

export function runSampling(
  method: SamplingMethod,
  populationUnits: readonly PopulationUnit[],
  params: SamplingParams,
  seed: number | null = null
): SamplingResult {
  const rng = new Rng(seed);
  switch (method) {
    case "sas":
      return sampleSas(populationUnits, params as SasParams, rng);
    case "stratification":
      return sampleStratified(populationUnits, params as StratifiedParams, rng);
    case "grappes":
      return sampleCluster(populationUnits, params as ClusterParams, rng);
    case "deux_degres":
      return sampleTwoStage(populationUnits, params as TwoStageParams, rng);
    case "pps":
      return samplePps(populationUnits, params as PpsParams, rng);
    case "stratif_pps":
      return sampleStratifiedPps(populationUnits, params as StratifiedPpsParams, rng);
    default:
      throw new Error(`Méthode d'échantillonnage inconnue : '${method}'.`);
  }
}
