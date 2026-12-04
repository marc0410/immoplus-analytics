"use client";

import { useMemo } from "react";
import { useDashboard } from "../DashboardShell";
import { TimingHeatmap } from "./TimingHeatmap";
import { Bars, Card, DataTable, Kpi, SectionTitle, asBars } from "../ui";
import { format, percent, xof } from "@/lib/dashboard/format";
import { CloseCircle, TickCircle } from "iconsax-react";

function useBookingMetrics() {
  const { bookings } = useDashboard();
  return useMemo(() => {
    const paid = bookings.filter((row) => row.status_facture === "paye");
    const done = bookings.filter((row) => row.status_reservation === "terminee");
    const gmv = paid.reduce((sum, row) => sum + (Number(row.montant_total_reservation) || 0), 0);
    const commission = paid.reduce((sum, row) => sum + (Number(row.montant_commission) || 0), 0);
    const status = Object.entries(bookings.reduce((counts: Record<string, number>, row) => { counts[row.status_reservation || "inconnu"] = (counts[row.status_reservation || "inconnu"] || 0) + 1; return counts; }, {})).map(([label, value]) => ({ label: label.replaceAll("_", " "), value })).sort((a, b) => b.value - a.value);
    const monthly = Object.entries(bookings.reduce((months: Record<string, { created: number; paid: number; gmv: number }>, row) => { const month = String(row.created_at || "").slice(0, 7) || "inconnu"; months[month] ||= { created: 0, paid: 0, gmv: 0 }; months[month].created++; if (row.status_facture === "paye") { months[month].paid++; months[month].gmv += Number(row.montant_total_reservation) || 0; } return months; }, {})).sort(([a], [b]) => a.localeCompare(b)).map(([month, values]) => ({ month, ...values }));
    return { paid, done, gmv, commission, status, monthly };
  }, [bookings]);
}

export function Overview() {
  const { data, bookings } = useDashboard();
  const metrics = useBookingMetrics();
  return <><SectionTitle eyebrow="PILOTAGE" title="La demande existe. La conversion perd la course." description="Indicateurs de réservations recalculés selon les filtres; données arrêtées au 30 novembre 2026." />
    <div className="grid kpis"><Kpi label="Demandes" value={format(bookings.length)} detail="réservations filtrées" /><Kpi label="Payées" value={format(metrics.paid.length)} detail={percent(metrics.paid.length / (bookings.length || 1)) + " des demandes"} /><Kpi label="Terminées" value={format(metrics.done.length)} detail={percent(metrics.done.length / (bookings.length || 1)) + " des demandes"} /><Kpi label="GMV payé" value={xof(metrics.gmv)} detail="réservations filtrées" /><Kpi label="Commission enregistrée" value={xof(metrics.commission)} /><Kpi label="Comptes" value={format(data.users.total)} detail="volume global" /></div>
    <div className="grid row2"><Card title="États des demandes" description="Statut observé lors de l’export."><Bars items={metrics.status} /></Card><Card title="Demandes par mois" description="Mois de création, selon les filtres."><Bars items={metrics.monthly.map((item) => ({ label: item.month, value: item.created }))} /></Card></div>
    <div className="grid row3" style={{ marginTop: 14 }}><Card title="Offre prête" description="Résidences actives, validées et disponibles."><Kpi label="Résidences" value={format(data.residences.active_valid_available)} /></Card><Card title="Conversations" description="Volume global de conversations."><Kpi label="Conversations" value={format(data.messaging.conversations)} /></Card><Card title="Paiements" description="Tentatives recensées."><Kpi label="Tentatives" value={format(data.payments.count)} /></Card></div>
    <div className="notice">Les volumes des autres modules restent globaux. Une tentative de paiement peut correspondre à une nouvelle tentative sur une même réservation.</div>
  </>;
}

