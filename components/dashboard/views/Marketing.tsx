"use client";

import { useEffect, useState } from "react";
import { downloadCsv, format, percent, xof } from "@/lib/dashboard/format";
import {
  failureStatuses, marketingDays, marketingObjectives, marketingValue, rankMarketingSlots, slotLabel, statusLabels,
  type MarketingCell, type MarketingData, type MarketingGroup, type MarketingMode, type MarketingPeriod, type Objective, type ObjectiveId,
} from "@/lib/dashboard/marketing";
import { InsightHeatmap } from "../InsightHeatmap";
import { Bars, Card, DataTable, Kpi, SectionTitle } from "../ui";

const modes = [
  { value: "volume", label: "Activité par occurrence du jour" },
  { value: "qualified", label: "Résultats qualifiés par occurrence" },
  { value: "quality", label: "Taux de qualification · au moins 20 cas" },
] as const;
const hourLabels = (width: number) => Array.from({ length: 24 / width }, (_, index) => `${String(index * width).padStart(2, "0")}–${String((index + 1) * width).padStart(2, "0")} h`);
const dateLabel = (date: string) => date.split("-").reverse().join("/");
const modeFor = (objective: Objective, mode: MarketingMode) => objective.quality ? mode : "volume";
const cellsFor = (group: MarketingGroup, width: number) => width === 1 ? group.hourly : group.slots;
const fraction = (part: number, total: number) => total ? `${percent(part / total)} · ${format(part)}/${format(total)}` : "Non mesurable";
const readable = (value: string) => value.toLowerCase().replaceAll("_", " ");

