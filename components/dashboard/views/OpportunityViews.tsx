"use client";

import { useMemo, useState } from "react";
import insights from "@/public/opportunity-data.json";
import { format, percent, xof } from "@/lib/dashboard/format";
import { InsightHeatmap } from "../InsightHeatmap";
import { RecommendationPanel } from "../Recommendations";
import { Bars, Card, DataTable, Kpi, SectionTitle } from "../ui";

const number = (items: { label: string; count: number }[], label: string) => items.find((item) => item.label === label)?.count || 0;
const readable = (value: string) => value.replaceAll("_", " ").toLowerCase();

export function Visits() {
  const data = insights.visits;
  const [kind, setKind] = useState("all");
  const statuses = ["en_cours", "valide", "terminee"];
  const selectedStatus = kind === "all" ? data.status : statuses.map((status) => ({ label: status, count: data.type_status.find((item) => item.type === kind && item.status === status)?.count || 0 }));
  const total = selectedStatus.reduce((sum, item) => sum + item.count, 0);
  const cityTotals = new Map<string, number>();
  for (const item of data.city_status) cityTotals.set(item.city, (cityTotals.get(item.city) || 0) + item.count);
  const topCities = [...cityTotals].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([name]) => name);
  const paidExpress = data.type_payment.find((item) => item.type === "express" && item.payment === "paye")?.count || 0;
  const expressTotal = number(data.types, "express");
  const pendingListings = number(data.listing_status, "en_attente_validation");

  return <div className="insight-page">
    <SectionTitle eyebrow="VISITES IMMOBILIÈRES" title="De la demande de visite au rendez-vous terminé" description={`Les visites de biens immobiliers forment un parcours distinct des réservations de séjour. Les statuts représentent l’état observé dans l’${insights.source.toLowerCase()}.`} />
    <div className="toolbar insight-filter"><label>Type de visite <select className="select" value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">Tous les types</option>{data.types.map((item) => <option key={item.label} value={item.label}>{readable(item.label)}</option>)}</select></label><span className="small">Ce filtre s’applique aux statuts et aux KPI de visites. La carte géographique reste globale.</span></div>
    <div className="grid kpis insight-kpis"><Kpi label="Demandes de visite" value={format(total)} /><Kpi label="Validées" value={format(selectedStatus.find((item) => item.label === "valide")?.count || 0)} /><Kpi label="Terminées" value={format(selectedStatus.find((item) => item.label === "terminee")?.count || 0)} /><Kpi label="Biens avec demande" value={format(data.linked_listings)} detail={`sur ${format(data.listing_total)} biens référencés, tous types de visite`} /></div>
    <div className="grid row2"><Card title="États des demandes"><Bars items={selectedStatus.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card><Card title="Demandes par mois"><Bars items={data.monthly.map((item) => ({ label: item.month, value: item.count }))} limit={14} /></Card></div>
    <div className="card insight-table"><h3>Carte de chaleur · villes et étapes</h3><p className="desc">Nombre de demandes par ville du bien et état actuel. Les dix villes avec le plus de demandes sont affichées.</p><InsightHeatmap rows={topCities} columns={statuses.map(readable)} ariaLabel="Demandes de visite par ville et état" cell={(city, column) => { const status = statuses.find((item) => readable(item) === column) || column; const value = data.city_status.find((item) => item.city === city && item.status === status)?.count || 0; return { value, label: format(value), detail: `${format(value)} demandes ${column}` }; }} /></div>
    <div className="grid row2"><Card title="Visites normales et express"><DataTable headers={["Type", "En cours", "Validées", "Terminées", "Total"]} rows={data.types.map((item) => [readable(item.label), ...statuses.map((status) => format(data.type_status.find((cell) => cell.type === item.label && cell.status === status)?.count || 0)), format(item.count)])} /><div className="notice">{format(paidExpress)} visites express sur {format(expressTotal)} sont marquées payées. Les visites normales et express n’ont pas le même modèle de paiement.</div></Card><Card title="État des biens immobiliers"><Bars items={data.listing_status.map((item) => ({ label: readable(item.label), value: item.count }))} /><p className="desc">Le statut d’un bien est celui observé à l’export, pas nécessairement son statut lors de la demande de visite.</p></Card></div>
    <RecommendationPanel scope="Visites immobilières de l’export; les états ne reconstituent pas toutes les transitions historiques." items={[
      { title: "Examiner les visites encore en cours", evidence: `${format(number(data.status, "en_cours"))} demandes sur ${format(data.total)} sont en cours.`, action: "Classer ces demandes par ancienneté et ville pour distinguer attente normale et dossier bloqué." },
      { title: "Traiter les biens en attente de validation", evidence: `${format(pendingListings)} biens sur ${format(data.listing_total)} attendent une validation.`, action: "Vérifier si les villes les plus demandées concentrent aussi les biens en attente." },
    ]} />
  </div>;
}

