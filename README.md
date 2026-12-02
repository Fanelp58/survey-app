# Plateforme d’échantillonnage – Théorie des Sondages (ISE 2 ENEAM)

Application web **Next.js + TypeScript + Tailwind CSS** (prête pour **Vercel**, sans base de données requise) permettant d'importer une base de sondage CSV (ou de charger la base exemple `csv_db_6` fournie), d'exécuter 6 plans d'échantillonnage avec ou sans remise, de calculer les estimateurs (Horvitz–Thompson / Hansen–Hurwitz), leurs variances, intervalles de confiance à 95 %, CV et effet de plan (*Deff*), et d'exporter l'échantillon en CSV.

## Architecture

- `src/app/` : App Router Next.js (`layout.tsx`, `page.tsx`, `globals.css`).
- `src/components/` : Interface interactive (`SamplingApp.tsx`, `Step1Import.tsx`, `ResultsPanel.tsx`).
- `src/lib/csv.ts` : Import CSV (`;` ou `,`, BOM UTF-8, décimales `,` ou `.`), calcul du résumé de population et export CSV.
- `src/lib/sampling/` : Moteur statistique TypeScript (`rng.ts`, `math.ts`, `samplers.ts`) couvrant :
  1. Sondage Aléatoire Simple (SAS)
  2. Sondage Stratifié
  3. Sondage par Grappes
  4. Sondage à Deux Degrés
  5. Probabilités Proportionnelles à la Taille (PPS)
  6. Stratifié à Deux Degrés (PPS)
- `src/data/sampleDataset.json` : Base exemple intégrée (209 unités extraites de `csv_db_6`).
- `src/lib/__tests__/` : Suite de tests unitaires Vitest.

## Installation & Lancement en local

```bash
npm install
npm run dev
```

Puis ouvrir `http://localhost:3000`.

## Tests & Build

```bash
npm test
npm run build
```

## Déploiement sur Vercel

Aucune variable d'environnement ni base de données externe n'est requise : importez directement le dépôt sur [Vercel](https://vercel.com) ou lancez `npx vercel`.