export function Bookings() {
  const { data, bookings } = useDashboard(); const m = useBookingMetrics();
  return <><SectionTitle eyebrow="RÉSERVATIONS" title="Du volume de demandes aux séjours payés" description="Cohortes par mois de création; le statut représente l’état à l’export." />
    <div className="grid kpis"><Kpi label="Demandes" value={format(bookings.length)} /><Kpi label="Payées" value={format(m.paid.length)} detail={percent(m.paid.length / (bookings.length || 1))} /><Kpi label="Terminées" value={format(m.done.length)} /><Kpi label="Panier moyen payé" value={xof(m.gmv / (m.paid.length || 1))} /><Kpi label="GMV payé" value={xof(m.gmv)} /><Kpi label="Commission" value={xof(m.commission)} /></div>
    <div className="grid row2"><Card title="Demandes et paiements par mois"><DataTable headers={["Mois", "Demandes", "Payées", "GMV payé"]} rows={m.monthly.map((item) => [item.month, format(item.created), format(item.paid), xof(item.gmv)])} /></Card><Card title="États des réservations"><Bars items={m.status} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Motifs d’échec" description="Catégories issues de l’export."><Bars items={asBars(data.bookings.failure_reasons)} /></Card><Card title="Jours de création"><Bars items={asBars(data.bookings.weekday)} /></Card></div>
  </>;
}

export function Market() {
  const { data } = useDashboard(); const market = data.deep.marketplace;
  return <><SectionTitle eyebrow="MARCHÉ" title="Zones, offre prête et prix" description="Les zones sont comparées sur les demandes historiques et l’offre disponible dans l’instantané." />
    <div className="grid kpis"><Kpi label="Résidences" value={format(data.residences.total)} /><Kpi label="Offre prête" value={format(data.residences.active_valid_available)} /><Kpi label="Villes observées" value={format(market.zones_by_city.length)} /><Kpi label="Zones avec demandes" value={format(market.zones_by_demand.length)} /></div>
    <div className="grid row2"><Card title="Demandes par ville"><Bars items={market.zones_by_city.map((item: any) => ({ label: item.ville, value: item.demandes }))} /></Card><Card title="Résidences prêtes par ville"><Bars items={market.zones_by_city.map((item: any) => ({ label: item.ville, value: item.offre_prete }))} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Zones à forte demande"><DataTable headers={["Commune", "Ville", "Offre prête", "Demandes", "Payées"]} rows={market.zones_by_demand.slice(0, 18).map((item: any) => [item.commune, item.ville, format(item.offre_prete), format(item.demandes), format(item.payees)])} /></Card><Card title="Bandes de prix"><Bars items={market.price_bands.map((item: any) => ({ label: item.label, value: item.demandes }))} /></Card></div>
  </>;
}

export function Timing() {
  const { data } = useDashboard(); const response = data.deep.marketplace.response; const payment = data.deep.marketplace.payment_timing;
  return <><SectionTitle eyebrow="DÉLAIS & STATUTS" title="La réactivité influe sur le parcours" description="Délais calculés quand les horodatages nécessaires sont présents." />
    <TimingHeatmap />
    <div className="grid kpis"><Kpi label="Réponses mesurables" value={format(response.coverage_n)} detail={percent(response.coverage_rate) + " des demandes"} /><Kpi label="Réponse médiane" value={`${format(response.overall.median_min)} min`} /><Kpi label="Paiements liés" value={format(payment.reservations_with_payment_attempt)} /><Kpi label="Paiement médian" value={`${format(payment.success_lag.median_min)} min`} /></div>
    <div className="grid row2"><Card title="Délais de réponse"><Bars items={response.overall.buckets.map((item: any) => ({ label: item.label, value: item.count }))} /></Card><Card title="Délais après acceptation"><Bars items={payment.success_lag.buckets.map((item: any) => ({ label: item.label, value: item.count }))} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Paiement selon le délai de réponse"><DataTable headers={["Délai", "Demandes", "Payées", "Taux"]} rows={response.by_paid_band.map((item: any) => [item.label, format(item.count), format(item.paid), percent(item.paid_rate)])} /></Card><Card title="Échéances"><div className="metricline"><span>Non payées après échéance</span><strong>{format(payment.unpaid_after_deadline_n)}</strong></div><div className="metricline"><span>Échéances de paiement renseignées</span><strong>{format(payment.payment_deadline_n)}</strong></div><div className="notice">{payment.timestamp_caveat}</div></Card></div>
  </>;
}

