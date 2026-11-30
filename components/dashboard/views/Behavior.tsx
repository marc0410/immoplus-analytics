"use client";

import { useMemo, useState } from "react";
import { useDashboard } from "../DashboardShell";
import { Bars, Card, DataTable, Kpi, SectionTitle } from "../ui";
import { RecommendationPanel } from "../Recommendations";
import { format, percent, xof } from "@/lib/dashboard/format";

type Booking = {
  id: string;
  created_at?: string;
  created_by?: string;
  date_debut?: string;
  status_facture?: string;
  montant_total_reservation?: string | number;
};
type Count = { requests: number; paid: number };
type Band = Count & { label: string };
const weekdays = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const hourBands = ["00–03 h", "04–07 h", "08–11 h", "12–15 h", "16–19 h", "20–23 h"];
const leadBands = ["Même jour", "Lendemain", "2 jours", "3–7 jours", "8 jours ou plus"];
const intervalBands = ["Moins d’1 h", "1 h–24 h", "1–7 jours", "Plus de 7 jours"];
const priceBands = ["Moins de 10 000", "10 000–24 999", "25 000–49 999", "50 000–99 999", "100 000 et plus"];
const paid = (row: Booking) => row.status_facture === "paye";
const percentage = (part: number, total: number) => total ? percent(part / total) : "—";
const percentile = (values: number[], rate: number) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * rate;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
};
const readTimestamp = (value?: string) => value ? Date.parse(value.replace(" ", "T") + "Z") : NaN;

function analyze(rows: Booking[]) {
  const heat: Count[][] = Array.from({ length: 7 }, () => Array.from({ length: 6 }, () => ({ requests: 0, paid: 0 })));
  const lead: Band[] = leadBands.map((label) => ({ label, requests: 0, paid: 0 }));
  const prices: (Band & { amount: number })[] = priceBands.map((label) => ({ label, requests: 0, paid: 0, amount: 0 }));
  const users = new Map<string, Booking[]>();
  const paidByUser = new Map<string, number>();
  let paidCount = 0, leadCoverage = 0, priceCoverage = 0, invalidLead = 0, microAmount = 0;
  const intervals: number[] = [];

  for (const row of rows) {
    const isPaid = paid(row);
    if (isPaid) paidCount++;
    const timestamp = readTimestamp(row.created_at);
    if (Number.isFinite(timestamp)) {
      const date = new Date(timestamp);
      const weekday = (date.getUTCDay() + 6) % 7;
      const hourBand = Math.floor(date.getUTCHours() / 4);
      heat[weekday][hourBand].requests++;
      if (isPaid) heat[weekday][hourBand].paid++;
    }
    if (row.created_by) {
      const bucket = users.get(row.created_by) || [];
      bucket.push(row);
      users.set(row.created_by, bucket);
      if (isPaid) paidByUser.set(row.created_by, (paidByUser.get(row.created_by) || 0) + 1);
    }
    const arrival = row.date_debut?.slice(0, 10);
    const creation = row.created_at?.slice(0, 10);
    if (arrival && creation) {
      const days = (Date.parse(`${arrival}T00:00:00Z`) - Date.parse(`${creation}T00:00:00Z`)) / 86400000;
      if (Number.isFinite(days) && days >= 0) {
        const index = days === 0 ? 0 : days === 1 ? 1 : days === 2 ? 2 : days <= 7 ? 3 : 4;
        lead[index].requests++;
        if (isPaid) lead[index].paid++;
        leadCoverage++;
      } else invalidLead++;
    }
    if (isPaid && row.montant_total_reservation !== "" && row.montant_total_reservation != null) {
      const amount = Number(row.montant_total_reservation);
      if (Number.isFinite(amount) && amount >= 0) {
        const index = amount < 10000 ? 0 : amount < 25000 ? 1 : amount < 50000 ? 2 : amount < 100000 ? 3 : 4;
        prices[index].requests++;
        prices[index].amount += amount;
        priceCoverage++;
        if (amount < 10000) microAmount += amount;
      }
    }
  }
  for (const userRows of users.values()) {
    const times = userRows.map((row) => readTimestamp(row.created_at)).filter(Number.isFinite).sort((a, b) => a - b);
    for (let index = 1; index < times.length; index++) intervals.push((times[index] - times[index - 1]) / 60000);
  }
  const intervalDistribution = intervalBands.map((label) => ({ label, value: 0 }));
  for (const minutes of intervals) intervalDistribution[minutes < 60 ? 0 : minutes < 1440 ? 1 : minutes <= 10080 ? 2 : 3].value++;
  const weekdayTotals = heat.map((bands, index) => ({ label: weekdays[index], requests: bands.reduce((sum, cell) => sum + cell.requests, 0), paid: bands.reduce((sum, cell) => sum + cell.paid, 0) }));
  const hourTotals = hourBands.map((label, index) => ({ label, requests: heat.reduce((sum, day) => sum + day[index].requests, 0), paid: heat.reduce((sum, day) => sum + day[index].paid, 0) }));
  return { heat, lead, prices, users: users.size, repeated: [...users.values()].filter((bookings) => bookings.length > 1).length, paidRepeated: [...paidByUser.values()].filter((count) => count > 1).length, paidCount, leadCoverage, invalidLead, priceCoverage, microAmount, intervals, intervalDistribution, weekdayTotals, hourTotals };
}

