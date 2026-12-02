import type { DatasetSummary, PopulationUnit, SampledUnit } from "./types";

const REQUIRED_COLUMNS = ["num", "nom", "strate", "grappe", "y"] as const;

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

function detectDelimiter(headerLine: string): ";" | "," {
  const semicolons = (headerLine.match(/;/g) ?? []).length;
  const commas = (headerLine.match(/,/g) ?? []).length;
  return semicolons >= commas ? ";" : ",";
}

function mapHeaderColumns(headerCols: string[]): Record<(typeof REQUIRED_COLUMNS)[number], number> {
  const map: Record<string, number> = {};
  headerCols.forEach((col, idx) => {
    const normalized = col.trim().toLowerCase();
    if (normalized !== "") {
      map[normalized] = idx;
    }
  });

  for (const required of REQUIRED_COLUMNS) {
    if (!(required in map)) {
      throw new Error("En-tête CSV invalide. Colonnes requises : Num, Nom, Strate, Grappe, Y.");
    }
  }

  return map as Record<(typeof REQUIRED_COLUMNS)[number], number>;
}

/**
 * Parse CSV text (UTF-8, optional BOM, `;` or `,` delimiter, `,` or `.` decimal)
 * into normalized population units.
 */
export function parseCsvString(content: string): PopulationUnit[] {
  let clean = content;
  if (clean.charCodeAt(0) === 0xfeff) {
    clean = clean.slice(1);
  }

  const nonEmptyLines = clean
    .split(/\r\n|\r|\n/)
    .filter((line) => line.trim() !== "");

  if (nonEmptyLines.length < 2) {
    throw new Error(
      "Le fichier CSV doit contenir une ligne d'en-tête et au moins une ligne de données."
    );
  }

  const delimiter = detectDelimiter(nonEmptyLines[0]);
  const headerCols = splitCsvLine(nonEmptyLines[0], delimiter);
  const colMap = mapHeaderColumns(headerCols);

  const rows: PopulationUnit[] = [];
  for (let i = 1; i < nonEmptyLines.length; i++) {
    const lineNum = i + 1;
    const raw = splitCsvLine(nonEmptyLines[i], delimiter);
    if (raw.length < REQUIRED_COLUMNS.length) {
      throw new Error(`Ligne ${lineNum} invalide : nombre de colonnes insuffisant.`);
    }

    const numRaw = (raw[colMap.num] ?? "").trim();
    const nom = (raw[colMap.nom] ?? "").trim();
    const strate = (raw[colMap.strate] ?? "").trim();
    const grappe = (raw[colMap.grappe] ?? "").trim();
    let yRaw = (raw[colMap.y] ?? "").trim();

    if (delimiter === ";") {
      yRaw = yRaw.replace(",", ".");
    }

    const numVal = Number(numRaw);
    if (numRaw === "" || !Number.isFinite(numVal) || !Number.isInteger(numVal)) {
      throw new Error(`Ligne ${lineNum} : 'Num' doit être un entier valide.`);
    }
    if (strate === "") {
      throw new Error(`Ligne ${lineNum} : 'Strate' ne peut pas être vide.`);
    }
    if (grappe === "") {
      throw new Error(`Ligne ${lineNum} : 'Grappe' ne peut pas être vide.`);
    }
    const yVal = Number(yRaw);
    if (yRaw === "" || !Number.isFinite(yVal)) {
      throw new Error(`Ligne ${lineNum} : 'Y' doit être une valeur numérique valide.`);
    }

    rows.push({
      Num: numVal,
      Nom: nom !== "" ? nom : `U${numVal}`,
      Strate: strate,
      Grappe: grappe,
      Y: yVal,
    });
  }

  if (rows.length === 0) {
    throw new Error("Aucune donnée valide trouvée dans le CSV.");
  }

  return rows;
}

export function computeDatasetSummary(name: string, units: PopulationUnit[]): DatasetSummary {
  const N = units.length;
  const clusterSet = new Set<string>();
  const strataMap = new Map<string, { Nh: number; clusters: Set<string>; totalY: number }>();
  let totalY = 0;

  for (const unit of units) {
    clusterSet.add(unit.Grappe);
    totalY += unit.Y;

    let entry = strataMap.get(unit.Strate);
    if (!entry) {
      entry = { Nh: 0, clusters: new Set<string>(), totalY: 0 };
      strataMap.set(unit.Strate, entry);
    }
    entry.Nh += 1;
    entry.clusters.add(unit.Grappe);
    entry.totalY += unit.Y;
  }

  const strata = Array.from(strataMap.entries())
    .sort(([a], [b]) => a.localeCompare(b, "fr"))
    .map(([strate, info]) => ({
      strate,
      Nh: info.Nh,
      Mh: info.clusters.size,
      totalY: info.totalY,
      meanY: info.Nh > 0 ? info.totalY / info.Nh : 0,
    }));

  return {
    name,
    N,
    M: clusterSet.size,
    totalY,
    meanY: N > 0 ? totalY / N : 0,
    strata,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(";") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSampleToCsv(units: SampledUnit[]): string {
  const header = ["Num", "Nom", "Strate", "Grappe", "Y", "pi", "poids"].join(";");
  const lines = units.map((u) =>
    [
      escapeCsvCell(u.Num),
      escapeCsvCell(u.Nom),
      escapeCsvCell(u.Strate),
      escapeCsvCell(u.Grappe),
      escapeCsvCell(u.Y),
      escapeCsvCell(u.pi),
      escapeCsvCell(u.weight),
    ].join(";")
  );
  return "\uFEFF" + [header, ...lines].join("\r\n");
}