export function Preferences() {
  const { data } = useDashboard(); const preferences = data.deep.marketplace.preferences; const searches = preferences.short_stay_searches;
  return <><SectionTitle eyebrow="INTENTIONS" title="Ce que recherchent les utilisateurs" description="Les préférences enregistrées et les recherches de court séjour sont deux signaux distincts." />
    <div className="grid kpis"><Kpi label="Préférences enregistrées" value={format(preferences.n_preferences)} /><Kpi label="Recherches de séjour" value={format(searches.total)} /><Kpi label="Recherches localisées" value={format(searches.matched_searches)} /><Kpi label="Budgets renseignés" value={format(preferences.budget_filled)} /></div>
    <div className="grid row2"><Card title="Villes recherchées pour un séjour"><Bars items={searches.cities.map((item: any) => ({ label: item.ville, value: item.recherches }))} /></Card><Card title="Villes dans les préférences"><Bars items={preferences.cities.map((item: any) => ({ label: item.ville, value: item.selections }))} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Types de bien souhaités"><Bars items={preferences.types.map((item: any) => ({ label: item.type, value: item.selections }))} /></Card><Card title="Intentions déclarées"><Bars items={preferences.intents.map((item: any) => ({ label: item.intention, value: item.preferences }))} /></Card></div><div className="notice">Le budget manque pour {format(preferences.budget_missing)} préférences. Les sélections ne représentent pas des sessions uniques.</div>
  </>;
}

export function Customers() {
  const { data } = useDashboard(); const users = data.users; const deep = data.deep.users; const homes = data.residences;
  return <><SectionTitle eyebrow="CLIENTS & OFFRE" title="Une audience large, peu de séjours aboutis" description="Comptes créés, utilisateurs ayant demandé un séjour et clients payants sont des populations différentes." />
    <div className="grid kpis"><Kpi label="Comptes" value={format(users.total)} /><Kpi label="Clients avec demande" value={format(deep.activation_booked_users)} /><Kpi label="Clients récurrents" value={format(deep.buyers_with_2plus)} detail={percent(deep.repeat_rate)} /><Kpi label="Résidences" value={format(homes.total)} /><Kpi label="Offre prête" value={format(homes.active_valid_available)} /></div>
    <div className="grid row2"><Card title="Profils à l’inscription"><Bars items={asBars(users.role, "label", "value")} /></Card><Card title="Types de résidences"><Bars items={asBars(homes.type, "label", "value")} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Cohortes de ré-réservation"><DataTable headers={["Cohorte", "Clients", "Retour ≤30 j", "Taux ≤30 j", "Retour ≤90 j"]} rows={deep.repeat_cohorts.map((item: any) => [item.month, format(item.customers), format(item.repeat_30d), item.matured_30d ? percent(item.repeat_30d_rate) : "en cours", format(item.repeat_90d)])} /></Card><Card title="Création de comptes"><Bars items={users.created_monthly.map((item: any) => ({ label: item.month, value: item.count }))} /></Card></div>
  </>;
}

export function Matching() {
  const { data } = useDashboard(); const m = data.matching; const v = data.video; const a = data.availability; const n = data.notifications;
  return <><SectionTitle eyebrow="MATCHING, DISPONIBILITÉ & MÉDIAS" title="Les services sont utilisés, les conclusions restent rares" description="Les compteurs proviennent de tables différentes et ne sont pas des utilisateurs uniques." />
    <div className="grid kpis"><Kpi label="Alertes" value={format(m.alerts)} /><Kpi label="Propositions" value={format(m.proposals)} /><Kpi label="Recherches inversées" value={format(m.reverse_searches)} /><Kpi label="Vues vidéo" value={format(v.views)} /><Kpi label="Événements disponibilité" value={format(a.events)} /><Kpi label="Notifications" value={format(n.count)} /></div>
    <div className="grid row2"><Card title="Statuts des alertes"><Bars items={asBars(m.alerts_status, "label", "value")} /></Card><Card title="Statuts des recherches inversées"><Bars items={asBars(m.reverse_search_status, "label", "value")} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Actions de disponibilité"><Bars items={asBars(a.actions, "label", "value")} /></Card><Card title="Notifications par collection"><Bars items={asBars(n.collections, "label", "value")} /></Card></div>
    <div className="notice">Les tables d’avis et de signalements peuvent être incomplètes; un statut vide ne démontre pas l’absence de problème.</div>
  </>;
}

