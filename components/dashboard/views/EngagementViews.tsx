"use client";

import { useMemo, useState } from "react";
import insights from "@/public/engagement-data.json";
import opportunityInsights from "@/public/opportunity-data.json";
import { format, percent } from "@/lib/dashboard/format";
import { Bars, Card, DataTable, Kpi, SectionTitle } from "../ui";
import { RecommendationPanel } from "../Recommendations";
import { Filter } from "iconsax-react";
import { ReminderReliability } from "./OpportunityViews";
import { RegistrationHeatmap } from "./RegistrationHeatmap";

const readable = (value: string) => value.replaceAll("_", " ").toLowerCase();
const count = (items: { label: string; count: number }[], label: string) => items.find((item) => item.label === label)?.count || 0;

export function Notifications() {
  const data = insights.notifications;
  const [category, setCategory] = useState("all");
  const selected = data.categories.find((item) => item.label === category);
  const total = selected?.count ?? data.total;
  const read = selected?.marked_read ?? data.marked_read;
  const monthly = useMemo(() => category === "all" ? data.monthly : data.category_monthly.filter((item) => item.category === category), [category, data]);
  const alert = data.categories.find((item) => item.label === "alert");
  const largest = data.categories[0];
  return <div className="insight-page">
    <SectionTitle eyebrow="ENGAGEMENT" title="Notifications : volume, lecture et portée" description="Lecture par catégorie et mois de création. Une notification marquée lue n’est pas une preuve de livraison push." />
    <div className="toolbar insight-filter"><span className="toolbar-heading"><Filter size={16} color="currentColor" aria-hidden="true" />Filtrer</span><label>Collection <select className="select" value={category} onChange={(event) => setCategory(event.target.value)}><option value="all">Toutes les collections</option>{data.categories.map((item) => <option key={item.label} value={item.label}>{readable(item.label)}</option>)}</select></label><span className="small">Ce filtre concerne uniquement cet onglet.</span></div>
    <div className="grid kpis insight-kpis"><Kpi label="Notifications" value={format(total)} detail={category === "all" ? "toutes collections" : readable(category)} /><Kpi label="Marquées lues" value={format(read)} detail={percent(read / (total || 1)) + " des lignes"} /><Kpi label="Destinataires distincts" value={format(selected?.recipients ?? data.distinct_recipients)} /><Kpi label="Part des alertes" value={percent((alert?.count || 0) / data.total)} detail="sur toutes les notifications" /></div>
    <div className="grid row2"><Card title="Évolution mensuelle" description="Volumes créés dans l’export; les mois ne forment pas nécessairement des cohortes comparables."><Bars items={monthly.map((item) => ({ label: item.month, value: item.count }))} limit={12} /></Card><Card title="Collections les plus volumineuses"><Bars items={data.categories.map((item) => ({ label: readable(item.label), value: item.count }))} limit={10} /></Card></div>
    <div className="card insight-table"><h3>Lecture par collection</h3><DataTable headers={["Collection", "Notifications", "Marquées lues", "Part lue", "Destinataires"]} rows={data.categories.slice(0, 15).map((item) => [readable(item.label), format(item.count), format(item.marked_read), percent(item.marked_read / item.count), format(item.recipients)])} /></div>
    <div className="grid row2"><Card title="Installations push" description="Installations techniques, pas utilisateurs uniques ni notifications délivrées."><div className="metricline"><span>Installations</span><strong>{format(data.installations.total)}</strong></div><div className="metricline"><span>Désactivées dans l’export</span><strong>{format(data.installations.disabled)}</strong></div><Bars items={data.installations.apps.map((item) => ({ label: item.label, value: item.count }))} /></Card><Card title="Plateformes des installations"><Bars items={data.installations.platforms.map((item) => ({ label: item.label, value: item.count }))} /><div className="notice">Une personne peut posséder plusieurs installations. Aucun taux de réception ou d’ouverture push n’est calculable ici.</div></Card></div>
    <ReminderReliability />
    <RecommendationPanel scope="La lecture suit la collection sélectionnée; les alertes et les relances décrivent l’export global. Le statut « lu » n’est pas un accusé de livraison." items={[
      { title: "Contrôler la concentration des alertes", evidence: `${format(alert?.count || 0)} notifications « alert » sur ${format(data.total)} (${percent((alert?.count || 0) / data.total)}).`, action: "Auditer les règles de fréquence et de déduplication avant d’augmenter les envois." },
      { title: "Mesurer la lecture avec prudence", evidence: `${format(read)} sur ${format(total)} lignes sont marquées lues${category === "all" ? "" : ` pour « ${readable(category)} »`}.`, action: "Vérifier l’instrumentation de livraison et d’ouverture, puis comparer les catégories sur une même période." },
      { title: "Examiner la plus grosse collection", evidence: `${readable(largest.label)} représente ${format(largest.count)} lignes et ${format(largest.recipients)} destinataires.`, action: "Observer la distribution par destinataire pour repérer un volume excessif sur certains comptes." },
      { title: "Réparer les relances push", evidence: `${format(opportunityInsights.reminders.channel_state.find((item) => item.channel === "push" && item.state === "failed")?.count || 0)} rappels portent un résultat push « échec » dans l’export des relances.`, action: "Classer les erreurs techniques par cause et vérifier les installations désactivées avant d’augmenter la fréquence des rappels." },
    ]} />
  </div>;
}

