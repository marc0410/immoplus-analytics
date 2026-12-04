"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { ArrowRight2, Chart2, Refresh2 } from "iconsax-react";
import engagement from "@/public/engagement-data.json";
import opportunity from "@/public/opportunity-data.json";
import segmentation from "@/public/segmentation-data.json";
import statistical from "@/public/statistical-forecasts.json";
import { useDashboard } from "./DashboardShell";
import { SectionId, sections } from "@/lib/dashboard/sections";
import { format } from "@/lib/dashboard/format";

type ForecastSection = Exclude<SectionId, "forecasts" | "outlook2027" | "marketing">;
type Action = { label: string; detail: string };
type Model = { metric: string; unit: string; baseline: (data: any) => number; ceiling?: (data: any) => number; actions: [Action, Action, Action]; caveat: string };
type Rates = [number, number, number];
type StatisticalEntry = { section: ForecastSection; metric: string; unit: string; source: string; history: { month: string; count: number }[]; status: "backtested" | "limited" | "insufficient"; reason: string | null; model: string | null; backtest: { folds: number; mae: number; naiveMae: number; meanActual: number; candidateMae: Record<string, number> } | null; forecast: { month: string; point: number; lower: number | null; upper: number | null; errorSample: number }[] };
const statisticalEntries = statistical.sections as StatisticalEntry[];
type Settings = Partial<Record<ForecastSection, Rates>>;
type ForecastContextValue = { settings: Settings; setRate: (section: ForecastSection, index: number, value: number) => void; applyPlan: (kind: "communication" | "recruitment" | "improvement") => void; reset: (section?: ForecastSection) => void };

const ForecastContext = createContext<ForecastContextValue | null>(null);
const zero: Rates = [0, 0, 0];
const communicationSections: ForecastSection[] = ["overview", "bookings", "journey", "behavior", "visits", "market", "availability", "timing", "preferences", "segmentation", "notifications", "authentication", "professionals", "customers", "matching", "messages", "payments", "payouts"];
const recruitmentSections: ForecastSection[] = ["overview", "bookings", "journey", "behavior", "visits", "market", "availability", "timing", "preferences", "segmentation", "notifications", "authentication", "professionals", "customers", "matching", "messages", "payments", "payouts", "dictionary", "explorer"];
const count = (items: { label: string; count: number }[], label: string) => items.find((item) => item.label === label)?.count ?? 0;
const action = (label: string, detail: string): Action => ({ label, detail });

