"use client";

import { useMemo, useState } from "react";
import { Download, Search, TrendingUp } from "lucide-react";
import { exportSampleToCsv } from "@/lib/csv";
import type { SamplingResult } from "@/lib/types";

interface ResultsPanelProps {
  result: SamplingResult;
  trueTotalY: number;
}

const fmtInt = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const fmtNum = (n: number, digits = 2) =>
  new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);

export default function ResultsPanel({ result, trueTotalY }: ResultsPanelProps) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 15;

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return result.units;
    return result.units.filter(
      (u) =>
        String(u.Num).includes(q) ||
        u.Nom.toLowerCase().includes(q) ||
        u.Strate.toLowerCase().includes(q) ||
        u.Grappe.toLowerCase().includes(q)
    );
  }, [result.units, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUnits.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageUnits = filteredUnits.slice((safePage - 1) * pageSize, safePage * pageSize);

  const { stats } = result;

  const handleExport = () => {
    const csv = exportSampleToCsv(result.units);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `echantillon_${result.method}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const relError =
    trueTotalY !== 0 ? ((stats.total - trueTotalY) / trueTotalY) * 100 : null;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-bold text-eneam-navy">
              Résultats : {result.methodLabel}
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Taille de l’échantillon : <strong>{fmtInt(stats.sampleSize)}</strong> unités
            {result.seed !== null && (
              <>
                {" "}
                · Graine : <code className="bg-slate-100 px-1 rounded">{result.seed}</code>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
        >
          <Download className="w-4 h-4" />
          Exporter en CSV
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Total estimé (Ŷ)
          </div>
          <div className="text-xl font-bold text-eneam-navy mt-1">
            {fmtNum(stats.total)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Réel : {fmtNum(trueTotalY)}
            {relError !== null && (
              <span className="ml-1.5">
                ({relError >= 0 ? "+" : ""}
                {fmtNum(relError, 2)} %)
              </span>
            )}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Moyenne estimée (Ȳ)
          </div>
          <div className="text-xl font-bold text-eneam-navy mt-1">
            {fmtNum(stats.mean)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            IC 95 % : [{fmtNum(stats.ci95Mean[0])} ; {fmtNum(stats.ci95Mean[1])}]
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            IC 95 % du Total
          </div>
          <div className="text-base font-bold text-eneam-navy mt-1">
            [{fmtNum(stats.ci95Total[0])} ; {fmtNum(stats.ci95Total[1])}]
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Écart-type (SE) : {fmtNum(stats.seTotal)}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Variance du Total
          </div>
          <div className="text-lg font-bold text-eneam-navy mt-1">
            {fmtNum(stats.varianceTotal)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Var(Ȳ) : {fmtNum(stats.varianceMean, 4)}
          </div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Coefficient de variation (CV)
          </div>
          <div className="text-lg font-bold text-eneam-navy mt-1">
            {stats.cv !== null ? `${fmtNum(stats.cv, 2)} %` : "—"}
          </div>
          <div className="text-xs text-slate-500 mt-1">Précision relative</div>
        </div>

        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Effet de plan (Deff)
          </div>
          <div className="text-lg font-bold text-eneam-navy mt-1">
            {stats.deff !== null ? fmtNum(stats.deff, 3) : "—"}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Référence : SAS sans remise
          </div>
        </div>
      </div>

      {/* Sample units table */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="text-sm font-semibold text-slate-800">
            Unités tirées ({fmtInt(filteredUnits.length)})
          </h4>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filtrer (Nom, Strate, Grappe)..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-sm text-left">
            <thead className="bg-eneam-navy text-white text-xs uppercase">
              <tr>
                <th className="px-3 py-2.5">Tirage</th>
                <th className="px-3 py-2.5">Num</th>
                <th className="px-3 py-2.5">Nom</th>
                <th className="px-3 py-2.5">Strate</th>
                <th className="px-3 py-2.5">Grappe</th>
                <th className="px-3 py-2.5 text-right">Y</th>
                <th className="px-3 py-2.5 text-right">π</th>
                <th className="px-3 py-2.5 text-right">Poids</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {pageUnits.map((u, idx) => (
                <tr key={`${u.draw_index}-${u.Num}-${idx}`} className="hover:bg-blue-50/50">
                  <td className="px-3 py-2 text-slate-500">#{u.draw_index}</td>
                  <td className="px-3 py-2 font-mono text-xs">{u.Num}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">{u.Nom}</td>
                  <td className="px-3 py-2">{u.Strate}</td>
                  <td className="px-3 py-2">{u.Grappe}</td>
                  <td className="px-3 py-2 text-right font-mono">{fmtNum(u.Y)}</td>
                  <td className="px-3 py-2 text-right font-mono text-xs">
                    {u.pi.toFixed(5)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-xs">
                    {fmtNum(u.weight, 3)}
                  </td>
                </tr>
              ))}
              {pageUnits.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-6 text-center text-slate-500">
                    Aucune unité ne correspond à votre recherche.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs text-slate-600 pt-1">
            <span>
              Page {safePage} sur {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Précédent
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-40"
              >
                Suivant
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