function ObjectiveHeatmap({ objective, group, width, mode }: { objective: Objective; group: MarketingGroup; width: number; mode: MarketingMode }) {
  const actualMode = modeFor(objective, mode);
  const cells = cellsFor(group, width);
  const ranked = rankMarketingSlots(cells, actualMode);
  const columns = hourLabels(width);
  const countOf = (cell: MarketingCell) => actualMode === "volume" ? cell.count : cell.qualified;
  const dayTotals = marketingDays.map((label, day) => {
    const row = cells.filter((cell) => cell.day === day);
    const count = row.reduce((sum, cell) => sum + countOf(cell), 0);
    return { label, value: row[0]?.occurrences ? count / row[0].occurrences : 0 };
  });
  const hourTotals = columns.map((label, index) => {
    const row = cells.filter((cell) => cell.hour === index * width);
    const occurrences = row.reduce((sum, cell) => sum + cell.occurrences, 0);
    return { label, value: occurrences ? row.reduce((sum, cell) => sum + countOf(cell), 0) / occurrences : 0 };
  });
  const leadingDay = [...dayTotals].sort((a, b) => b.value - a.value)[0];
  const leadingHour = [...hourTotals].sort((a, b) => b.value - a.value)[0];
  return <section className="marketing-objective" id={`marketing-${objective.id}`} aria-labelledby={`marketing-title-${objective.id}`}>
    <div className="marketing-section-heading"><div><span className="eyebrow">{objective.id === "bookings" ? "CONVERSION EN RÉSERVATIONS" : "OBJECTIF DE CAMPAGNE"}</span><h2 id={`marketing-title-${objective.id}`}>{objective.title}</h2><p className="desc">{objective.definition}</p></div><span className="tag">{format(group.total)} {objective.unit}</span></div>
    <div className="grid marketing-metrics"><Kpi label="Résultat qualifié" value={objective.quality ? format(group.qualified) : "—"} detail={objective.quality || "Aucune conversion liée mesurée"} /><Kpi label="Part qualifiée observée" value={objective.quality && group.eligible ? percent(group.qualified / group.eligible) : "—"} detail={objective.quality ? `${format(group.eligible)} cas évaluables sur ${format(group.total)}` : "La carte mesure une intention"} /><Kpi label={actualMode === "volume" ? "Jour le plus actif" : "Jour avec le plus de résultats qualifiés"} value={leadingDay?.value ? leadingDay.label : "—"} detail="Volume moyen par occurrence du jour" /><Kpi label="Plage la plus active" value={leadingHour?.value ? leadingHour.label : "—"} detail="Moyenne par jour observé, tous jours confondus" /></div>
    {!group.total ? <div className="empty">Aucun événement pour cet objectif dans la période sélectionnée.</div> : <>
      <div className="card insight-table"><h3>Carte de chaleur · {objective.unit}</h3><p className="desc">{actualMode === "quality" ? "Part qualifiée ; les cases avec moins de 20 cas évaluables restent sans taux. Le classement utilise la borne basse de Wilson pour limiter l’effet des petits échantillons." : `Nombre moyen ${actualMode === "qualified" ? "de résultats qualifiés" : "d’événements"} par occurrence du jour. Exemple : 20 demandes sur 4 lundis = 5 par lundi. Les cases restent consultables même avec peu de données.`} {!objective.quality && mode !== "volume" && "Cet objectif conserve une lecture en volume, faute de conversion liée."}</p>
        <InsightHeatmap key={`${objective.id}-${width}-${actualMode}-${group.coverage_from}-${group.total}`} rows={marketingDays} columns={columns} columnMinWidth={width === 1 ? 54 : 72} ariaLabel={`Marketing : ${objective.title}, par jour et heure`} cell={(day, hour) => {
          const cell = cells[marketingDays.indexOf(day) * columns.length + columns.indexOf(hour)];
          const value = marketingValue(cell, actualMode);
          return { value: value ?? 0, label: value == null ? "—" : actualMode === "quality" ? percent(value) : format(value), detail: `${format(cell.count)} événements sur ${format(cell.active_days)} dates actives (${format(cell.occurrences)} occurrences du jour observées), dans ${cell.active_months} mois. ${objective.quality ? `${objective.quality} : ${fraction(cell.qualified, cell.eligible)}.${actualMode === "quality" && value == null ? " Moins de 20 cas : taux masqué." : ""}` : "Pas de résultat qualifié lié."}` };
        }} />
      </div>
      <div className="grid marketing-analysis"><Card title="Créneaux à tester en priorité" description={actualMode === "quality" ? "Au moins 20 cas évaluables sur 3 dates actives. Ce classement n’est pas un test de rentabilité publicitaire." : "Au moins 5 événements pertinents répartis sur 3 dates ; tri par volume moyen, puis récurrence."}>
        {ranked.length ? <DataTable headers={["Créneau", "Volume", "Récurrence", "Résultat qualifié"]} rows={ranked.slice(0, 3).map((cell) => [slotLabel(cell, width), `${format(countOf(cell))} · ${format((countOf(cell) / cell.occurrences))}/occ.`, `${actualMode === "qualified" ? cell.qualified_days : cell.active_days} dates / ${cell.occurrences} · ${cell.active_months} mois`, objective.quality ? fraction(cell.qualified, cell.eligible) : "—"])} /> : <div className="empty">Aucun créneau ne franchit les seuils de récurrence et de volume. Élargissez la période ou utilisez la lecture en activité ; gardez une diffusion large pour le premier test.</div>}
      </Card><Card title="Campagne à préparer"><p className="marketing-copy"><strong>Audience :</strong> {objective.audience}.</p><p className="marketing-copy"><strong>Piste de canal :</strong> {objective.channel}.</p><p className="marketing-copy">{objective.message}</p><p className="marketing-copy"><strong>Mesure de décision :</strong> {objective.conversion}.</p><p className="small">Canal et message proposés comme hypothèses ; aucun classement de rentabilité par canal n’est disponible dans l’export.</p></Card></div>
    </>}
    <p className="small marketing-source">Observation à partir du {group.coverage_from ? dateLabel(group.coverage_from) : "—"} dans la sélection. Source : {objective.source}.</p>
  </section>;
}

