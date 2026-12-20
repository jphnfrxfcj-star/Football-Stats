"""Descriptive calibration checks on the frozen Over 1.5 model."""

from datetime import date
import json
import sys
import numpy as np


def weak(r, limit=12):
    return all(t["scored"] <= limit and t["against"] >= 15 for t in (r["a"], r["b"]))


def summary(rows):
    if not rows:
        return {"n": 0}
    p = np.array([r["p"] for r in rows])
    y = np.array([r["y"] for r in rows])
    n = len(p)
    z = 1.96
    center = (y.mean() + z * z / (2 * n)) / (1 + z * z / n)
    radius = (
        z
        * np.sqrt(y.mean() * (1 - y.mean()) / n + z * z / (4 * n * n))
        / (1 + z * z / n)
    )
    return dict(
        n=n,
        hits=int(y.sum()),
        predicted=p.mean(),
        expected=p.sum(),
        observed=y.mean(),
        wilson95=[center - radius, center + radius],
        error=(y - p).mean(),
    )


def controls(cases, others):
    # For every case, give all eligible controls together the weight of one match.
    matched = []
    for r in cases:
        nearby = [
            o
            for o in others
            if o["year"] == r["year"]
            and o["division"] == r["division"]
            and abs(o["p"] - r["p"]) <= 0.02 + 1e-12
        ]
        if nearby:
            matched.append((r, nearby))
    if not matched:
        return {"n": 0}
    yy = np.mean([np.mean([o["y"] for o in c]) for _, c in matched])
    pp = np.mean([np.mean([o["p"] for o in c]) for _, c in matched])
    group = summary([r for r, _ in matched])
    # Fixed matching weights. Reused controls remain in their original week.
    weeks = {}

    def add(row, weight, side):
        w = (date.fromisoformat(row["date"]).toordinal() - 1) // 7
        block = weeks.setdefault(w, np.zeros(4))
        block[side] += weight
        block[side + 1] += weight * (row["y"] - row["p"])

    for case, nearby in matched:
        add(case, 1, 0)
        for row in nearby:
            add(row, 1 / len(nearby), 2)
    blocks = np.array(list(weeks.values()))
    rng = np.random.default_rng(42)
    draws = blocks[rng.integers(len(blocks), size=(2000, len(blocks)))].sum(axis=1)
    n, x, m, y = draws[(draws[:, 0] > 0) & (draws[:, 2] > 0)].T
    return dict(
        cases=group,
        fixedWeightWeekInterval=np.quantile(x / n - y / m, [0.025, 0.975]).tolist(),
        controlObserved=yy,
        controlPredicted=pp,
        differenceInErrors=group["error"] - (yy - pp),
    )


def study(rows, lo=0.70, hi=0.80, condition=weak):
    band = [r for r in rows if lo <= r["p"] < hi]
    cases = [r for r in band if condition(r)]
    others = [r for r in band if not condition(r)]
    return dict(
        profile=summary(cases), other=summary(others), matched=controls(cases, others)
    )


def report(rows):
    historic = [r for r in rows if 23 <= r["year"] <= 25]
    recent = [r for r in rows if r["year"] == 26 and r["date"] < "2026-12-13"]
    xg = [
        r
        for r in recent
        if all(t["xg"] is not None and t["xga"] is not None for t in (r["a"], r["b"]))
    ]

    def expected(r):
        return all(t["xg"] <= 1.2 and t["xga"] >= 1.5 for t in (r["a"], r["b"]))

    def frequent(r):
        return weak(r) and min(r["a"]["overs"], r["b"]["overs"]) >= 8

    return dict(
        historicalN=len(historic),
        primary=study(historic),
        around74=study(historic, 0.72, 0.76),
        oldThreshold=study(historic, condition=lambda r: weak(r, 10)),
        frequentOvers=study(historic, condition=frequent),
        seasons={
            str(k): study([r for r in historic if r["year"] == k])["profile"]
            for k in (23, 24, 25)
        },
        italySeasons={
            str(k): study(
                [r for r in historic if r["division"] == "I1" and r["year"] == k]
            )["profile"]
            for k in (23, 24, 25)
        },
        italy=study([r for r in historic if r["division"] == "I1"]),
        recentN=len(recent),
        recent=study(recent),
        xgN=len(xg),
        xg=study(xg, condition=expected),
        xgAll=study(xg, 0, 1, expected),
    )


if __name__ == "__main__":
    with open(sys.argv[1]) as f:
        print(json.dumps(report(json.load(f)), indent=2, allow_nan=False))
