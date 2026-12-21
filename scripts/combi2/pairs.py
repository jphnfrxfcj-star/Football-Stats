"""Two-match weekend tickets across leagues. Keep W10 and W13 as controls."""

import json
import sys
from pathlib import Path
from math import prod

from composition import select, net
from market import fair, pick
from selection import interval
from weekend import stats, weekend_games


def pairs(games):
    options = []
    for j, g in enumerate(games):
        for i, price in enumerate(g["prices"]):
            q = fair(price, g["opposite"][i])
            if q is not None:
                p = g["p"][i]
                options.append((j, i, price, (p, (p + q) / 2)))

    def choose(pool, model=0, accept=None):
        return pick(games, pool, model, maximum=2, distinct=True, accept=accept)

    def narrow(ids):
        return prod(games[j]["prices"][i] for j, i in ids) <= 22500

    blended = {(j, i): values[1] for j, i, _, values in options}
    base = choose(options)
    screened = []
    for ticket in base:
        p = prod(blended[key] for key in ticket["ids"])
        if p * ticket["odd"] > 1.05:
            screened.append(dict(ticket, p=p))
    return dict(
        W15=base,
        W16=choose(options, 1),
        W17=choose([r for r in options if r[1] == 0]),
        W18=choose(options, accept=narrow),
        W19=screened,
    )


def summarize(rows):
    results = {}
    for name in rows[0]:
        result = stats([r[name] for r in rows])
        for ref in ("W10", "W13", "W15"):
            result["intervalVs" + ref] = interval(
                [net(r[name]) - net(r[ref]) for r in rows]
            )
            result["sameSetAs" + ref] = sum(
                {t["ids"] for t in r[name]} == {t["ids"] for t in r[ref]} for r in rows
            )
        results[name] = result
    return results


def evaluate(data):
    seasons = {24: [], 25: []}
    for year, _, games in data:
        if year not in seasons:
            continue
        controls = select(games)
        seasons[year].append(
            dict(W10=controls["W10"], W13=controls["W13"], **pairs(games))
        )
    rows = seasons[24] + seasons[25]
    result = summarize(rows)
    previous = json.loads(
        (
            Path(__file__).resolve().parents[2] / "docs/combi2/samenstelling.json"
        ).read_text()
    )
    for name in ("W10", "W13"):
        for key in ("tickets", "ranks", "net", "weeks", "profitable", "allLost"):
            if result[name][key] != previous["all"][name][key]:
                raise ValueError(f"{name} mismatch: {key}")
    return dict(all=result, years={y: summarize(s) for y, s in seasons.items()})


if __name__ == "__main__":
    print(
        json.dumps(
            evaluate(weekend_games(Path(sys.argv[1]), Path(sys.argv[2]))),
            indent=2,
            allow_nan=False,
        )
    )
