import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Plateforme d’échantillonnage – Théorie des Sondages (ISE 2 ENEAM)",
  description:
    "Application interactive de tirage d'échantillons et de calcul d'estimateurs (Horvitz-Thompson, Hansen-Hurwitz, variance, IC 95 %, CV, Deff).",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className={`${inter.className} min-h-screen flex flex-col antialiased`}>
        <header className="bg-eneam-navy text-white shadow-md">
          <div className="max-w-6xl mx-auto px-4 py-3.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <img
                src="/images/eneam.png"
                alt="Logo ENEAM"
                className="h-11 w-auto rounded bg-white/95 p-1 object-contain"
              />
              <div>
                <h1 className="text-base sm:text-lg font-bold tracking-tight leading-tight">
                  Plateforme d’échantillonnage
                </h1>
                <p className="text-xs text-slate-300">
                  Théorie des Sondages · ISE 2 ENEAM
                </p>
              </div>
            </div>
            <img
              src="/images/Logo_ISE-removebg.png"
              alt="Logo ISE"
              className="h-11 w-auto object-contain"
            />
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 sm:py-8">
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
          Plateforme d’échantillonnage – Théorie des Sondages (ISE 2 ENEAM)
        </footer>
      </body>
    </html>
  );
}
