"use client";

import { useDashboard } from "./DashboardShell";
import { SectionId } from "@/lib/dashboard/sections";
import { Overview, Bookings, Market, Timing, Preferences, Customers, Matching, Messages, Payments } from "./views/BusinessViews";
import { Dictionary } from "./views/Dictionary";
import { Explorer } from "./views/Explorer";
import { Journey } from "./views/Journey";
import { Behavior } from "./views/Behavior";
import { Segmentation } from "./views/Segmentation";
import { Recommendations } from "./Recommendations";
import { Authentication, Notifications, ProfessionalJourney } from "./views/EngagementViews";

const views = { overview: Overview, bookings: Bookings, journey: Journey, behavior: Behavior, market: Market, timing: Timing, preferences: Preferences, segmentation: Segmentation, notifications: Notifications, authentication: Authentication, professionals: ProfessionalJourney, customers: Customers, matching: Matching, messages: Messages, payments: Payments, dictionary: Dictionary, explorer: Explorer };
export function DashboardView({ section }: { section: SectionId }) {
  const dashboard = useDashboard();
  if (!dashboard.data) return null;
  const View = views[section];
  return <><View /><Recommendations section={section} /></>;
}