function Heatmap({ heat, selected, onSelect }: { heat: Count[][]; selected: [number, number] | null; onSelect: (day: number, band: number) => void }) {
  const maximum = Math.max(1, ...heat.flat().map((cell) => cell.requests));
  const current = selected ? heat[selected[0]][selected[1]] : null;
  return <><div className="behavior-heatmap-scroll"><div className="behavior-heatmap" role="group" aria-label="Demandes par jour et plage horaire"><div /><div className="behavior-heatmap-head">{hourBands.map((label) => <span key={label}>{label}</span>)}</div>{weekdays.map((day, dayIndex) => <div className="behavior-heatmap-row" key={day}><strong>{day}</strong>{hourBands.map((band, bandIndex) => { const cell = heat[dayIndex][bandIndex]; const strength = Math.round(cell.requests / maximum * 42); return <button type="button" key={band} className={selected?.[0] === dayIndex && selected?.[1] === bandIndex ? "selected" : ""} style={{ backgroundColor: `color-mix(in srgb, var(--brand) ${strength}%, var(--panel2))` }} onClick={() => onSelect(dayIndex, bandIndex)} aria-pressed={selected?.[0] === dayIndex && selected?.[1] === bandIndex} aria-label={`${day}, ${band} : ${format(cell.requests)} demandes, ${format(cell.paid)} payées`}>{format(cell.requests)}</button>; })}</div>)}</div></div><div className="behavior-heatmap-detail">{selected && current ? <><strong>{weekdays[selected[0]]} · {hourBands[selected[1]]}</strong><span>{format(current.requests)} demandes · {format(current.paid)} payées · {percentage(current.paid, current.requests)} de paiements</span></> : <span>Sélectionnez une case pour voir son détail.</span>}</div></>;
}

