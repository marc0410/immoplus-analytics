"use client";

import { useMemo, useState } from "react";
import timing from "@/public/timing-heatmap.json";
import { format, percent } from "@/lib/dashboard/format";
import { InsightHeatmap } from "../InsightHeatmap";
import { Card, DataTable, Kpi } from "../ui";

const weekdays = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")} h`);
const statusLabels: Record<string, string> = {
  client_sans_reponse: "Client sans réponse",
  client_annule_reservation: "Client a annulé",
  proprietaire_sans_reponse: "Pro sans réponse",
  proprietaire_annule_reservation: "Pro a annulé",
  rejete: "Réservation rejetée",
};
type Cell = (typeof timing.cells)[number];
type Metric = "problems" | "calendar_actions" | "replies" | "response_under_60_min";
const metrics: { value: Metric; label: string }[] = [
  { value: "problems", label: "Statuts à examiner" },
  { value: "calendar_actions", label: "Mises à jour du calendrier" },
  { value: "replies", label: "Réponses pros envoyées" },
  { value: "response_under_60_min", label: "Demandes répondues en ≤ 1 h" },
];
const emptyCell = (weekday: number, hour: number, month: string): Cell => ({
  month, weekday, hour, reservations: 0, statuses: timing.statuses.map(() => 0),
  calendar_actions: 0, calendar_night_events: 0, replies: 0,
  response_count: 0, response_median_min: null, response_under_60_min: 0,
});