const models: Record<ForecastSection, Model> = {
  overview: { metric: "Réservations payées", unit: "réservations", baseline: (d) => d.bookings.paid_count, ceiling: (d) => d.table_data.reservations.row_count, actions: [action("Communication ciblée", "Faire connaître l'offre dans les zones qui convertissent."), action("Recrutement de l'offre", "Ajouter des hôtes là où la demande reste sans réponse."), action("Parcours de paiement", "Réduire les abandons avant le règlement.")], caveat: "Les volumes sont ceux de l'export complet, pas un rythme mensuel." },
  bookings: { metric: "Réservations payées", unit: "réservations", baseline: (d) => d.bookings.paid_count, ceiling: (d) => d.table_data.reservations.row_count, actions: [action("Relances ciblées", "Rappeler les demandes encore ouvertes."), action("Renfort des hôtes", "Répondre plus vite aux demandes."), action("Paiement simplifié", "Réduire les échecs et les reprises.")], caveat: "Le taux payé observé ne démontre pas l'effet causal d'une action." },
  journey: { metric: "Réservations payées", unit: "réservations", baseline: (d) => d.bookings.paid_count, ceiling: (d) => d.table_data.reservations.row_count, actions: [action("Messages de reprise", "Réactiver les réservations avec tentative interrompue."), action("Équipe de suivi", "Traiter les étapes en attente."), action("Tunnel plus court", "Tester moins d'étapes jusqu'au paiement.")], caveat: "Les cohortes actuelles utilisent l'état à l'export, pas l'historique des transitions." },
  behavior: { metric: "Réservations payées", unit: "réservations", baseline: (d) => d.bookings.paid_count, ceiling: (d) => d.table_data.reservations.row_count, actions: [action("Campagnes aux pics", "Tester des messages sur les jours et heures chargés."), action("Permanence adaptée", "Renforcer la réponse pendant les créneaux actifs."), action("Offres de dernière minute", "Tester une meilleure réponse aux séjours proches.")], caveat: "Les créneaux observés ne prouvent pas qu'une campagne à cette heure améliore la conversion." },
  visits: { metric: "Visites terminées", unit: "visites", baseline: () => count(opportunity.visits.status, "terminee"), ceiling: () => opportunity.visits.total, actions: [action("Communication locale", "Amener des demandes qualifiées sur les biens disponibles."), action("Agents terrain", "Affecter des personnes aux villes en attente."), action("Prise de rendez-vous", "Réduire les rendez-vous non finalisés.")], caveat: "Une visite terminée est un statut actuel, sans historique complet des étapes." },
  market: { metric: "Résidences prêtes", unit: "résidences", baseline: (d) => d.residences.active_valid_available, ceiling: (d) => d.residences.total, actions: [action("Prospection de propriétaires", "Recruter de l'offre dans les zones de demande."), action("Équipe de validation", "Traiter les annonces en attente."), action("Qualité des fiches", "Lever les blocages avant publication.")], caveat: "Il s'agit d'un stock à la date de l'export, pas de créations mensuelles." },
  availability: { metric: "Résidences avec calendrier", unit: "résidences", baseline: () => opportunity.availability_calendar.residences, ceiling: (d) => d.residences.total, actions: [action("Sensibiliser les hôtes", "Expliquer l'intérêt d'un calendrier à jour."), action("Accompagnement terrain", "Aider les hôtes à renseigner les nuits."), action("Saisie plus simple", "Automatiser ou simplifier la mise à jour.")], caveat: "Avoir une nuit enregistrée ne signifie pas que tout le calendrier est fiable." },
  timing: { metric: "Réponses mesurables", unit: "demandes", baseline: (d) => d.deep.marketplace.response.coverage_n, ceiling: (d) => d.deep.marketplace.response.total_bookings, actions: [action("Rappels aux hôtes", "Déclencher une réponse sur les demandes récentes."), action("Renfort de permanence", "Couvrir les heures de forte demande."), action("Horodatage complet", "Enregistrer chaque réponse pour mesurer le délai.")], caveat: "La hausse de couverture mesure d'abord la qualité des horodatages, pas la rapidité réelle." },
  preferences: { metric: "Préférences avec localité", unit: "préférences", baseline: () => segmentation.preferences.with_locality, ceiling: () => segmentation.preferences.total, actions: [action("Communication par zone", "Inviter les utilisateurs à préciser leur recherche."), action("Accompagnement client", "Aider à renseigner la localité souhaitée."), action("Formulaire guidé", "Clarifier les communes et les types de bien.")], caveat: "Une préférence déclarée n'est pas une transaction ni une recherche de séjour." },
  segmentation: { metric: "Préférences avec localité", unit: "préférences", baseline: () => segmentation.preferences.with_locality, ceiling: () => segmentation.preferences.total, actions: [action("Campagne de qualification", "Demander une localité pour les profils incomplets."), action("Équipe de qualification", "Vérifier les intentions prioritaires."), action("Champs mieux guidés", "Rendre la saisie des communes plus claire.")], caveat: "Les scores pro et client restent des stocks distincts de cette mesure." },
  notifications: { metric: "Installations push actives", unit: "installations", baseline: () => engagement.notifications.installations.total - engagement.notifications.installations.disabled, ceiling: () => engagement.notifications.installations.total, actions: [action("Messages utiles", "Améliorer la pertinence des alertes."), action("Support d'activation", "Aider les utilisateurs à activer les notifications."), action("Fiabilité technique", "Réduire les installations désactivées ou invalides.")], caveat: "Installations techniques : ni personnes uniques ni livraisons prouvées." },
  authentication: { metric: "Défis vérifiés", unit: "défis", baseline: () => count(engagement.authentication.status, "VERIFIED"), ceiling: () => engagement.authentication.total, actions: [action("Aide à l'inscription", "Clarifier les étapes de vérification."), action("Support des blocages", "Traiter les défis qui expirent."), action("Livraison des codes", "Mesurer puis corriger les retards d'envoi.")], caveat: "Le statut SENT d'un code ne confirme pas sa réception." },
  professionals: { metric: "Demandes pro approuvées", unit: "demandes", baseline: () => count(engagement.professionals.status, "approved"), ceiling: () => engagement.professionals.total, actions: [action("Recrutement ciblé", "Attirer les professionnels des zones peu couvertes."), action("Équipe de revue", "Traiter les dossiers en attente."), action("Dossier guidé", "Réduire les pièces ou informations manquantes.")], caveat: "Une approbation n'implique pas une certification actuelle." },
  customers: { metric: "Clients ayant réservé", unit: "clients", baseline: (d) => d.deep.users.activation_booked_users, ceiling: (d) => d.users.total, actions: [action("Activation des comptes", "Faire découvrir les offres aux inscrits sans demande."), action("Conseillers clientèle", "Aider les premières recherches."), action("Recherche et disponibilité", "Réduire les impasses dans la recherche.")], caveat: "Le nombre de comptes est global et comprend plusieurs rôles." },
  matching: { metric: "Matchs d'alertes", unit: "matchs", baseline: (d) => d.matching.matches, ceiling: (d) => d.matching.alerts, actions: [action("Relances pertinentes", "Activer les alertes dans les zones avec offre."), action("Pros participants", "Recruter des professionnels disponibles."), action("Critères de matching", "Améliorer la pertinence des propositions.")], caveat: "Alertes et propositions ne forment pas à elles seules un taux de conversion." },
  messages: { metric: "Paires de réponses mesurées", unit: "paires", baseline: (d) => d.messaging.response_gaps_n, ceiling: (d) => d.messaging.messages, actions: [action("Messages d'accueil", "Orienter plus vite les demandes."), action("Équipe de réponse", "Couvrir les conversations actives."), action("Liaison des conversations", "Améliorer les relations avec les réservations.")], caveat: "Plus de paires mesurées peut aussi refléter un meilleur suivi, pas une meilleure réponse." },
  payments: { metric: "Transactions réussies", unit: "transactions", baseline: (d) => d.payments.successful_count, ceiling: (d) => d.payments.count, actions: [action("Rappel de paiement", "Relancer les tentatives abandonnées."), action("Support paiement", "Aider sur les méthodes en échec."), action("Fiabilité PSP", "Réduire les erreurs techniques.")], caveat: "Les transactions incluent plusieurs collections et ne sont pas le revenu comptable." },
  payouts: { metric: "Retraits terminés", unit: "demandes", baseline: () => count(opportunity.payouts.request_status, "COMPLETED"), ceiling: () => opportunity.payouts.requests, actions: [action("Information des bénéficiaires", "Clarifier les étapes de retrait."), action("Équipe de traitement", "Résoudre les demandes approuvées en attente."), action("Fiabilité des transferts", "Réduire les échecs d'opérateur.")], caveat: "Une demande peut produire plusieurs tentatives de transfert." },
  dictionary: { metric: "Tables avec données", unit: "tables", baseline: (d) => d.tables.filter((t: any) => t.row_count > 0).length, ceiling: (d) => d.total_tables, actions: [action("Prioriser les données", "Identifier les tables métier vides utiles."), action("Équipe de collecte", "Corriger les champs et événements absents."), action("Instrumentation", "Alimenter les tables attendues.")], caveat: "Remplir une table ne garantit pas que ses données sont exactes ou utiles." },
  explorer: { metric: "Tables avec agrégats", unit: "tables", baseline: (d) => Object.values(d.table_data).filter((t: any) => Object.keys(t.breakdowns || {}).length > 0).length, ceiling: (d) => d.total_tables, actions: [action("Choisir les questions métier", "Définir les analyses réellement demandées."), action("Analystes et qualité", "Valider les dimensions et les mesures."), action("Agrégats sûrs", "Publier des croisements sans lignes sensibles.")], caveat: "Cet indicateur mesure la couverture d'exploration, pas la valeur des décisions." },
};

