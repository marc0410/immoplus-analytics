"use client";

import { useEffect, useMemo, useState } from "react";
import { Bars, Card, DataTable, Kpi, SectionTitle } from "../ui";
import { format, percent } from "@/lib/dashboard/format";
import { RecommendationPanel } from "../Recommendations";

type Count = { label: string; count: number };
type Place = { intent: string; city: string; commune?: string; count: number };
type SegmentationData = {
  preferences: { total: number; with_locality: number; locality_links: number; intents: Count[]; cities: Place[]; communes: Place[] };
  professionals: { total: number; status: Count[]; score_bands: Count[]; average_components: Record<string, number>; zero_information_components: Count[] };
  clients: { total: number; badges: Count[]; segments: Count[]; risks: Count[]; score_bands: Count[]; segment_risk: { segment: string; risk: string; count: number }[]; recurrent: number; with_reservation: number };
};

const order = ["Louer", "Acheter", "Investir", "Non renseignée"];
const readable = (value: string) => value.replaceAll("_", " ");
const top = (items: Count[], n = 8) => items.slice().sort((a, b) => b.count - a.count).slice(0, n);

export function Segmentation() {
  const [data, setData] = useState<SegmentationData | null>(null);
  const [error, setError] = useState(false);
  const [intent, setIntent] = useState("Louer");
  const [city, setCity] = useState("all");

  useEffect(() => {
    fetch("/segmentation-data.json").then((response) => {
      if (!response.ok) throw new Error("Segmentation unavailable");
      return response.json();
    }).then(setData).catch(() => setError(true));
  }, []);

  const places = useMemo(() => {
    if (!data) return { cities: [] as Place[], communes: [] as Place[] };
    return {
      cities: data.preferences.cities.filter((item) => item.intent === intent).sort((a, b) => b.count - a.count),
      communes: data.preferences.communes.filter((item) => item.intent === intent && (city === "all" || item.city === city)).sort((a, b) => b.count - a.count),
    };
  }, [data, intent, city]);

  if (error) return <div className="notice alert">Impossible de charger les agrégats de segmentation.</div>;
  if (!data) return <div className="notice">Chargement de la segmentation…</div>;

  const p = data.preferences;
  const pro = data.professionals;
  const client = data.clients;
  const selected = p.intents.find((item) => item.label === intent)?.count || 0;
  const critical = client.risks.find((item) => item.label === "critique")?.count || 0;
  const leadingCity = places.cities[0];
  const noBookings = client.total - client.with_reservation;
  return <>
    <SectionTitle eyebrow="SEGMENTATION" title="Intentions locales et qualité des profils" description="Croisement réel des préférences avec les communes sélectionnées, puis lecture des scores clients et des certifications pro au 30 novembre 2026." />
    <div className="grid kpis"><Kpi label="Préférences" value={format(p.total)} detail={`${format(p.with_locality)} avec localité`} /><Kpi label="Intention sélectionnée" value={format(selected)} detail={intent} /><Kpi label="Certifications pro" value={format(pro.total)} /><Kpi label="Scores clients" value={format(client.total)} /></div>

    <div className="card segmentation-controls"><div><span className="eyebrow">DEMANDE DÉCLARÉE</span><h3>Où veulent-ils {intent === "Louer" ? "louer" : intent === "Acheter" ? "acheter" : intent === "Investir" ? "investir" : "chercher"} ?</h3></div><div className="segmentation-selects"><label>Intention<select className="select" value={intent} onChange={(event) => { setIntent(event.target.value); setCity("all"); }}>{order.map((value) => <option key={value} value={value}>{value}</option>)}</select></label><label>Ville<select className="select" value={city} onChange={(event) => setCity(event.target.value)}><option value="all">Toutes les villes</option>{places.cities.map((item) => <option key={item.city} value={item.city}>{item.city}</option>)}</select></label></div></div>
    <div className="grid row2"><Card title={`Villes · ${intent}`} description="Une préférence est comptée une fois par ville, même si elle sélectionne plusieurs communes de cette ville."><Bars items={places.cities.map((item) => ({ label: item.city, value: item.count }))} limit={12} /></Card><Card title={city === "all" ? `Communes · ${intent}` : `Communes · ${city}`} description="Une même préférence peut sélectionner plusieurs communes."><Bars items={places.communes.map((item) => ({ label: `${item.commune} · ${item.city}`, value: item.count }))} limit={12} /></Card></div>
    <div className="card segmentation-table"><h3>Matrice intention × ville</h3><p className="desc">Nombre de préférences distinctes par couple intention et ville.</p><DataTable headers={["Ville", "Louer", "Acheter", "Investir", "Non renseignée"]} rows={Array.from(new Set(p.cities.map((item) => item.city))).map((name) => ({ name, total: p.cities.filter((item) => item.city === name).reduce((sum, item) => sum + item.count, 0) })).sort((a, b) => b.total - a.total).slice(0, 15).map(({ name }) => [name, ...order.map((label) => format(p.cities.find((item) => item.city === name && item.intent === label)?.count || 0))])} /></div>
    <div className="notice">{format(p.total - p.with_locality)} préférences sans commune exploitable. {format(p.locality_links)} liens préférence–commune : les totaux géographiques peuvent dépasser le nombre de préférences. Ce sont des intentions déclarées, pas des transactions ni des recherches de court séjour. Les filtres globaux de réservations ne s’appliquent pas ici.</div>

    <div className="segmentation-heading"><span className="eyebrow">CERTIFICATIONS PROFESSIONNELLES</span><h2>Identifier les étapes de progression</h2><p className="desc">Les statuts et composantes de score indiquent où accompagner les professionnels.</p></div>
    <div className="grid row2"><Card title="Statuts de certification"><Bars items={pro.status.map((item) => ({ label: readable(item.label), value: item.count }))} /><div className="segmentation-callout">{format(pro.status.find((item) => item.label === "en_progression")?.count || 0)} dossiers en progression sur {format(pro.total)}. Ce statut seul ne mesure pas une certification validée.</div></Card><Card title="Tranches de score pro"><Bars items={pro.score_bands.map((item) => ({ label: item.label, value: item.count }))} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Composantes moyennes du score"><DataTable headers={["Composante", "Moyenne"]} rows={Object.entries(pro.average_components).map(([key, value]) => [readable(key.replace("score_", "")), format(value)])} /><div className="small segmentation-note">Les composantes ont des plafonds différents : comparez leur évolution, pas leurs valeurs brutes entre elles.</div></Card><Card title="Éléments d’information à zéro" description="Nombre de dossiers dont la composante vaut zéro; ce n’est pas toujours une pièce manquante."><Bars items={top(pro.zero_information_components).map((item) => ({ label: readable(item.label), value: item.count }))} /></Card></div>

    <div className="segmentation-heading"><span className="eyebrow">STATISTIQUES CLIENTS</span><h2>Fidélité, activité et risque</h2><p className="desc">La population scorée comprend aussi des clients sans réservation; les badges sont des étiquettes de l’application.</p></div>
    <div className="grid kpis"><Kpi label="Clients scorés" value={format(client.total)} /><Kpi label="Avec réservation" value={format(client.with_reservation)} detail={percent(client.with_reservation / client.total)} /><Kpi label="Récurrents" value={format(client.recurrent)} detail={percent(client.recurrent / client.total)} /><Kpi label="Risque critique" value={format(critical)} detail={percent(critical / client.total)} /></div>
    <div className="grid row2"><Card title="Segments de fidélité"><Bars items={client.segments.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card><Card title="Badges attribués"><Bars items={client.badges.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card></div>
    <div className="grid row2" style={{ marginTop: 14 }}><Card title="Risque par segment"><DataTable headers={["Segment", "Normal", "Critique", "Part critique"]} rows={client.segments.map(({ label }) => { const normal = client.segment_risk.find((item) => item.segment === label && item.risk === "normal")?.count || 0; const high = client.segment_risk.find((item) => item.segment === label && item.risk === "critique")?.count || 0; return [readable(label), format(normal), format(high), percent(high / (normal + high || 1))]; })} /></Card><Card title="Tranches de score client"><Bars items={client.score_bands.map((item) => ({ label: item.label, value: item.count }))} /></Card></div>
    <div className="notice">Les scores et niveaux de risque reflètent les règles de calcul de l’application à la date de l’export. Vérifiez les critères et les dossiers individuels avant toute décision concernant une personne.</div>
    <RecommendationPanel scope="Instantané global du 30 novembre 2026; l’intention choisie actualise la première piste." items={[
      { title: "Prioriser la demande locale", evidence: leadingCity ? `Pour « ${intent.toLowerCase()} », ${leadingCity.city} concentre ${format(leadingCity.count)} préférences localisées.` : `Aucune localité exploitable pour « ${intent.toLowerCase()} ».`, action: "Comparer cette demande déclarée avec l’offre active avant d’ajuster les annonces." },
      { title: "Accompagner les pros", evidence: `${format(pro.zero_information_components.find((item) => item.label === "numerosVerifies")?.count || 0)} dossiers ont un score nul sur les numéros vérifiés.`, action: "Examiner le parcours de vérification pour comprendre ce blocage." },
      { title: "Lire les badges avec contexte", evidence: `${format(noBookings)} clients scorés n’ont aucune réservation distincte dans cette table.`, action: "Séparer cette population des clients actifs avant d’interpréter badges et risque." },
    ]} />
  </>;
}