export function TimingHeatmap() {
  const [month, setMonth] = useState(timing.calendar_months.at(-1) || timing.months.at(-1) || "");
  const [metric, setMetric] = useState<Metric>("problems");
  const [status, setStatus] = useState("all");
  const matrix = useMemo(() => {
    const values = Array.from({ length: 7 }, (_, day) => Array.from({ length: 24 }, (_, hour) => emptyCell(day, hour, month)));
    for (const cell of timing.cells) if (cell.month === month) values[cell.weekday][cell.hour] = cell;
    return values;
  }, [month]);
  const all = matrix.flat();
  const statusIndex = timing.statuses.indexOf(status);
  const problemCount = (cell: Cell) => statusIndex < 0 ? cell.statuses.reduce((sum, count) => sum + count, 0) : cell.statuses[statusIndex];
  const value = (cell: Cell) => metric === "problems" ? problemCount(cell) : cell[metric];
  const sum = (key: "reservations" | "calendar_actions" | "calendar_night_events" | "replies" | "response_count" | "response_under_60_min") => all.reduce((total, cell) => total + cell[key], 0);
  const totalProblems = all.reduce((total, cell) => total + problemCount(cell), 0);
  const calendarAvailable = timing.calendar_months.includes(month);
  const top = [...all].filter((cell) => problemCount(cell) > 0).sort((a, b) => problemCount(b) - problemCount(a)).slice(0, 8);
  const detail = (cell: Cell) => `${format(cell.reservations)} demandes créées · ${format(problemCount(cell))} avec le statut sélectionné · ${calendarAvailable ? `${format(cell.calendar_actions)} actions de calendrier (${format(cell.calendar_night_events)} nuits touchées)` : "calendrier non couvert"} · ${format(cell.replies)} réponses pros envoyées · ${format(cell.response_count)} délais mesurables, médiane ${cell.response_median_min == null ? "—" : `${format(cell.response_median_min)} min`}`;

  return <section className="registration-section" aria-labelledby="timing-heatmap-heading">
    <div className="segmentation-heading"><span className="eyebrow">CROISEMENT JOUR × HEURE</span><h2 id="timing-heatmap-heading">À quels moments les demandes se compliquent-elles ?</h2><p className="desc">Les statuts sont rattachés à l’heure de création de la demande. Les actions du calendrier et les réponses pros sont rattachées à leur propre heure d’événement.</p></div>
    <div className="toolbar insight-filter"><label>Mois <select className="select" value={month} onChange={(event) => setMonth(event.target.value)}>{[...timing.months].reverse().map((item) => <option value={item} key={item}>{item}{!timing.calendar_months.includes(item) ? " · sans calendrier" : ""}</option>)}</select></label><label>Carte affichée <select className="select" value={metric} onChange={(event) => setMetric(event.target.value as Metric)}>{metrics.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Statut <select className="select" value={status} onChange={(event) => setStatus(event.target.value)}><option value="all">Tous les statuts à examiner</option>{timing.statuses.map((item) => <option value={item} key={item}>{statusLabels[item]}</option>)}</select></label></div>
    <div className="grid kpis insight-kpis"><Kpi label="Demandes créées" value={format(sum("reservations"))} detail={month} /><Kpi label="Statuts sélectionnés" value={format(totalProblems)} detail={sum("reservations") ? percent(totalProblems / sum("reservations")) + " des demandes" : "—"} /><Kpi label="Actions calendrier" value={calendarAvailable ? format(sum("calendar_actions")) : "—"} detail={calendarAvailable ? `${format(sum("calendar_night_events"))} événements par nuit` : "Données absentes pour ce mois"} /><Kpi label="Réponses pros" value={format(sum("replies"))} detail={`${format(sum("response_count"))} délais mesurables sur les demandes du mois`} /><Kpi label="Réponse en ≤ 1 h" value={format(sum("response_under_60_min"))} detail={sum("response_count") ? percent(sum("response_under_60_min") / sum("response_count")) + " des délais mesurables" : "—"} /></div>
    <div className="card insight-table"><h3>Carte de chaleur · jour × heure</h3><p className="desc">Intensité selon la mesure choisie. Sélectionnez une case pour comparer, sur ce même créneau hebdomadaire, les demandes, les actions de calendrier et les réponses.</p><InsightHeatmap key={`${month}-${metric}-${status}`} rows={weekdays} columns={hours} columnMinWidth={46} ariaLabel={`${metrics.find((item) => item.value === metric)?.label} par jour et heure`} cell={(day, hour) => { const cell = matrix[weekdays.indexOf(day)][hours.indexOf(hour)]; return { value: value(cell), label: format(value(cell)), detail: detail(cell) }; }} /></div>
    <div className="grid row2"><Card title="Créneaux avec le plus de statuts à examiner" description="Classement selon le statut choisi, à l’heure de création de la demande."><DataTable headers={["Créneau", "Statuts", "Demandes", "Calendrier", "Réponses pro", "Délai médian", "Délais mesurés"]} rows={top.map((cell) => [`${weekdays[cell.weekday]} ${hours[cell.hour]}`, format(problemCount(cell)), format(cell.reservations), calendarAvailable ? format(cell.calendar_actions) : "—", format(cell.replies), cell.response_median_min == null ? "—" : `${format(cell.response_median_min)} min`, format(cell.response_count)])} /></Card><Card title="Lire le rapprochement"><div className="metricline"><span>Demandes répondues en ≤ 1 h</span><strong>{format(sum("response_under_60_min"))} / {format(sum("response_count"))}</strong></div><div className="metricline"><span>Actions calendrier distinctes</span><strong>{calendarAvailable ? format(sum("calendar_actions")) : "—"}</strong></div><p className="desc">Le délai médian d’une case concerne les demandes créées à cette heure et disposant d’une date de réponse valide. Le nombre de réponses pros compte les réponses envoyées à cette heure, même pour des demandes créées à un autre moment.</p></Card></div>
    <div className="notice">Les statuts décrivent l’état au 30 novembre 2026, pas l’heure où une annulation ou un échec s’est produit. Le calendrier ne contient des événements qu’en {timing.calendar_months.join(", ")}; les actions sont dédupliquées par demande de changement et excluent les blocages automatiques du système. Heures telles qu’enregistrées dans MySQL, fuseau non documenté. Le rapprochement est descriptif : il ne prouve pas qu’une mise à jour de calendrier ou une réponse a causé un statut. {timing.invalid_response_dates > 0 && `${format(timing.invalid_response_dates)} date(s) de réponse incohérente(s) exclue(s).`}</div>
  </section>;
}
