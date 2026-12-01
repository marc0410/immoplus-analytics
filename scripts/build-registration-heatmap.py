#!/usr/bin/env python3
"""Aggregate account creation by current role, month, weekday and recorded hour.

Usage: python3 scripts/build-registration-heatmap.py [path/to/export_raw_db_md]
"""

import collections
import datetime
import json
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / "db" / "export_raw_db_md"
OUTPUT = ROOT / "public" / "registration-heatmap.json"
PROFILES = {"customer", "pro_particulier", "pro_entreprise"}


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


def export_stamp():
    with (SOURCE / "users.md").open(encoding="utf-8") as stream:
        for line in stream:
            if line.startswith("*Généré le "):
                return line.removeprefix("*Généré le ").strip().strip("*")
    raise ValueError("Date de génération absente de users.md")


def main():
    roles = {row["id"]: row["name"] for row in rows("roles")}
    counts = collections.Counter()
    cells = collections.Counter()
    excluded = 0
    missing_date = 0
    deleted = 0
    for row in rows("users"):
        role = roles.get(row["role_id"])
        if role not in PROFILES:
            excluded += 1
            continue
        if not row["created_at"]:
            missing_date += 1
            continue
        try:
            created = datetime.datetime.strptime(row["created_at"][:19], "%Y-%m-%d %H:%M:%S")
        except ValueError:
            missing_date += 1
            continue
        counts[role] += 1
        cells[(role, created.strftime("%Y-%m"), created.weekday(), created.hour)] += 1
        if row["deleted_at"]:
            deleted += 1

    months = sorted({month for _, month, _, _ in cells})
    profile_order = ["customer", "pro_particulier", "pro_entreprise"]
    output = {
        "source": f"Export brut MySQL du {export_stamp()}",
        "profiles": [{"role": role, "count": counts[role]} for role in profile_order],
        "months": months,
        "excluded_internal_roles": excluded,
        "missing_creation_date": missing_date,
        "deleted_accounts_included": deleted,
        "cells": [
            [profile_order.index(role), months.index(month), weekday, hour, count]
            for (role, month, weekday, hour), count in sorted(cells.items())
        ],
    }
    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUTPUT}: {sum(counts.values())} client and pro accounts, {len(cells)} aggregate cells")


if __name__ == "__main__":
    main()