export function Authentication() {
  const data = insights.authentication;
  const [week, setWeek] = useState("all");
  const weeks = [...new Set(data.weekly_status.map((item) => item.week))].sort();
  const statuses = week === "all" ? data.status : [...new Set(data.weekly_status.map((item) => item.status))].map((label) => ({ label, count: data.weekly_status.filter((item) => item.week === week && item.status === label).reduce((sum, item) => sum + item.count, 0) })).filter((item) => item.count);
  const total = statuses.reduce((sum, item) => sum + item.count, 0);
  const verified = count(statuses, "VERIFIED");
  const expired = count(statuses, "EXPIRED");
  const profile = count(statuses, "PROFILE_REQUIRED");
  const byWeek = weeks.map((period) => { const entries = data.weekly_status.filter((item) => item.week === period); return { week: period, total: entries.reduce((sum, item) => sum + item.count, 0), verified: entries.find((item) => item.status === "VERIFIED")?.count || 0, expired: entries.find((item) => item.status === "EXPIRED")?.count || 0, profile: entries.find((item) => item.status === "PROFILE_REQUIRED")?.count || 0 }; });
  return <div className="insight-page">
    <SectionTitle eyebrow="INSCRIPTION" title="Vérification téléphonique des clients" description="États des défis de connexion ou inscription, sans numéros ni codes. Les statuts décrivent l’état à l’export." />
    <div className="toolbar insight-filter"><span className="toolbar-heading"><Filter size={16} color="currentColor" aria-hidden="true" />Filtrer</span><label>Semaine de création <select className="select" value={week} onChange={(event) => setWeek(event.target.value)}><option value="all">Toutes les semaines</option>{weeks.map((item) => <option key={item} value={item}>{item}</option>)}</select></label><span className="small">Un défi récent peut encore évoluer après l’export.</span></div>
    <div className="grid kpis insight-kpis"><Kpi label="Défis créés" value={format(total)} /><Kpi label="Vérifiés" value={format(verified)} detail={percent(verified / (total || 1))} /><Kpi label="Expirés" value={format(expired)} detail={percent(expired / (total || 1))} /><Kpi label="Profil requis" value={format(profile)} detail="état distinct de « vérifié »" /></div>
    <div className="grid row2"><Card title="État actuel des défis"><Bars items={statuses.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card><Card title="Défis créés par semaine"><Bars items={byWeek.map((item) => ({ label: item.week, value: item.total }))} /></Card></div>
    <div className="card insight-table"><h3>Lecture des cohortes hebdomadaires</h3><DataTable headers={["Semaine", "Créés", "Vérifiés", "Expirés", "Profil requis"]} rows={byWeek.map((item) => [item.week, format(item.total), format(item.verified), format(item.expired), format(item.profile)])} /></div>
    <div className="grid row2"><Card title="Envois de codes"><div className="metricline"><span>Envois recensés</span><strong>{format(data.deliveries.total)}</strong></div><div className="metricline"><span>Défis avec envoi lié</span><strong>{format(data.deliveries.challenges_with_delivery)}</strong></div><div className="metricline"><span>Confirmation de livraison horodatée</span><strong>{format(data.deliveries.delivered_at_filled)}</strong></div><Bars items={data.deliveries.status.map((item) => ({ label: item.label, value: item.count }))} /></Card><Card title="Canal enregistré sur les défis"><Bars items={data.delivery_channels.map((item) => ({ label: item.label, value: item.count }))} /><div className="notice">« SENT » signifie que l’envoi est enregistré. L’export ne fournit aucune confirmation de livraison ni le passage certain du défi à la création de compte.</div></Card></div>
    <RegistrationHeatmap />
    <RecommendationPanel scope={week === "all" ? "Tous les défis de l’export." : `Défis créés en ${week}; les envois de codes restent globaux.`} items={[
      { title: "Examiner les expirations", evidence: `${format(expired)} défis expirés sur ${format(total)} dans la sélection.`, action: "Comparer le temps d’expiration, le délai de réception et les reprises avant de modifier le parcours." },
      { title: "Instrumenter la livraison", evidence: `${format(data.deliveries.delivered_at_filled)} horodatage de livraison sur ${format(data.deliveries.total)} envois de codes.`, action: "Enregistrer les retours du fournisseur pour distinguer échec d’envoi, retard et abandon utilisateur." },
    ]} />
  </div>;
}

export function ProfessionalJourney() {
  const data = insights.professionals;
  const [activity, setActivity] = useState("all");
  const statuses = activity === "all" ? data.status : [...new Set(data.activity_status.map((item) => item.status))].map((label) => ({ label, count: data.activity_status.filter((item) => item.activity === activity && item.status === label).reduce((sum, item) => sum + item.count, 0) })).filter((item) => item.count);
  const total = statuses.reduce((sum, item) => sum + item.count, 0);
  const approved = count(statuses, "approved");
  const pending = count(statuses, "pending");
  const rejected = count(statuses, "rejected");
  const months = [...new Set(data.monthly_status.map((item) => item.month))].sort();
  const monthly = months.map((month) => ({ month, count: data.monthly_status.filter((item) => item.month === month).reduce((sum, item) => sum + item.count, 0) }));
  const approvedWithoutCertification = data.linked_certifications.find((item) => item.status === "approved" && !item.linked)?.count || 0;
  return <div className="insight-page">
    <SectionTitle eyebrow="PROFESSIONNELS" title="Des demandes pro à la certification" description="Demandes de statut professionnel, activités déclarées et présence d’un dossier de certification lié par utilisateur." />
    <div className="toolbar insight-filter"><span className="toolbar-heading"><Filter size={16} color="currentColor" aria-hidden="true" />Filtrer</span><label>Activité <select className="select" value={activity} onChange={(event) => setActivity(event.target.value)}><option value="all">Toutes les activités</option>{data.activities.map((item) => <option key={item.label} value={item.label}>{item.label}</option>)}</select></label><span className="small">Une personne peut avoir plusieurs demandes.</span></div>
    <div className="grid kpis insight-kpis"><Kpi label="Demandes" value={format(total)} detail={activity === "all" ? `${format(data.distinct_applicants)} personnes distinctes au total` : activity} /><Kpi label="Approuvées" value={format(approved)} detail={percent(approved / (total || 1))} /><Kpi label="En attente" value={format(pending)} /><Kpi label="Rejetées" value={format(rejected)} /></div>
    <div className="grid row2"><Card title="Statuts des demandes"><Bars items={statuses.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card><Card title="Activités déclarées"><Bars items={data.activities.map((item) => ({ label: item.label, value: item.count }))} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Dépôts par mois"><Bars items={monthly.map((item) => ({ label: item.month, value: item.count }))} /></Card><Card title="Statuts par activité"><DataTable headers={["Activité", "Approuvées", "En attente", "Rejetées"]} rows={data.activities.map(({ label }) => [label, ...["approved", "pending", "rejected"].map((status) => format(data.activity_status.find((item) => item.activity === label && item.status === status)?.count || 0))])} /></Card></div>
    <div className="card insight-table"><h3>Présence d’une certification liée</h3><p className="desc">Liaison par utilisateur, à la date de l’export. Les {format(data.certification_total)} certifications de la base ne constituent pas toutes des demandes de ce formulaire.</p><DataTable headers={["Statut de la demande", "Avec certification liée", "Sans certification liée"]} rows={["approved", "pending", "rejected"].map((status) => [readable(status), format(data.linked_certifications.find((item) => item.status === status && item.linked)?.count || 0), format(data.linked_certifications.find((item) => item.status === status && !item.linked)?.count || 0)])} /></div>
    <RecommendationPanel scope={activity === "all" ? "Toutes les demandes pro de l’export." : `Activité sélectionnée : ${activity}; la liaison certification reste globale.`} items={[
      { title: "Traiter les demandes en attente", evidence: `${format(pending)} demandes en attente sur ${format(total)} dans la sélection.`, action: "Examiner leur ancienneté et les étapes de revue avant d’augmenter l’acquisition de pros." },
      { title: "Vérifier les dossiers approuvés sans liaison", evidence: `${format(approvedWithoutCertification)} demandes approuvées n’ont pas de dossier de certification trouvé par utilisateur.`, action: "Contrôler si la certification est créée plus tard ou si le lien entre parcours manque." },
    ]} />
  </div>;
}
