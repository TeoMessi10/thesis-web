import type { Metadata } from "next";
import { Playfair_Display, JetBrains_Mono, Inter } from "next/font/google";
import "./globals.css";
import Grain from "@/components/Grain";
import Nav from "@/components/Nav";

/* Typsnitt via next/font. Variabelnamnen (--font-playfair osv.) refereras av
   @theme-tokensen i globals.css — egna namn för att undvika cirkelreferens
   mot Tailwinds --font-serif/--font-mono/--font-sans. */
const serif = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-playfair",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains",
  display: "swap",
});
const sans = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Thesis — Förstå vilket bolag som helst på 30 sekunder",
  description:
    "AI-driven research för nordiska investerare. Varje påstående källhänvisat till exakt paragraf i rapporten.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  /* OMXS30 i naven hämtas av klienten via /api/quotes (useLiveQuotes pollar
     direkt när startdata saknas). Layouten får ALDRIG blockera första
     renderingen på ett externt EODHD-anrop — på serverless är in-memory-
     cachen ofta kall och väntetiden syns på varje sidvisning. */
  return (
    <html lang="sv" className={`${serif.variable} ${mono.variable} ${sans.variable}`}>
      <body className="bg-ink font-sans text-[16px] leading-[1.65] text-ivory">
        <Grain />
        <Nav />
        {children}
      </body>
    </html>
  );
}