export function Payouts() {
  const data = insights.payouts;
  const statuses = ["COMPLETED", "APPROVED", "PENDING", "FAILED", "REJECTED"];
  const operators = [...new Set(data.operator_status.map((item) => item.operator))];
  const failed = number(data.request_status, "FAILED");
  const rejected = number(data.request_status, "REJECTED");
  const successfulTransfers = number(data.transfer_status, "successful");
  const failedTransfers = number(data.transfer_status, "failed");
  const months = [...new Set(data.monthly_status.map((item) => item.month))].sort();
  return <div className="insight-page">
    <SectionTitle eyebrow="REVERSEMENTS" title="Suivre l’argent jusqu’au retrait" description="Demandes de retrait, transferts et mouvements de portefeuille. Une demande et un transfert ne sont pas la même unité; plusieurs tentatives de transfert peuvent concerner une demande." />
    <div className="grid kpis insight-kpis"><Kpi label="Demandes de retrait" value={format(data.requests)} /><Kpi label="Terminées" value={format(number(data.request_status, "COMPLETED"))} detail={percent(number(data.request_status, "COMPLETED") / data.requests)} /><Kpi label="Échouées ou rejetées" value={format(failed + rejected)} /><Kpi label="Transferts réussis" value={format(successfulTransfers)} detail={`sur ${format(data.transfers)} tentatives`} /></div>
    <div className="card insight-table"><h3>Carte de chaleur · opérateur et état</h3><p className="desc">Nombre de demandes de retrait par opérateur et statut actuel.</p><InsightHeatmap rows={operators} columns={statuses} ariaLabel="Demandes de retrait par opérateur et état" cell={(operator, status) => { const value = data.operator_status.find((item) => item.operator === operator && item.status === status)?.count || 0; return { value, label: format(value), detail: `${format(value)} demandes ${readable(status)}` }; }} /></div>
    <div className="grid row2"><Card title="État des demandes"><Bars items={data.request_status.map((item) => ({ label: readable(item.label), value: item.count }))} /><DataTable headers={["État", "Demandes", "Montant demandé"]} rows={data.request_status.map((item) => [readable(item.label), format(item.count), xof(data.request_amount_by_status.find((entry) => entry.status === item.label)?.amount || 0)])} /></Card><Card title="État des transferts"><Bars items={data.transfer_status.map((item) => ({ label: readable(item.label), value: item.count }))} /><div className="metricline"><span>Demandes ayant au moins un transfert lié</span><strong>{format(data.linked_requests)}</strong></div><div className="metricline"><span>Transferts échoués</span><strong>{format(failedTransfers)}</strong></div></Card></div>
    <div className="grid row2"><Card title="Demandes créées par mois"><Bars items={months.map((month) => ({ label: month, value: data.monthly_status.filter((item) => item.month === month).reduce((sum, item) => sum + item.count, 0) }))} limit={14} /></Card><Card title="Mouvements de portefeuille"><div className="metricline"><span>Mouvements enregistrés</span><strong>{format(data.wallet_transactions)}</strong></div><Bars items={data.transaction_types.map((item) => ({ label: item.label, value: item.count }))} /><p className="desc">Ces mouvements incluent blocages et déblocages; leur total n’est pas un montant versé.</p></Card></div>
    <RecommendationPanel scope="Demandes et transferts observés dans l’export; ne pas additionner leurs volumes comme des personnes distinctes." items={[
      { title: "Examiner les retraits en échec", evidence: `${format(failed)} demandes échouées et ${format(rejected)} rejetées; ${format(failedTransfers)} transferts ont échoué.`, action: "Rapprocher les demandes et leurs tentatives de transfert, puis classer les motifs de traitement." },
      { title: "Surveiller les demandes approuvées", evidence: `${format(number(data.request_status, "APPROVED"))} demandes sont approuvées sans être encore terminées à l’export.`, action: "Suivre leur ancienneté et leur progression vers un transfert réussi." },
    ]} />
  </div>;
}

