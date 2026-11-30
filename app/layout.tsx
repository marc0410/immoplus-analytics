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
        <script dangerouslySetInnerHTML={{ __html: "try{const theme=localStorage.getItem('immoplus-theme');if(theme==='dark'||theme==='light')document.documentElement.dataset.theme=theme}catch{}" }} />
      </head>
      <body><DashboardShell>{children}</DashboardShell></body>
    </html>
  );
}
