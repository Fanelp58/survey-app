"use client";

import { useRef, useState } from "react";
import { Database, FileSpreadsheet, Upload, Zap } from "lucide-react";

interface Step1ImportProps {
  onImportCsvText: (fileName: string, content: string) => void;
  onLoadSample: () => void;
}

export default function Step1Import({ onImportCsvText, onLoadSample }: Step1ImportProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    onImportCsvText(file.name, text);
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 sm:p-8">
      <div className="flex items-center gap-2.5 mb-2">
        <Database className="w-6 h-6 text-eneam-navy" />
        <h2 className="text-xl font-bold text-eneam-navy">
          Étape 1 : Importer votre base de sondage
        </h2>
      </div>
      <p className="text-sm text-slate-600 mb-6">
        Importez un fichier CSV (séparateur <code className="bg-slate-100 px-1.5 py-0.5 rounded">;</code> ou{" "}
        <code className="bg-slate-100 px-1.5 py-0.5 rounded">,</code>, encodage UTF-8) contenant les colonnes :{" "}
        <span className="font-semibold text-slate-800">Num, Nom, Strate, Grappe, Y</span>.
      </p>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const file = e.dataTransfer.files?.[0];
          void handleFile(file);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
          isDragging
            ? "border-blue-500 bg-blue-50"
            : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-slate-100/70"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            void handleFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <FileSpreadsheet className="w-10 h-10 text-blue-600 mx-auto mb-3" />
        <p className="text-sm font-medium text-slate-800">
          Glissez-déposez votre fichier CSV ici, ou cliquez pour parcourir
        </p>
        <p className="text-xs text-slate-500 mt-1">Format .csv avec en-tête requis</p>
        <button
          type="button"
          className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-eneam-navy text-white text-sm font-medium hover:bg-slate-800 transition-colors"
        >
          <Upload className="w-4 h-4" />
          Choisir un fichier CSV
        </button>
      </div>

      <div className="my-7 border-t border-slate-200" />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-amber-50/70 border border-amber-200 rounded-xl p-4">
        <div>
          <p className="text-sm font-semibold text-slate-900">Pas de fichier sous la main ?</p>
          <p className="text-xs text-slate-600 mt-0.5">
            Chargez directement la base exemple fournie (209 unités issues de{" "}
            <code className="bg-white/80 px-1 rounded">csv_db_6</code>).
          </p>
        </div>
        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 transition-colors shrink-0"
        >
          <Zap className="w-4 h-4" />
          Charger la base exemple
        </button>
      </div>
    </div>
  );
}
