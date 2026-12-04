export const sections = [
  { id: "overview", label: "Vue d’ensemble", title: "Cockpit de décision" },
  { id: "marketing", label: "Marketing", title: "Marketing & acquisition" },
  { id: "forecasts", label: "Prévisions", title: "Scénarios & prévisions" },
  { id: "outlook2027", label: "Cap 2027", title: "Prévisions 2027" },
  { id: "bookings", label: "Réservations", title: "Réservations" },
  { id: "journey", label: "Parcours", title: "Parcours de réservation" },
  { id: "behavior", label: "Comportements", title: "Comportements de réservation" },
  { id: "visits", label: "Visites immobilières", title: "Visites immobilières" },
  { id: "market", label: "Zones & prix", title: "Zones et prix" },
  { id: "availability", label: "Calendrier offre", title: "Calendrier des disponibilités" },
  { id: "timing", label: "Délais & statuts", title: "Délais et statuts" },
  { id: "preferences", label: "Intentions", title: "Intentions" },
  { id: "segmentation", label: "Segmentation", title: "Préférences & profils" },
  { id: "notifications", label: "Notifications", title: "Notifications & engagement" },
  { id: "authentication", label: "Inscription", title: "Inscription & vérification" },
  { id: "professionals", label: "Parcours pro", title: "Parcours des professionnels" },
  { id: "customers", label: "Clients & offre", title: "Clients et offre" },
  { id: "matching", label: "Matching & médias", title: "Matching et médias" },
  { id: "messages", label: "Messages", title: "Messages" },
  { id: "payments", label: "Paiements", title: "Paiements" },
  { id: "payouts", label: "Reversements", title: "Retraits et reversements" },
  { id: "dictionary", label: "Dictionnaire", title: "Dictionnaire" },
  { id: "explorer", label: "Explorateur", title: "Explorateur" },
] as const;

export type SectionId = (typeof sections)[number]["id"];
export const isSection = (value: string): value is SectionId => sections.some((section) => section.id === value);
