"""Forward weekend comparisons of model and two-sided market probabilities."""

import json
import sys
from itertools import combinations, product
from pathlib import Path

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit, logit
from combo_study import labels
from mixed import DIVISIONS
from weekend import stats, weekend_games
from selection import interval

POLICIES = ("W2", "market", "W6", "W7", "W8", "W9")


def fair(price, opposite):
    if not price or opposite <= 1 or not np.isfinite(opposite):
        return None
    return opposite / (opposite + price / 100)


def features(g, i, q):
    gap = logit(g["p"][i]) - logit(q)
    return [1, gap, logit(q), *[gap * (g["league"] == d) for d in sorted(DIVISIONS)]]


def fit(prior, i, local):
    rows = []
    for g in prior:
        q = fair(g["prices"][i], g["opposite"][i])
        if q is not None:
            rows.append((features(g, i, q), logit(q), labels(g)[i]))
    x, offset, y = map(np.asarray, zip(*rows))
    if not local:
        x = x[:, :3]

    def objective(w):
        z = offset + x @ w
        return (
            np.logaddexp(0, z).sum() - y @ z + 10 * (w @ w),
            x.T @ (expit(z) - y) + 20 * w,
        )

    result = minimize(objective, np.zeros(x.shape[1]), jac=True, method="BFGS")
    if not result.success:
        raise ValueError(result.message)
    return result.x


def predictions(g, i, models):
    p = g["p"][i]
    q = fair(g["prices"][i], g["opposite"][i])
    if q is None:
        return None
    x = features(g, i, q)
    learned = [float(expit(logit(q) + x[: len(w)] @ w)) for w in models[i]]
    return (p, q, (p + q) / 2, p if p - 100 / g["prices"][i] < 0.10 else 0, *learned)


def choose(games, models, errors):
    options = []
    for j, g in enumerate(games):
        for i, price in enumerate(g["prices"]):
            if not price:
                continue
            values = predictions(g, i, models)
            if values is None:
                continue
            y = labels(g)[i]
            errors.append((i, y, values))
            options.append((j, i, price, values))
    return [pick(games, options, k) for k in range(len(POLICIES))]


def pick(games, options, k, *, minimum=2, maximum=3, distinct=False, accept=None):
    ordered = sorted((r for r in options if r[3][k] > 0), key=lambda r: -r[3][k])
    picks = []
    excluded = set()
    for _ in range(2):
        best = None

        def visit(start, ids, teams, cents, p):
            nonlocal best
            if len(ids) >= minimum and cents >= 2 * 100 ** len(ids):
                odd = cents / 100 ** len(ids)
                rank = (-p, -odd, tuple(sorted(ids)))
                if accept is not None and not accept(ids):
                    return
                if best is None or rank < best:
                    best = rank
                return
            if len(ids) == maximum:
                return
            for pos in range(start, len(ordered)):
                j, i, price, values = ordered[pos]
                probability = p * values[k]
                if best and probability < -best[0] - 1e-14:
                    break
                if j in excluded or cents * price > 4 * 100 ** (len(ids) + 1):
                    continue
                if distinct and any(
                    games[h]["league"] == games[j]["league"] for h, _ in ids
                ):
                    continue
                clubs = {(games[j]["league"], t) for t in games[j]["teams"]}
                if not teams & clubs:
                    visit(
                        pos + 1,
                        ids + [(j, i)],
                        teams | clubs,
                        cents * price,
                        probability,
                    )

        visit(0, [], set(), 1, 1)
        if best is None:
            break
        neg_p, neg_odd, ids = best
        excluded.update(j for j, i in ids)
        picks.append(
            dict(
                ids=ids,
                p=-neg_p,
                odd=-neg_odd,
                won=all(labels(games[j])[i] for j, i in ids),
            )
        )
    return picks


def report(rows):
    out = {}
    profits = lambda tickets: sum(t["odd"] * t["won"] - 1 for t in tickets)
    for k, name in enumerate(POLICIES):
        result = stats([r[k] for r in rows])
        result["deltaVsW2"] = interval([profits(r[k]) - profits(r[0]) for r in rows])
        result["sameFirst"] = sum(
            bool(r[k] and r[0] and r[k][0]["ids"] == r[0][0]["ids"]) for r in rows
        )
        out[name] = result
    return out


def evaluate(data):
    all_rows = []
    seasons = {}
    errors = []
    for year in (24, 25):
        prior = [g for y, d, games in data if y < year for g in games]
        models = [[fit(prior, i, local) for local in (False, True)] for i in range(3)]
        rows = [choose(games, models, errors) for y, d, games in data if y == year]
        seasons[year] = report(rows)
        all_rows.extend(rows)
    brier = {}
    for i in range(3):
        brier[i] = {
            name: np.mean(
                [(v[k] - y) ** 2 for m, y, v in errors if i == m and v[k] > 0]
            )
            for k, name in enumerate(POLICIES)
            if name != "W7"
        }
    available = sum(
        bool(price)
        for y, _, games in data
        if y >= 24
        for g in games
        for price in g["prices"]
    )
    return dict(
        all=report(all_rows),
        years=seasons,
        brier=brier,
        paired=len(errors),
        missing=available - len(errors),
    )


if __name__ == "__main__":
    data = list(weekend_games(Path(sys.argv[1]), Path(sys.argv[2]), (23, 24, 25)))
    print(json.dumps(evaluate(data), indent=2, allow_nan=False))