export function ForecastProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("immoplus-forecast-scenarios") || "{}");
      if (saved && typeof saved === "object") {
        const clean: Settings = {};
        for (const section of sections) {
          if (section.id === "forecasts" || section.id === "outlook2027" || section.id === "marketing") continue;
          const rates = saved[section.id];
          if (Array.isArray(rates) && rates.length === 3 && rates.every((v: unknown) => typeof v === "number" && Number.isFinite(v) && v >= -30 && v <= 60)) clean[section.id] = rates as Rates;
        }
        setSettings(clean);
      }
    } catch { /* Les contrôles restent disponibles sans stockage local. */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem("immoplus-forecast-scenarios", JSON.stringify(settings)); } catch { /* Sans effet sur la simulation courante. */ }
  }, [settings, loaded]);
  const value: ForecastContextValue = {
    settings,
    setRate(section, index, rate) { setSettings((current) => { const next = [...(current[section] || zero)] as Rates; next[index] = Math.max(-30, Math.min(60, rate)); return { ...current, [section]: next }; }); },
    applyPlan(kind) { setSettings((current) => {
      const next = { ...current };
      const targets = kind === "communication" ? communicationSections : kind === "recruitment" ? recruitmentSections : sections.filter((s) => s.id !== "forecasts" && s.id !== "outlook2027" && s.id !== "marketing").map((s) => s.id as ForecastSection);
      const index = kind === "communication" ? 0 : kind === "recruitment" ? 1 : 2;
      for (const section of targets) { const rates = [...(next[section] || zero)] as Rates; rates[index] = 10; next[section] = rates; }
      return next;
    }); },
    reset(section) { setSettings((current) => { if (!section) return {}; const next = { ...current }; delete next[section]; return next; }); },
  };
  return <ForecastContext.Provider value={value}>{children}</ForecastContext.Provider>;
}

