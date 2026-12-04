export type ObjectiveId = "clients" | "professionals" | "residences" | "applications" | "bookings" | "visits" | "intentions" | "properties";
export type MarketingMode = "volume" | "qualified" | "quality";
export type MarketingCell = {
  day: number; hour: number; count: number; qualified: number; eligible: number;
  active_days: number; active_months: number; qualified_days: number; qualified_months: number; eligible_days: number; occurrences: number;
  response_count?: number; median_minutes?: number | null; fast_responses?: number;
  problems?: number; calendar_actions?: number; calendar_occurrences?: number;
};
export type MarketingGroup = { total: number; qualified: number; eligible: number; coverage_from: string | null; hourly: MarketingCell[]; slots: MarketingCell[] };
export type TemporalCount = [number, number, string, number];
export type MarketingPeriod = {
  id: string; label: string; from: string; to: string; objectives: Record<ObjectiveId, MarketingGroup>;
  recovery: { creation: TemporalCount[]; reported: TemporalCount[]; reminders: TemporalCount[]; reasons: { label: string; count: number }[]; reported_reservations: number; reminded_reservations: number };
};
export type MarketingData = {
  exported_at: string; complete_through: string; timezone: string; periods: MarketingPeriod[];
  audit: { source_counts: Record<string, number>; invalid_dates: Record<string, number>; invalid_response_dates: number; migrated_residences_excluded: number; calendar_from: string | null; calendar_to: string | null; calendar_actions: number; ad_impressions: number; ad_clicks: number; has_ad_spend: boolean; has_campaign_conversion_attribution: boolean };
};
export type Objective = {
  id: ObjectiveId; title: string; unit: string; quality: string | null; definition: string;
  audience: string; channel: string; message: string; conversion: string; source: string;
};
export const marketingObjectives: Objective[] = [
  { id: "clients", title: "Acquérir des clients qui passent à l’action", unit: "comptes clients", quality: "Première demande sous 7 jours", definition: "Comptes au rôle client actuel, regroupés à l’heure de leur inscription. Le taux à 7 jours exclut les comptes trop récents des deux termes du calcul.", audience: "Nouveaux voyageurs dans les zones couvertes", channel: "Meta : vidéo courte et preuve de confiance", message: "Montrer un séjour concret, son prix total et une action simple : trouver un logement.", conversion: "Coût par nouveau client ayant fait une demande à J7", source: "users.created_at → reservations.created_by / created_at" },
  { id: "professionals", title: "Acquérir des pros qui créent une résidence", unit: "comptes pros", quality: "Première résidence sous 14 jours", definition: "Comptes aux rôles pro actuels, regroupés à l’heure d’inscription. Activation par une résidence dont ils sont propriétaires, hors migrations. Cohortes âgées de 14 jours minimum pour le taux.", audience: "Propriétaires et gestionnaires", channel: "Meta : démonstration et témoignage de gestionnaire", message: "Montrer les étapes pour publier une première résidence et proposer un accompagnement.", conversion: "Coût par nouveau pro avec une résidence à J14", source: "users.created_at → residences.proprietaire_id / created_at" },
  { id: "residences", title: "Développer une offre de résidences exploitable", unit: "résidences créées", quality: "Validée, disponible, non supprimée", definition: "Créations de résidences hors lignes migrées. La qualité décrit leur état à l’export ; elle ne date pas leur validation.", audience: "Pros déjà inscrits et sans offre exploitable", channel: "Relance dans l’app et démonstration de publication", message: "Aider à compléter photos, prix et disponibilités ; proposer une assistance à la mise en ligne.", conversion: "Coût par résidence validée et disponible", source: "residences.created_at / status_validation / residence_disponible" },
  { id: "bookings", title: "Augmenter les réservations qui sont payées", unit: "demandes de réservation", quality: "Facture marquée payée", definition: "Demandes regroupées à leur création, avec le statut de facture à l’export. La carte des demandes payées montre quand elles ont commencé, pas quand le paiement a eu lieu.", audience: "Voyageurs avec une intention de séjour", channel: "Google Search pour l’intention ; Meta pour les offres", message: "Présenter des logements réellement disponibles, le prix total et les conditions ; prévoir une permanence pro.", conversion: "Coût par réservation payée, puis marge après acquisition", source: "reservations.created_at / status_facture / date_reponse_proprietaire" },
  { id: "applications", title: "Faire progresser les candidatures pro", unit: "demandes de statut pro", quality: "Demande approuvée", definition: "Demandes de statut pro à leur heure de création ; plusieurs dossiers d’une personne restent plusieurs demandes. Approbation constatée à l’export.", audience: "Pros intéressés qui doivent compléter leur dossier", channel: "Tutoriel, témoignage et rappel dans l’app", message: "Expliquer les pièces et les étapes attendues pour réduire les dossiers incomplets.", conversion: "Coût par candidature pro approuvée", source: "demandes_pro_particulier.created_at / status" },
  { id: "visits", title: "Transformer l’intérêt en visites", unit: "demandes de visite", quality: "Visite marquée terminée", definition: "Demandes de visite de biens immobiliers, distinctes des réservations de séjour. La visite terminée est un état à l’export, sans fenêtre de maturation fixe.", audience: "Acheteurs et locataires de longue durée", channel: "Campagnes par zone et type de bien", message: "Montrer le bien, sa localisation et les conditions de visite ; confirmer rapidement le rendez-vous.", conversion: "Coût par visite effectivement terminée", source: "demandes_visites.created_at / status_demande_visite" },
  { id: "intentions", title: "Capter les intentions de recherche", unit: "préférences enregistrées", quality: null, definition: "Créations de préférences : une personne peut en enregistrer plusieurs. Ce volume mesure l’expression d’un besoin, sans preuve d’acquisition ou de paiement.", audience: "Personnes qui cherchent à louer, acheter ou investir", channel: "Contenus et campagnes séparés par intention", message: "Faire préciser besoin, zone et budget, puis orienter vers une offre adaptée.", conversion: "Coût par intention suivie d’une demande qualifiée", source: "user_preferences.created_at" },
  { id: "properties", title: "Recruter des biens à vendre ou à louer", unit: "biens immobiliers créés", quality: "Validé, disponible, non supprimé", definition: "Créations de biens hors migrations. Ce catalogue est distinct des résidences de court séjour ; la qualité est celle de l’export.", audience: "Agences, propriétaires et apporteurs d’offres", channel: "Campagne de recrutement de biens par zone", message: "Présenter les informations nécessaires à une annonce complète et l’accompagnement disponible.", conversion: "Coût par bien validé et disponible", source: "biens_immobiliers.created_at / status_validation" },
];