export function Behavior() {
  const { bookings, filters } = useDashboard();
  const [scope, setScope] = useState<"report" | "filtered">("report");
  const [selectedCell, setSelectedCell] = useState<[number, number] | null>(null);
  const rows = useMemo(() => (scope === "report" ? bookings.filter((row: Booking) => row.created_at && row.created_at >= "2026-08-01 00:00:00" && row.created_at <= "2026-11-20 09:17:00") : bookings) as Booking[], [bookings, scope]);
  const stats = useMemo(() => analyze(rows), [rows]);
  const medianInterval = percentile(stats.intervals, .5);
  const busiestDay = [...stats.weekdayTotals].sort((a, b) => b.requests - a.requests)[0];
  const busiestHour = [...stats.hourTotals].sort((a, b) => b.requests - a.requests)[0];

  return <><SectionTitle eyebrow="COMPORTEMENTS" title="Quand et comment les demandes arrivent" description="Analyse issue du rapport du 29 novembre : rythme des demandes, anticipation du séjour, répétition et montants. Chiffres recalculés sur l’export du 30 novembre 2026." />
    <div className="toolbar behavior-scope"><label>Périmètre <select className="select" value={scope} onChange={(event) => { setScope(event.target.value as "report" | "filtered"); setSelectedCell(null); }}><option value="report">Rapport · 1 août–20 novembre 2026, 09:17 UTC</option><option value="filtered">Toute la période des filtres globaux</option></select></label><span className="small">Les filtres globaux restent appliqués dans les deux vues.</span></div>
    <div className="grid kpis"><Kpi label="Demandes" value={format(rows.length)} /><Kpi label="Payées" value={format(stats.paidCount)} detail={percentage(stats.paidCount, rows.length)} /><Kpi label="Utilisateurs distincts" value={format(stats.users)} /><Kpi label="Demandes répétées" value={format(stats.repeated)} detail="utilisateurs avec au moins 2 demandes" /><Kpi label="Demandes payées répétées" value={format(stats.paidRepeated)} detail="utilisateurs avec au moins 2 demandes payées" /><Kpi label="Arrivées le jour même" value={format(stats.lead[0].requests)} detail={percentage(stats.lead[0].requests, stats.leadCoverage)} /></div>
    {rows.length === 0 ? <div className="empty">Aucune réservation pour ce périmètre et ces filtres.</div> : <>
      <div className="grid row2"><Card title="Carte de chaleur des demandes" description="Nombre de demandes créées, par jour de la semaine et tranche de 4 heures."><Heatmap heat={stats.heat} selected={selectedCell} onSelect={(day, band) => setSelectedCell([day, band])} /><p className="desc behavior-caveat">Heures telles qu’enregistrées dans la base; fuseau horaire non documenté.</p></Card><Card title="Périodes de forte charge" description="Les volumes guident mieux la permanence opérationnelle qu’un taux de conversion horaire isolé."><div className="metricline"><span>Jour le plus chargé</span><strong>{busiestDay?.label} · {format(busiestDay?.requests)}</strong></div><div className="metricline"><span>Plage de 4 h la plus chargée</span><strong>{busiestHour?.label} · {format(busiestHour?.requests)}</strong></div><Bars items={stats.hourTotals.map((item) => ({ label: item.label, value: item.requests }))} /></Card></div>
      <div className="grid row2" style={{ marginTop: 14 }}><Card title="Anticipation de l’arrivée" description="Jours calendaires entre création de la demande et début prévu du séjour."><Bars items={stats.lead.map((item) => ({ label: item.label, value: item.requests }))} /><DataTable headers={["Arrivée", "Demandes", "Payées", "Taux payé"]} rows={stats.lead.map((item) => [item.label, format(item.requests), format(item.paid), percentage(item.paid, item.requests)])} /><p className="desc behavior-caveat">Dates exploitables : {format(stats.leadCoverage)} / {format(rows.length)}. {stats.invalidLead > 0 && `${format(stats.invalidLead)} date(s) incohérente(s) exclue(s).`}</p></Card><Card title="Demandes rapprochées" description="Intervalles entre demandes successives du même utilisateur dans le périmètre."><div className="metricline"><span>Intervalles observés</span><strong>{format(stats.intervals.length)}</strong></div><div className="metricline"><span>Intervalle médian</span><strong>{medianInterval == null ? "—" : `${format(medianInterval)} min`}</strong></div><Bars items={stats.intervalDistribution} /><div className="notice">Plusieurs demandes rapprochées peuvent être des alternatives ou des essais. Elles ne prouvent pas plusieurs voyages.</div></Card></div>
      <div className="grid row2" style={{ marginTop: 14 }}><Card title="Montants des réservations payées" description="Répartition par montant de réservation, distincte du prix affiché de la résidence."><Bars items={stats.prices.map((item) => ({ label: item.label, value: item.requests }))} /><DataTable headers={["Montant FCFA", "Payées", "Part", "Somme"]} rows={stats.prices.map((item) => [item.label, format(item.requests), percentage(item.requests, stats.priceCoverage), xof(item.amount)])} /></Card><Card title="Audit des petits montants" description="Signal de contrôle, sans exclusion automatique des données."><div className="metricline"><span>Réservations payées sous 10 000 FCFA</span><strong>{format(stats.prices[0].requests)}</strong></div><div className="metricline"><span>Montant total de cette tranche</span><strong>{xof(stats.microAmount)}</strong></div><div className="metricline"><span>Montants payés exploitables</span><strong>{format(stats.priceCoverage)} / {format(stats.paidCount)}</strong></div><div className="notice">De très petits montants peuvent correspondre à des tests ou à des anomalies. La base ne permet pas de trancher automatiquement.</div></Card></div>
      <div className="notice">Cette vue reprend le périmètre du rapport lorsque « Rapport » est sélectionné, mais les statuts proviennent de l’instantané du 30 novembre. Les écarts observés sont descriptifs; ils ne démontrent pas qu’un jour, une heure ou un délai cause la conversion. {filters.status !== "all" && "Le filtre Statut limite les calculs à un sous-ensemble de réservations."}</div>
    </>}
    <RecommendationPanel scope={scope === "report" ? "Périmètre du rapport et filtres globaux actuellement sélectionnés." : "Toute la période des filtres globaux actuellement sélectionnés."} items={rows.length ? [
      { title: "Adapter la permanence aux pics", evidence: `${busiestDay?.label || "—"} est le jour le plus chargé (${format(busiestDay?.requests || 0)} demandes); ${busiestHour?.label || "—"} est la plage de 4 h la plus active (${format(busiestHour?.requests || 0)}).`, action: "Tester une meilleure disponibilité de l’équipe sur ces créneaux, puis comparer les délais de réponse." },
      { title: "Auditer les petits montants", evidence: `${format(stats.prices[0].requests)} réservations payées sous 10 000 FCFA sur ${format(stats.priceCoverage)} montants payés exploitables.`, action: "Vérifier ces dossiers dans la source avant de calculer panier moyen ou revenu." },
    ] : [{ title: "Élargir le périmètre", evidence: "Aucune demande ne correspond à la période et aux filtres choisis.", action: "Retirer un filtre ou choisir toute la période avant de conclure sur les comportements." }]} />
  </>;
}
