import type { Metadata } from "next";
import { DashboardShell } from "@/components/dashboard/DashboardShell";
import "./globals.css";

export const metadata: Metadata = {
  title: "Immo Plus — Cockpit analytique",
  description: "Dashboard décisionnel Immo Plus — export analytique du 30 novembre 2026.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=localStorage.getItem('immoplus-theme')==='light'?'light':'dark'}catch{document.documentElement.dataset.theme='dark'}" }} />
      </head>
      <body><DashboardShell>{children}</DashboardShell></body>
    </html>
  );
}