export const marketingDays = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
export const statusLabels: Record<string, string> = {
  client_sans_reponse: "Client sans réponse", client_annule_reservation: "Annulation client",
  proprietaire_sans_reponse: "Pro sans réponse", proprietaire_annule_reservation: "Annulation pro",
  rejete: "Réservation rejetée", en_cours: "En cours", terminee: "Terminée", valide: "Validée",
  en_attente_reponse_proprietaire: "En attente du pro",
};
export const failureStatuses = ["client_sans_reponse", "client_annule_reservation", "proprietaire_sans_reponse", "proprietaire_annule_reservation", "rejete"];
export function slotLabel(cell: Pick<MarketingCell, "day" | "hour">, width: number) {
  return `${marketingDays[cell.day]} · ${String(cell.hour).padStart(2, "0")}–${String(cell.hour + width).padStart(2, "0")} h`;
}
export function wilsonLower(successes: number, n: number) {
  if (!n) return 0;
  const z = 1.96, p = successes / n;
  return (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / (1 + z * z / n);
}
export function marketingValue(cell: MarketingCell, mode: MarketingMode) {
  if (mode === "quality") return cell.eligible >= 20 ? cell.qualified / cell.eligible : null;
  return cell.occurrences ? (mode === "qualified" ? cell.qualified : cell.count) / cell.occurrences : null;
}
export function rankMarketingSlots(cells: MarketingCell[], mode: MarketingMode) {
  return cells.filter((cell) => {
    if (cell.occurrences < 3) return false;
    if (mode === "quality") return cell.eligible >= 20 && cell.eligible_days >= 3;
    return (mode === "qualified" ? cell.qualified >= 5 && cell.qualified_days >= 3 : cell.count >= 5 && cell.active_days >= 3);
  }).sort((a, b) => {
    const score = (cell: MarketingCell) => mode === "quality" ? wilsonLower(cell.qualified, cell.eligible) : marketingValue(cell, mode) || 0;
    return score(b) - score(a) || b.active_days - a.active_days || a.day - b.day || a.hour - b.hour;
  });
}
