import {
  Activity,
  Book1,
  Buildings2,
  Calendar,
  Calendar2,
  ChartSquare,
  Chart2,
  Element3,
  HeartSearch,
  Link2,
  Location,
  Messages2,
  MoneySend,
  Notification,
  People,
  Profile2User,
  RouteSquare,
  SearchNormal1,
  ShieldTick,
  Timer1,
  Wallet2,
} from "iconsax-react";
import { SectionId } from "@/lib/dashboard/sections";

const icons = {
  overview: Element3,
  marketing: ChartSquare,
  forecasts: Chart2,
  outlook2027: Calendar2,
  bookings: Calendar,
  journey: RouteSquare,
  behavior: Activity,
  visits: Buildings2,
  market: Location,
  availability: Calendar2,
  timing: Timer1,
  preferences: HeartSearch,
  segmentation: ChartSquare,
  notifications: Notification,
  authentication: ShieldTick,
  professionals: Profile2User,
  customers: People,
  matching: Link2,
  messages: Messages2,
  payments: Wallet2,
  payouts: MoneySend,
  dictionary: Book1,
  explorer: SearchNormal1,
};

export function SectionIcon({ section, active }: { section: SectionId; active: boolean }) {
  const Icon = icons[section];
  return <span className="nav-icon" aria-hidden="true"><Icon size={20} color="currentColor" variant={active ? "Bulk" : "Linear"} /></span>;
}