function BookingOperations({ period, width, data }: { period: MarketingPeriod; width: number; data: MarketingData }) {
  const rows = rankMarketingSlots(cellsFor(period.objectives.bookings, width), "volume").slice(0, 6);
  const partialCalendar = !data.audit.calendar_from || period.from < data.audit.calendar_from;
  return <Card title="Avant d’amplifier les publicités de réservation" description="Comparer la demande à la capacité de réponse sur les mêmes jours et heures. Les réponses se rapportent aux demandes créées dans le créneau ; les actions du calendrier à leur propre heure.">
    {rows.length ? <DataTable headers={["Créneau de demande", "Demandes", "Payées", "Sans issue favorable¹", "Réponse médiane", "Réponse ≤ 1 h", "Actions calendrier"]} rows={rows.map((cell) => [slotLabel(cell, width), format(cell.count), fraction(cell.qualified, cell.eligible), format(cell.problems), cell.response_count ? `${format(cell.median_minutes)} min · n=${cell.response_count}` : "Non mesurable", fraction(cell.fast_responses || 0, cell.response_count || 0), cell.calendar_occurrences ? `${format(cell.calendar_actions)} / ${cell.calendar_occurrences} occurrences` : "Non couvert"])} /> : <div className="empty">Pas assez de demandes récurrentes pour comparer les créneaux.</div>}
    <p className="marketing-copy">Les créneaux avec beaucoup de demandes et peu de paiements méritent d’abord une vérification de l’offre, du prix total et du suivi. Un délai court calculé sur quelques réponses ne décrit pas les demandes restées sans réponse.</p>
    <p className="small">¹ Client ou pro sans réponse, annulation client ou pro, rejet. {partialCalendar ? `Le calendrier couvre seulement le ${data.audit.calendar_from ? dateLabel(data.audit.calendar_from) : "—"} au ${data.audit.calendar_to ? dateLabel(data.audit.calendar_to) : "—"} : sa période est plus courte que la sélection. ` : ""}Les actions de calendrier sont dédupliquées ; les blocages automatiques sont exclus. Ce croisement porte sur l’ensemble de la plateforme, pas uniquement sur les mêmes pros ou résidences.</p>
  </Card>;
}

const reminderLabels: Record<string, string> = { PAY_1: "Paiement · relance 1", PAY_2: "Paiement · relance 2", OWN_1: "Pro · relance 1", OWN_2: "Pro · relance 2", FAIL_CLIENT_ALTERNATIVES: "Alternatives après échec client", FAIL_OWNER_CLIENT_ALTERNATIVES: "Alternatives après échec pro", FAIL_OWNER_CALENDAR: "Calendrier après échec pro" };
const sequences = [
  { status: "client_sans_reponse", step: "Reprise du paiement", trigger: "Après acceptation, avant l’échéance réelle de paiement", message: "Rappeler le logement choisi, le prix total et le lien de reprise. Arrêter après paiement ou annulation.", metric: "Paiements supplémentaires par rapport au groupe témoin" },
  { status: "client_annule_reservation", step: "Comprendre puis proposer une alternative", trigger: "Après déclaration du motif, si le besoin reste ouvert", message: "Prix trop élevé : proposer un budget adapté. Dates ou logement : proposer une alternative disponible. Ne pas relancer le même dossier annulé.", metric: "Nouvelle demande payée sous 7 jours" },
  { status: "proprietaire_sans_reponse", step: "Mobiliser les pros avant la demande", trigger: "Avant les pics de demandes identifiés", message: "Rappel de disponibilité et permanence de réponse. Prioriser les pros joignables avant d’augmenter l’acquisition client.", metric: "Part de demandes avec réponse ≤ 1 h et taux payé" },
  { status: "proprietaire_annule_reservation", step: "Mettre à jour l’offre et réorienter", trigger: "À l’annulation, puis avant la prochaine vague publicitaire", message: "Corriger le calendrier et retirer l’offre indisponible des publicités ; présenter au client une alternative vérifiée.", metric: "Annulations pro par demande et paiements sur alternatives" },
  { status: "rejete", step: "Lever la cause du rejet", trigger: "Après vérification du dossier rejeté", message: "Expliquer la prochaine action possible et proposer une offre adaptée quand le motif le permet.", metric: "Reprise aboutissant à une réservation payée" },
];

