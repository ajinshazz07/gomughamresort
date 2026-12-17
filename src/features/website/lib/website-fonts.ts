import { Cormorant_Garamond, DM_Mono, Fraunces, Geologica, Manrope } from "next/font/google";

// The website design uses Fraunces for headlines, Geologica for text and DM Mono for the check-in times.
export const fraunces = Fraunces({ subsets: ["latin"], weight: "500", variable: "--font-fraunces", display: "swap" });
export const geologica = Geologica({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-geologica", display: "swap" });
export const dmMono = DM_Mono({ subsets: ["latin"], weight: "500", variable: "--font-dm-mono", display: "swap" });
// The Gomugham wordmark and the cinematic hero: Cormorant Garamond for the name and headings, Manrope for the small capital labels.
export const cormorant = Cormorant_Garamond({ subsets: ["latin"], weight: ["300", "400", "500"], style: ["normal", "italic"], variable: "--font-cormorant", display: "swap" });
export const manrope = Manrope({ subsets: ["latin"], weight: ["300", "400", "500", "600"], variable: "--font-manrope", display: "swap" });

export const websiteFontClasses = `${fraunces.variable} ${geologica.variable} ${dmMono.variable} ${cormorant.variable} ${manrope.variable}`;
