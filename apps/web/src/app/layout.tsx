import type { Metadata } from "next";
import { Cinzel, Inter } from "next/font/google";
import "./globals.css";

import { AccountProvider } from "@/lib/account-context";

const cinzel = Cinzel({
  subsets: ["latin"],
  variable: "--font-cinzel",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "LoL Nexus AI",
  description: "Análise de partidas e estatísticas de League of Legends com IA",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <html lang="pt-BR" className={`${cinzel.variable} ${inter.variable}`}>
      <body className="bg-abyss text-parchment">
        <AccountProvider>{children}</AccountProvider>
      </body>
    </html>
  );
}