function RecoveryHeatmap({ period, width }: { period: MarketingPeriod; width: number }) {
  const [layer, setLayer] = useState<"creation" | "reported" | "reminders">("creation");
  const [selected, setSelected] = useState("all");
  const [showRate, setShowRate] = useState(false);
  const labels = layer === "reminders" ? reminderLabels : statusLabels;
  const options = layer === "creation" ? failureStatuses : layer === "reported" ? ["client_annule_reservation", "proprietaire_annule_reservation"] : Object.keys(reminderLabels);
  const filter = options.includes(selected) ? selected : "all";
  const raw = period.recovery[layer];
  const columns = hourLabels(width);
  const matrix = Array.from({ length: 7 }, () => Array(24 / width).fill(0) as number[]);
  for (const [day, hour, kind, count] of raw) if ((filter === "all" ? options.includes(kind) : kind === filter)) matrix[day][Math.floor(hour / width)] += count;
  const total = matrix.flat().reduce((sum, count) => sum + count, 0);
  const bookingCells = cellsFor(period.objectives.bookings, width);
  const peaks = matrix.flatMap((row, day) => row.map((count, index) => ({ day, hour: index * width, count }))).filter((cell) => cell.count).sort((a, b) => b.count - a.count);
  const rate = showRate && layer === "creation";
  return <section className="marketing-objective marketing-recovery" id="marketing-recovery" aria-labelledby="marketing-recovery-heading">
    <div className="marketing-section-heading"><div><span className="eyebrow">RÉSERVATIONS · ABANDONS ET RELANCES</span><h2 id="marketing-recovery-heading">Quand agir pour réduire les demandes perdues ?</h2><p className="desc">L’export ne contient pas un historique complet des transitions de statut. On peut dater les demandes, la déclaration d’un motif et l’envoi d’une relance ; ces trois horloges répondent à des questions différentes.</p></div></div>
    <div className="toolbar insight-filter"><label>Horloge analysée <select aria-label="Horloge analysée" className="select" value={layer} onChange={(event) => { setLayer(event.target.value as typeof layer); setSelected("all"); }}><option value="creation">Création → statut actuel</option><option value="reported">Déclaration d’un motif d’échec</option><option value="reminders">Envoi d’une relance</option></select></label><label>{layer === "reminders" ? "Séquence" : "Statut"} <select aria-label={layer === "reminders" ? "Séquence" : "Statut"} className="select" value={filter} onChange={(event) => setSelected(event.target.value)}><option value="all">Tous les cas de cette carte</option>{options.map((key) => <option value={key} key={key}>{labels[key]}</option>)}</select></label>{layer === "creation" && <label><input type="checkbox" checked={showRate} onChange={(event) => setShowRate(event.target.checked)} /> Part des demandes · minimum 20</label>}</div>
    <div className="grid marketing-metrics"><Kpi label={layer === "creation" ? "Demandes au statut choisi" : layer === "reported" ? "Motifs déclarés" : "Relances envoyées"} value={format(total)} /><Kpi label="Créneau avec le plus de cas" value={peaks[0] ? slotLabel(peaks[0], width) : "—"} detail={peaks[0] ? `${format(peaks[0].count)} cas · volume brut` : "Aucune observation"} /><Kpi label="Réservations avec motif" value={format(period.recovery.reported_reservations)} detail="Tous motifs datés de la période" /><Kpi label="Réservations relancées" value={format(period.recovery.reminded_reservations)} detail="Tous scénarios datés de la période" /></div>
    <div className="card insight-table"><h3>{layer === "creation" ? "Heure de création des demandes selon leur statut actuel" : layer === "reported" ? "Heure réelle de déclaration des motifs" : "Heure réelle d’envoi des relances"}</h3><p className="desc">{layer === "creation" ? "Un pic à 18 h signifie que les demandes créées à 18 h portent aujourd’hui le statut choisi. Il ne date pas l’abandon." : layer === "reported" ? "responded_at date la déclaration du motif, pas nécessairement le changement de statut. Seules les annulations documentées sont représentées ; l’absence de déclaration n’est pas une absence d’échec." : "sent_at date la relance enregistrée. Plusieurs relances peuvent concerner une réservation. Aucun groupe témoin ni résultat attribué ne permet de conclure sur leur efficacité."}</p>
      <InsightHeatmap key={`${period.id}-${width}-${layer}-${filter}-${rate}`} rows={marketingDays} columns={columns} columnMinWidth={width === 1 ? 54 : 72} ariaLabel={`Réservations : ${layer}, par jour et heure`} cell={(day, hour) => {
        const dayIndex = marketingDays.indexOf(day), hourIndex = columns.indexOf(hour), count = matrix[dayIndex][hourIndex];
        const denominator = bookingCells[dayIndex * columns.length + hourIndex].count;
        const value = rate ? denominator >= 20 ? count / denominator : null : count;
        return { value: value ?? 0, label: value == null ? "—" : rate ? percent(value) : format(value), detail: `${format(count)} ${layer === "reminders" ? "relances" : layer === "reported" ? "déclarations" : `demandes sur ${format(denominator)}`}${rate && value == null ? " ; moins de 20 demandes, taux masqué" : ""}` };
      }} />
    </div>
    <div className="grid marketing-analysis"><Card title="Motifs à traiter dans les messages" description="Déclarations datées de la période ; les motifs non renseignés ne sont pas inventés."><Bars items={period.recovery.reasons.map((item) => ({ label: readable(item.label), value: item.count }))} /></Card><Card title="Séparer acquisition et reprise"><p className="marketing-copy">La publicité d’acquisition vise les créneaux récurrents qui amènent des réservations payées. Une reprise de paiement dépend de l’acceptation et de l’échéance du dossier. Une annulation pour indisponibilité appelle une correction de l’offre avant une nouvelle publicité.</p><p className="marketing-copy">Les étapes ci-dessous sont un plan de test. Le tableau ne déclenche aucun envoi et ne crée aucune audience publicitaire.</p></Card></div>
    <Card title="Séquences à tester selon le statut"><DataTable headers={["Statut", "Séquence", "Déclencheur proposé", "Contenu", "Mesure"]} rows={sequences.map((sequence) => [statusLabels[sequence.status], sequence.step, <span className="marketing-table-copy" key="trigger">{sequence.trigger}</span>, <span className="marketing-table-copy" key="message">{sequence.message}</span>, <span className="marketing-table-copy" key="metric">{sequence.metric}</span>])} /></Card>
  </section>;
}

