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
import { AvailabilityCalendar, Payouts, Visits } from "./views/OpportunityViews";
import { ForecastHub, ForecastPanel } from "./Forecasts";
import { YearOutlook } from "./YearOutlook";
import { Marketing } from "./views/Marketing";

const views = { overview: Overview, marketing: Marketing, forecasts: ForecastHub, outlook2027: YearOutlook, bookings: Bookings, journey: Journey, behavior: Behavior, visits: Visits, market: Market, availability: AvailabilityCalendar, timing: Timing, preferences: Preferences, segmentation: Segmentation, notifications: Notifications, authentication: Authentication, professionals: ProfessionalJourney, customers: Customers, matching: Matching, messages: Messages, payments: Payments, payouts: Payouts, dictionary: Dictionary, explorer: Explorer };
export function DashboardView({ section }: { section: SectionId }) {
  const dashboard = useDashboard();
  if (!dashboard.data) return null;
  const View = views[section];
  return <><View /><Recommendations section={section} />{section !== "forecasts" && section !== "outlook2027" && section !== "marketing" && <ForecastPanel section={section} />}</>;
}
