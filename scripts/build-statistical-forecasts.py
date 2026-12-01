#!/usr/bin/env python3
"""Build audited monthly forecasts from the current anonymous analytics export.

Usage: python3 scripts/build-statistical-forecasts.py [path/to/export_raw_db_md] --cutoff 2026-11-30T10:53:39Z
Only monthly counts and model diagnostics are written to public output.
"""

from argparse import ArgumentParser
from collections import Counter
from datetime import datetime
from pathlib import Path
import calendar
import json
import math
import re
import statistics


ROOT = Path(__file__).resolve().parents[1]
PARSER = ArgumentParser(description=__doc__)
PARSER.add_argument("db", nargs="?", type=Path, default=ROOT.parent / "db" / "export_raw_db_md")
PARSER.add_argument("--cutoff", default="2026-11-30T10:53:39Z", help="UTC cutoff of the matching source export")
ARGS = PARSER.parse_args()
DB = ARGS.db
OUTPUT = ROOT / "public" / "statistical-forecasts.json"
OUTLOOK_OUTPUT = ROOT / "public" / "outlook-2027.json"
SOURCE_CUTOFF = datetime.fromisoformat(ARGS.cutoff.replace("Z", "+00:00"))
if SOURCE_CUTOFF.tzinfo is None:
    PARSER.error("--cutoff must include an explicit timezone, preferably Z")
MIN_MONTHS = 8
HORIZON = 3


def month_after(month: str, offset: int = 1) -> str:
    year, number = map(int, month.split("-"))
    total = year * 12 + number - 1 + offset
    return f"{total // 12:04d}-{total % 12 + 1:02d}"


def monthly(items, date_key="created_at", predicate=lambda row: True):
    counts = Counter()
    for row in items:
        if not predicate(row):
            continue
        value = str(row.get(date_key) or "")[:7]
        if len(value) == 7 and value[4] == "-" and value[:4].isdigit() and value[5:].isdigit():
            counts[value] += 1
    return counts


def from_monthly(items, period_key="month", count_key="count", predicate=lambda row: True):
    counts = Counter()
    for row in items:
        if predicate(row):
            counts[str(row[period_key])] += int(row[count_key])
    return counts


