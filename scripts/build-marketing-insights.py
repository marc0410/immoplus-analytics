#!/usr/bin/env python3
"""Build anonymous marketing cohorts and recurring day/hour signals from Markdown exports.

Usage: python3 scripts/build-marketing-insights.py [path/to/export_raw_db_md]
No database access, individual identifiers or advertising ROI estimates in the output.
"""

import collections
import datetime as dt
import json
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "db" / "export_raw_db_md"
PRO_ROLES = {"pro_particulier", "pro_entreprise"}
FAILURES = {"client_sans_reponse", "client_annule_reservation", "proprietaire_sans_reponse", "proprietaire_annule_reservation", "rejete"}


def rows(table):
    with (SOURCE / f"{table}.md").open(encoding="utf-8") as stream:
        columns = None
        for line in stream:
            if not line.startswith("| "):
                continue
            cells = [cell.strip().replace("\uFFF0", "|") for cell in line.strip().replace(r"\|", "\uFFF0").split("|")[1:-1]]
            if columns is None:
                columns = cells
            elif cells[0] != "---":
                if len(cells) != len(columns):
                    raise ValueError(f"Malformed row in {table}.md")
                yield dict(zip(columns, cells))


def timestamp(value):
    try:
        return dt.datetime.strptime(value[:19], "%Y-%m-%d %H:%M:%S")
    except (TypeError, ValueError):
        return None


def export_stamp():
    with (SOURCE / "users.md").open(encoding="utf-8") as stream:
        for line in stream:
            if line.startswith("*Généré le "):
                return dt.datetime.strptime(line.removeprefix("*Généré le ").strip().strip("*"), "%d/%m/%Y %H:%M:%S")
    raise ValueError("Date de génération absente")


def make_event(date, qualified=False, eligible=True, lag=None, problem=False):
    return {"date": date, "qualified": int(qualified), "eligible": int(eligible), "lag": lag, "problem": int(problem)}


def activation_event(created, actions, days, cutoff):
    """Keep immature cohorts out of both numerator and denominator."""
    mature = created + dt.timedelta(days=days) <= cutoff
    activated = mature and any(created <= action <= created + dt.timedelta(days=days) for action in actions)
    return make_event(created, activated, mature)


def calendar_actions(events):
    """Deduplicate a multi-night host change globally before assigning a time slot."""
    changes = {}
    for row in events:
        if row["actor_type"] != "HOST":
            continue
        date = timestamp(row["occurred_at"] or row["created_at"])
        if date is None:
            continue
        key = row["change_request_id"] or row["id"]
        if key not in changes or date < changes[key]:
            changes[key] = date
    return sorted(changes.values())


