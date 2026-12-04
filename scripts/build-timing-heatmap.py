#!/usr/bin/env python3
"""Aggregate reservation outcomes, calendar actions and professional replies by recorded hour.

Usage: python3 scripts/build-timing-heatmap.py [path/to/export_raw_db_md]
"""

import collections
import datetime as dt
import json
import statistics
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "db" / "export_raw_db_md"
OUTPUT = ROOT / "public" / "timing-heatmap.json"
STATUSES = (
    "client_sans_reponse", "client_annule_reservation", "proprietaire_sans_reponse",
    "proprietaire_annule_reservation", "rejete",
)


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
    except (ValueError, TypeError):
        return None


def cell_key(date):
    return (date.strftime("%Y-%m"), date.weekday(), date.hour)


def export_stamp():
    with (SOURCE / "reservations.md").open(encoding="utf-8") as stream:
        for line in stream:
            if line.startswith("*Généré le "):
                return line.removeprefix("*Généré le ").strip().strip("*")
    raise ValueError("Date de génération absente de reservations.md")


def main():
    counts = collections.defaultdict(lambda: collections.Counter())
    lags = collections.defaultdict(list)
    calendar_requests = collections.defaultdict(set)
    calendar_rows = collections.Counter()
    months = set()
    invalid_response = 0
    for row in rows("reservations"):
        created = timestamp(row["created_at"])
        if not created:
            continue
        key = cell_key(created)
        months.add(key[0])
        counts[key]["reservations"] += 1
        if row["status_reservation"] in STATUSES:
            counts[key][row["status_reservation"]] += 1
        replied = timestamp(row["date_reponse_proprietaire"])
        if replied:
            lag = (replied - created).total_seconds() / 60
            if lag >= 0:
                lags[key].append(lag)
                counts[cell_key(replied)]["replies"] += 1
                months.add(replied.strftime("%Y-%m"))
            else:
                invalid_response += 1

    calendar_months = set()
    for row in rows("availability_events"):
        occurred = timestamp(row["occurred_at"] or row["created_at"])
        if not occurred or row["actor_type"] != "HOST":
            continue
        key = cell_key(occurred)
        calendar_months.add(key[0])
        months.add(key[0])
        calendar_rows[key] += 1
        # One change request can create an event for every affected night.
        calendar_requests[key].add(row["change_request_id"] or row["id"])

    output = []
    for key in sorted(set(counts) | set(lags) | set(calendar_requests)):
        values = lags[key]
        output.append({
            "month": key[0], "weekday": key[1], "hour": key[2],
            "reservations": counts[key]["reservations"],
            "statuses": [counts[key][status] for status in STATUSES],
            "calendar_actions": len(calendar_requests[key]),
            "calendar_night_events": calendar_rows[key],
            "replies": counts[key]["replies"],
            "response_count": len(values),
            "response_median_min": round(statistics.median(values), 1) if values else None,
            "response_under_60_min": sum(value <= 60 for value in values),
        })
    result = {
        "source": f"Export brut MySQL du {export_stamp()}",
        "months": sorted(months),
        "calendar_months": sorted(calendar_months),
        "statuses": list(STATUSES),
        "invalid_response_dates": invalid_response,
        "cells": output,
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {len(output)} cells, {sum(item['calendar_actions'] for item in output)} calendar actions")


if __name__ == "__main__":
    main()
