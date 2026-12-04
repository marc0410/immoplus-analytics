"use client";

import { useDashboard } from "./DashboardShell";
import { SectionId } from "@/lib/dashboard/sections";
import { format, percent, xof } from "@/lib/dashboard/format";
import { LampOn } from "iconsax-react";

type Recommendation = { title: string; evidence: string; action: string };

export function RecommendationPanel({ items, scope }: { items: Recommendation[]; scope?: string }) {
  return <section className="recommendations" aria-labelledby="recommendations-title">
    <div className="segmentation-heading"><span className="eyebrow">PASSER À L’ACTION</span><h2 id="recommendations-title">Recommandations</h2>{scope && <p className="desc">{scope}</p>}</div>
    <div className="grid row2">{items.map((item, index) => <article className="card recommendation" key={item.title}><div className="recommendation-top"><h3>{item.title}</h3>{index === 0 && <span className="recommendation-priority"><LampOn size={14} color="currentColor" aria-hidden="true" />Priorité</span>}</div><p className="recommendation-evidence">{item.evidence}</p><p><strong>À faire :</strong> {item.action}</p></article>)}</div>
  </section>;
}

export function Recommendations({ section }: { section: SectionId }) {
  const { data, bookings } = useDashboard();
  if (["marketing", "forecasts", "outlook2027", "journey", "behavior", "visits", "availability", "payouts", "segmentation", "notifications", "authentication", "professionals", "dictionary", "explorer"].includes(section)) return null;
  const paid = bookings.filter((row: any) => row.status_facture === "paye").length;
  const scope = ["overview", "bookings", "journey", "behavior"].includes(section)
    ? "Réservations selon les filtres globaux, sauf indication contraire. Ces pistes sont à valider avant décision."
    : "Instantané global du 30 novembre 2026. Les filtres de réservations ne changent pas ces chiffres.";
  const response = data.deep.marketplace.response;
  const leadingFailure = data.bookings.failure_reasons[0];
  const leadingZone = data.deep.marketplace.zones_by_demand.find((zone: any) => zone.offre_prete > 0);
  const missingBudget = data.deep.marketplace.preferences.budget_missing;
  const leadingTopic = data.deep.marketplace.messages.topics[0];
  const paymentDelta = data.economics.payment_vs_booking_gmv_delta;
  const items: Partial<Record<SectionId, Recommendation[]>> = {
    overview: [
      { title: "Examiner les demandes non payées", evidence: `${format(paid)} demandes payées sur ${format(bookings.length)} (${percent(paid / (bookings.length || 1))}).`, action: "Découper ce taux par ville et statut pour choisir le premier point de friction à traiter." },
      { title: "Mesurer la réponse des hôtes", evidence: `${format(response.coverage_n)} demandes ont un délai de réponse mesurable sur ${format(response.total_bookings)} dans l’instantané global.`, action: "Améliorer la présence des horodatages avant de fixer un objectif de temps de réponse." },
    ],
    bookings: [
      { title: "Vérifier le premier motif d’échec", evidence: `${format(leadingFailure.value)} déclarations « ${leadingFailure.label.replaceAll("_", " ").toLowerCase()} » dans l’export global.`, action: "Lire un échantillon de dossiers et comparer le prix proposé aux offres similaires avant de modifier les tarifs." },
      { title: "Suivre la conversion par cohorte", evidence: `${format(paid)} paiements pour ${format(bookings.length)} demandes dans la sélection actuelle.`, action: "Comparer les cohortes mensuelles à maturité équivalente pour repérer un changement durable." },
    ],
    market: [
      { title: "Étudier la zone la plus sollicitée", evidence: `${leadingZone.commune} (${leadingZone.ville}) : ${format(leadingZone.demandes)} demandes historiques pour ${format(leadingZone.offre_prete)} biens prêts aujourd’hui.`, action: "Comparer disponibilité, prix et taux payé dans cette commune avant de recruter de nouvelles offres." },
      { title: "Valider les bandes de prix", evidence: `${format(data.deep.marketplace.price_bands.length)} bandes comparent demande historique et offre prête actuelle.`, action: "Examiner les bandes avec forte demande et faible paiement; contrôler les montants atypiques avant de conclure sur l’élasticité des prix." },
    ],
    timing: [
      { title: "Améliorer la couverture des délais", evidence: `${percent(response.coverage_rate)} des demandes ont un délai de réponse mesurable.`, action: "Renseigner systématiquement les horodatages de demande et de réponse avant de piloter un SLA." },
      { title: "Tester une réponse plus rapide", evidence: `Dans les cas mesurables, ${percent(response.by_paid_band[0].paid_rate)} sont payés après une réponse en 15 min ou moins, contre ${percent(response.by_paid_band[3].paid_rate)} après 3 à 24 h.`, action: "Tester un rappel rapide des hôtes, puis mesurer l’effet par cohorte; cette association ne prouve pas une causalité." },
    ],
    preferences: [
      { title: "Rendre le budget exploitable", evidence: `${format(missingBudget)} préférences sur ${format(data.deep.marketplace.preferences.n_preferences)} n’ont pas de budget renseigné.`, action: "Tester un budget facultatif mais guidé dans le formulaire, puis mesurer le taux de complétion." },
      { title: "Distinguer deux demandes", evidence: `${format(data.deep.marketplace.preferences.n_preferences)} préférences enregistrées et ${format(data.deep.marketplace.preferences.short_stay_searches.total)} recherches de court séjour.`, action: "Analyser ces populations séparément avant d’ajuster les campagnes ou l’offre." },
    ],
    customers: [
      { title: "Activer les comptes sans demande", evidence: `${format(data.users.total)} comptes pour ${format(data.deep.users.activation_booked_users)} clients ayant demandé un séjour.`, action: "Tester un parcours de première recherche et mesurer le passage du compte créé à la première demande." },
      { title: "Vérifier l’offre prête", evidence: `${format(data.residences.active_valid_available)} biens prêts sur ${format(data.residences.total)} résidences inventoriées.`, action: "Segmenter les biens non prêts par motif de blocage avant de lancer une campagne d’acquisition." },
    ],
    matching: [
      { title: "Diagnostiquer les alertes sans proposition", evidence: `${format(data.matching.alerts)} alertes pour ${format(data.matching.proposals)} propositions dans l’instantané global.`, action: "Vérifier les critères, les zones couvertes et le délai de traitement; les deux compteurs ne forment pas un taux de conversion direct." },
      { title: "Examiner les recherches annulées", evidence: `${format(data.matching.reverse_search_status.find((item: any) => item.label === "annulee_par_client")?.value || 0)} recherches inversées annulées par le client sur ${format(data.matching.reverse_searches)}.`, action: "Classer les motifs disponibles et vérifier la rapidité des réponses avant de modifier le service." },
    ],
    messages: [
      { title: "Clarifier le sujet le plus fréquent", evidence: `${format(leadingTopic.count)} messages classés « ${leadingTopic.label} »; les thèmes peuvent se chevaucher.`, action: "Améliorer l’information correspondante dans le parcours et suivre la fréquence après changement." },
      { title: "Rendre les conversations liables", evidence: `${format(data.deep.conversation_booking_link.conversations_with_reservation_fk)} conversation avec clé de réservation exploitable.`, action: "Renseigner cette relation pour mesurer ensuite le lien entre assistance et paiement." },
    ],
    payments: [
      { title: "Analyser les tentatives échouées", evidence: `${format(data.payments.count - data.payments.successful_count)} échecs sur ${format(data.payments.count)} tentatives recensées.`, action: "Ventiler les échecs par méthode et motif, puis tester le parcours qui concentre les incidents." },
      { title: "Rapprocher les montants", evidence: `Écart de ${xof(paymentDelta)} entre collecte réussie et GMV des réservations payées.`, action: "Rapprocher les collections et les tentatives par réservation avant de publier un chiffre d’affaires." },
    ],
  };
  return <RecommendationPanel items={items[section] || []} scope={scope} />;
}
