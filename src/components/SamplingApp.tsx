"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Layers,
  Play,
  RefreshCw,
  SlidersHorizontal,
} from "lucide-react";
import sampleDatasetJson from "@/data/sampleDataset.json";
import { computeDatasetSummary, parseCsvString } from "@/lib/csv";
import { METHOD_LABELS, runSampling } from "@/lib/sampling/samplers";
import type { PopulationUnit, SamplingMethod, SamplingResult } from "@/lib/types";
import ResultsPanel from "./ResultsPanel";
import Step1Import from "./Step1Import";

const STORAGE_KEY = "projet_sondage_dataset_v1";

interface StoredDataset {
  name: string;
  units: PopulationUnit[];
}

const fmtInt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const fmtNum = (n: number) =>
  new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);

export default function SamplingApp() {
  const [dataset, setDataset] = useState<StoredDataset | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form state for Step 2
  const [method, setMethod] = useState<SamplingMethod>("sas");
  const [seedInput, setSeedInput] = useState<string>("");

  // SAS
  const [sasN, setSasN] = useState<number>(20);
  const [sasRemise, setSasRemise] = useState<boolean>(false);

  // Stratification
  const [stratTailles, setStratTailles] = useState<Record<string, number>>({});
  const [stratRemise, setStratRemise] = useState<boolean>(false);

  // Grappes
  const [grappesM, setGrappesM] = useState<number>(3);
  const [grappesRemise, setGrappesRemise] = useState<boolean>(false);

  // Deux degrés
  const [deuxM, setDeuxM] = useState<number>(3);
  const [deuxK, setDeuxK] = useState<number>(3);
  const [deuxRemUP, setDeuxRemUP] = useState<boolean>(false);
  const [deuxRemUS, setDeuxRemUS] = useState<boolean>(false);

  // PPS
  const [ppsM, setPpsM] = useState<number>(3);
  const [ppsRemise, setPpsRemise] = useState<boolean>(false);

  // Stratifié PPS
  const [sppsClusters, setSppsClusters] = useState<Record<string, number>>({});
  const [sppsUnits, setSppsUnits] = useState<Record<string, number>>({});
  const [sppsRemUP, setSppsRemUP] = useState<boolean>(false);
  const [sppsRemUS, setSppsRemUS] = useState<boolean>(false);

  const [result, setResult] = useState<SamplingResult | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredDataset;
        if (parsed?.units?.length > 0) {
          setDataset(parsed);
        }
      }
    } catch {
      // Ignore invalid sessionStorage
    }
  }, []);

  const summary = useMemo(() => {
    if (!dataset) return null;
    return computeDatasetSummary(dataset.name, dataset.units);
  }, [dataset]);

  const activateDataset = (name: string, units: PopulationUnit[], msg: string) => {
    const next: StoredDataset = { name, units };
    setDataset(next);
    setResult(null);
    setErrorMessage(null);
    setSuccessMessage(msg);
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore quota errors
    }

    const s = computeDatasetSummary(name, units);
    const defaultTailles: Record<string, number> = {};
    const defaultClusters: Record<string, number> = {};
    const defaultUnits: Record<string, number> = {};
    for (const st of s.strata) {
      defaultTailles[st.strate] = Math.min(5, st.Nh);
      defaultClusters[st.strate] = Math.min(1, st.Mh);
      defaultUnits[st.strate] = 2;
    }
    setStratTailles(defaultTailles);
    setSppsClusters(defaultClusters);
    setSppsUnits(defaultUnits);
    setSasN(Math.min(20, s.N));
    setGrappesM(Math.min(3, s.M));
    setDeuxM(Math.min(3, s.M));
    setPpsM(Math.min(3, s.M));
  };

  const handleImportCsvText = (fileName: string, content: string) => {
    try {
      const rows = parseCsvString(content);
      activateDataset(fileName, rows, `Import réussi : ${rows.length} unités chargées.`);
    } catch (err) {
      setSuccessMessage(null);
      setErrorMessage(err instanceof Error ? err.message : "Erreur lors de l'import CSV.");
    }
  };

  const handleLoadSample = () => {
    const rows = sampleDatasetJson as PopulationUnit[];
    activateDataset(
      "Base exemple (csv_db_6)",
      rows,
      `Base exemple chargée avec succès (${rows.length} unités) !`
    );
  };

  const handleReset = () => {
    setDataset(null);
    setResult(null);
    setErrorMessage(null);
    setSuccessMessage("Base réinitialisée. Vous pouvez importer un nouveau fichier.");
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleRunSampling = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dataset) return;

    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedSeed = seedInput.trim();
    const seed = trimmedSeed !== "" && !Number.isNaN(Number(trimmedSeed))
      ? Math.trunc(Number(trimmedSeed))
      : null;

    try {
      const params = (() => {
        switch (method) {
          case "sas":
            return { n: sasN, remise: sasRemise };
          case "stratification":
            return { tailles: stratTailles, remise: stratRemise };
          case "grappes":
            return { m: grappesM, remise: grappesRemise };
          case "deux_degres":
            return { m: deuxM, k: deuxK, remUP: deuxRemUP, remUS: deuxRemUS };
          case "pps":
            return { m: ppsM, remise: ppsRemise };
          case "stratif_pps":
            return {
              clusters: sppsClusters,
              units: sppsUnits,
              remUP: sppsRemUP,
              remUS: sppsRemUS,
            };
        }
      })();

      const res = runSampling(method, dataset.units, params, seed);
      setResult(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erreur lors du tirage de l'échantillon."
      );
    }
  };

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-sm">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
          <span>{successMessage}</span>
        </div>
      )}

      {!dataset || !summary ? (
        <Step1Import
          onImportCsvText={handleImportCsvText}
          onLoadSample={handleLoadSample}
        />
      ) : (
        <>
          {/* Dataset Summary */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <div>
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-eneam-navy" />
                  <h2 className="text-lg font-bold text-eneam-navy">
                    Base active : {summary.name}
                  </h2>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Étape 2 : Configurez votre plan de sondage et tirez l’échantillon
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Changer de base
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Population (N)
                </div>
                <div className="text-xl font-bold text-eneam-navy mt-1">
                  {fmtInt(summary.N)}
                </div>
                <div className="text-xs text-slate-500">Unités statistiques</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Grappes (M)
                </div>
                <div className="text-xl font-bold text-eneam-navy mt-1">
                  {fmtInt(summary.M)}
                </div>
                <div className="text-xs text-slate-500">Unités primaires</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Strates (H)
                </div>
                <div className="text-xl font-bold text-eneam-navy mt-1">
                  {summary.strata.length}
                </div>
                <div className="text-xs text-slate-500">Sous-populations</div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Total réel Y (réf.)
                </div>
                <div className="text-xl font-bold text-eneam-navy mt-1">
                  {fmtNum(summary.totalY)}
                </div>
                <div className="text-xs text-slate-500">
                  Moyenne réelle : {fmtNum(summary.meanY)}
                </div>
              </div>
            </div>

            <details className="group">
              <summary className="cursor-pointer text-sm font-medium text-blue-600 hover:text-blue-700">
                Voir le détail par strate
              </summary>
              <div className="overflow-x-auto mt-3 border border-slate-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-eneam-navy text-white text-xs uppercase">
                    <tr>
                      <th className="px-3 py-2">Strate</th>
                      <th className="px-3 py-2">Effectif (Nₕ)</th>
                      <th className="px-3 py-2">Grappes (Mₕ)</th>
                      <th className="px-3 py-2 text-right">Total Yₕ</th>
                      <th className="px-3 py-2 text-right">Moyenne Ȳₕ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {summary.strata.map((st) => (
                      <tr key={st.strate} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-semibold">{st.strate}</td>
                        <td className="px-3 py-2">{fmtInt(st.Nh)}</td>
                        <td className="px-3 py-2">{fmtInt(st.Mh)}</td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtNum(st.totalY)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono">
                          {fmtNum(st.meanY)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>

          {/* Sampling Form */}
          <form
            onSubmit={handleRunSampling}
            className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-5"
          >
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-5 h-5 text-eneam-navy" />
              <h3 className="text-lg font-bold text-eneam-navy">
                Paramètres du tirage
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label
                  htmlFor="method"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Méthode d’échantillonnage
                </label>
                <select
                  id="method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value as SamplingMethod)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {(Object.keys(METHOD_LABELS) as SamplingMethod[]).map((key) => (
                    <option key={key} value={key}>
                      {METHOD_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="seed"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Graine aléatoire (optionnel)
                </label>
                <input
                  id="seed"
                  type="number"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  placeholder="Ex. 42 (reproductible)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Method-specific parameters */}
            <div className="bg-slate-50 border-l-4 border-eneam-navy rounded-lg p-4 space-y-4">
              {method === "sas" && (
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Taille de l’échantillon (n)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={sasN}
                      onChange={(e) => setSasN(Number(e.target.value))}
                      className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 pt-5">
                    <input
                      type="checkbox"
                      checked={sasRemise}
                      onChange={(e) => setSasRemise(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Tirage avec remise
                  </label>
                </div>
              )}

              {method === "stratification" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {summary.strata.map((st) => (
                      <div
                        key={st.strate}
                        className="bg-white border border-slate-200 rounded-lg p-3"
                      >
                        <div className="text-xs font-semibold text-slate-700 mb-1">
                          Strate {st.strate} (Nₕ = {st.Nh})
                        </div>
                        <input
                          type="number"
                          min={0}
                          value={stratTailles[st.strate] ?? 0}
                          onChange={(e) =>
                            setStratTailles((prev) => ({
                              ...prev,
                              [st.strate]: Number(e.target.value),
                            }))
                          }
                          className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    ))}
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={stratRemise}
                      onChange={(e) => setStratRemise(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Tirage avec remise dans chaque strate
                  </label>
                </div>
              )}

              {method === "grappes" && (
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nombre de grappes (m) (max {summary.M} sans remise)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={grappesM}
                      onChange={(e) => setGrappesM(Number(e.target.value))}
                      className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 pt-5">
                    <input
                      type="checkbox"
                      checked={grappesRemise}
                      onChange={(e) => setGrappesRemise(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Tirage avec remise
                  </label>
                </div>
              )}

              {method === "deux_degres" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-6">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Unités primaires / grappes (m)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={deuxM}
                        onChange={(e) => setDeuxM(Number(e.target.value))}
                        className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Unités secondaires par grappe (k)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={deuxK}
                        onChange={(e) => setDeuxK(Number(e.target.value))}
                        className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={deuxRemUP}
                        onChange={(e) => setDeuxRemUP(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      1er degré (UP) avec remise
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={deuxRemUS}
                        onChange={(e) => setDeuxRemUS(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      2ᵉ degré (US) avec remise
                    </label>
                  </div>
                </div>
              )}

              {method === "pps" && (
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Nombre de grappes (m)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={ppsM}
                      onChange={(e) => setPpsM(Number(e.target.value))}
                      className="w-36 rounded-lg border border-slate-300 px-3 py-1.5 text-sm bg-white"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700 pt-5">
                    <input
                      type="checkbox"
                      checked={ppsRemise}
                      onChange={(e) => setPpsRemise(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Tirage avec remise (sinon systématique)
                  </label>
                </div>
              )}

              {method === "stratif_pps" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {summary.strata.map((st) => (
                      <div
                        key={st.strate}
                        className="bg-white border border-slate-200 rounded-lg p-3 space-y-2"
                      >
                        <div className="text-xs font-semibold text-slate-700">
                          Strate {st.strate} (Mₕ = {st.Mh}, Nₕ = {st.Nh})
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-slate-500">
                              Grappes (mₕ)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={sppsClusters[st.strate] ?? 0}
                              onChange={(e) =>
                                setSppsClusters((prev) => ({
                                  ...prev,
                                  [st.strate]: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500">
                              US / grappe (kₕ)
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={sppsUnits[st.strate] ?? 0}
                              onChange={(e) =>
                                setSppsUnits((prev) => ({
                                  ...prev,
                                  [st.strate]: Number(e.target.value),
                                }))
                              }
                              className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-6">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={sppsRemUP}
                        onChange={(e) => setSppsRemUP(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      1er degré (UP) avec remise
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={sppsRemUS}
                        onChange={(e) => setSppsRemUS(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      2ᵉ degré (US) avec remise
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-eneam-navy text-white text-sm font-semibold hover:bg-slate-800 transition-colors"
              >
                <Play className="w-4 h-4" />
                Tirer l’échantillon
              </button>
            </div>
          </form>

          {result && <ResultsPanel result={result} trueTotalY={summary.totalY} />}
        </>
      )}
    </div>
  );
}
