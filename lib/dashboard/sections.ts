export const sections = [
  { id: "overview", label: "Vue d’ensemble", icon: "◫", title: "Cockpit de décision" },
  { id: "bookings", label: "Réservations", icon: "↗", title: "Réservations" },
  { id: "journey", label: "Parcours", icon: "▤", title: "Parcours de réservation" },
  { id: "behavior", label: "Comportements", icon: "◷", title: "Comportements de réservation" },
  { id: "market", label: "Zones & prix", icon: "⌖", title: "Zones et prix" },
  { id: "timing", label: "Délais & statuts", icon: "◷", title: "Délais et statuts" },
  { id: "preferences", label: "Intentions", icon: "◎", title: "Intentions" },
  { id: "segmentation", label: "Segmentation", icon: "▥", title: "Préférences & profils" },
  { id: "customers", label: "Clients & offre", icon: "◎", title: "Clients et offre" },
  { id: "matching", label: "Matching & médias", icon: "⌁", title: "Matching et médias" },
  { id: "messages", label: "Messages", icon: "▤", title: "Messages" },
  { id: "payments", label: "Paiements", icon: "₣", title: "Paiements" },
  { id: "dictionary", label: "Dictionnaire", icon: "▦", title: "Dictionnaire" },
  { id: "explorer", label: "Explorateur", icon: "⌕", title: "Explorateur" },
] as const;

export type SectionId = (typeof sections)[number]["id"];
export const isSection = (value: string): value is SectionId => sections.some((section) => section.id === value);