function useForecast() {
  const value = useContext(ForecastContext);
  if (!value) throw new Error("ForecastProvider missing");
  return value;
}

function compute(base: number, ceiling: number | undefined, rates: Rates) {
  const change = rates.reduce((sum, rate) => sum + rate, 0) / 100;
  return Math.max(0, Math.min(ceiling ?? Infinity, base * (1 + change)));
}

function Curve({ baseline, projected, compact = false }: { baseline: number; projected: number; compact?: boolean }) {
  const max = Math.max(1, baseline, projected) * 1.16;
  const y = (value: number) => 112 - value / max * 92;
  const baselineY = y(baseline);
  const endY = y(projected);
  const path = `M 18 ${baselineY} C 82 ${baselineY}, 132 ${(baselineY * 2 + endY) / 3}, 182 ${(baselineY + endY * 2) / 3} S 272 ${endY}, 302 ${endY}`;
  return <svg className={`forecast-curve${compact ? " compact" : ""}`} viewBox="0 0 320 145" role="img" aria-label={`Valeur observée ${Math.round(baseline)}, valeur simulée ${Math.round(projected)} après six mois`}>
    <line x1="18" y1={baselineY} x2="302" y2={baselineY} className="forecast-base-line" />
    <path key={Math.round(projected)} d={path} className="forecast-path" pathLength="1" />
    <circle cx="18" cy={baselineY} r="4" className="forecast-start" />
    <circle cx="302" cy={endY} r="5" className="forecast-end" />
    <text x="18" y="137">Aujourd’hui</text><text x="302" y="137" textAnchor="end">6 mois</text>
  </svg>;
}

const modelLabels: Record<string, string> = { last: "Dernier mois", mean3: "Moyenne mobile sur 3 mois", damped_trend: "Tendance amortie" };

function StatisticalChart({ entry }: { entry: StatisticalEntry }) {
  const history = entry.history.slice(-12);
  const future = entry.forecast;
  const all = [...history.map((item) => item.count), ...future.flatMap((item) => [item.point, item.upper ?? item.point])];
  const top = Math.max(1, ...all) * 1.1;
  const width = 640, height = 214, left = 42, right = 610, topY = 16, bottomY = 178;
  const total = history.length + future.length;
  const x = (index: number) => left + index / Math.max(1, total - 1) * (right - left);
  const y = (value: number) => bottomY - value / top * (bottomY - topY);
  const observed = history.map((item, index) => `${index ? "L" : "M"} ${x(index)} ${y(item.count)}`).join(" ");
  const forecast = future.length ? `M ${x(history.length - 1)} ${y(history[history.length - 1].count)} ` + future.map((item, index) => `L ${x(history.length + index)} ${y(item.point)}`).join(" ") : "";
  const upper = future.map((item, index) => `${x(history.length + index)},${y(item.upper ?? item.point)}`);
  const lower = [...future].reverse().map((item, reverseIndex) => `${x(total - reverseIndex - 1)},${y(item.lower ?? item.point)}`);
  const band = future.length ? [`${x(history.length - 1)},${y(history[history.length - 1].count)}`, ...upper, ...lower].join(" ") : "";
  return <svg className="statistical-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Historique mensuel et prévision sur trois mois pour ${entry.metric.toLowerCase()}`}>
    <defs><clipPath id={`statistical-reveal-${entry.section}`} clipPathUnits="userSpaceOnUse"><rect x={x(history.length - 1)} y="0" width={right - x(history.length - 1) + 5} height={height} className="statistical-reveal" /></clipPath></defs>
    <line x1={left} y1={bottomY} x2={right} y2={bottomY} className="statistical-axis" /><line x1={left} y1={topY} x2={left} y2={bottomY} className="statistical-axis" />
    <text x="4" y={topY + 5}>{format(Math.round(top / 1.1))}</text><text x="24" y={bottomY + 4}>0</text>
    {future.length > 0 && <><line x1={x(history.length - 1)} y1={topY} x2={x(history.length - 1)} y2={bottomY} className="statistical-separator" /><g clipPath={`url(#statistical-reveal-${entry.section})`}><polygon points={band} className="statistical-band" /><path d={forecast} className="statistical-projected" pathLength="1" />{future.map((item, index) => <circle key={item.month} cx={x(history.length + index)} cy={y(item.point)} r="3.5" className="statistical-point"><title>{`${item.month} : ${format(item.point)} (${format(item.lower ?? item.point)}–${format(item.upper ?? item.point)})`}</title></circle>)}</g></>}
    <path d={observed} className="statistical-observed" />
    {history.length > 0 && <><text x={left} y="205">{history[0].month}</text><text x={x(history.length - 1)} y="205" textAnchor="middle">{history[history.length - 1].month}</text></>}
    {future.length > 0 && <text x={right} y="205" textAnchor="end">{future[future.length - 1].month}</text>}
  </svg>;
}

