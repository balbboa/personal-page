import localFont from "next/font/local";

// Self-hosted (OFL, src/app/fonts/OFL.txt), so the build never depends on a font service.
export const schibsted = localFont({
  variable: "--font-schibsted",
  src: "../app/fonts/schibsted-grotesk-latin-wght-normal.woff2",
  weight: "400 900",
  display: "swap",
  // The stand-in is in globals.css: this one would have no bold of its own.
  adjustFontFallback: false,
});
