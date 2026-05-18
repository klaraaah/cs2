import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: {
    default: "RoundForge AI – CS2 Demo Analýza",
    template: "%s | RoundForge AI",
  },
  description:
    "Profesionální post-match analýza CS2 dem pro kouče, analytiky a IGL. Automatické tagování kol, Economy Twin, Map Control Graph a Coach Report.",
  keywords: ["CS2", "demo analýza", "koučování", "esports", "round analysis"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="cs" suppressHydrationWarning>
      <body className={inter.className}>{children}</body>
    </html>
  );
}
