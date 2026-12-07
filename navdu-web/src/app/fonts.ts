import { Fraunces, Literata, Nunito_Sans } from "next/font/google";

const display = Fraunces({
  variable: "--font-display",
  subsets: ["latin", "latin-ext"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  display: "swap",
});

// Fraunces'da kirill harflari yo'q: ruscha sahifalarda sarlavhalar Literata bilan.
const displayCyr = Literata({
  variable: "--font-display",
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  display: "swap",
  preload: false,
});

const sans = Nunito_Sans({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext", "cyrillic"],
  display: "swap",
});

export const fontClass = (lang: string) => `${(lang === "ru" ? displayCyr : display).variable} ${sans.variable}`;
