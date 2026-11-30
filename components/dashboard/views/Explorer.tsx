"use client";

import { useMemo, useState } from "react";
import { useDashboard } from "../DashboardShell";
import { Bars, Card, DataTable, SectionTitle } from "../ui";
import { downloadCsv, format } from "@/lib/dashboard/format";
import { RecommendationPanel } from "../Recommendations";
import { Chart21, DocumentDownload } from "iconsax-react";

type Result = { label: string; value: number; n: number };
const numeric = (value: unknown) => { if (value === null || value === undefined || value === "") return null; const number = Number(value); return Number.isFinite(number) ? number : null; };

export function Explorer() {
  const { data } = useDashboard();
  const [tableName, setTableName] = useState(data.tables[0].name);
  const [dimension, setDimension] = useState("__all__");
  const [measure, setMeasure] = useState("count");
  const [period, setPeriod] = useState("all");
  const [result, setResult] = useState<Result[]>([]);
  const [note, setNote] = useState("Choisissez une table, une dimension et une mesure, puis lancez l’analyse.");
  const schema = data.tables.find((item: any) => item.name === tableName);
  const table = data.table_data[tableName] || {};
  const dimensions = useMemo(() => [...new Set([...Object.keys(table.breakdowns || {}), ...(table.rows || []).flatMap((row: any) => Object.keys(row))])].filter((key) => key !== "id" && !key.endsWith("_id") && !schema.columns.find((column: any) => column.name === key)?.sensitive), [table, schema]);
  const dates = schema.columns.filter((column: any) => column.inferred_type === "date/heure" && !column.sensitive).map((column: any) => column.name);
  const measures = useMemo(() => [...new Set([...(table.breakdowns?.[dimension] || []).flatMap((item: any) => Object.keys(item.measures || {})), ...schema.columns.filter((column: any) => !column.sensitive && column.role === "mesure numérique").map((column: any) => column.name)])], [table, schema, dimension]);
  const changeTable = (name: string) => { setTableName(name); setDimension("__all__"); setMeasure("count"); setPeriod("all"); setResult([]); };
  const analyze = () => {
    const rows = table.rows || []; const [mode, field] = measure.split(":"); let output: Result[] = []; let message = "";
    if (rows.length) {
      const groups = new Map<string, { sum: number; n: number; count: number }>();
      for (const row of rows) {
        const month = period === "all" ? "" : String(row[period] || "").slice(0, 7);
        if (period !== "all" && !month) continue;
        const label = `${month ? `${month} · ` : ""}${dimension === "__all__" ? "Toutes les lignes" : String(row[dimension] ?? "(vide)")}`;
        const group = groups.get(label) || { sum: 0, n: 0, count: 0 };
        group.count++;
        const value = numeric(row[field]); if (value !== null) { group.sum += value; group.n++; }
        groups.set(label, group);
      }
      output = [...groups].map(([label, group]) => ({ label, value: mode === "count" ? group.count : mode === "avg" ? group.sum / (group.n || 1) : group.sum, n: mode === "count" ? group.count : group.n }));
      message = "Calcul sur lignes détaillées pseudonymisées.";
    } else if (dimension === "__all__") {
      if (mode === "count") output = [{ label: "Toutes les lignes", value: table.row_count, n: table.row_count }];
      message = "Comptage exact de l’export; lignes détaillées indisponibles.";
    } else {
      output = (table.breakdowns?.[dimension] || []).map((item: any) => ({ label: item.label, value: mode === "count" ? item.count : item.measures?.[field]?.[mode], n: mode === "count" ? item.count : item.measures?.[field]?.n || 0 })).filter((item: Result) => item.value != null);
      message = "Agrégat précalculé sur toute la période; filtre temporel non applicable.";
    }
    output.sort((a, b) => b.value - a.value);
    setResult(output); setNote(`${message} Valeurs sensibles exclues.`);
  };
  return <><SectionTitle eyebrow="EXPLORATION" title="Posez une question à n’importe quelle table" description="L’explorateur utilise les lignes pseudonymisées ou les agrégats disponibles. Les clés sensibles sont exclues." />
    <div className="card"><div className="explore-controls"><label>Table <select className="select" value={tableName} onChange={(event) => changeTable(event.target.value)}>{data.tables.map((item: any) => <option key={item.name}>{item.name}</option>)}</select></label><label>Dimension <select className="select" value={dimension} onChange={(event) => { setDimension(event.target.value); setMeasure("count"); }}><option value="__all__">Toutes les lignes</option>{dimensions.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>Mesure <select className="select" value={measure} onChange={(event) => setMeasure(event.target.value)}><option value="count">Nombre de lignes</option>{measures.map((item) => <optgroup label={item} key={item}><option value={`sum:${item}`}>Somme : {item}</option><option value={`avg:${item}`}>Moyenne : {item}</option></optgroup>)}</select></label><label>Période <select className="select" value={period} onChange={(event) => setPeriod(event.target.value)}><option value="all">Toute la période</option>{dates.map((item: string) => <option key={item} value={item}>Chronologie : {item}</option>)}</select></label><button className="btn icon-button" onClick={analyze}><Chart21 size={16} color="currentColor" aria-hidden="true" />Analyser</button><button className="btn icon-button" onClick={() => downloadCsv("exploration_immoplus.csv", [["dimension", "mesure", "valeur", "lignes"], ...result.map((item) => [item.label, measure, item.value, item.n])])}><DocumentDownload size={16} color="currentColor" aria-hidden="true" />Exporter CSV</button></div><div className="notice">{note}</div><div className="grid row2"><Bars items={result} /><DataTable headers={["Groupe", "Valeur", "Lignes"]} rows={result.slice(0, 30).map((item) => [item.label, format(item.value), format(item.n)])} /></div></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Utilisation"><p className="desc">Choisissez table, dimension et mesure. Les montants sont additionnés uniquement pour les champs numériques disponibles.</p></Card><Card title="Export"><p className="desc">Le CSV reprend les groupes affichés, sans enregistrement brut ni contenu personnel.</p></Card></div>
    <RecommendationPanel scope="Conseils liés à la table et au résultat actuellement sélectionnés." items={[
      { title: result.length ? "Examiner les groupes dominants" : "Lancer une première analyse", evidence: result.length ? `${format(result.length)} groupes calculés pour ${tableName}; le premier représente ${format(result[0].value)} sur la mesure choisie.` : `${tableName} contient ${format(table.row_count || 0)} lignes dans l’export.`, action: result.length ? "Comparer les premiers groupes et vérifier leur effectif avant d’en tirer une conclusion." : "Choisir une dimension métier et lancer l’analyse pour voir sa répartition." },
      { title: "Vérifier le niveau de détail", evidence: `${format((table.rows || []).length)} ligne détaillée disponible sur ${format(table.row_count || 0)} pour ${tableName}.`, action: (table.rows || []).length ? "Utiliser une période seulement si la date est présente et renseignée." : "Privilégier les agrégats précalculés; aucun croisement entre dimensions n’est possible ici sans lignes détaillées." },
    ]} />
  </>;
}
