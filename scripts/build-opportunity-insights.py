#!/usr/bin/env python3
"""Build anonymous visit, payout, availability and reminder aggregates.

Usage: python3 scripts/build-opportunity-insights.py [path/to/export_raw_db_md]
"""

import collections
import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "db" / "export_raw_db_md"
OUTPUT = ROOT / "public" / "opportunity-data.json"


def rows(table):
    path = SOURCE / f"{table}.md"
    with path.open(encoding="utf-8") as stream:
        columns = None
        for line in stream:
            if not line.startswith("| "):
                continue
            cells = [cell.strip().replace("\uFFF0", "|") for cell in line.strip().replace(r"\|", "\uFFF0").split("|")[1:-1]]
            if columns is None:
                columns = cells
            elif cells[0] != "---":
                if len(cells) != len(columns):
                    raise ValueError(f"Malformed row in {path.name}")
                yield dict(zip(columns, cells))


def count_items(counter, key="label"):
    return [{key: label, "count": count} for label, count in sorted(counter.items(), key=lambda item: (-item[1], str(item[0])))]


def cells(counter, keys):
    return [{**dict(zip(keys, labels)), "count": count} for labels, count in sorted(counter.items())]


def amount(value):
    try:
        return float(value or 0)
    except ValueError:
        return 0.0


def city_name(cities, city_id):
    return cities.get(city_id) or "Ville non renseignée"


def export_stamp():
    with (SOURCE / "demandes_visites.md").open(encoding="utf-8") as stream:
        for line in stream:
            if line.startswith("*Généré le "):
                return line.removeprefix("*Généré le ").strip().strip("*")
    raise ValueError("Date de génération absente de demandes_visites.md")