def aggregate(events, start, end, width, coverage_start, calendar_dates=(), calendar_start=None, operations=False):
    """Counts per observed weekday occurrence, including zero-event days after coverage start."""
    observed_start = max(start, coverage_start) if coverage_start else None
    dates = []
    if observed_start and observed_start <= end:
        dates = [observed_start + dt.timedelta(days=n) for n in range((end - observed_start).days + 1)]
    occurrences = collections.Counter(date.weekday() for date in dates)
    grouped = collections.defaultdict(list)
    for event in events:
        if start <= event["date"].date() <= end:
            grouped[(event["date"].weekday(), event["date"].hour // width * width)].append(event)
    calendar = collections.Counter((date.weekday(), date.hour // width * width) for date in calendar_dates if start <= date.date() <= end)
    calendar_exposure = collections.Counter()
    if calendar_start and max(start, calendar_start) <= end:
        calendar_exposure = collections.Counter((max(start, calendar_start) + dt.timedelta(days=n)).weekday() for n in range((end - max(start, calendar_start)).days + 1))
    output = []
    for weekday in range(7):
        for hour in range(0, 24, width):
            bucket = grouped[(weekday, hour)]
            lags = [event["lag"] for event in bucket if event["lag"] is not None]
            output.append({
                "day": weekday, "hour": hour, "count": len(bucket),
                "qualified": sum(event["qualified"] for event in bucket),
                "eligible": sum(event["eligible"] for event in bucket),
                "active_days": len({event["date"].date() for event in bucket}),
                "active_months": len({event["date"].strftime("%Y-%m") for event in bucket}),
                "qualified_days": len({event["date"].date() for event in bucket if event["qualified"]}),
                "qualified_months": len({event["date"].strftime("%Y-%m") for event in bucket if event["qualified"]}),
                "eligible_days": len({event["date"].date() for event in bucket if event["eligible"]}),
                "occurrences": occurrences[weekday],
                **({"response_count": len(lags), "median_minutes": round(statistics.median(lags), 1) if lags else None,
                    "fast_responses": sum(lag <= 60 for lag in lags),
                    "problems": sum(event["problem"] for event in bucket),
                    "calendar_actions": calendar[(weekday, hour)], "calendar_occurrences": calendar_exposure[weekday]}
                   if operations else {}),
            })
    return output


def main():
    cutoff = export_stamp()
    end = cutoff.date() - dt.timedelta(days=1)  # Exclude the partly exported day from hourly comparisons.
    tables = {name: list(rows(name)) for name in ["users", "residences", "reservations", "demandes_pro_particulier", "demandes_visites", "user_preferences", "biens_immobiliers", "availability_events", "ad_events", "campaigns", "marketing_pro_acquisitions", "reservation_failure_reasons", "reservation_reminders"]}
    roles = {row["id"]: row["name"] for row in rows("roles")}
    objectives = {name: [] for name in ["clients", "professionals", "residences", "applications", "bookings", "visits", "intentions", "properties"]}
    booking_dates = collections.defaultdict(list)
    residence_dates = collections.defaultdict(list)
    invalid_dates = collections.Counter()
    invalid_lags = 0
    migrated = 0
    status_events = []
    for row in tables["reservations"]:
        created = timestamp(row["created_at"])
        if not created or created > cutoff:
            invalid_dates["reservations"] += 1
            continue
        booking_dates[row["created_by"]].append(created)
        reply = timestamp(row["date_reponse_proprietaire"])
        lag = (reply - created).total_seconds() / 60 if reply and created <= reply <= cutoff else None
        if row["date_reponse_proprietaire"] and lag is None:
            invalid_lags += 1
        objectives["bookings"].append(make_event(created, row["status_facture"] == "paye", lag=lag, problem=row["status_reservation"] in FAILURES))
        status_events.append((created, row["status_reservation"]))
    for row in tables["residences"]:
        if row["migrated_at"]:
            migrated += 1
            continue
        created = timestamp(row["created_at"])
        if not created or created > cutoff:
            invalid_dates["residences"] += 1
            continue
        residence_dates[row["proprietaire_id"]].append(created)
        ready = row["status_validation"] == "valide" and row["residence_disponible"] == "1" and not row["deleted_at"]
        objectives["residences"].append(make_event(created, ready))
    for row in tables["users"]:
        created = timestamp(row["created_at"])
        if not created or created > cutoff:
            invalid_dates["users"] += 1
            continue
        role = roles.get(row["role_id"])
        if role == "customer":
            objectives["clients"].append(activation_event(created, booking_dates[row["id"]], 7, cutoff))
        elif role in PRO_ROLES:
            objectives["professionals"].append(activation_event(created, residence_dates[row["id"]], 14, cutoff))
    for name, table, qualified in [
        ("applications", "demandes_pro_particulier", lambda row: row["status"] == "approved"),
        ("visits", "demandes_visites", lambda row: row["status_demande_visite"] == "terminee"),
        ("intentions", "user_preferences", lambda row: False),
        ("properties", "biens_immobiliers", lambda row: row["status_validation"] == "valide" and row["bien_immobilier_disponible"] == "1" and not row["deleted_at"]),
    ]:
        for row in tables[table]:
            if name == "properties" and row["migrated_at"]:
                continue
            created = timestamp(row["created_at"])
            if not created or created > cutoff:
                invalid_dates[table] += 1
                continue
            objectives[name].append(make_event(created, qualified(row), name != "intentions"))
    calendar = [date for date in calendar_actions(tables["availability_events"]) if date <= cutoff]
    calendar_start = min((date.date() for date in calendar), default=None)
    reported = [(timestamp(row["responded_at"]), row) for row in tables["reservation_failure_reasons"]]
    reported = [(date, row) for date, row in reported if date and date <= cutoff]
    reminders = [(timestamp(row["sent_at"]), row) for row in tables["reservation_reminders"]]
    reminders = [(date, row) for date, row in reminders if date and date <= cutoff]
    first_date = min(event["date"].date() for events in objectives.values() for event in events)
    periods = [("recent", "90 derniers jours complets", max(first_date, end - dt.timedelta(days=89)), end), ("all", "Tout l’historique complet", first_date, end)]
    months = sorted({event["date"].strftime("%Y-%m") for events in objectives.values() for event in events}, reverse=True)
    for month in months:
        start = dt.date.fromisoformat(month + "-01")
        next_month = (start.replace(day=28) + dt.timedelta(days=4)).replace(day=1)
        periods.append((month, month, max(start, first_date), min(end, next_month - dt.timedelta(days=1))))
    period_data = []
    for key, label, start, period_end in periods:
        groups = {}
        for name, events in objectives.items():
            coverage = min((event["date"].date() for event in events), default=None)
            selected = [event for event in events if start <= event["date"].date() <= period_end]
            args = (calendar, calendar_start, True) if name == "bookings" else ((), None, False)
            groups[name] = {
                "total": len(selected), "qualified": sum(event["qualified"] for event in selected),
                "eligible": sum(event["eligible"] for event in selected),
                "coverage_from": max(coverage, start).isoformat() if coverage and coverage <= period_end else None,
                "hourly": aggregate(events, start, period_end, 1, coverage, *args),
                "slots": aggregate(events, start, period_end, 3, coverage, *args),
            }
        def temporal_cells(records):
            counts = collections.Counter((date.weekday(), date.hour, kind) for date, kind in records if start <= date.date() <= period_end)
            return [[day, hour, kind, count] for (day, hour, kind), count in sorted(counts.items())]
        period_reported = [(date, row) for date, row in reported if start <= date.date() <= period_end]
        period_reminders = [(date, row) for date, row in reminders if start <= date.date() <= period_end]
        recovery = {
            "creation": temporal_cells(status_events),
            "reported": temporal_cells((date, row["status"]) for date, row in reported),
            "reminders": temporal_cells((date, row["kind"]) for date, row in reminders),
            "reasons": [{"label": label, "count": count} for label, count in collections.Counter(row["reason_code"] for _, row in period_reported).most_common()],
            "reported_reservations": len({row["reservation_id"] for _, row in period_reported}),
            "reminded_reservations": len({row["reservation_id"] for _, row in period_reminders}),
        }
        period_data.append({"id": key, "label": label, "from": start.isoformat(), "to": period_end.isoformat(), "objectives": groups, "recovery": recovery})
    ad_types = collections.Counter(row["type"] for row in tables["ad_events"])
    result = {
        "exported_at": cutoff.isoformat(sep=" "), "complete_through": end.isoformat(),
        "timezone": "Heures de l’export ; décalage avec Africa/Abidjan à confirmer avant programmation.",
        "periods": period_data,
        "audit": {
            "source_counts": {name: len(records) for name, records in tables.items()},
            "invalid_dates": dict(invalid_dates), "invalid_response_dates": invalid_lags,
            "migrated_residences_excluded": migrated,
            "calendar_from": calendar_start.isoformat() if calendar_start else None,
            "calendar_to": max((date.date() for date in calendar), default=None).isoformat() if calendar else None,
            "calendar_actions": len(calendar), "ad_impressions": ad_types["IMPRESSION"], "ad_clicks": ad_types["CLICK"],
            "has_ad_spend": False, "has_campaign_conversion_attribution": False,
        },
    }
    output = ROOT / "public" / "marketing-insights.json"
    output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {output}: {len(period_data)} periods, {len(objectives)} objectives")
    for name, value in period_data[0]["objectives"].items():
        print(f"  {name}: {value['total']} events, {value['qualified']}/{value['eligible']} qualified")


if __name__ == "__main__":
    main()
