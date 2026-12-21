"""Summarise the frozen strategies and compare ticket sizes without the shortlist."""

import sys
import json
from itertools import combinations, groupby
from datetime import date
from collections import defaultdict
from math import prod
from pathlib import Path
import numpy as np


def identity(ticket):
    return (
        ticket["day"],
        ticket["market"],
        tuple(sorted(tuple(r[:3]) for r in ticket["legs"])),
    )


def size_test(rows):
    for day, batch in groupby(rows, key=lambda g: g["day"]):
        options = [g for g in batch if 110 <= g["prices"][0] <= 237]
        best = {}
        for size in (2, 3):
            for legs in combinations(options, size):
                cents = prod(g["prices"][0] for g in legs)
                if not 235 * 100 ** (size - 1) <= cents <= 260 * 100 ** (size - 1):
                    continue
                if len({t for g in legs for t in g["teams"]}) != size * 2:
                    continue
                p = prod(g["base"][0] for g in legs)
                if size not in best or p > best[size][0]:
                    best[size] = p, cents / 100**size, legs
        if len(best) == 2:
            for size, (p, odd, legs) in best.items():
                yield dict(
                    day=day,
                    season=legs[0]["year"],
                    market="O15",
                    builder="size",
                    band=size,
                    price=odd,
                    p=p,
                    won=all(sum(g["goals"]) >= 2 for g in legs),
                    legs=[
                        [g["league"], *g["teams"], *g["goals"], g["prices"][0] / 100]
                        for g in legs
                    ],
                )


def stats(rows):
    n = len(rows)
    weekly = defaultdict(lambda: [0, 0])
    bankroll = peak = dd = run = worst = 0
    for t in sorted(rows, key=lambda t: (t["day"], t["band"])):
        week = (date.fromisoformat(t["day"]).toordinal() - 1) // 7
        net = t["won"] * t["price"] - 1
        weekly[week][0] += net
        weekly[week][1] += 1
        bankroll += net
        peak = max(peak, bankroll)
        dd = max(dd, peak - bankroll)
        run = 0 if t["won"] else run + 1
        worst = max(worst, run)
    values = np.array(list(weekly.values()))
    draws = np.random.default_rng(42).integers(len(values), size=(2000, len(values)))
    sums = values[draws].sum(1)
    interval = np.quantile(sums[:, 0] / sums[:, 1], [0.025, 0.975])
    return dict(
        n=n,
        hits=sum(t["won"] for t in rows),
        net=bankroll,
        roi=bankroll / n,
        low=interval[0],
        high=interval[1],
        drawdown=dd,
        streak=worst,
        meanPrice=sum(t["price"] for t in rows) / n,
        meanP=sum(t["p"] for t in rows) / n,
    )


def summary(tickets):
    groups = defaultdict(list)
    for t in tickets:
        key = t["market"], t["builder"]
        for band in [t["band"], "all"] if t["builder"] != "size" else [t["band"]]:
            for season in ["all", t["season"]]:
                groups[(*key, band, season)].append(t)
    return [
        dict(market=m, builder=b, band=k, season=y, **stats(rows))
        for (m, b, k, y), rows in sorted(groups.items(), key=lambda item: str(item[0]))
    ]


if __name__ == "__main__":
    data = json.loads(Path(sys.argv[1]).read_text())
    rows = data["tickets"]
    main = [t for t in rows if t["builder"] != "size"]
    data["info"]["unique"] = len(set(map(identity, main)))
    data["info"]["tickets"] = len(main)
    data["info"]["uniqueIncludingSizeTest"] = len(set(map(identity, rows)))
    data["info"]["summary"] = summary(rows)
    print(json.dumps(data["info"], indent=2, allow_nan=False))