function StatisticalForecast({ section }: { section: ForecastSection }) {
  const entry = statisticalEntries.find((item) => item.section === section);
  if (!entry) return null;
  const available = entry.status !== "insufficient";
  return <section className="statistical-section" aria-labelledby={`statistical-title-${section}`}>
    <div className="statistical-heading"><div><span className="eyebrow">PRÉVISION FONDÉE SUR L'HISTORIQUE</span><h2 id={`statistical-title-${section}`}>{entry.metric}</h2><p>{entry.source} · valeurs mensuelles jusqu'au {statistical.sourceCutoff.slice(0, 10)} UTC</p></div><span className={`statistical-status ${available ? entry.status : "insufficient"}`}>{entry.status === "backtested" ? "Testée sur l'historique" : entry.status === "limited" ? "Historique limité" : "Prévision indisponible"}</span></div>
    {available ? <><div className="statistical-body"><div className="statistical-plot"><StatisticalChart entry={entry} /><div className="statistical-legend"><span><i className="observed" /> Observé</span><span><i className="projected" /> Prévision</span><span><i className="band" /> Fourchette d'erreur passée</span></div></div><div className="statistical-table"><div className="statistical-method"><span>Modèle retenu</span><strong>{modelLabels[entry.model || ""] || entry.model}</strong><small>Choisi sur l'historique; évalué sur {entry.backtest?.folds} date{entry.backtest?.folds === 1 ? "" : "s"} avec nouvelle sélection du modèle à chaque date.</small></div><div className="statistical-method"><span>Erreur moyenne passée</span><strong>{format(entry.backtest?.mae ?? 0)} <small>{entry.unit}</small></strong><small>Référence « dernier mois » sur les mêmes dates : {format(entry.backtest?.naiveMae ?? 0)}. {entry.backtest && entry.backtest.mae > entry.backtest.naiveMae ? "La référence simple a mieux réussi sur ce test." : ""}</small></div><div className="statistical-months">{entry.forecast.map((item) => <div key={item.month}><span>{item.month}</span><strong>{format(item.point)}</strong><small>{item.lower == null || item.upper == null ? "Erreur non estimée" : `${format(item.lower)} à ${format(item.upper)}`}</small></div>)}</div></div></div><p className="statistical-note">Quand elle est disponible, la fourchette reprend la plus grande erreur observée dans les tests glissants de chaque horizon; elle n'est pas un intervalle de confiance garanti. Le dernier mois de l'export est partiel ({format(Math.round(statistical.lastMonthCoverage * 100))} % de sa durée). La prévision décrit la poursuite du flux observé, sans effet de campagne, recrutement ou changement de produit.</p></> : <div className="statistical-empty"><strong>Pas de prévision statistique défendable pour cet indicateur.</strong><p>{entry.reason} Les valeurs observées restent consultables; continuer à collecter les mêmes événements mensuels avant d'entraîner et tester un modèle.</p>{entry.history.length > 0 && <span>{entry.history.length} mois enregistrés · dernier mois : {entry.history[entry.history.length - 1].month}</span>}</div>}
  </section>;
}

export function ForecastPanel({ section }: { section: ForecastSection }) {
  const { data } = useDashboard();
  const { settings, setRate, reset } = useForecast();
  const model = models[section];
  const rates = settings[section] || zero;
  const baseline = Math.max(0, model.baseline(data));
  const projected = compute(baseline, model.ceiling?.(data), rates);
  const delta = projected - baseline;
  const active = rates.some((rate) => rate !== 0);
  return <><StatisticalForecast section={section} /><section className="forecast-section" aria-labelledby={`forecast-title-${section}`}>
    <div className="forecast-heading"><div><span className="eyebrow">SIMULATION CONDITIONNELLE</span><h2 id={`forecast-title-${section}`}>Si nous changeons ces leviers</h2><p>Testez l’effet supposé d’actions concrètes sur « {model.metric.toLowerCase()} ».</p></div><Link href="/forecasts" className="btn icon-button">Voir tous les scénarios <ArrowRight2 size={16} color="currentColor" /></Link></div>
    <div className="forecast-layout"><div className="forecast-controls">
      {model.actions.map((item, index) => <label className="forecast-lever" key={item.label}><span className="forecast-lever-head"><strong>{item.label}</strong><output>{rates[index] > 0 ? "+" : ""}{rates[index]} %</output></span><small>{item.detail}</small><input type="range" min="-30" max="60" step="1" value={rates[index]} onChange={(event) => setRate(section, index, Number(event.target.value))} aria-label={`Variation supposée de ${model.metric.toLowerCase()} par ${item.label.toLowerCase()}`} /><span className="forecast-range"><span>−30 %</span><span>0</span><span>+60 %</span></span></label>)}
      <button className="forecast-reset" type="button" onClick={() => reset(section)}><Refresh2 size={15} color="currentColor" /> Réinitialiser ce scénario</button>
    </div><div className="forecast-result"><div className="forecast-numbers"><div><span>Observé</span><strong>{format(Math.round(baseline))}</strong><small>{model.unit}</small></div><div><span>Simulé à 6 mois</span><strong>{format(Math.round(projected))}</strong><small>{active ? `${delta >= 0 ? "+" : ""}${format(Math.round(delta))} selon vos hypothèses` : "Choisissez une hypothèse"}</small></div></div><Curve baseline={baseline} projected={projected} /><p className="forecast-caveat">La courbe répartit linéairement l’effet supposé sur six mois. Elle ne prévoit ni le marché ni une tendance saisonnière. {model.caveat}</p></div></div>
  </section></>;
}

export function ForecastHub() {
  const { data } = useDashboard();
  const { settings, applyPlan, reset } = useForecast();
  const [selected, setSelected] = useState<ForecastSection>("overview");
  const activeSections = sections.filter((s): s is typeof s & { id: ForecastSection } => s.id !== "forecasts" && s.id !== "outlook2027" && s.id !== "marketing");
  const activeCount = activeSections.filter((s) => (settings[s.id] || zero).some((v) => v !== 0)).length;
  const selectedModel = models[selected];
  const selectedBaseline = selectedModel.baseline(data);
  const selectedProjected = compute(selectedBaseline, selectedModel.ceiling?.(data), settings[selected] || zero);
  const totals = useMemo(() => activeSections.map((s) => { const m = models[s.id]; const base = m.baseline(data); const target = compute(base, m.ceiling?.(data), settings[s.id] || zero); return { section: s, model: m, base, target }; }), [activeSections, data, settings]);
  const weakPoints: { section: ForecastSection; title: string; evidence: string; action: string }[] = [
    { section: "bookings", title: "Paiement des réservations", evidence: `${format(data.bookings.paid_count)} payées sur ${format(data.table_data.reservations.row_count)} demandes (${format(Math.round(data.bookings.paid_share * 100))} %).`, action: "Tester des relances et corriger les échecs de paiement avant d'augmenter l'acquisition." },
    { section: "visits", title: "Visites non terminées", evidence: `${format(count(opportunity.visits.status, "terminee"))} terminées sur ${format(opportunity.visits.total)} demandes.`, action: "Renforcer la prise de rendez-vous et affecter des agents aux zones en attente." },
    { section: "availability", title: "Couverture des calendriers", evidence: `${format(opportunity.availability_calendar.residences)} résidences avec au moins une nuit saisie sur ${format(data.residences.total)}.`, action: "Accompagner les hôtes dans la mise à jour du calendrier; mesurer ensuite la couverture réelle." },
    { section: "professionals", title: "Dossiers pro en attente", evidence: `${format(count(engagement.professionals.status, "pending"))} demandes en attente sur ${format(engagement.professionals.total)}.`, action: "Renforcer la revue des dossiers avant une campagne de recrutement de professionnels." },
  ];
  return <div className="forecast-hub"><div className="forecast-intro"><span className="eyebrow">ATELIER DE DÉCISION</span><h2>Prévisions statistiques et scénarios</h2><p>Les prévisions statistiques ci-dessous utilisent les séries mensuelles observées et sont évaluées sur des mois antérieurs. Les scénarios d'action répondent à une autre question : que se passerait-il si les effets supposés de la communication, du recrutement ou d'une amélioration se réalisaient ?</p><div className="forecast-plans" aria-label="Plans d'essai"><button type="button" onClick={() => applyPlan("communication")}>Activer la communication <span>+10 % supposés</span></button><button type="button" onClick={() => applyPlan("recruitment")}>Renforcer les équipes <span>+10 % supposés</span></button><button type="button" onClick={() => applyPlan("improvement")}>Améliorer les parcours <span>+10 % supposés</span></button></div><div className="forecast-intro-meta"><span>{statisticalEntries.filter((item) => item.status !== "insufficient").length} / 20 prévisions calculables · {activeCount} scénarios modifiés</span><button type="button" onClick={() => reset()}><Refresh2 size={15} color="currentColor" /> Réinitialiser tous les scénarios</button></div></div>
    <div className="forecast-weaknesses"><div className="forecast-hub-list-head"><h3>Points faibles à examiner</h3><p>Constats de l'export actuel. Les actions proposées sont des tests, pas des effets déjà mesurés.</p></div><div className="forecast-weakness-grid">{weakPoints.map((point) => <article key={point.section}><span>{point.title}</span><strong>{point.evidence}</strong><p>{point.action}</p><Link href={`/${point.section}`}>Construire un scénario <ArrowRight2 size={14} color="currentColor" /></Link></article>)}</div></div>
    <StatisticalForecast section={selected} />
    <div className="forecast-hub-focus"><label>Analyse à examiner<select className="select" value={selected} onChange={(event) => setSelected(event.target.value as ForecastSection)}>{activeSections.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label><div className="forecast-hub-focus-chart"><div><span>{selectedModel.metric}</span><strong>{format(Math.round(selectedBaseline))} <span>→</span> {format(Math.round(selectedProjected))}</strong><small>{selectedModel.unit} · observé puis scénario à 6 mois</small></div><Curve baseline={selectedBaseline} projected={selectedProjected} /></div><Link href={selected === "overview" ? "/" : `/${selected}`} className="btn icon-button">Modifier les hypothèses <ArrowRight2 size={16} color="currentColor" /></Link></div>
    <div className="forecast-hub-list-head"><h3>Les 20 analyses</h3><p>Une variation de 0 % conserve la valeur observée. Les plafonds représentent la population mesurée dans chaque onglet.</p></div><div className="forecast-hub-list">{totals.map(({ section, model, base, target }) => <button className={`forecast-hub-row${selected === section.id ? " selected" : ""}`} key={section.id} type="button" onClick={() => setSelected(section.id)}><span><Chart2 size={18} color="currentColor" /><strong>{section.label}</strong><small>{model.metric}</small></span><span className="forecast-hub-values"><strong>{format(Math.round(base))} → {format(Math.round(target))}</strong><small>{base ? `${target >= base ? "+" : ""}${format(Math.round((target / base - 1) * 100))} %` : "Aucune base"}</small></span></button>)}</div>
    <div className="forecast-method"><h3>Comment lire les courbes</h3><p>La valeur observée vient de l’export du 30 novembre 2026. Chaque curseur représente une variation que vous supposez pour l’indicateur affiché. Les trois variations s’additionnent, avec un plancher à zéro et, si l’indicateur est une partie d’un total, un plafond au total observé. L’effet est réparti progressivement jusqu’au sixième mois pour visualiser le scénario; aucune croissance spontanée ni saisonnalité n’est ajoutée. Avant d’engager des dépenses, mesurer un test réel par cohorte et comparer aux groupes non exposés.</p></div></div>;
}
