#!/usr/bin/env python3
"""Create anonymous notification, authentication and professional-flow aggregates.

Usage: python3 scripts/build-engagement-insights.py [path/to/export_raw_db_md]
"""
import collections
import datetime
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "db" / "export_raw_db_md"
OUTPUT = ROOT / "public" / "engagement-data.json"


def rows(table):
    path = SOURCE / f"{table}.md"
    with path.open(encoding="utf-8") as stream:
        columns = None
        count = 0
        for line in stream:
            if not line.startswith("| "):
                continue
            cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
            if columns is None:
                columns = cells
            elif cells[0] != "---":
                if len(cells) != len(columns):
                    raise ValueError(f"Malformed row in {path.name}")
                count += 1
                yield dict(zip(columns, cells))


def rank(counter):
    return [{"label": str(key), "count": value} for key, value in sorted(counter.items(), key=lambda pair: (-pair[1], str(pair[0])))]


def count_by_month(items, date_key, group_key):
    counts = collections.Counter((row[date_key][:7] or "Inconnu", row[group_key] or "Non renseigné") for row in items)
    return [{"month": month, "group": group, "count": count} for (month, group), count in sorted(counts.items())]


def main():
    notification_count = 0
    read_count = 0
    recipients = set()
    category = collections.Counter()
    category_read = collections.Counter()
    category_recipient = collections.defaultdict(set)
    category_month = collections.Counter()
    month = collections.Counter()
    for row in rows("notifications"):
        notification_count += 1
        name = row["collection"] or "Non renseignée"
        period = row["created_at"][:7] or "Inconnu"
        category[name] += 1
        month[period] += 1
        category_month[(name, period)] += 1
        if row["read_at"]:
            read_count += 1
            category_read[name] += 1
        if row["recipient_id"]:
            recipients.add(row["recipient_id"])
            category_recipient[name].add(row["recipient_id"])

    installations = list(rows("push_installations"))
    challenges = list(rows("auth_phone_challenges"))
    deliveries = list(rows("auth_otp_deliveries"))
    status = collections.Counter(row["status"] or "Non renseigné" for row in challenges)
    attempts = collections.Counter(
        "0" if int(row["attempt_count"] or 0) == 0 else
        "1" if int(row["attempt_count"] or 0) == 1 else
        "2" if int(row["attempt_count"] or 0) == 2 else "3+"
        for row in challenges
    )
    challenge_month_status = collections.Counter((row["created_at"][:7] or "Inconnu", row["status"] or "Non renseigné") for row in challenges)
    challenge_week_status = collections.Counter()
    for row in challenges:
        date = datetime.date.fromisoformat(row["created_at"][:10])
        year, week, _ = date.isocalendar()
        challenge_week_status[(f"{year}-S{week:02d}", row["status"] or "Non renseigné")] += 1
    linked_delivery_ids = {row["challenge_id"] for row in deliveries if row["challenge_id"]}

    certifications = {row["user_id"]: row for row in rows("pro_certifications") if row["user_id"]}
    demands = list(rows("demandes_pro_particulier"))
    demand_status = collections.Counter(row["status"] or "Non renseigné" for row in demands)
    activities = collections.Counter(row["activite"] or "Non renseignée" for row in demands)
    status_activity = collections.Counter((row["activite"] or "Non renseignée", row["status"] or "Non renseigné") for row in demands)
    linked_certifications = collections.Counter((row["status"] or "Non renseigné", row["user_id"] in certifications) for row in demands)

    output = {
        "source": "Export brut du 30 novembre 2026 : notifications, push_installations, auth_phone_challenges, auth_otp_deliveries, demandes_pro_particulier, pro_certifications",
        "notifications": {
            "total": notification_count, "marked_read": read_count, "distinct_recipients": len(recipients),
            "categories": [{"label": name, "count": count, "marked_read": category_read[name], "recipients": len(category_recipient[name])} for name, count in sorted(category.items(), key=lambda pair: (-pair[1], pair[0]))],
            "monthly": [{"month": key, "count": count} for key, count in sorted(month.items())],
            "category_monthly": [{"category": name, "month": period, "count": count} for (name, period), count in sorted(category_month.items())],
            "installations": {"total": len(installations), "apps": rank(collections.Counter(row["app"] or "Non renseignée" for row in installations)), "platforms": rank(collections.Counter(row["platform"] or "Non renseignée" for row in installations)), "disabled": sum(bool(row["disabled_at"]) for row in installations)},
        },
        "authentication": {
            "total": len(challenges), "status": rank(status), "attempts": [{"label": label, "count": attempts[label]} for label in ["0", "1", "2", "3+"]],
            "monthly_status": [{"month": period, "status": name, "count": count} for (period, name), count in sorted(challenge_month_status.items())],
            "weekly_status": [{"week": period, "status": name, "count": count} for (period, name), count in sorted(challenge_week_status.items())],
            "delivery_channels": rank(collections.Counter(row["delivery_channel"] or "Non renseigné" for row in challenges)),
            "deliveries": {"total": len(deliveries), "status": rank(collections.Counter(row["status"] or "Non renseigné" for row in deliveries)), "delivered_at_filled": sum(bool(row["delivered_at"]) for row in deliveries), "challenges_with_delivery": len(linked_delivery_ids & {row["id"] for row in challenges})},
        },
        "professionals": {
            "total": len(demands), "distinct_applicants": len({row["user_id"] for row in demands if row["user_id"]}),
            "status": rank(demand_status), "activities": rank(activities),
            "activity_status": [{"activity": activity, "status": name, "count": count} for (activity, name), count in sorted(status_activity.items())],
            "monthly_status": count_by_month(demands, "created_at", "status"),
            "linked_certifications": [{"status": name, "linked": linked, "count": count} for (name, linked), count in sorted(linked_certifications.items())],
            "certification_total": len(certifications),
        },
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {notification_count} notifications, {len(challenges)} challenges, {len(demands)} pro requests")


if __name__ == "__main__":
    main()
