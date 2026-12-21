"""Season-forward reliability test for single and mixed goal markets."""

import json
import sys
from collections import Counter
from itertools import combinations, groupby, product
from math import prod
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit, logit

from combo_study import MARKETS, features, labels, load, train
from evaluate import comparison, net, week

DIVISIONS = {"E0", "D1", "SP1", "F1", "I1"}
BANDS = ((2, 2.5), (2.5, 3), (3, 4))


def fit(prior, i):
    p = np.array([g["rich"][i] for g in prior])
    y = np.array([labels(g)[i] for g in prior])
    offset = logit(p)
    x = np.column_stack((np.ones(len(p)), offset - offset.mean()))

    def loss(w):
        z = offset + x @ w
        return (
            np.logaddexp(0, z).sum() - y @ z + 50 * (w @ w),
            x.T @ (expit(z) - y) + 100 * w,
        )

    result = minimize(loss, np.zeros(2), jac=True, method="BFGS")
    if not result.success:
        raise ValueError(result.message)
    return [float(result.x[0] - offset.mean() * result.x[1]), float(1 + result.x[1])]


def select(games, collect=None):
    best = [{} for _ in BANDS]
    for size in (2, 3):
        for rows in combinations(games, size):
            if len({(g["league"], t) for g in rows for t in g["teams"]}) != 2 * size:
                continue
            markets = [
                [i for i, price in enumerate(g["prices"]) if price >= 110] for g in rows
            ]
            for picks in product(*markets):
                legs = list(zip(rows, picks))
                cents = prod(g["prices"][i] for g, i in legs)
                if not 2 * 100**size <= cents <= 4 * 100**size:
                    continue
                odd = cents / 100**size
                band = 0 if odd < 2.5 else 1 if odd < 3 else 2
                distance = abs(odd - sum(BANDS[band]) / 2)
                ids = tuple((g["league"], *g["teams"], MARKETS[i]) for g, i in legs)
                kind = "mixed" if len(set(picks)) > 1 else MARKETS[picks[0]]
                for model in ("rich", "corrected"):
                    p = prod(g[model][i] for g, i in legs)
                    rank = (-p, distance, ids)
                    if collect and kind == "mixed" and model == "corrected":
                        collect(band, rank, odd, legs)
                    for policy in (kind, "open"):
                        key = policy + "_" + model
                        if key not in best[band] or rank < best[band][key][0]:
                            ticket = dict(
                                ids=ids,
                                odd=odd,
                                p=p,
                                kind=kind,
                                won=all(labels(g)[i] for g, i in legs),
                            )
                            best[band][key] = rank, ticket
    return [{k: t for k, (_, t) in b.items()} for b in best]


def metrics(p, y):
    if not p:
        return None
    return dict(
        n=len(p),
        predicted=np.mean(p),
        observed=np.mean(y),
        brier=np.mean((np.array(p) - np.array(y)) ** 2),
    )


def score(games, i):
    y = [labels(g)[i] for g in games]
    raw, corrected = ([g[key][i] for g in games] for key in ("rich", "corrected"))
    idx = np.unique([week(g["day"]) for g in games], return_inverse=True)[1]
    n = np.bincount(idx)
    delta = (np.array(corrected) - y) ** 2 - (np.array(raw) - y) ** 2
    totals = np.bincount(idx, weights=delta)
    draws = np.random.default_rng(42).integers(len(n), size=(2000, len(n)))
    return dict(
        raw=metrics(raw, y),
        corrected=metrics(corrected, y),
        brierDeltaInterval=np.quantile(
            totals[draws].sum(1) / n[draws].sum(1), [0.025, 0.975]
        ).tolist(),
    )


def summary(days):
    def stats(key):
        tickets = [d[key] for _, d in days if key in d]
        if not tickets:
            return dict(n=0)
        return dict(
            **metrics([t["p"] for t in tickets], [t["won"] for t in tickets]),
            wins=sum(t["won"] for t in tickets),
            roi=np.mean([net(t) for t in tickets]),
            netPerDay=sum(net(t) for t in tickets) / len(days),
            stressRoi=np.mean(
                [t["won"] * t["odd"] * 0.99 ** len(t["ids"]) - 1 for t in tickets]
            ),
            types=dict(Counter(t["kind"] for t in tickets))
        )

    def compare(a, b, common=False):
        return comparison(
            [
                (day, d.get(a), d.get(b))
                for day, d in days
                if not common or a in d and b in d
            ]
        )

    return dict(
        days=len(days),
        policies={k: stats(k) for k in sorted({k for _, d in days for k in d})},
        mixedCorrection=compare("mixed_rich", "mixed_corrected"),
        mixedVsOver15=compare("O15_rich", "mixed_rich", True),
        openVsOver15=compare("O15_rich", "open_rich", True),
        openCorrection=compare("open_rich", "open_corrected"),
    )


def run(folder, prices, on_day=None):
    games, _, manifest = load(folder, prices, footystats_over25=True)
    manifest["fstats.csv"] = manifest.pop(prices.name)
    reference = Path(__file__).resolve().parents[2] / "docs/m3/combo-study.json"
    if manifest != json.loads(reference.read_text())["manifest"]:
        raise ValueError("Source archive differs")
    rows = list(features(games))
    training = train(rows, True)
    pool = [g for g in rows if g["league"] in DIVISIONS and g["year"] >= 23]
    result = {}
    all_days = [[] for _ in BANDS]
    test = []
    for year in (24, 25):
        prior = [g for g in pool if g["year"] < year]
        parameters = [fit(prior, i) for i in range(3)]
        current = [g for g in pool if g["year"] == year and g["day"] <= "2026-03-07"]
        test.extend(current)
        for g in current:
            g["corrected"] = [
                float(expit(a + b * logit(p)))
                for p, (a, b) in zip(g["rich"], parameters)
            ]
        year_days = [[] for _ in BANDS]
        for day, batch in groupby(current, lambda g: g["day"]):
            available = [g for g in batch if any(g["prices"])]
            choices_by_band = select(available, on_day(day, year) if on_day else None)
            for i, choices in enumerate(choices_by_band):
                if choices:
                    year_days[i].append((day, choices))
                    all_days[i].append((day, choices))
        result[year] = dict(
            parameters=parameters,
            trainingGames=len(prior),
            bands=[summary(days) for days in year_days],
        )
    return dict(
        training=training,
        years=result,
        bounds=BANDS,
        priced={
            m: sum(bool(g["prices"][i]) for g in test) for i, m in enumerate(MARKETS)
        },
        markets={m: score(test, i) for i, m in enumerate(MARKETS)},
        bands=[summary(days) for days in all_days],
    )


if __name__ == "__main__":
    print(
        json.dumps(run(Path(sys.argv[1]), Path(sys.argv[2])), indent=2, allow_nan=False)
    )
