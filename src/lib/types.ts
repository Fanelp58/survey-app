export interface PopulationUnit {
  Num: number;
  Nom: string;
  Strate: string;
  Grappe: string;
  Y: number;
}

export interface SampledUnit extends PopulationUnit {
  pi: number;
  weight: number;
  draw_index: number;
}

export type SamplingMethod =
  | "sas"
  | "stratification"
  | "grappes"
  | "deux_degres"
  | "pps"
  | "stratif_pps";

export interface SamplingStats {
  total: number;
  mean: number;
  varianceTotal: number;
  varianceMean: number;
  seTotal: number;
  seMean: number;
  cv: number | null;
  ci95Total: [number, number];
  ci95Mean: [number, number];
  deff: number | null;
  sampleSize: number;
  populationN: number;
  populationM: number;
}

export interface SamplingResult {
  method: SamplingMethod;
  methodLabel: string;
  params: Record<string, unknown>;
  seed: number | null;
  units: SampledUnit[];
  stats: SamplingStats;
}

export interface StratumSummary {
  strate: string;
  Nh: number;
  Mh: number;
  totalY: number;
  meanY: number;
}

export interface DatasetSummary {
  name: string;
  N: number;
  M: number;
  totalY: number;
  meanY: number;
  strata: StratumSummary[];
}
