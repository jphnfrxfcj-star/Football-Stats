"""Forward evaluation of Over 1.5 thresholds and a learned form correction."""

import json
import sys
from pathlib import Path

import numpy as np
from collections import defaultdict
from scipy.optimize import minimize
from scipy.special import expit, logit

from evaluate import comparison, make_ticket, net, summarize, tickets, week

THRESHOLDS = (5, 4, 3)


def paired(g):
    return g["candidateSource"] == "quality" and g["minimumHits"] is not None


def fit(days):
    # Fixed penalty. Only grades against the same frozen quality candidate.
    games = [g for d in days for g in d["fixtures"] if paired(g)]
    x = np.array([[1, g["minimumHits"] - 4] for g in games])
    offset = logit([g["candidate"] for g in games])
    y = np.array([g["y"] for g in games])

    def loss(w):
        z = offset + x @ w
        return (
            np.logaddexp(0, z).sum() - y @ z + 50 * (w @ w),
            x.T @ (expit(z) - y) + 100 * w,
        )

    result = minimize(loss, np.zeros(2), jac=True, method="BFGS")
    if not result.success:
        raise ValueError(result.message)
    return result.x


def adjust(g, weights):
    if not paired(g):
        return g["candidate"]
    return float(
        expit(logit(g["candidate"]) + weights[0] + weights[1] * (g["minimumHits"] - 4))
    )


def choose(day, weights):
    best = {}
    fixtures = []
    for g in day["fixtures"]:
        hits = g["minimumHits"]
        if (hits == 5) != g["eligible"]:
            raise ValueError("Historical filter differs from production")
        if hits is not None and hits >= min(THRESHOLDS) and g["candidate"] is not None:
            fixtures.append(dict(g, eligible=True, adjusted=adjust(g, weights)))
    for legs, odd in tickets(fixtures):
        if odd >= 2.5:
            continue
        hits = min(g["minimumHits"] for g in legs)
        ids = tuple(g["id"] for g in legs)
        for key in ("candidate", "adjusted"):
            p = 1
            for g in legs:
                p *= g[key]
            rank = (-p, abs(odd - 2.25), ids)
            for threshold in THRESHOLDS:
                if hits < threshold:
                    continue
                name = (threshold, key)
                if name not in best or rank < best[name][0]:
                    best[name] = rank, make_ticket(legs, odd)
    return {k: v[1] for k, v in best.items()}


def evaluate(days):
    weekly = defaultdict(list)
    prior, results, seasons, errors = [], [], {}, []
    for year in sorted({d["year"] for d in days}):
        rows = [d for d in days if d["year"] == year]
        weights = fit(prior) if prior else np.zeros(2)
        profits = {
            h: sum(net(row.get((h, "candidate"))) for row in results)
            for h in THRESHOLDS
        }
        threshold = max(THRESHOLDS, key=profits.get)
        if prior:
            seasons[year] = dict(
                threshold=threshold, trainingNet=profits, weights=weights.tolist()
            )
        for day in rows:
            choices = choose(day, weights)
            choices["date"] = day["date"]
            choices["year"] = year
            if prior:
                choices["selected"] = choices.get((threshold, "candidate"))
                choices["trained"] = choices.get((threshold, "adjusted"))
                for g in day["fixtures"]:
                    if paired(g):
                        errors.append(
                            [
                                (p - g["y"]) ** 2
                                for p in (g["candidate"], adjust(g, weights))
                            ]
                        )
                        weekly[week(day["date"])].append(errors[-1][1] - errors[-1][0])
            results.append(choices)
        prior.extend(rows)

    def report(rows):
        available = [r for r in rows if (3, "candidate") in r]

        def policy(key):
            selected = [r.get(key) for r in available]
            return dict(
                stats=summarize(selected, len(available)),
                versusFive=comparison(
                    [
                        (r["date"], r.get((5, "candidate")), r.get(key))
                        for r in available
                    ]
                ),
            )

        return dict(
            days=len(rows),
            policies={str(h): policy((h, "candidate")) for h in THRESHOLDS},
            adjustedPolicies={str(h): policy((h, "adjusted")) for h in THRESHOLDS},
            selected=policy("selected"),
            trained=policy("trained"),
            correction=comparison(
                [(r["date"], r["selected"], r["trained"]) for r in available]
            ),
        )

    test = [r for r in results if r["year"] in seasons]
    counts = np.array([len(row) for row in weekly.values()])
    totals = np.array([sum(row) for row in weekly.values()])
    draws = np.random.default_rng(42).integers(len(counts), size=(2000, len(counts)))
    return dict(
        brierDeltaInterval=np.quantile(
            totals[draws].sum(1) / counts[draws].sum(1), [0.025, 0.975]
        ).tolist(),
        training=seasons,
        pooled=report(test),
        byYear={y: report([r for r in test if r["year"] == y]) for y in seasons},
        games=len(errors),
        brier=dict(zip(("candidate", "adjusted"), np.mean(errors, axis=0))),
    )


if __name__ == "__main__":
    print(
        json.dumps(
            evaluate(json.loads(Path(sys.argv[1]).read_text())["days"]),
            indent=2,
            allow_nan=False,
        )
    )
