"""Composition controls on the frozen W2 and W6 weekend samples."""

import json
import sys
from collections import Counter
from pathlib import Path

from market import fair, pick
from selection import interval
from weekend import stats, weekend_games


def select(games):
    options = []
    for j, g in enumerate(games):
        for i, price in enumerate(g["prices"]):
            q = fair(price, g["opposite"][i])
            if q is None:
                continue
            p = g["p"][i]
            options.append((j, i, price, (p, (p + q) / 2, min(p, q))))

    def strong_pair(ids):
        return any(
            games[j]["p"][i] >= 0.8
            and games[j]["prices"][i] <= 135
            and games[h]["prices"][m] >= 160
            for (j, i), (h, m) in (ids, ids[::-1])
        )

    return dict(
        W2=pick(games, options, 0),
        W6=pick(games, options, 1),
        W10=pick(games, options, 0, maximum=2),
        W11=pick(games, options, 0, minimum=3),
        W12=pick(games, options, 0, maximum=2, accept=strong_pair),
        W13=pick(games, options, 0, distinct=True),
        W14=pick(games, options, 2),
    )


def net(tickets):
    return sum(t["odd"] * t["won"] - 1 for t in tickets)


def report(rows):
    results = {}
    for name in rows[0]:
        series = [r[name] for r in rows]
        result = stats(series)
        result["lengths"] = dict(Counter(len(t["ids"]) for s in series for t in s))
        for ref in ("W2", "W6"):
            result["intervalVs" + ref] = interval(
                [net(r[name]) - net(r[ref]) for r in rows]
            )
            result["sameFirstAs" + ref] = sum(
                bool(r[name] and r[ref] and r[name][0]["ids"] == r[ref][0]["ids"])
                for r in rows
            )
        results[name] = result
    return results


def evaluate(data):
    seasons = {24: [], 25: []}
    for year, day, games in data:
        if year in seasons:
            seasons[year].append(select(games))
    rows = seasons[24] + seasons[25]
    result = report(rows)
    previous = json.loads(
        (Path(__file__).resolve().parents[2] / "docs/combi2/markt.json").read_text()
    )
    for name in ("W2", "W6"):
        for key in ("tickets", "ranks", "net", "weeks", "profitable", "allLost"):
            if result[name][key] != previous["all"][name][key]:
                raise ValueError(f"{name} mismatch: {key}")
    common = [r for r in rows if all(len(ts) == 2 for ts in r.values())]
    return dict(
        all=result,
        years={y: report(r) for y, r in seasons.items()},
        equal=report(common) if common else None,
    )


if __name__ == "__main__":
    print(
        json.dumps(
            evaluate(weekend_games(Path(sys.argv[1]), Path(sys.argv[2]))),
            indent=2,
            allow_nan=False,
        )
    )