def markdown_rows(table: str):
    source = DB / f"{table}.md"
    if not source.exists():
        return None
    rows = []
    columns = None
    with source.open(encoding="utf-8") as stream:
        for line in stream:
            if not line.startswith("| "):
                continue
            cells = [cell.strip() for cell in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
            if columns is None:
                columns = cells
                continue
            if cells[0] == "---" or len(cells) != len(columns):
                continue
            rows.append(dict(zip(columns, cells)))
    return rows


def markdown_monthly(table: str):
    rows = markdown_rows(table)
    return monthly(rows, predicate=lambda row: not row.get("deleted_at")) if rows is not None else None


def complete_months(counts):
    counts = {month: value for month, value in counts.items() if month <= SOURCE_CUTOFF.strftime("%Y-%m")}
    if not counts:
        return []
    first, last = min(counts), max(counts)
    result = []
    month = first
    while month <= last:
        result.append({"month": month, "count": int(counts.get(month, 0))})
        month = month_after(month)
    return result


def predict(values, method, horizon):
    if method == "last":
        return max(0.0, float(values[-1]))
    if method == "mean3":
        return max(0.0, statistics.mean(values[-min(3, len(values)) :]))
    if method == "damped_trend":
        recent = values[-min(6, len(values)) :]
        center = (len(recent) - 1) / 2
        denom = sum((i - center) ** 2 for i in range(len(recent)))
        slope = sum((i - center) * value for i, value in enumerate(recent)) / denom if denom else 0
        level = statistics.mean(recent[-3:])
        cap = max(3.0, level * 0.25)
        slope = max(-cap, min(cap, slope))
        return max(0.0, level + slope * sum(0.75**step for step in range(1, horizon + 1)))
    raise ValueError(method)


def backtest(values, method, horizon):
    last_origin = len(values) - horizon
    first_origin = 6
    return [
        {"actual": values[origin + horizon - 1], "predicted": predict(values[:origin], method, horizon)}
        for origin in range(first_origin, last_origin + 1)
    ]


def choose_model(values):
    candidates = ["last", "mean3", "damped_trend"]
    scores = {
        method: statistics.mean(abs(trial["actual"] - trial["predicted"]) for trial in backtest(values, method, 1))
        for method in candidates
    }
    return min(candidates, key=lambda name: (scores[name], candidates.index(name))), scores


def nested_backtest(values, horizon):
    """Evaluate only dates unseen by both the forecast and model selection."""
    last_origin = len(values) - horizon
    first_origin = max(8, last_origin - 3)
    trials = []
    for origin in range(first_origin, last_origin + 1):
        selected, _ = choose_model(values[:origin])
        trials.append({"actual": values[origin + horizon - 1], "predicted": predict(values[:origin], selected, horizon)})
    return trials


def evaluate(section, metric, unit, source, counts, minimum=MIN_MONTHS):
    history = complete_months(counts or {})
    result = {"section": section, "metric": metric, "unit": unit, "source": source, "history": history, "status": "insufficient", "reason": None, "model": None, "backtest": None, "forecast": []}
    if not counts:
        result["reason"] = "Aucune série mensuelle fiable n'est disponible dans l'export."
        return result
    if len(history) < minimum:
        result["reason"] = f"{len(history)} mois observés; au moins {minimum} mois sont requis pour un test glissant."
        return result
    values = [item["count"] for item in history]
    if sum(values) < 20 or sum(value > 0 for value in values) < 5:
        result["reason"] = "La série est trop rare pour une prévision de volume exploitable."
        return result
    method, scores = choose_model(values)
    trials = nested_backtest(values, 1)
    if not trials:
        result["reason"] = "La série ne permet pas encore de valider une prévision sans réutiliser les données qui ont servi au choix du modèle."
        return result
    mae = statistics.mean(abs(t["actual"] - t["predicted"]) for t in trials) if trials else None
    naive_trials = backtest(values, "last", 1)[-len(trials):] if trials else []
    naive_mae = statistics.mean(abs(t["actual"] - t["predicted"]) for t in naive_trials) if naive_trials else None
    result["status"] = "limited" if len(history) < 12 or len(trials) < 3 or (mae is not None and mae > max(1, statistics.mean(values[-3:]))) else "backtested"
    result["model"] = method
    result["backtest"] = {"folds": len(trials), "mae": round(mae, 1) if mae is not None else None, "naiveMae": round(naive_mae, 1) if naive_mae is not None else None, "meanActual": round(statistics.mean(t["actual"] for t in trials), 1) if trials else None, "candidateMae": {key: round(value, 1) for key, value in scores.items()}}
    for horizon in range(1, HORIZON + 1):
        prediction = predict(values, method, horizon)
        errors = [abs(t["actual"] - t["predicted"]) for t in nested_backtest(values, horizon)]
        radius = max(errors) if errors else None
        result["forecast"].append({"month": month_after(history[-1]["month"], horizon), "point": round(prediction), "lower": max(0, math.floor(prediction - radius)) if radius is not None else None, "upper": math.ceil(prediction + radius) if radius is not None else None, "errorSample": len(errors)})
    result["reason"] = "Fourchette = plus grande erreur absolue observée dans les tests glissants imbriqués, sans garantie probabiliste."
    return result


def annual_entry(section, label, group, description, metric, source, counts, detail):
    audited = evaluate(section, metric, "événements par mois", source, counts)
    history = audited["history"]
    entry = {
        "id": section, "label": label, "group": group, "description": description,
        "metric": metric, "source": source, "detail": detail,
        "history": history, "observed2026": sum(item["count"] for item in history if item["month"].startswith("2026-")),
        "status": audited["status"], "reason": audited["reason"] if audited["status"] == "insufficient" else None,
        "model": audited["model"], "backtest": audited["backtest"], "bridgeDec2026": None,
        "forecast": [], "annualTotal": None, "annualHorizonValidated": False,
    }
    if audited["status"] != "insufficient":
        values = [item["count"] for item in history]
        last_month = history[-1]["month"]
        offset_december = (2026 - int(last_month[:4])) * 12 + 12 - int(last_month[5:])
        entry["bridgeDec2026"] = round(predict(values, audited["model"], offset_december))
        for month_number in range(1, 13):
            offset = (2027 - int(last_month[:4])) * 12 + month_number - int(last_month[5:])
            entry["forecast"].append({"month": f"2027-{month_number:02d}", "point": round(predict(values, audited["model"], offset))})
        entry["annualTotal"] = sum(item["point"] for item in entry["forecast"])
    return entry


def main():
    data = json.loads((ROOT / "public" / "dashboard-data.json").read_text())
    engagement = json.loads((ROOT / "public" / "engagement-data.json").read_text())
    opportunity = json.loads((ROOT / "public" / "opportunity-data.json").read_text())
    tables = data["table_data"]
    rows = lambda table: tables[table].get("rows", [])
    bookings = monthly(rows("reservations"))
    booking_attempts = monthly(rows("payments"), predicate=lambda row: row.get("collection") == "reservations")
    successful_payments = monthly(rows("payments"), predicate=lambda row: row.get("payment_status") == "successful")
    visits = from_monthly(opportunity["visits"]["monthly"])
    residences = from_monthly(data["residences"]["creation_monthly"])
    new_accounts = from_monthly(data["users"]["created_monthly"])
    pro_applications = from_monthly(engagement["professionals"]["monthly_status"])
    withdrawal_requests = from_monthly(opportunity["payouts"]["monthly_status"])
    alerts = monthly(rows("alerts"))
    notifications = from_monthly(engagement["notifications"]["monthly"])
    conversations = monthly(rows("conversations"))
    preferences = markdown_monthly("user_preferences")
    entries = [
        evaluate("overview", "Nouveaux comptes", "comptes par mois", "users.created_at", new_accounts),
        evaluate("bookings", "Demandes de réservation", "demandes par mois", "reservations.created_at", bookings),
        evaluate("journey", "Tentatives de paiement liées aux réservations", "tentatives par mois", "payments.created_at, collection=reservations", booking_attempts),
        evaluate("behavior", "Demandes de réservation", "demandes par mois", "reservations.created_at", bookings),
        evaluate("visits", "Demandes de visite", "visites par mois", "demandes_visites.created_at", visits),
        evaluate("market", "Nouvelles résidences", "résidences par mois", "residences.created_at", residences),
        evaluate("availability", "Nuits de calendrier confirmées", "nuits par mois", "residence_availability_nights", from_monthly(opportunity["availability_calendar"]["month_status"])),
        evaluate("timing", "Réponses professionnelles horodatées", "réponses par mois", "reservations.date_reponse_proprietaire", monthly(rows("reservations"), date_key="date_reponse_proprietaire")),
        evaluate("preferences", "Nouvelles préférences", "préférences par mois", "user_preferences.created_at", preferences),
        evaluate("segmentation", "Nouvelles préférences", "préférences par mois", "user_preferences.created_at", preferences),
        evaluate("notifications", "Notifications créées", "notifications par mois", "notifications.created_at", notifications),
        evaluate("authentication", "Défis de vérification", "défis par mois", "auth_phone_challenges.created_at", from_monthly(engagement["authentication"]["monthly_status"])),
        evaluate("professionals", "Nouvelles demandes professionnelles", "demandes par mois", "demandes_pro_particulier.created_at", pro_applications),
        evaluate("customers", "Nouveaux comptes", "comptes par mois", "users.created_at", new_accounts),
        evaluate("matching", "Nouvelles alertes", "alertes par mois", "alerts.created_at", alerts),
        evaluate("messages", "Nouvelles conversations", "conversations par mois", "conversations.created_at", conversations),
        evaluate("payments", "Paiements réussis", "transactions par mois", "payments.created_at, payment_status=successful", successful_payments),
        evaluate("payouts", "Demandes de retrait", "demandes par mois", "wallet_withdrawal_requests.created_at", withdrawal_requests),
        evaluate("dictionary", "Qualité du dictionnaire", "tables", "catalogue sans historique mensuel", None),
        evaluate("explorer", "Couverture des agrégats", "tables", "catalogue sans historique mensuel", None),
    ]
    last_month = SOURCE_CUTOFF.strftime("%Y-%m")
    days_in_month = calendar.monthrange(SOURCE_CUTOFF.year, SOURCE_CUTOFF.month)[1]
    coverage = (SOURCE_CUTOFF.day - 1 + (SOURCE_CUTOFF.hour + SOURCE_CUTOFF.minute / 60 + SOURCE_CUTOFF.second / 3600) / 24) / days_in_month
    output = {"generatedFrom": f"Export brut MySQL arrêté au {SOURCE_CUTOFF.isoformat().replace('+00:00', 'Z')}", "sourceCutoff": SOURCE_CUTOFF.isoformat().replace("+00:00", "Z"), "lastMonth": last_month, "lastMonthCoverage": round(coverage, 4), "horizonMonths": HORIZON, "minHistoryMonths": MIN_MONTHS, "methodNote": "Comparaison de trois modèles; évaluation glissante imbriquée avec nouvelle sélection du modèle à chaque origine. Fourchettes par erreur maximale passée, sans garantie de couverture. Le dernier mois est partiel et n'est pas corrigé.", "sections": entries}
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {sum(item['status'] != 'insufficient' for item in entries)} forecastable, {sum(item['status'] == 'insufficient' for item in entries)} insufficient")

    property_rows = markdown_rows("biens_immobiliers") or []
    preference_rows = markdown_rows("user_preferences") or []
    intent_rows = markdown_rows("intents") or []
    renting_ids = {row["id"] for row in intent_rows if row.get("code") == "location"}
    rental_offers = monthly(property_rows, predicate=lambda row: row.get("type_location") == "mois") if property_rows else None
    renting_intentions = monthly(preference_rows, predicate=lambda row: not row.get("deleted_at") and row.get("intent_id") in renting_ids) if preference_rows and renting_ids else None
    booking_payments = monthly(rows("payments"), predicate=lambda row: row.get("collection") == "reservations" and row.get("payment_status") == "successful")
    hotel_bookings = monthly(rows("pms_reservations"))
    reverse_searches = monthly(rows("reverse_searches"))
    match_rows = markdown_rows("alert_matches") or []
    alert_match_events = monthly(match_rows, date_key="notified_at") if match_rows else None
    moving_match_rows = markdown_rows("immo_relais_matches") or []
    moving_matches = monthly(moving_match_rows) if moving_match_rows else None
    for table, parsed in [
        ("biens_immobiliers", property_rows), ("user_preferences", preference_rows),
        ("intents", intent_rows), ("alert_matches", match_rows),
        ("immo_relais_matches", moving_match_rows),
    ]:
        if len(parsed) != tables[table]["row_count"]:
            raise ValueError(f"Incomplete Markdown parse for {table}: {len(parsed)} / {tables[table]['row_count']}")
    annual = [
        annual_entry("short_stays", "Courts séjours", "Séjour", "Demandes de réservation créées", "Demandes de séjour", "reservations.created_at", bookings, "Une demande n'est pas un séjour payé."),
        annual_entry("paid_stays", "Paiements de séjours", "Séjour", "Transactions réussies liées aux réservations", "Paiements réussis", "payments.created_at, collection=reservations, successful", booking_payments, "Nombre de transactions, pas de clients ni de nuits."),
        annual_entry("rental_supply", "Location immobilière", "Immobilier", "Nouvelles annonces de location mensuelle", "Offres à louer créées", "biens_immobiliers.created_at, type_location=mois", rental_offers, "Mesure l'offre créée, pas les baux signés; type de location observé à l'export."),
        annual_entry("property_visits", "Visites immobilières", "Immobilier", "Nouvelles demandes de visite", "Demandes de visite", "demandes_visites.created_at", visits, "Une demande ne garantit pas une visite terminée."),
        annual_entry("residence_supply", "Offre de séjour", "Séjour", "Nouvelles résidences enregistrées", "Résidences créées", "residences.created_at", residences, "Une résidence créée n'est pas forcément publiée ou disponible."),
        annual_entry("new_accounts", "Audience", "Audience", "Comptes créés chaque mois", "Nouveaux comptes", "users.created_at", new_accounts, "La création de compte ne mesure pas l'activation."),
        annual_entry("hotels", "Hôtellerie", "Séjour", "Réservations saisies dans le PMS", "Réservations hôtelières", "pms_reservations.created_at", hotel_bookings, "Périmètre PMS distinct de la marketplace. Les snapshots PMS ne sont pas additionnés : ils ne sont pas réconciliés avec les réservations uniques."),
        annual_entry("imatch_alerts", "iMatch · alertes", "iMatch", "Alertes immobilières créées", "Alertes créées", "alerts.created_at", alerts, "Les alertes ne sont pas des correspondances réussies."),
        annual_entry("imatch_matches", "iMatch · correspondances", "iMatch", "Correspondances d'alertes enregistrées", "Correspondances", "alert_matches.notified_at", alert_match_events, "Ne pas additionner ces correspondances aux alertes."),
        annual_entry("stay_searches", "Trouver un séjour", "Séjour", "Recherches inversées de séjour", "Recherches inversées", "reverse_searches.created_at", reverse_searches, "search_history est vide : aucune mesure des recherches générales."),
        annual_entry("renting_intentions", "Intention de louer", "Audience", "Préférences déclarées pour louer", "Intentions de louer", "user_preferences.created_at, intents.code=location", renting_intentions, "Une intention déclarée n'est pas une location réalisée."),
        annual_entry("moving_matches", "iMatch · déménagement", "iMatch", "Correspondances de relais immobilier", "Correspondances de déménagement", "immo_relais_matches.created_at", moving_matches, "Module distinct des correspondances d'alertes; historique trop court."),
    ]
    outlook = {
        "year": 2027, "sourceCutoff": output["sourceCutoff"], "lastMonthCoverage": output["lastMonthCoverage"],
        "method": "Sélection de trois modèles simples sur erreurs mensuelles passées; validation glissante imbriquée à un mois. La trajectoire 2027 extrapole le modèle retenu sans saisonnalité ni effet d'action; l'horizon annuel n'a pas de validation rétrospective.",
        "categories": annual,
    }
    OUTLOOK_OUTPUT.write_text(json.dumps(outlook, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTLOOK_OUTPUT}: {sum(item['annualTotal'] is not None for item in annual)} annual trajectories, {sum(item['annualTotal'] is None for item in annual)} unavailable")


if __name__ == "__main__":
    main()