export function AvailabilityCalendar() {
  const data = insights.availability_calendar;
  const months = [...new Set(data.month_status.map((item) => item.month))].sort();
  const cities = [...new Set(data.blocked_day_city.map((item) => item.city))].sort((a, b) => a.localeCompare(b, "fr"));
  const [month, setMonth] = useState(months.includes("2026-12") ? "2026-12" : months[0]);
  const [city, setCity] = useState("all");
  const blockedByDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of data.blocked_day_city) if (city === "all" || item.city === city) counts.set(item.date, (counts.get(item.date) || 0) + item.count);
    return counts;
  }, [city, data]);
  const [year, monthNumber] = month.split("-").map(Number);
  const days = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const firstWeekday = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const weeks = Array.from({ length: Math.ceil((firstWeekday + days) / 7) }, (_, week) => `Semaine ${week + 1}`);
  const weekdays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
  const selectedMonthBlocked = [...blockedByDay].filter(([date]) => date.startsWith(month)).reduce((sum, [, count]) => sum + count, 0);
  const blocked = number(data.status, "BLOCKED");
  return <div className="insight-page">
    <SectionTitle eyebrow="CALENDRIER DE L’OFFRE" title="Repérer les nuits bloquées" description="La table contient des états de nuit enregistrés pour certaines résidences, pas un inventaire de toutes les nuits de l’offre. La carte montre des volumes de blocage, jamais un taux d’occupation." />
    <div className="toolbar insight-filter"><label>Mois <select className="select" value={month} onChange={(event) => setMonth(event.target.value)}>{months.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><label>Ville <select className="select" value={city} onChange={(event) => setCity(event.target.value)}><option value="all">Toutes les villes</option>{cities.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><span className="small">La ville provient de la résidence liée; les états globaux restent sur toute la période.</span></div>
    <div className="grid kpis insight-kpis"><Kpi label="Nuits enregistrées" value={format(data.nights)} /><Kpi label="Nuits bloquées" value={format(blocked)} /><Kpi label="Résidences concernées" value={format(data.residences)} /><Kpi label="Bloquées dans la sélection" value={format(selectedMonthBlocked)} detail={`${month} · ${city === "all" ? "toutes les villes" : city}`} /></div>
    <div className="card insight-table"><h3>Carte de chaleur · {month}</h3><p className="desc">Chaque case représente une date du mois; son nombre est celui des nuits marquées bloquées dans la ville choisie.</p><InsightHeatmap key={`${month}-${city}`} rows={weeks} columns={weekdays} ariaLabel={`Nuits bloquées par date en ${month}`} cell={(week, weekday) => { const index = weeks.indexOf(week) * 7 + weekdays.indexOf(weekday); const day = index - firstWeekday + 1; if (day < 1 || day > days) return { value: 0, label: "·", detail: "Hors du mois sélectionné" }; const date = `${month}-${String(day).padStart(2, "0")}`; const value = blockedByDay.get(date) || 0; return { value, label: `${day} · ${format(value)}`, detail: `${date} : ${format(value)} nuits bloquées` }; }} /></div>
    <div className="grid row2"><Card title="États enregistrés"><Bars items={data.status.map((item) => ({ label: readable(item.label), value: item.count }))} /><div className="notice">« Non confirmé » ne signifie pas qu’une nuit est réservable. Les nuits sans ligne dans cette table ne sont pas représentées.</div></Card><Card title="Origine des états"><DataTable headers={["Source", "Bloquées", "Non confirmées"]} rows={[...new Set(data.source_status.map((item) => item.source))].map((source) => [readable(source), format(data.source_status.find((item) => item.source === source && item.status === "BLOCKED")?.count || 0), format(data.source_status.find((item) => item.source === source && item.status === "NON_CONFIRMED")?.count || 0)])} /></Card></div>
    <RecommendationPanel scope="Nuits enregistrées dans la table de calendrier, toutes villes confondues sauf sur la carte filtrée." items={[
      { title: "Contrôler les dates les plus bloquées", evidence: `${format(selectedMonthBlocked)} nuits bloquées dans la sélection ${month}${city === "all" ? "" : `, ${city}`}.`, action: "Comparer ces dates aux demandes d’arrivée et vérifier les biens concernés avant d’ouvrir ou recruter de l’offre." },
      { title: "Améliorer la couverture du calendrier", evidence: `${format(data.residences)} résidences ont au moins une nuit enregistrée dans cette table.`, action: "Mesurer séparément la part des résidences dont le calendrier est confirmé et à jour." },
    ]} />
  </div>;
}

export function ReminderReliability() {
  const data = insights.reminders;
  const channels = ["push", "email", "message", "whatsapp"];
  const kinds = data.kinds.map((item) => item.label);
  const stateCount = (channel: string, state: string) => data.channel_state.find((item) => item.channel === channel && item.state === state)?.count || 0;
  const pushAttempted = stateCount("push", "sent") + stateCount("push", "failed");
  return <section className="reminder-section" aria-labelledby="reminders-heading">
    <div className="segmentation-heading"><span className="eyebrow">RELANCES AUTOMATIQUES</span><h2 id="reminders-heading">Fiabilité par type et par canal</h2><p className="desc">Les résultats de canal proviennent des rappels de réservation; ils sont distincts des notifications générales ci-dessus.</p></div>
    <div className="grid kpis insight-kpis"><Kpi label="Rappels enregistrés" value={format(data.total)} /><Kpi label="Push en échec" value={format(stateCount("push", "failed"))} detail={`${format(pushAttempted)} tentatives push`} /><Kpi label="E-mails en échec" value={format(stateCount("email", "failed"))} /><Kpi label="Messages internes envoyés" value={format(stateCount("message", "sent"))} /></div>
    <div className="card insight-table"><h3>Carte de chaleur · type de rappel et canal</h3><p className="desc">Chaque case indique échecs / tentatives. La couleur suit la part d’échecs parmi les états « envoyé » et « échec »; les envois ignorés sont exclus du dénominateur.</p><InsightHeatmap rows={kinds} columns={channels} ariaLabel="Échecs des relances par type et canal" cell={(kind, channel) => { const failed = data.kind_channel_state.find((item) => item.kind === kind && item.channel === channel && item.state === "failed")?.count || 0; const sent = data.kind_channel_state.find((item) => item.kind === kind && item.channel === channel && item.state === "sent")?.count || 0; const attempted = failed + sent; return { value: attempted ? failed / attempted : 0, label: `${format(failed)} / ${format(attempted)}`, detail: `${format(failed)} échecs sur ${format(attempted)} tentatives; ${attempted ? percent(failed / attempted) : "aucune tentative"}` }; }} /></div>
    <div className="grid row2"><Card title="Rappels par scénario"><Bars items={data.kinds.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card><Card title="Résultat global des canaux"><DataTable headers={["Canal", "Envoyé", "Échec", "Ignoré"]} rows={channels.map((channel) => [channel, format(stateCount(channel, "sent")), format(stateCount(channel, "failed")), format(stateCount(channel, "skipped"))])} /><div className="notice">« Envoyé » décrit le résultat enregistré par le système. Il ne confirme ni réception ni lecture par le destinataire.</div></Card></div>
  </section>;
}
