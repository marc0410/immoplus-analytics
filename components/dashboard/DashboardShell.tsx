"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { downloadCsv, format } from "@/lib/dashboard/format";
import { sections } from "@/lib/dashboard/sections";
import { SectionIcon } from "./SectionIcon";
import { DocumentDownload, Filter, Moon, Sun1 } from "iconsax-react";
import { ForecastProvider } from "./Forecasts";

type Filters = { period: string; status: string; role: string; rtype: string; city: string; host: string };
type Theme = "dark" | "light";
const initialFilters: Filters = { period: "all", status: "all", role: "all", rtype: "all", city: "all", host: "all" };
type DashboardContextValue = { data: any; bookings: any[]; filters: Filters; setFilters: (filters: Filters) => void };
const DashboardContext = createContext<DashboardContextValue | null>(null);
export function useDashboard() {
  const context = useContext(DashboardContext);
  if (!context) throw new Error("Dashboard context missing");
  return context;
}

function unique(values: unknown[]) { return [...new Set(values.filter(Boolean).map(String))].sort((a, b) => a.localeCompare(b, "fr")); }

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const current = sections.find((section) => pathname === (section.id === "overview" ? "/" : `/${section.id}`)) || sections[0];
  const showBookingFilters = ["overview", "bookings", "journey", "behavior"].includes(current.id);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState(false);
  const [filters, setFilters] = useState<Filters>(initialFilters);
  const [theme, setTheme] = useState<Theme>("dark");

  useEffect(() => {
    fetch("/dashboard-data.json").then((response) => {
      if (!response.ok) throw new Error("Dataset unavailable");
      return response.json();
    }).then(setData).catch(() => setError(true));
  }, []);
  useEffect(() => {
    try {
      const saved = localStorage.getItem("immoplus-theme");
      setTheme(saved === "light" ? "light" : "dark");
    } catch { setTheme("dark"); }
  }, []);
  useEffect(() => {
    navRef.current?.querySelector('a[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  const reservations = useMemo(() => data?.table_data?.reservations?.rows || [], [data]);
  const residences = useMemo(() => data?.joins?.residence || {}, [data]);
  const roles = useMemo(() => data?.joins?.user_role || {}, [data]);
  const bookings = useMemo(() => reservations.filter((row: any) => {
    const month = String(row.created_at || "").slice(0, 7);
    const residence = residences[row.residence_id] || {};
    return (filters.period === "all" || filters.period === "2026" && month.startsWith("2026-") || filters.period === "recent" && ["2026-08", "2026-09", "2026-10", "2026-11"].includes(month))
      && (filters.status === "all" || row.status_reservation === filters.status)
      && (filters.role === "all" || roles[row.created_by] === filters.role)
      && (filters.rtype === "all" || residence.type === filters.rtype)
      && (filters.city === "all" || residence.city === filters.city)
      && (filters.host === "all" || residence.host === filters.host);
  }), [reservations, residences, roles, filters]);

  const options = useMemo(() => ({
    status: unique(reservations.map((row: any) => row.status_reservation)),
    role: unique(Object.values(roles)),
    rtype: unique(Object.values(residences).map((row: any) => row.type)),
    city: unique(Object.values(residences).map((row: any) => row.city)).filter((city) => city !== "Ville inconnue"),
    host: unique(Object.values(residences).map((row: any) => row.host)),
  }), [reservations, residences, roles]);
  const setFilter = (key: keyof Filters, value: string) => setFilters((current) => ({ ...current, [key]: value }));
  const changeTheme = (value: Theme) => {
    setTheme(value);
    document.documentElement.dataset.theme = value;
    try {
      localStorage.setItem("immoplus-theme", value);
    } catch { /* The current session can still use the selected theme. */ }
  };
  const exportBookings = () => downloadCsv("reservations_immoplus_filtrees.csv", [
    ["date_creation", "statut_reservation", "statut_facture", "GMV_FCFA", "commission_enregistree_FCFA", "profil_client", "type_residence", "ville"],
    ...bookings.map((row: any) => { const residence = residences[row.residence_id] || {}; return [String(row.created_at || "").slice(0, 10), row.status_reservation, row.status_facture, row.montant_total_reservation, row.montant_commission, roles[row.created_by] || "Rôle inconnu", residence.type || "", residence.city || ""]; }),
  ]);

  return <DashboardContext.Provider value={{ data, bookings, filters, setFilters }}><ForecastProvider>
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><Image className="brand-logo" src="/immoplus-logo.png" alt="Logo Immo Plus App" width={64} height={64} unoptimized /><div><strong>Immo Plus</strong><small>Decision Intelligence</small></div></div>
        <nav ref={navRef} className="nav" aria-label="Sections du tableau de bord">{sections.map((section) => <Link key={section.id} href={section.id === "overview" ? "/" : `/${section.id}`} className={current.id === section.id ? "active" : ""} aria-current={current.id === section.id ? "page" : undefined}><SectionIcon section={section.id} active={current.id === section.id} />{section.label}</Link>)}</nav>
        <div className="sidefoot">Export analytique · 30 novembre 2026<br />{data ? `${format(data.total_rows)} lignes · ${data.total_tables} tables` : "Chargement…"}</div>
      </aside>
      <main className="main">
        <header className="top"><div><div className="eyebrow">Rapport analytique décisionnel 360°</div><h1>{current.title}</h1><div className="sub">Immo Plus · Base brute exportée le 30 novembre 2026 à 10:53 (UTC)</div><div className="small" style={{ marginTop: 5 }}>Koffi Kan Marc-Ephrem · Chef de projet</div></div><div className="actions"><span className="theme-control">{theme === "dark" ? <Moon size={17} color="currentColor" variant="Linear" aria-hidden="true" /> : <Sun1 size={17} color="currentColor" variant="Linear" aria-hidden="true" />}<select className="select theme-select" aria-label="Thème d’affichage" value={theme} onChange={(event) => changeTheme(event.target.value as Theme)}><option value="dark">Sombre</option><option value="light">Clair</option></select></span><button className="btn icon-button" onClick={exportBookings} disabled={!data}><DocumentDownload size={17} color="currentColor" aria-hidden="true" />Exporter les réservations filtrées</button></div></header>
        {showBookingFilters && <section className="toolbar" aria-label="Filtres globaux des réservations">
          <span className="toolbar-heading"><Filter size={17} color="currentColor" aria-hidden="true" />Filtres</span>
          <label>Période <select className="select" value={filters.period} onChange={(event) => setFilter("period", event.target.value)}><option value="all">Tout l’historique</option><option value="2026">2026 à date</option><option value="recent">Août–novembre 2026</option></select></label>
          {([["status", "Statut", "Tous les statuts"], ["role", "Profil client", "Tous les profils"], ["rtype", "Type de résidence", "Tous les types"], ["city", "Ville", "Toutes les villes"], ["host", "Hôte", "Tous les hôtes"]] as const).map(([key, label, all]) => <label key={key}>{label} <select className="select" value={filters[key]} onChange={(event) => setFilter(key, event.target.value)}><option value="all">{all}</option>{options[key].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>)}
          <span className="small" style={{ alignSelf: "center" }}>Ces filtres recalculent les KPI de réservations; les volumes des autres modules restent globaux.</span>
        </section>}
        {error ? <div className="notice alert">Impossible de charger les données du tableau de bord.</div> : data ? children : <div className="notice">Chargement des données analytiques…</div>}
        <footer className="footer"><strong>Confidentialité & méthode.</strong> Analyses exécutées localement dans ce tableau de bord. Aucun nom, téléphone, e-mail, adresse, texte de message, secret ou coordonnée précise n’est inclus. Les clés techniques sont pseudonymisées. Les statuts décrivent l’état de la ligne à l’export, pas l’historique des transitions. Les corrélations temporelles sont indicatives. {data && `Export : ${format(data.total_rows)} lignes réparties dans ${data.total_tables} tables.`}</footer>
      </main>
    </div>
  </ForecastProvider></DashboardContext.Provider>;
}
