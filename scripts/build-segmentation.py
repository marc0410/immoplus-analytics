#!/usr/bin/env python3
"""Build anonymous segmentation aggregates from the sibling db Markdown export.

Usage: python3 scripts/build-segmentation.py [path/to/export_raw_db_md]
"""
import collections
import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "db" / "export_raw_db_md"
OUTPUT = ROOT / "public" / "segmentation-data.json"


def rows(table):
    path = SOURCE / f"{table}.md"
    with path.open(encoding="utf-8") as stream:
        columns = None
        for line in stream:
            if not line.startswith("| "):
                continue
            cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
            if columns is None:
                columns = cells
            elif cells[0] != "---":
                if len(cells) != len(columns):
                    raise ValueError(f"Malformed row in {path.name}")
                yield dict(zip(columns, cells))


def ranked(counter):
    return [{"label": key, "count": value} for key, value in sorted(counter.items(), key=lambda item: (-item[1], item[0]))]


def band(value):
    score = int(value or 0)
    return "0–24" if score < 25 else "25–49" if score < 50 else "50–74" if score < 75 else "75–100"


def main():
    intents = {row["id"]: row["name"] for row in rows("intents")}
    cities = {row["id"]: row["name"] for row in rows("villes") if not row.get("deleted_at")}
    communes = {row["id"]: (row["name"], cities.get(row["ville_id"], "Ville inconnue")) for row in rows("communes") if not row.get("deleted_at")}
    preferences = {row["id"]: row for row in rows("user_preferences") if not row.get("deleted_at")}
    intent_counts = collections.Counter(intents.get(row["intent_id"], "Non renseignée") for row in preferences.values())
    city_pairs = collections.defaultdict(set)
    commune_pairs = collections.defaultdict(set)
    linked = set()
    locality_rows = 0
    for row in rows("user_preference_communes"):
        pref = preferences.get(row["user_preference_id"])
        locality = communes.get(row["commune_id"])
        if not pref or not locality:
            continue
        locality_rows += 1
        preference_id = row["user_preference_id"]
        linked.add(preference_id)
        intent = intents.get(pref["intent_id"], "Non renseignée")
        commune, city = locality
        city_pairs[(intent, city)].add(preference_id)
        commune_pairs[(intent, city, commune)].add(preference_id)

    pros = list(rows("pro_certifications"))
    pro_status = collections.Counter(row["status"] or "Non renseigné" for row in pros)
    pro_bands = collections.Counter(band(row["score_total"]) for row in pros)
    pro_components = ["score_informations", "score_reservations", "score_avis", "score_fiabilite"]
    component_means = {key: round(sum(float(row[key] or 0) for row in pros) / len(pros), 1) for key in pro_components}
    missing_info = collections.Counter()
    for row in pros:
        detail = json.loads(row["detail_informations"] or "{}")
        for key, value in detail.items():
            if value == 0:
                missing_info[key] += 1

    clients = list(rows("client_scores"))
    client_badges = collections.Counter(row["badge"] or "Non renseigné" for row in clients)
    client_segments = collections.Counter(row["segment_fidelite"] or "Non renseigné" for row in clients)
    client_risks = collections.Counter(row["risque_niveau"] or "Non renseigné" for row in clients)
    client_bands = collections.Counter(band(row["score_global"]) for row in clients)
    segment_risk = collections.Counter((row["segment_fidelite"] or "Non renseigné", row["risque_niveau"] or "Non renseigné") for row in clients)
    recurrent = sum(row["client_recurrent"].lower() in ("1", "true") for row in clients)
    with_reservation = sum(int(row["nombre_reservations_distinctes"] or 0) > 0 for row in clients)

    output = {
        "source": "Export brut du 30 novembre 2026, tables user_preferences, user_preference_communes, intents, communes, villes, pro_certifications et client_scores",
        "preferences": {
            "total": len(preferences), "with_locality": len(linked), "locality_links": locality_rows,
            "intents": ranked(intent_counts),
            "cities": [{"intent": intent, "city": city, "count": len(ids)} for (intent, city), ids in sorted(city_pairs.items())],
            "communes": [{"intent": intent, "city": city, "commune": commune, "count": len(ids)} for (intent, city, commune), ids in sorted(commune_pairs.items())],
        },
        "professionals": {
            "total": len(pros), "status": ranked(pro_status), "score_bands": ranked(pro_bands),
            "average_components": component_means, "zero_information_components": ranked(missing_info),
        },
        "clients": {
            "total": len(clients), "badges": ranked(client_badges), "segments": ranked(client_segments),
            "risks": ranked(client_risks), "score_bands": ranked(client_bands),
            "segment_risk": [{"segment": segment, "risk": risk, "count": count} for (segment, risk), count in sorted(segment_risk.items())],
            "recurrent": recurrent, "with_reservation": with_reservation,
        },
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {len(preferences)} preferences, {len(pros)} certifications, {len(clients)} client scores")


if __name__ == "__main__":
    main()
