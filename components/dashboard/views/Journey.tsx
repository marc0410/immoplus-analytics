"use client";

import { useEffect, useMemo, useState } from "react";
import { useDashboard } from "../DashboardShell";
import { Card, DataTable, SectionTitle } from "../ui";
import { RecommendationPanel } from "../Recommendations";
import { DocumentDownload, Pause, Play, Refresh } from "iconsax-react";
import { downloadCsv, format, percent, xof } from "@/lib/dashboard/format";

type Reservation = {
  id: string;
  created_at?: string;
  status_facture?: string;
  status_reservation?: string;
  montant_total_reservation?: string | number;
};
type Payment = { item_id?: string; collection?: string };
type Cohort = {
  month: string;
  requests: number;
  attempted: number;
  paid: number;
  completed: number;
  gmv: number;
};

const monthLabel = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, number - 1, 1)));
};
const rate = (part: number, total: number) => total ? percent(part / total) : "—";

function buildCohorts(reservations: Reservation[], payments: Payment[]): Cohort[] {
  const reservationIds = new Set(reservations.map((row) => row.id));
  const attemptedIds = new Set(payments.filter((row) => row.collection === "reservations" && row.item_id && reservationIds.has(row.item_id)).map((row) => row.item_id));
  const months = new Map<string, Cohort>();
  for (const row of reservations) {
    const month = String(row.created_at || "").slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    const cohort = months.get(month) || { month, requests: 0, attempted: 0, paid: 0, completed: 0, gmv: 0 };
    cohort.requests++;
    if (attemptedIds.has(row.id)) cohort.attempted++;
    if (row.status_facture === "paye") {
      cohort.paid++;
      cohort.gmv += Number(row.montant_total_reservation) || 0;
      if (row.status_reservation === "terminee") cohort.completed++;
    }
    months.set(month, cohort);
  }
  return [...months.values()].sort((a, b) => a.month.localeCompare(b.month));
}

function totalCohorts(cohorts: Cohort[]): Cohort {
  return cohorts.reduce((total, item) => ({
    month: "total",
    requests: total.requests + item.requests,
    attempted: total.attempted + item.attempted,
    paid: total.paid + item.paid,
    completed: total.completed + item.completed,
    gmv: total.gmv + item.gmv,
  }), { month: "total", requests: 0, attempted: 0, paid: 0, completed: 0, gmv: 0 });
}

function Funnel({ cohort }: { cohort: Cohort }) {
  const stages = [
    { label: "Demandes créées", value: cohort.requests, detail: "Base de la cohorte", tone: "requests" },
    { label: "Facture payée", value: cohort.paid, detail: `${rate(cohort.paid, cohort.requests)} des demandes`, tone: "paid" },
    { label: "Séjour terminé et payé", value: cohort.completed, detail: `${rate(cohort.completed, cohort.paid)} des réservations payées`, tone: "completed" },
  ];
  return <div className="journey-funnel" aria-label="Progression des réservations">{stages.map((stage, index) => <div className="journey-stage" key={stage.tone}>
    <div className="journey-stage-top"><div><span className="journey-stage-number">0{index + 1}</span><strong>{stage.label}</strong></div><strong className="journey-stage-value">{format(stage.value)}</strong></div>
    <div className="journey-stage-track"><div className={`journey-stage-fill ${stage.tone}`} style={{ width: `${cohort.requests ? Math.max(stage.value / cohort.requests * 100, stage.value ? 1 : 0) : 0}%` }} /></div>
    <div className="journey-stage-detail">{stage.detail}</div>
  </div>)}</div>;
}