export function Messages() {
  const { data } = useDashboard(); const messages = data.messaging; const deep = data.deep.marketplace.messages; const link = data.deep.conversation_booking_link;
  return <><SectionTitle eyebrow="MESSAGES & RÉACTIVITÉ" title="Les conversations éclairent les frictions du parcours" description="Agrégats des messages humains; aucun texte ni contenu personnel n’est affiché." />
    <div className="grid kpis"><Kpi label="Messages" value={format(messages.messages)} /><Kpi label="Conversations" value={format(messages.conversations)} /><Kpi label="Textes classifiés" value={format(deep.text_messages)} /><Kpi label="Paires de réponses" value={format(messages.response_gaps_n)} /></div>
    <div className="grid row2"><Card title="Sujets récurrents"><Bars items={deep.topics.map((item: any) => ({ label: item.label, value: item.count }))} /></Card><Card title="Types de messages"><Bars items={asBars(messages.message_type, "label", "value")} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Temps de réponse"><DataTable headers={["Destinataire", "Paires", "Médiane", "≤15 min"]} rows={Object.entries(messages.by_recipient_role).map(([role, value]: [string, any]) => [role, format(value.n), `${format(value.median_min)} min`, percent(value.within_15m / (value.n || 1))])} /></Card><Card title="Lien avec les réservations"><div className="metricline"><span>Conversations avec clé réservation</span><strong>{format(link.conversations_with_reservation_fk)}</strong></div><div className="metricline"><span>Réservations liables au même utilisateur</span><strong>{format(link.reservations_same_user_linkable)}</strong></div><div className="notice">{link.note}</div></Card></div>
  </>;
}

export function Payments() {
  const { data } = useDashboard(); const payments = data.payments; const economics = data.economics;
  return <><SectionTitle eyebrow="PAIEMENTS & REVENUS" title="Les montants doivent être rapprochés" description="Séparez tentatives, GMV payé des réservations, commission et chiffre d’affaires comptable." />
    <div className="grid kpis"><Kpi label="Tentatives" value={format(payments.count)} /><Kpi label="Réussies" value={format(payments.successful_count)} /><Kpi label="Montant collecté" value={xof(payments.successful_sum)} /><Kpi label="GMV réservation payé" value={xof(economics.reservation_gmv_paid)} /><Kpi label="Commission enregistrée" value={xof(economics.recorded_commission)} /><Kpi label="Taux configuré" value={`${format(economics.configured_commission_percent)} %`} /></div>
    <div className="grid row2"><Card title="État des tentatives"><div className="payment-state-row"><span className="payment-state success"><TickCircle size={16} color="currentColor" aria-hidden="true" />{format(payments.successful_count)} réussies</span><span className="payment-state failed"><CloseCircle size={16} color="currentColor" aria-hidden="true" />{format(payments.count - payments.successful_count)} échouées</span></div><Bars items={asBars(payments.status, "label", "value")} /></Card><Card title="Méthodes utilisées"><Bars items={asBars(payments.method, "label", "value")} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Rapprochement"><div className="metricline"><span>Commission théorique au taux configuré</span><strong>{xof(economics.commission_at_config_rate)}</strong></div><div className="metricline"><span>Commission enregistrée</span><strong>{xof(economics.recorded_commission)}</strong></div><div className="metricline"><span>Écart collecte réussie / GMV réservation</span><strong>{xof(economics.payment_vs_booking_gmv_delta)}</strong></div></Card><Card title="Collections par service"><Bars items={asBars(payments.collection, "label", "value")} /></Card></div>
    <div className="notice">Les paiements réussis incluent plusieurs collections et ne représentent pas à eux seuls le revenu reconnu.</div>
  </>;
}
