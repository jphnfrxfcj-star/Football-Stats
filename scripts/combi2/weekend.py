"""Friday-to-Monday, frozen history, one to three disjoint tickets."""

import json
import sys
from collections import Counter
from datetime import date, timedelta
from itertools import combinations, groupby, product
from math import prod
from pathlib import Path

import numpy as np
from scipy.special import expit, logit

from combo_study import features, labels, load, train
from mixed import DIVISIONS, fit


def friday(day):
    delta = (day.weekday() - 4) % 7
    return day - timedelta(days=delta) if delta <= 3 else None


def batch_key(game):
    day = date.fromisoformat(game["day"])
    return (friday(day) or day) if game["year"] >= 23 else day


def rank(ticket):
    return -ticket["p"], -ticket["odd"], ticket["ids"]


def candidates(games):
    best = {}
    choices = [
        [(i, price, g["p"][i]) for i, price in enumerate(g["prices"]) if price >= 110]
        for g in games
    ]
    for size in (2, 3):
        for ids in combinations(range(len(games)), size):
            if (
                len({(games[j]["league"], t) for j in ids for t in games[j]["teams"]})
                < 2 * size
            ):
                continue
            mask = sum(1 << j for j in ids)
            for picks in product(*(choices[j] for j in ids)):
                cents = prod(x[1] for x in picks)
                if not 2 * 100**size <= cents <= 4 * 100**size:
                    continue
                odd = cents / 100**size
                p = prod(x[2] for x in picks)
                key = (mask, p * odd > 1)
                ticket = dict(
                    mask=mask,
                    ids=tuple((j, x[0]) for j, x in zip(ids, picks)),
                    odd=odd,
                    p=p,
                )
                if key not in best or rank(ticket) < rank(best[key]):
                    best[key] = ticket
    return sorted(best.values(), key=rank)


def greedy(options, positive=False):
    used = 0
    picks = []
    for t in options:
        if used & t["mask"] or (positive and t["p"] * t["odd"] <= 1):
            continue
        picks.append(t)
        used |= t["mask"]
        if len(picks) == 3:
            break
    return picks


def joint(options):
    # For identical fixture sets only the highest probability can improve the sum.
    unique = {}
    for ticket in options:
        unique.setdefault(ticket["mask"], ticket)
    rows = list(unique.values())
    for count in (3, 2, 1):
        best = []
        score = -1

        def search(start, used, picks, total):
            nonlocal best, score
            left = count - len(picks)
            for j in range(start, len(rows)):
                t = rows[j]
                if total + left * t["p"] < score - 1e-14:
                    break
                if used & t["mask"]:
                    continue
                value = total + t["p"]
                if left == 1:
                    if value > score:
                        best, score = picks + [t], value
                    break
                search(j + 1, used | t["mask"], picks + [t], value)

        search(0, 0, [], 0)
        if best:
            return best
    return []


def simulate(games):
    options = candidates(games)
    first = greedy(options)
    policies = [first[:1], first[:2], first, greedy(options, True), joint(options)]
    for t in options:
        t["won"] = all(labels(games[j])[i] for j, i in t["ids"])
    return policies


def stats(series):
    played = [tickets for tickets in series if tickets]
    all_tickets = [t for tickets in played for t in tickets]
    profits = [sum(t["odd"] * t["won"] - 1 for t in tickets) for tickets in series]
    cumulative = np.cumsum([0] + profits)
    longest = run = 0
    for value in profits:
        run = run + 1 if value < -1e-10 else 0
        longest = max(run, longest)

    def summary(tickets):
        if not tickets:
            return None
        return dict(
            n=len(tickets),
            wins=sum(t["won"] for t in tickets),
            odd=np.mean([t["odd"] for t in tickets]),
            p=np.mean([t["p"] for t in tickets]),
            roi=np.mean([t["odd"] * t["won"] - 1 for t in tickets]),
            stress=np.mean(
                [t["odd"] * 0.99 ** len(t["ids"]) * t["won"] - 1 for t in tickets]
            ),
        )

    return dict(
        weeks=len(series),
        played=len(played),
        sizes=dict(Counter(map(len, series))),
        profitable=sum(v > 1e-10 for v in profits),
        negative=sum(v < -1e-10 for v in profits),
        allLost=sum(not any(t["won"] for t in tickets) for tickets in played),
        net=sum(profits),
        longest=longest,
        drawdown=float(max(np.maximum.accumulate(cumulative) - cumulative)),
        tickets=summary(all_tickets),
        ranks=[summary([r[i] for r in played if len(r) > i]) for i in range(3)],
    )


def compare(rows):
    results = {f"W{i+1}": stats([r[i] for r in rows]) for i in range(5)}
    net = np.array(
        [[sum(t["odd"] * t["won"] - 1 for t in tickets) for tickets in r] for r in rows]
    )
    draws = np.random.default_rng(42).integers(len(rows), size=(5000, len(rows)))
    for i, ref in [(1, 0), (2, 0), (3, 0), (4, 2)]:
        results[f"W{i+1}"]["deltaVsW" + str(ref + 1)] = np.quantile(
            (net[:, i] - net[:, ref])[draws].mean(1), [0.025, 0.975]
        ).tolist()
    return results


def weekend_games(folder, prices, years=(24, 25)):
    games, _, manifest = load(folder, prices, footystats_over25=True)
    manifest["fstats.csv"] = manifest.pop(prices.name)
    reference = Path(__file__).resolve().parents[2] / "docs/m3/combo-study.json"
    if manifest != json.loads(reference.read_text())["manifest"]:
        raise ValueError("archive differs")
    rows = list(features(games, batch_key=batch_key))
    train(rows, True)
    pool = [g for g in rows if g["league"] in DIVISIONS and g["year"] >= 23]
    for year in years:
        prior = [g for g in pool if g["year"] < year]
        params = [fit(prior, i) for i in range(3)] if prior else [(0, 1)] * 3
        current = [
            g
            for g in pool
            if g["year"] == year
            and friday(date.fromisoformat(g["day"]))
            and g["day"] <= "2026-03-02"
        ]
        for g in current:
            g["p"] = [
                float(expit(a + b * logit(p))) for p, (a, b) in zip(g["rich"], params)
            ]
        for day, batch in groupby(current, key=batch_key):
            yield year, day, [g for g in batch if any(g["prices"])]


def run(folder, prices):
    by_year = {}
    for year, _, games in weekend_games(folder, prices):
        by_year.setdefault(year, []).append(simulate(games))
    weekends = sum(by_year.values(), [])
    return dict(
        all=compare(weekends),
        byYear={y: compare(r) for y, r in by_year.items()},
        changed=sum(
            {t["ids"] for t in r[2]} != {t["ids"] for t in r[4]} for r in weekends
        ),
    )


if __name__ == "__main__":
    print(
        json.dumps(run(Path(sys.argv[1]), Path(sys.argv[2])), indent=2, allow_nan=False)
    )