function ExperimentPlan({ period, width, mode }: { period: MarketingPeriod; width: number; mode: MarketingMode }) {
  const [objectiveId, setObjectiveId] = useState<ObjectiveId>("bookings");
  const [budget, setBudget] = useState("");
  const objective = marketingObjectives.find((item) => item.id === objectiveId)!;
  const candidates = rankMarketingSlots(cellsFor(period.objectives[objectiveId], width), modeFor(objective, mode)).slice(0, 3);
  const amount = Number(budget);
  return <section className="marketing-objective" id="marketing-experiment" aria-labelledby="marketing-experiment-heading">
    <div className="marketing-section-heading"><div><span className="eyebrow">PASSER DU SIGNAL À LA PREUVE</span><h2 id="marketing-experiment-heading">Préparer un test de campagne mesurable</h2><p className="desc">Tester les horaires proposés face à une diffusion large, avec le même objectif, la même création et des groupes comparables.</p></div></div>
    <div className="toolbar insight-filter"><label>Objectif <select aria-label="Objectif du test" className="select" value={objectiveId} onChange={(event) => setObjectiveId(event.target.value as ObjectiveId)}>{marketingObjectives.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label><label>Budget total du test (FCFA) <input className="search marketing-budget" type="number" min="0" step="1000" value={budget} placeholder="À renseigner" onChange={(event) => setBudget(event.target.value)} /></label></div>
    <div className="grid marketing-analysis"><Card title="Variante A · créneaux candidats"><p className="marketing-copy">{candidates.length ? candidates.map((cell) => slotLabel(cell, width)).join(" ; ") : "Données trop faibles : commencer par une diffusion large et collecter une référence."}</p><p className="marketing-copy">{Number.isFinite(amount) && amount > 0 ? `${xof(amount / 2)} proposés pour cette variante.` : "50 % du budget de test, une fois renseigné."}</p></Card><Card title="Variante B · diffusion large"><p className="marketing-copy">Garder les autres paramètres identiques. Si la plateforme propose un test aléatoire compatible, utiliser des groupes qui ne se chevauchent pas.</p><p className="marketing-copy">{Number.isFinite(amount) && amount > 0 ? `${xof(amount / 2)} proposés pour cette variante.` : "50 % du budget de test, une fois renseigné."}</p></Card></div>
    <div className="card"><h3>Règle de décision à fixer avant le lancement</h3><p className="marketing-copy"><strong>Indicateur principal :</strong> {objective.conversion}. Prévoir initialement quatre semaines pour couvrir plusieurs cycles hebdomadaires, puis laisser mûrir les résultats à J7 ou J14 selon l’objectif. Cette durée est une proposition de travail, pas une garantie de puissance statistique.</p><p className="marketing-copy">Définir le coût maximal acceptable et le gain minimal recherché avant le test. Sans dépenses, exposition publicitaire et conversions liées, le tableau ne peut calculer ni coût d’acquisition ni retour sur dépenses. Ne pas couper un créneau sur quelques échecs isolés.</p></div>
  </section>;
}

export function Marketing() {
  const [data, setData] = useState<MarketingData | null>(null);
  const [error, setError] = useState(false);
  const [periodId, setPeriodId] = useState("recent");
  const [width, setWidth] = useState(3);
  const [mode, setMode] = useState<MarketingMode>("volume");
  useEffect(() => {
    const controller = new AbortController();
    fetch("/marketing-insights.json", { signal: controller.signal }).then((response) => { if (!response.ok) throw new Error("Données marketing indisponibles"); return response.json(); }).then(setData).catch((failure) => { if (failure.name !== "AbortError") setError(true); });
    return () => controller.abort();
  }, []);
  if (error) return <div className="notice alert">Impossible de charger l’analyse marketing. Rechargez la page pour réessayer.</div>;
  if (!data) return <div className="notice">Analyse des créneaux marketing en cours de chargement…</div>;
  const period = data.periods.find((item) => item.id === periodId) || data.periods[0];
  const exportPlan = () => downloadCsv(`plan_marketing_${period.id}.csv`, [
    ["objectif", "du", "au", "jour", "heure_debut_export", "heure_fin_export", "lecture", "volume", "qualifies", "evaluables", "dates_actives", "occurrences_jour", "canal_a_tester", "indicateur", "interpretation"],
    ...marketingObjectives.flatMap((objective) => {
      const candidates = rankMarketingSlots(cellsFor(period.objectives[objective.id], width), modeFor(objective, mode)).slice(0, 3);
      return candidates.length ? candidates.map((cell) => [objective.title, period.from, period.to, marketingDays[cell.day], cell.hour, cell.hour + width, modeFor(objective, mode), cell.count, cell.qualified, cell.eligible, cell.active_days, cell.occurrences, objective.channel, objective.conversion, "Hypothèse à tester ; fuseau de l’export à confirmer ; pas de rentabilité mesurée"]) : [[objective.title, period.from, period.to, "Données insuffisantes", "", "", modeFor(objective, mode), period.objectives[objective.id].total, "", "", "", "", objective.channel, objective.conversion, "Commencer par une diffusion large"]];
    }),
  ]);
  return <div className="marketing-page">
    <SectionTitle eyebrow="MARKETING · ACQUISITION ET ACTIVATION" title="Quels jours et quelles heures tester pour chaque objectif ?" description="Des créneaux fondés sur les comportements observés, leur répétition et la qualité des résultats. Les données préparent les campagnes ; les tests devront mesurer leur effet réel." />
    <div className="marketing-intro"><div><span className="tag">Hypothèses de campagne</span><p><strong>Priorité : attirer des utilisateurs qui passent à l’action.</strong> Une inscription, une résidence publiée et une réservation payée répondent à des rythmes différents. Chaque objectif possède sa carte, ses critères de qualité et un plan de test.</p></div><a className="btn" href="#marketing-experiment">Préparer un test</a></div>
    <div className="toolbar marketing-controls"><label>Période <select aria-label="Période" className="select" value={periodId} onChange={(event) => setPeriodId(event.target.value)}>{data.periods.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></label><label>Précision <select aria-label="Précision" className="select" value={width} onChange={(event) => setWidth(Number(event.target.value))}><option value={3}>Plages de 3 h · plus de recul</option><option value={1}>Heure par heure</option></select></label><label>Lecture <select aria-label="Lecture" className="select" value={mode} onChange={(event) => setMode(event.target.value as MarketingMode)}>{modes.map((item) => <option value={item.value} key={item.value}>{item.label}</option>)}</select></label><button className="btn" onClick={exportPlan}>Exporter les créneaux à tester</button></div>
    <p className="small marketing-scope">Du {dateLabel(period.from)} au {dateLabel(period.to)} inclus. Journée partielle de l’export exclue. {data.timezone} Ces filtres pilotent toutes les sections de cet onglet.</p>
    <div className="grid marketing-metrics"><Kpi label="Nouveaux comptes clients + pros" value={format(period.objectives.clients.total + period.objectives.professionals.total)} detail={`${format(period.objectives.clients.total)} clients · ${format(period.objectives.professionals.total)} pros, rôles actuels`} /><Kpi label="Clients activés à J7" value={format(period.objectives.clients.qualified)} detail={fraction(period.objectives.clients.qualified, period.objectives.clients.eligible)} /><Kpi label="Pros avec résidence à J14" value={format(period.objectives.professionals.qualified)} detail={fraction(period.objectives.professionals.qualified, period.objectives.professionals.eligible)} /><Kpi label="Demandes payées" value={format(period.objectives.bookings.qualified)} detail={fraction(period.objectives.bookings.qualified, period.objectives.bookings.eligible)} /></div>
    <nav className="marketing-jump" aria-label="Objectifs marketing">{marketingObjectives.map((item) => <a href={`#marketing-${item.id}`} key={item.id}>{({ clients: "Clients", professionals: "Pros", residences: "Résidences", applications: "Candidatures pro", bookings: "Réservations", visits: "Visites", intentions: "Intentions", properties: "Autres biens" })[item.id]}</a>)}<a href="#marketing-recovery">Abandons & relances</a><a href="#marketing-method">Méthode & sources</a></nav>
    <Card title="Calendrier de test proposé" description="Premier créneau récurrent par objectif selon la lecture sélectionnée. Les événements survenus à ces heures ne prouvent pas qu’une publicité diffusée à ces heures sera rentable."><DataTable headers={["Objectif", "Créneau candidat", "Volume observé", "Récurrence", "Résultat qualifié"]} rows={marketingObjectives.map((objective) => { const first = rankMarketingSlots(cellsFor(period.objectives[objective.id], width), modeFor(objective, mode))[0]; return [<a key="objective" href={`#marketing-${objective.id}`}>{objective.title}</a>, first ? slotLabel(first, width) : "À explorer · données insuffisantes", first ? format(first.count) : "—", first ? `${first.active_days} dates · ${first.active_months} mois` : "—", first && objective.quality ? fraction(first.qualified, first.eligible) : "—"]; })} /></Card>
    {marketingObjectives.map((objective) => <div key={objective.id}><ObjectiveHeatmap objective={objective} group={period.objectives[objective.id]} width={width} mode={mode} />{objective.id === "bookings" && <><BookingOperations period={period} width={width} data={data} /><RecoveryHeatmap period={period} width={width} /></>}</div>)}
    <ExperimentPlan period={period} width={width} mode={mode} />
    <section className="marketing-objective" id="marketing-method" aria-labelledby="marketing-method-heading"><div className="marketing-section-heading"><div><span className="eyebrow">MÉTHODE ET LIMITES UTILES À LA DÉCISION</span><h2 id="marketing-method-heading">Adapter les méthodes de mesure à nos données</h2></div></div>
      <div className="grid marketing-methods"><Card title="Tester une variable à la fois"><p className="marketing-copy">Comparer deux stratégies avec des groupes aléatoires qui ne se chevauchent pas. Conserver les autres paramètres identiques pour interpréter l’écart.</p><a href="https://business.facebook.com/business/measurement/ab-testing" target="_blank" rel="noreferrer">Source : Meta · tests A/B</a></Card><Card title="Mesurer les conversions supplémentaires"><p className="marketing-copy">Une mesure de lift compare un groupe exposé à un groupe témoin. Elle permet de distinguer les conversions attribuées des conversions réellement ajoutées par la campagne ; l’accès dépend de la plateforme et du compte.</p><a href="https://support.google.com/google-ads/answer/12003020?hl=fr" target="_blank" rel="noreferrer">Source : Google · Conversion Lift</a></Card><Card title="Programmer selon le type de campagne"><p className="marketing-copy">Google Ads permet des programmations par jour et heure pour les campagnes compatibles. Les campagnes pour applications ne prennent pas en charge cette programmation ; les créneaux peuvent alors guider les contenus et la permanence.</p><a href="https://support.google.com/google-ads/answer/2404244?hl=fr" target="_blank" rel="noreferrer">Source : Google · programmation</a></Card></div>
      <div className="card marketing-audit"><h3>Ce que l’export permet de conclure</h3><DataTable headers={["Signal", "Disponibilité", "Conséquence"]} rows={[
        ["Activité et activation", "8 objectifs, jours et heures", "Pistes de créneaux, pas preuve d’effet publicitaire"],
        ["Publicités internes", `${format(data.audit.ad_impressions)} impressions · ${format(data.audit.ad_clicks)} clics`, "Faible volume ; ce ne sont pas les dépenses Meta ou Google"],
        ["Prospects marketing dédiés", format(data.audit.source_counts.marketing_pro_acquisitions), "Pas d’analyse de coût d’acquisition pro par campagne"],
        ["Dépenses et conversions attribuées", "Non disponibles", "CPA, CAC et ROAS non calculables"],
        ["Transitions de statut", "Historique complet absent", "Ne pas utiliser updated_at comme heure d’annulation"],
        ["Créations de résidences migrées", `${format(data.audit.migrated_residences_excluded)} exclues`, "Réduit les pics dus à une migration plutôt qu’à une création"],
      ]} /><p className="marketing-copy">Le volume est divisé par le nombre d’occurrences du jour dans la période observée, après la première date disponible de chaque source. Ce début observé ne garantit pas que l’instrumentation a toujours été complète. Le classement d’activité exige 5 événements sur 3 dates ; le taux exige 20 cas évaluables et utilise une borne basse de Wilson à 95 %. Ces seuils sont des garde-fous de lecture, pas une validation d’efficacité publicitaire.</p><p className="marketing-copy">Les rôles et statuts sont ceux de l’export. Les cohortes clients et pros sont mesurées à J7 et J14 ; les autres qualités sont des états à date, donc les cohortes récentes peuvent encore évoluer. Les heures d’activité ne mesurent pas le délai entre exposition à une publicité et action.</p><p className="small">Sources externes consultées le 4 décembre 2026. Prochaines données à relier : campagne, canal, création, exposition, dépenses et conversion métier horodatée. Suivre aussi la zone et le type de bien pour éviter de pousser une demande vers une offre indisponible.</p></div>
    </section>
  </div>;
}