export function Journey() {
  const { data, bookings, filters } = useDashboard();
  const cohorts = useMemo(() => buildCohorts(bookings, data.table_data.payments.rows || []), [bookings, data]);
  const total = useMemo(() => totalCohorts(cohorts), [cohorts]);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const selectedIndex = cohorts.findIndex((item) => item.month === selectedMonth);
  const active = selectedIndex >= 0 ? cohorts[selectedIndex] : total;
  const previous = selectedIndex > 0 ? cohorts[selectedIndex - 1] : null;
  const maximum = Math.max(1, ...cohorts.map((item) => item.requests));
  const selectedLabel = selectedIndex >= 0 ? monthLabel(active.month) : "Toute la période filtrée";

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => { setReducedMotion(media.matches); if (media.matches) setPlaying(false); };
    update(); media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!playing) return;
    if (selectedIndex < 0 || selectedIndex >= cohorts.length - 1) { setPlaying(false); return; }
    const timer = window.setTimeout(() => setSelectedMonth(cohorts[selectedIndex + 1].month), 1150);
    return () => window.clearTimeout(timer);
  }, [playing, selectedIndex, cohorts]);
  useEffect(() => {
    const pause = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);

  const startPlayback = () => {
    if (playing) { setPlaying(false); return; }
    if (!cohorts.length || reducedMotion) return;
    if (selectedIndex < 0 || selectedIndex >= cohorts.length - 1) setSelectedMonth(cohorts[0].month);
    setPlaying(true);
  };
  const exportCohorts = () => downloadCsv("parcours_reservations_par_mois.csv", [
    ["mois_creation", "demandes", "reservations_avec_tentative", "factures_payees", "sejours_termines_payes", "taux_paiement", "gmv_paye_fcfa"],
    ...cohorts.map((item) => [item.month, item.requests, item.attempted, item.paid, item.completed, item.requests ? item.paid / item.requests : "", item.gmv]),
  ]);

  return <><SectionTitle eyebrow="PARCOURS DE RÉSERVATION" title="Suivre une cohorte, de la demande au séjour terminé" description="Chaque mois regroupe les réservations selon leur date de création. Les états de paiement et de séjour sont ceux observés à l’export du 30 novembre 2026." />
    <div className="journey-controls card">
      <div className="journey-controls-heading"><div><span className="eyebrow">COHORTE SÉLECTIONNÉE</span><h3>{selectedLabel}</h3></div><div className="journey-control-actions"><button className="btn icon-button" type="button" onClick={() => { setPlaying(false); setSelectedMonth(null); }} aria-pressed={selectedIndex < 0}><Refresh size={16} color="currentColor" aria-hidden="true" />Toute la période</button><button className="btn icon-button" type="button" onClick={startPlayback} disabled={reducedMotion || cohorts.length < 2} aria-label={playing ? "Mettre l’animation en pause" : "Lire les mois dans l’ordre"}>{playing ? <Pause size={16} color="currentColor" aria-hidden="true" /> : <Play size={16} color="currentColor" aria-hidden="true" />}{playing ? "Pause" : "Lire les mois"}</button><button className="btn icon-button" type="button" onClick={exportCohorts} disabled={!cohorts.length}><DocumentDownload size={16} color="currentColor" aria-hidden="true" />Exporter CSV</button></div></div>
      {cohorts.length > 0 ? <><label className="journey-slider-label" htmlFor="journey-month">Mois de création <strong>{selectedIndex >= 0 ? monthLabel(cohorts[selectedIndex].month) : "Toute la période filtrée"}</strong></label><input id="journey-month" className="journey-slider" type="range" min={0} max={cohorts.length} value={selectedIndex + 1} onChange={(event) => { setPlaying(false); const index = Number(event.target.value); setSelectedMonth(index === 0 ? null : cohorts[index - 1].month); }} aria-valuetext={selectedIndex >= 0 ? monthLabel(cohorts[selectedIndex].month) : "Toute la période filtrée"} /><div className="journey-slider-ends"><span>Toute la période</span><span>{monthLabel(cohorts[cohorts.length - 1].month)}</span></div></> : <div className="empty">Aucune réservation pour ces filtres.</div>}
    </div>
    <div className="journey-summary"><Card title="Progression de la cohorte" description="Les trois étapes utilisent les mêmes réservations."><Funnel cohort={active} /></Card><div className="journey-side"><div className="card journey-metric"><span>Réservations avec une tentative retrouvée</span><strong>{format(active.attempted)} <small>sur {format(active.requests)} demandes</small></strong><div className="journey-metric-caption">{rate(active.attempted, active.requests)} · mesure séparée du parcours</div></div><div className="card journey-metric"><span>GMV des réservations payées</span><strong>{xof(active.gmv)}</strong><div className="journey-metric-caption">Somme des montants de réservation marqués payés</div></div><div className="card journey-metric"><span>Variation face au mois précédent</span><strong>{previous ? `${format(active.requests - previous.requests)} demandes` : "—"}</strong><div className="journey-metric-caption">{previous ? `Taux de paiement : ${rate(previous.paid, previous.requests)} → ${rate(active.paid, active.requests)}` : "Sélectionnez un mois après le premier pour comparer."}</div></div></div></div>
    <Card title="Évolution des cohortes" description="Cliquez sur un mois pour examiner ses demandes, son paiement et ses séjours terminés."><div className="journey-chart-legend"><span><i className="journey-key requests" />Demandes</span><span><i className="journey-key paid" />Payées</span><span><i className="journey-key completed" />Terminées</span></div><div className="journey-month-chart" role="group" aria-label="Choisir une cohorte mensuelle">{cohorts.map((item) => <button type="button" key={item.month} className={`journey-month ${item.month === selectedMonth ? "active" : ""}`} onClick={() => { setPlaying(false); setSelectedMonth(item.month); }} aria-pressed={item.month === selectedMonth} title={`${monthLabel(item.month)} : ${format(item.requests)} demandes, ${format(item.paid)} payées, ${format(item.completed)} terminées`}><span className="journey-month-value">{format(item.requests)}</span><span className="journey-month-bars"><span className="journey-month-bar requests" style={{ height: `${item.requests / maximum * 100}%` }} /><span className="journey-month-bar paid" style={{ height: `${item.paid / maximum * 100}%` }} /><span className="journey-month-bar completed" style={{ height: `${item.completed / maximum * 100}%` }} /></span><span className="journey-month-label">{item.month.slice(5)}/{item.month.slice(2, 4)}</span></button>)}</div></Card>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Lecture par mois"><DataTable headers={["Cohorte", "Demandes", "Avec tentative", "Payées", "Terminées", "Taux payé"]} rows={cohorts.map((item) => [monthLabel(item.month), format(item.requests), format(item.attempted), format(item.paid), format(item.completed), rate(item.paid, item.requests)])} /></Card><Card title="Méthode et limites"><p className="desc">Une cohorte suit les réservations créées dans un mois; les barres indiquent leur état au moment de l’export. Il ne s’agit pas d’un historique des changements de statut.</p><p className="desc">Les tentatives sont reliées par <code>payments.item_id = reservations.id</code>. Une réservation peut avoir plusieurs essais. Certaines réservations payées n’ont pas de tentative retrouvée dans cet instantané.</p>{filters.status !== "all" && <div className="notice">Le filtre « Statut » sélectionne uniquement une partie des réservations. Les taux affichés portent sur ce sous-ensemble.</div>}<div className="notice">Novembre 2026 est partiel : l’export s’arrête le 30 novembre à 10:53 UTC.</div></Card></div>
    <RecommendationPanel scope={`Cohorte : ${selectedLabel}; filtres globaux appliqués.`} items={active.requests ? [
      { title: "Examiner le passage au paiement", evidence: `${format(active.paid)} factures payées sur ${format(active.requests)} demandes (${rate(active.paid, active.requests)}).`, action: "Comparer cette cohorte aux mois antérieurs à maturité comparable, puis examiner les statuts non payés." },
      { title: "Vérifier les tentatives retrouvées", evidence: `${format(active.attempted)} réservations sur ${format(active.requests)} ont une tentative liée dans l’export.`, action: "Rapprocher les paiements et les réservations avant d’interpréter l’écart comme une friction réelle." },
    ] : [{ title: "Élargir la sélection", evidence: "Aucune demande dans la cohorte et les filtres choisis.", action: "Choisir toute la période ou réduire les filtres pour comparer des cohortes exploitables." }]} />
  </>;
}
