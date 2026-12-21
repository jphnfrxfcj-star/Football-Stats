"""Offline selection. Results enter only after tickets have been selected."""

import json
import sys
from itertools import combinations, groupby
from math import prod
from decimal import Decimal
from datetime import datetime


def select(rows, models, threshold):
    options = sorted(
        (
            r
            for r in rows
            if r["odd"] >= 1.10
            and r["rate"] >= threshold
            and all(r[m] is not None and 0 < r[m] < 1 for m in models)
        ),
        key=lambda r: (r["division"], r["home"], r["away"]),
    )
    best = {}
    for size in range(2, 7):
        for legs in combinations(options, size):
            if len({r[t] for r in legs for t in ("home", "away")}) != size * 2:
                continue
            price = prod(Decimal(str(r["odd"])) for r in legs)
            if not 2 <= price <= 4:
                continue
            band = (
                "2–2,5" if price < Decimal("2.5") else "2,5–3" if price < 3 else "3–4"
            )
            for model in models:
                probability = prod(r[model] for r in legs)
                value = probability * float(price)
                key = (model, band)
                if key not in best or value > best[key]["value"]:
                    best[key] = dict(
                        model=model,
                        band=band,
                        price=float(price),
                        probability=probability,
                        value=value,
                        legs=legs,
                    )
    return list(best.values())


def run(rows, models, threshold, goals, scores):
    tickets = []
    for day, batch in groupby(
        sorted(rows, key=lambda r: r["date"]), key=lambda r: r["date"]
    ):
        for ticket in select(list(batch), models, threshold):
            legs = ticket["legs"]
            results = [scores(r) for r in legs]
            if any(not all(isinstance(v, int) and v >= 0 for v in s) for s in results):
                raise ValueError(day)
            ticket.update(
                date=day, scores=results, won=all(sum(s) >= goals for s in results)
            )
            tickets.append(ticket)
    return sorted(tickets, key=lambda t: (t["date"], t["model"], t["price"]))


def settle(r, fixtures):
    f = fixtures[r["id"]]
    if (
        f["status"] != "finished"
        or datetime.fromisoformat(r["kickoff"]) != datetime.fromisoformat(f["kickoff"])
        or any(f[k]["name"] != r[k] for k in ("home", "away"))
    ):
        raise ValueError(r["id"])
    return [f["homeGoals"], f["awayGoals"]]


if __name__ == "__main__":

    def load(file):
        with open(file) as source:
            return json.load(source)

    fixtures = {f["id"]: f for file in sys.argv[3:] for f in load(file)}
    short = run(
        load(sys.argv[1]), ["pro", "candidate"], 6, 2, lambda r: settle(r, fixtures)
    )
    long = run(load(sys.argv[2]), ["pro", "basis"], 5, 3, lambda r: r["score"])
    print(json.dumps({"over15": short, "over25": long}, allow_nan=False))