def main():
    cities = {row["id"]: row["name"] for row in rows("villes")}
    listings = {row["id"]: row for row in rows("biens_immobiliers")}
    residences = {row["id"]: row for row in rows("residences")}

    visits = list(rows("demandes_visites"))
    visit_status = collections.Counter()
    visit_type = collections.Counter()
    visit_type_status = collections.Counter()
    visit_type_payment = collections.Counter()
    visit_city_status = collections.Counter()
    visit_monthly = collections.Counter()
    listing_visit_count = collections.Counter()
    for row in visits:
        status = row["status_demande_visite"] or "Non renseigné"
        kind = row["type_demande_visite"] or "Non renseigné"
        payment = row["status_facture"] or "Non renseigné"
        city = city_name(cities, listings.get(row["bien_immobilier_id"], {}).get("ville_id"))
        visit_status[status] += 1
        visit_type[kind] += 1
        visit_type_status[(kind, status)] += 1
        visit_type_payment[(kind, payment)] += 1
        visit_city_status[(city, status)] += 1
        visit_monthly[row["created_at"][:7] or "Inconnu"] += 1
        if row["bien_immobilier_id"] in listings:
            listing_visit_count[row["bien_immobilier_id"]] += 1
    listing_status = collections.Counter(row["status_validation"] or "Non renseigné" for row in listings.values())
    listing_city = collections.Counter(city_name(cities, row["ville_id"]) for row in listings.values())

    withdrawals = list(rows("wallet_withdrawal_requests"))
    transfers = list(rows("transfers"))
    wallet_transactions = list(rows("wallet_transactions"))
    withdrawal_status = collections.Counter()
    withdrawal_operator_status = collections.Counter()
    withdrawal_monthly_status = collections.Counter()
    withdrawal_amount = collections.Counter()
    withdrawal_by_id = {}
    for row in withdrawals:
        status = row["status"] or "Non renseigné"
        operator = row["operator"] or "Non renseigné"
        withdrawal_status[status] += 1
        withdrawal_operator_status[(operator, status)] += 1
        withdrawal_monthly_status[(row["created_at"][:7] or "Inconnu", status)] += 1
        withdrawal_amount[status] += amount(row["amount"])
        withdrawal_by_id[row["id"]] = row
    transfer_status = collections.Counter(row["transfer_status"] or "Non renseigné" for row in transfers)
    transfer_operator_status = collections.Counter()
    linked_request_ids = set()
    for row in transfers:
        request = withdrawal_by_id.get(row["item_id"])
        if request and row["item_type"] == "wallet_withdrawal_request":
            linked_request_ids.add(row["item_id"])
            transfer_operator_status[(request["operator"] or "Non renseigné", row["transfer_status"] or "Non renseigné")] += 1
    transaction_type = collections.Counter(row["type"] or "Non renseigné" for row in wallet_transactions)

    nights = list(rows("residence_availability_nights"))
    night_status = collections.Counter()
    night_source = collections.Counter()
    blocked_day_city = collections.Counter()
    night_month_status = collections.Counter()
    night_residences = set()
    for row in nights:
        status = row["status"] or "Non renseigné"
        month = row["night_date"][:7] or "Inconnu"
        city = city_name(cities, residences.get(row["residence_id"], {}).get("ville_id"))
        night_status[status] += 1
        night_source[(row["source"] or "Non renseigné", status)] += 1
        night_month_status[(month, status)] += 1
        night_residences.add(row["residence_id"])
        if status == "BLOCKED" and row["night_date"]:
            blocked_day_city[(row["night_date"][:10], city)] += 1

    reminders = list(rows("reservation_reminders"))
    reminder_kind = collections.Counter()
    reminder_channel_state = collections.Counter()
    reminder_kind_channel_state = collections.Counter()
    reminder_monthly = collections.Counter()
    for row in reminders:
        kind = row["kind"] or "Non renseigné"
        reminder_kind[kind] += 1
        reminder_monthly[row["sent_at"][:7] or "Inconnu"] += 1
        try:
            channel_details = json.loads(row["channels"] or "{}")
        except json.JSONDecodeError:
            channel_details = {}
        if not isinstance(channel_details, dict):
            continue
        for channel, state in channel_details.items():
            if channel not in {"push", "email", "message", "whatsapp"} or not isinstance(state, str):
                continue
            reminder_channel_state[(channel, state)] += 1
            reminder_kind_channel_state[(kind, channel, state)] += 1

    result = {
        "source": f"Export brut MySQL du {export_stamp()}",
        "visits": {
            "total": len(visits),
            "status": count_items(visit_status),
            "types": count_items(visit_type),
            "type_status": cells(visit_type_status, ["type", "status"]),
            "type_payment": cells(visit_type_payment, ["type", "payment"]),
            "city_status": cells(visit_city_status, ["city", "status"]),
            "monthly": [{"month": month, "count": count} for month, count in sorted(visit_monthly.items())],
            "linked_listings": len(listing_visit_count),
            "listing_total": len(listings),
            "listing_status": count_items(listing_status),
            "listing_cities": count_items(listing_city),
        },
        "payouts": {
            "requests": len(withdrawals),
            "request_status": count_items(withdrawal_status),
            "operator_status": cells(withdrawal_operator_status, ["operator", "status"]),
            "monthly_status": cells(withdrawal_monthly_status, ["month", "status"]),
            "request_amount_by_status": [{"status": status, "amount": round(value)} for status, value in sorted(withdrawal_amount.items())],
            "transfers": len(transfers),
            "transfer_status": count_items(transfer_status),
            "transfer_operator_status": cells(transfer_operator_status, ["operator", "status"]),
            "linked_requests": len(linked_request_ids),
            "wallet_transactions": len(wallet_transactions),
            "transaction_types": count_items(transaction_type),
        },
        "availability_calendar": {
            "nights": len(nights),
            "residences": len(night_residences),
            "status": count_items(night_status),
            "source_status": cells(night_source, ["source", "status"]),
            "month_status": cells(night_month_status, ["month", "status"]),
            "blocked_day_city": cells(blocked_day_city, ["date", "city"]),
        },
        "reminders": {
            "total": len(reminders),
            "kinds": count_items(reminder_kind),
            "channel_state": cells(reminder_channel_state, ["channel", "state"]),
            "kind_channel_state": cells(reminder_kind_channel_state, ["kind", "channel", "state"]),
            "monthly": [{"month": month, "count": count} for month, count in sorted(reminder_monthly.items())],
        },
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {len(visits)} visits, {len(withdrawals)} withdrawals, {len(nights)} nights, {len(reminders)} reminders")


if __name__ == "__main__":
    main()
