"use client";

import { useMemo, useState } from "react";
import registrations from "@/public/registration-heatmap.json";
import { format, percent } from "@/lib/dashboard/format";
import { InsightHeatmap } from "../InsightHeatmap";
import { Bars, Card, Kpi } from "../ui";

const weekdays = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const hours = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")} h`);
const profiles = [
  { value: "customer", label: "Clients", indexes: [0] },
  { value: "professional", label: "Tous les professionnels", indexes: [1, 2] },
  { value: "pro_particulier", label: "Pros particuliers", indexes: [1] },
  { value: "pro_entreprise", label: "Pros entreprises", indexes: [2] },
];

export function RegistrationHeatmap() {
  const [profile, setProfile] = useState("customer");
  const [month, setMonth] = useState("all");
  const selectedProfile = profiles.find((item) => item.value === profile) || profiles[0];
  const matrix = useMemo(() => {
    const values = Array.from({ length: 7 }, () => Array(24).fill(0) as number[]);
    const monthIndex = registrations.months.indexOf(month);
    for (const [role, period, weekday, hour, count] of registrations.cells) {
      if (selectedProfile.indexes.includes(role) && (month === "all" || period === monthIndex)) values[weekday][hour] += count;
    }
    return values;
  }, [selectedProfile, month]);
  const dayTotals = weekdays.map((label, day) => ({ label, value: matrix[day].reduce((sum, count) => sum + count, 0) }));
  const hourTotals = hours.map((label, hour) => ({ label, value: matrix.reduce((sum, day) => sum + day[hour], 0) }));
  const total = dayTotals.reduce((sum, day) => sum + day.value, 0);
  const leadingDay = total ? [...dayTotals].sort((a, b) => b.value - a.value)[0] : null;
  const leadingHour = total ? [...hourTotals].sort((a, b) => b.value - a.value)[0] : null;
  const leadingCell = total ? matrix.flatMap((day, weekday) => day.map((count, hour) => ({ count, weekday, hour }))).sort((a, b) => b.count - a.count)[0] : null;
  return <section className="registration-section" aria-labelledby="registration-heading">
    <div className="segmentation-heading"><span className="eyebrow">RYTHME DES INSCRIPTIONS</span><h2 id="registration-heading">Quel jour et à quelle heure les comptes sont-ils créés ?</h2><p className="desc">Comptes classés selon leur rôle actuel dans l’export. Les professionnels regroupent les rôles pro particulier et pro entreprise.</p></div>
    <div className="toolbar insight-filter"><label>Profil <select className="select" value={profile} onChange={(event) => setProfile(event.target.value)}>{profiles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Période <select className="select" value={month} onChange={(event) => setMonth(event.target.value)}><option value="all">Tout l’historique</option>{[...registrations.months].reverse().map((item) => <option key={item} value={item}>{item}</option>)}</select></label></div>
    <div className="grid kpis insight-kpis"><Kpi label="Comptes créés" value={format(total)} detail={`${selectedProfile.label.toLowerCase()} · ${month === "all" ? "tout l’historique" : month}`} /><Kpi label="Jour le plus actif" value={leadingDay?.label || "—"} detail={`${format(leadingDay?.value || 0)} inscriptions`} /><Kpi label="Heure la plus active" value={leadingHour?.label || "—"} detail={`${format(leadingHour?.value || 0)} inscriptions`} /><Kpi label="Créneau le plus actif" value={leadingCell ? `${weekdays[leadingCell.weekday]} · ${hours[leadingCell.hour]}` : "—"} detail={`${format(leadingCell?.count || 0)} inscriptions`} /></div>
    <div className="card insight-table"><h3>Carte de chaleur · jour × heure</h3><p className="desc">Nombre de comptes créés pendant chaque heure, selon l’horodatage enregistré dans la base.</p><InsightHeatmap key={`${profile}-${month}`} rows={weekdays} columns={hours} columnMinWidth={46} ariaLabel={`Inscriptions des ${selectedProfile.label.toLowerCase()} par jour et heure`} cell={(day, hour) => { const value = matrix[weekdays.indexOf(day)][hours.indexOf(hour)]; return { value, label: format(value), detail: `${format(value)} inscriptions, soit ${percent(value / (total || 1))} de la sélection` }; }} /></div>
    <div className="grid row2"><Card title="Répartition par jour">{total ? <Bars items={dayTotals} limit={7} /> : <div className="empty">Aucune inscription dans cette sélection.</div>}</Card><Card title="Heures les plus actives">{total ? <Bars items={[...hourTotals].sort((a, b) => b.value - a.value)} limit={8} /> : <div className="empty">Aucune inscription dans cette sélection.</div>}</Card></div>
    <div className="notice">Heures affichées telles qu’enregistrées dans MySQL : le fuseau horaire de ces champs n’est pas documenté. Les comptes supprimés après création restent inclus; {format(registrations.excluded_internal_roles)} comptes aux rôles internes sont exclus. Le rôle actuel peut différer du rôle lors de l’inscription.</div>
    <div className="segmentation-callout"><strong>Astuce d’analyse.</strong> {leadingCell ? `${weekdays[leadingCell.weekday]} à ${hours[leadingCell.hour]} concentre ${format(leadingCell.count)} inscriptions dans la sélection. Comparez ce créneau sur plusieurs mois avant d’ajuster une campagne ou la disponibilité du support.` : "Sélectionnez une période avec des inscriptions pour repérer les créneaux récurrents."}</div>
  </section>;
}
