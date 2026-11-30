"use client";

import { useMemo, useState } from "react";
import { useDashboard } from "../DashboardShell";
import { Card, SectionTitle } from "../ui";
import { RecommendationPanel } from "../Recommendations";
import { DocumentDownload, SearchNormal1 } from "iconsax-react";
import { downloadCsv, format, percent } from "@/lib/dashboard/format";

const mappings = ["Clé / relation", "Date / heure", "Statut / état", "Mesure numérique", "Montant / revenu", "Profil / compte", "Offre / résidence", "Lieu", "Action / événement", "Texte libre sensible", "Attribut descriptif", "Autre"];
function defaultMapping(column: any) { if (column.sensitive) return "Texte libre sensible"; if (column.role.includes("clé")) return "Clé / relation"; if (column.role.includes("date")) return "Date / heure"; if (column.role.includes("dimension")) return "Statut / état"; if (column.role.includes("numérique")) return "Mesure numérique"; return "Attribut descriptif"; }

export function Dictionary() {
  const { data } = useDashboard();
  const [query, setQuery] = useState(""); const [scope, setScope] = useState("all");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const tables = useMemo(() => data.tables.filter((table: any) => (scope === "all" || scope === "has" && table.row_count > 0 || scope === "empty" && table.row_count === 0) && (!query || table.name.toLowerCase().includes(query.toLowerCase()) || table.columns.some((column: any) => column.name.toLowerCase().includes(query.toLowerCase())))), [data, query, scope]);
  const mapping = (key: string, column: any) => overrides[key] || (typeof window !== "undefined" ? localStorage.getItem(key) : null) || defaultMapping(column);
  const exportDictionary = () => downloadCsv("dictionnaire_immoplus.csv", [["table", "lignes", "colonne", "type", "rôle inféré", "taux rempli", "valeurs distinctes", "sensible", "mapping utilisateur"], ...data.tables.flatMap((table: any) => table.columns.map((column: any) => [table.name, table.row_count, column.name, column.inferred_type, column.role, column.fill_rate, column.distinct_safe, column.sensitive ? "oui" : "non", mapping(`map-${table.name}-${column.name}`, column)]))]);
  return <><SectionTitle eyebrow="TRANSPARENCE" title="Dictionnaire de données" description="Les rôles sont inférés à partir des noms et du contenu. Vous pouvez ajuster le mapping pour votre lecture métier." />
    <div className="toolbar"><span className="search-control"><SearchNormal1 size={17} color="currentColor" aria-hidden="true" /><input className="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher table ou colonne…" aria-label="Rechercher table ou colonne" /></span><select className="select" value={scope} onChange={(event) => setScope(event.target.value)} aria-label="Filtrer les tables"><option value="all">Toutes les tables</option><option value="has">Avec données</option><option value="empty">Tables vides</option></select><button className="btn icon-button" onClick={exportDictionary}><DocumentDownload size={17} color="currentColor" aria-hidden="true" />Exporter le dictionnaire CSV</button></div>
    <div className="tablelist">{tables.map((table: any) => <details className="card" key={table.name} style={{ padding: 13 }}><summary style={{ cursor: "pointer", fontWeight: 750 }}>{table.name} <span className="muted">· {format(table.row_count)} lignes · {table.columns.length} champs</span></summary><div style={{ marginTop: 10 }}>{table.columns.map((column: any) => { const key = `map-${table.name}-${column.name}`; return <div className="dictcols" key={key}><div><code>{column.name}</code> <small>· {column.inferred_type} · {percent(column.fill_rate)} renseigné{column.sensitive ? " · exclu" : ""}</small></div><select className="select" value={mapping(key, column)} onChange={(event) => { localStorage.setItem(key, event.target.value); setOverrides((current) => ({ ...current, [key]: event.target.value })); }} aria-label={`Rôle de ${table.name}.${column.name}`}>{mappings.map((option) => <option key={option}>{option}</option>)}</select><small>{column.distinct_safe} valeurs distinctes</small></div>; })}</div></details>)}{tables.length === 0 && <div className="empty">Aucun résultat.</div>}</div>
    <div className="grid row3" style={{ marginTop: 14 }}><Card title="Contrôles de l’export">{data.quality.map((item: any, index: number) => <div key={index} className="metricline"><span>{item.kind}</span><strong>{format(item.count)}</strong></div>)}</Card><Card title="Inventaire"><div className="metricline"><span>Tables lues</span><strong>{format(data.total_tables)}</strong></div><div className="metricline"><span>Lignes inventoriées</span><strong>{format(data.total_rows)}</strong></div></Card><Card title="Tables vides"><p className="desc">{format(data.tables.filter((table: any) => table.row_count === 0).length)} tables sont vides dans cet instantané. Certaines sont des tables techniques.</p></Card></div>
    <RecommendationPanel scope="Qualité et couverture de l’export global; le filtre de recherche ne change pas ces constats." items={[
      { title: "Qualifier les tables vides", evidence: `${format(data.tables.filter((table: any) => table.row_count === 0).length)} tables sont vides dans l’instantané.`, action: "Identifier celles qui portent un parcours métier attendu et vérifier si leur export ou leur collecte est incomplet." },
      { title: "Confirmer les mappings utiles", evidence: `${format(data.total_tables)} tables et ${format(data.total_rows)} lignes sont inventoriées; les rôles des champs sont inférés.`, action: "Valider les champs clés, dates, montants et statuts avant de construire un nouvel indicateur." },
    ]} />
  </>;
}
