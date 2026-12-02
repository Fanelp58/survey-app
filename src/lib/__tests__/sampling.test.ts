import { describe, expect, it } from "vitest";
import { runSampling } from "../sampling/samplers";
import type { PopulationUnit } from "../types";

function buildPopulation(): PopulationUnit[] {
  return [
    { Num: 1, Nom: "U1", Strate: "A", Grappe: "G1", Y: 10 },
    { Num: 2, Nom: "U2", Strate: "A", Grappe: "G1", Y: 20 },
    { Num: 3, Nom: "U3", Strate: "A", Grappe: "G2", Y: 30 },
    { Num: 4, Nom: "U4", Strate: "A", Grappe: "G2", Y: 40 },
    { Num: 5, Nom: "U5", Strate: "B", Grappe: "G1", Y: 50 },
    { Num: 6, Nom: "U6", Strate: "B", Grappe: "G1", Y: 60 },
    { Num: 7, Nom: "U7", Strate: "B", Grappe: "G3", Y: 70 },
    { Num: 8, Nom: "U8", Strate: "B", Grappe: "G3", Y: 80 },
  ];
}

describe("Sampling Engine", () => {
  it("SAS census gives exact total and zero variance", () => {
    const res = runSampling("sas", buildPopulation(), { n: 8, remise: false }, 42);
    expect(res.units).toHaveLength(8);
    expect(res.stats.total).toBeCloseTo(360, 9);
    expect(res.stats.mean).toBeCloseTo(45, 9);
    expect(res.stats.varianceTotal).toBeCloseTo(0, 9);
  });

  it("SAS seed is reproducible", () => {
    const pop = buildPopulation();
    const r1 = runSampling("sas", pop, { n: 4, remise: false }, 123);
    const r2 = runSampling("sas", pop, { n: 4, remise: false }, 123);
    expect(r1.units).toEqual(r2.units);
    expect(r1.stats.total).toBeCloseTo(r2.stats.total, 9);
  });

  it("SAS throws when n exceeds population without replacement", () => {
    expect(() =>
      runSampling("sas", buildPopulation(), { n: 9, remise: false })
    ).toThrow();
  });

  it("SAS with replacement allows larger n", () => {
    const res = runSampling("sas", buildPopulation(), { n: 12, remise: true }, 7);
    expect(res.units).toHaveLength(12);
    expect(res.stats.varianceTotal).toBeGreaterThan(0);
    expect(res.units[0].pi).toBeCloseTo(1 / 8, 9);
  });

  it("Stratified census gives exact total and zero variance", () => {
    const res = runSampling(
      "stratification",
      buildPopulation(),
      { tailles: { A: 4, B: 4 }, remise: false },
      10
    );
    expect(res.stats.total).toBeCloseTo(360, 9);
    expect(res.stats.varianceTotal).toBeCloseTo(0, 9);
  });

  it("Cluster census gives exact total and zero variance", () => {
    const res = runSampling("grappes", buildPopulation(), { m: 3, remise: false }, 11);
    expect(res.units).toHaveLength(8);
    expect(res.stats.total).toBeCloseTo(360, 9);
    expect(res.stats.varianceTotal).toBeCloseTo(0, 9);
  });

  it("Two-stage throws if k exceeds cluster size without replacement", () => {
    expect(() =>
      runSampling(
        "deux_degres",
        buildPopulation(),
        { m: 3, k: 3, remUP: false, remUS: false },
        5
      )
    ).toThrow();
  });

  it("Two-stage census gives exact total and zero variance", () => {
    const pop: PopulationUnit[] = [
      { Num: 1, Nom: "U1", Strate: "A", Grappe: "G1", Y: 10 },
      { Num: 2, Nom: "U2", Strate: "A", Grappe: "G1", Y: 20 },
      { Num: 3, Nom: "U3", Strate: "A", Grappe: "G2", Y: 30 },
      { Num: 4, Nom: "U4", Strate: "A", Grappe: "G2", Y: 40 },
    ];
    const res = runSampling(
      "deux_degres",
      pop,
      { m: 2, k: 2, remUP: false, remUS: false },
      1
    );
    expect(res.stats.total).toBeCloseTo(100, 9);
    expect(res.stats.varianceTotal).toBeCloseTo(0, 9);
  });

  it("PPS systematic WOR and WR both work", () => {
    const pop = buildPopulation();
    const wor = runSampling("pps", pop, { m: 2, remise: false }, 99);
    expect(wor.units.length).toBeGreaterThan(0);
    expect(wor.stats.varianceTotal).toBeGreaterThanOrEqual(0);

    const wr = runSampling("pps", pop, { m: 4, remise: true }, 99);
    expect(wr.units.length).toBeGreaterThan(0);
    expect(wr.stats.varianceTotal).toBeGreaterThanOrEqual(0);
  });

  it("Stratified PPS does not collide identical cluster IDs across strata", () => {
    const res = runSampling(
      "stratif_pps",
      buildPopulation(),
      {
        clusters: { A: 2, B: 2 },
        units: { A: 2, B: 2 },
        remUP: false,
        remUS: false,
      },
      21
    );
    expect(res.units).toHaveLength(8);
    expect(res.stats.total).toBeCloseTo(360, 9);
    expect(res.stats.varianceTotal).toBeCloseTo(0, 9);
  });
});
