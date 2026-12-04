"""Regression checks for cohort maturity, hourly exposure and multi-night deduplication."""
import datetime as dt
import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("marketing", Path(__file__).with_name("build-marketing-insights.py"))
marketing = importlib.util.module_from_spec(spec)
spec.loader.exec_module(marketing)


class MarketingAggregationTests(unittest.TestCase):
    def test_immature_cohort_is_excluded_even_if_already_activated(self):
        created = dt.datetime(2026, 11, 28, 8)
        event = marketing.activation_event(created, [created + dt.timedelta(hours=1)], 7, dt.datetime(2026, 11, 30, 10))
        self.assertEqual((event["eligible"], event["qualified"]), (0, 0))

    def test_activation_window_ignores_actions_before_signup_or_after_window(self):
        created = dt.datetime(2026, 10, 1, 8)
        cutoff = dt.datetime(2026, 11, 30)
        outside = [created - dt.timedelta(minutes=1), created + dt.timedelta(days=7, seconds=1)]
        self.assertEqual(marketing.activation_event(created, outside, 7, cutoff)["qualified"], 0)
        self.assertEqual(marketing.activation_event(created, outside + [created + dt.timedelta(days=7)], 7, cutoff)["qualified"], 1)

    def test_calendar_change_is_one_action_even_across_nights_and_hours(self):
        rows = [
            {"id": "one", "change_request_id": "change", "actor_type": "HOST", "occurred_at": "2026-11-02 10:59:59", "created_at": ""},
            {"id": "two", "change_request_id": "change", "actor_type": "HOST", "occurred_at": "2026-11-02 11:00:01", "created_at": ""},
            {"id": "three", "change_request_id": "automatic", "actor_type": "SYSTEM", "occurred_at": "2026-11-02 12:00:00", "created_at": ""},
        ]
        self.assertEqual(marketing.calendar_actions(rows), [dt.datetime(2026, 11, 2, 10, 59, 59)])

    def test_zero_event_days_count_in_exposure_but_partial_export_day_does_not(self):
        start, end = dt.date(2026, 11, 1), dt.date(2026, 11, 29)
        events = [marketing.make_event(dt.datetime(2026, 11, 2, 10), True), marketing.make_event(dt.datetime(2026, 11, 30, 10), True)]
        cells = marketing.aggregate(events, start, end, 3, start)
        monday = next(cell for cell in cells if cell["day"] == 0 and cell["hour"] == 9)
        self.assertEqual((monday["count"], monday["active_days"], monday["occurrences"]), (1, 1, 4))
        self.assertEqual(sum(cell["count"] for cell in cells), 1)

    def test_missing_responses_are_not_zero_minute_responses(self):
        date = dt.datetime(2026, 11, 2, 10)
        events = [marketing.make_event(date, lag=2), marketing.make_event(date, lag=10), marketing.make_event(date)]
        cell = next(cell for cell in marketing.aggregate(events, date.date(), date.date(), 1, date.date(), operations=True) if cell["count"])
        self.assertEqual((cell["response_count"], cell["median_minutes"]), (2, 6))

    def test_sources_not_yet_observed_have_no_exposure(self):
        cells = marketing.aggregate([], dt.date(2026, 9, 1), dt.date(2026, 9, 30), 3, dt.date(2026, 11, 1))
        self.assertEqual(sum(cell["occurrences"] for cell in cells), 0)


if __name__ == "__main__":
    unittest.main()
