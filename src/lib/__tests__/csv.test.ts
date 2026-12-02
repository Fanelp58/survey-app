import { describe, expect, it } from "vitest";
import { computeDatasetSummary, exportSampleToCsv, parseCsvString } from "../csv";
import { runSampling } from "../sampling/samplers";

describe("CSV Importer & Exporter", () => {
  it("parses semicolon CSV with UTF-8 BOM and French decimal commas", () => {
    const csv = "\uFEFFNum;Nom;Strate;Grappe;Y\n1;Alice;S1;G1;12,5\n2;Bob;S2;G2;7,5";
    const rows = parseCsvString(csv);
    expect(rows).toEqual([
      { Num: 1, Nom: "Alice", Strate: "S1", Grappe: "G1", Y: 12.5 },
      { Num: 2, Nom: "Bob", Strate: "S2", Grappe: "G2", Y: 7.5 },
    ]);

    const summary = computeDatasetSummary("Test", rows);
    expect(summary.N).toBe(2);
    expect(summary.M).toBe(2);
    expect(summary.totalY).toBeCloseTo(20, 9);
  });

  it("exports sampled units with UTF-8 BOM", () => {
    const rows = parseCsvString("Num,Nom,Strate,Grappe,Y\n1,U1,A,G1,10\n2,U2,A,G1,20");
    const res = runSampling("sas", rows, { n: 2, remise: false }, 1);
    const out = exportSampleToCsv(res.units);
    expect(out.startsWith("\uFEFFNum;Nom;Strate;Grappe;Y;pi;poids")).toBe(true);
  });
});
