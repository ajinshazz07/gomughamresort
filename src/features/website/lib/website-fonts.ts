import { DM_Mono, Fraunces, Geologica } from "next/font/google";

// The website design uses Fraunces for headlines, Geologica for text and DM Mono for the check-in times.
export const fraunces = Fraunces({ subsets: ["latin"], weight: "500", variable: "--font-fraunces", display: "swap" });
export const geologica = Geologica({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-geologica", display: "swap" });
export const dmMono = DM_Mono({ subsets: ["latin"], weight: "500", variable: "--font-dm-mono", display: "swap" });

export const websiteFontClasses = `${fraunces.variable} ${geologica.variable} ${dmMono.variable}`;
