"""Offline Over 1.5 residual fit. Run with Python 3.12, numpy and scipy."""
import json
import sys
from datetime import date

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit, logit


def weak(t):
    return t["scored"] <= 12 and t["against"] >= 15


def features(a, b):
    # Symmetric inputs: the baseline already accounts for home advantage.
    def share(t, key):
        return t[key] / max(1, t["overs"])

    def lacks_solo_over(t):
        own_two = t["overs"] - t["both"] - t["opponentOnly"]
        # own_two only counts 2+ goals with a clean sheet.
        return 1 - own_two / 10

    return [
        (a[k] + b[k]) / 20
        for k in ("scored", "against", "overs", "blank", "both")
    ] + [
        (share(a, k) + share(b, k)) / 2
        for k in ("opponentOnly", "opponentEnough")
    ] + [
        min(share(a, "opponentEnough"), share(b, "opponentEnough")),
        (share(a, "opponentOnly") * lacks_solo_over(b)
         + share(b, "opponentOnly") * lacks_solo_over(a)) / 2,
        float(weak(a) and weak(b)),
    ]


def fit(x, p, y):
    offset = logit(p)
    mean, scale = x.mean(axis=0), x.std(axis=0)
    z = (x - mean) / np.where(scale > 0, scale, 1)
    # Fixed shrinkage toward Pro, no intercept or general recalibration.
    def objective(w):
        logits = offset + z @ w
        loss = np.logaddexp(0, logits).sum() - y @ logits + 50 * (w @ w)
        return loss, z.T @ (expit(logits) - y) + 100 * w

    result = minimize(objective, np.zeros(x.shape[1]), jac=True, method="L-BFGS-B")
    if not result.success:
        raise RuntimeError(result.message)
    return mean, scale, result.x


def compare(rows, q):
    p = np.array([r["p"] for r in rows])
    y = np.array([r["y"] for r in rows])
    delta = (q-y)**2 - (p-y)**2
    week = [(date.fromisoformat(r["date"]).toordinal() - 1) // 7 for r in rows]
    _, idx = np.unique(week, return_inverse=True)
    total, n = np.bincount(idx, weights=delta), np.bincount(idx)
    draws = np.random.default_rng(42).integers(len(n), size=(2000, len(n)))
    interval = np.quantile(total[draws].sum(1) / n[draws].sum(1), [.025, .975])
    def metrics(v):
        return dict(mean=v.mean(), brier=((v-y)**2).mean(),
                    logloss=-(y*np.log(v)+(1-y)*np.log1p(-v)).mean())
    return dict(n=len(y), hits=int(y.sum()), observed=y.mean(), pro=metrics(p),
                candidate=metrics(q), delta=delta.mean(), interval=interval.tolist() if len(n) > 1 else None)


def run(rows):
    train = [r for r in rows if 17 <= r["year"] <= 22]
    test = [r for r in rows if 23 <= r["year"] <= 25]
    def matrix(data):
        return np.array([features(r["a"], r["b"]) for r in data])
    mean, scale, w = fit(matrix(train), np.array([r["p"] for r in train]),
                         np.array([r["y"] for r in train]))
    q = expit(logit([r["p"] for r in test]) + ((matrix(test)-mean)/np.where(scale>0,scale,1)) @ w)
    groups = {}
    def add(name, predicate):
        mask = np.array([predicate(r) for r in test])
        if mask.any():
            groups[name] = compare([r for r, keep in zip(test, mask) if keep], q[mask])
    def pair(r):
        return weak(r["a"]) and weak(r["b"])
    def high(r):
        return pair(r) and min(r["a"]["overs"], r["b"]["overs"]) >= 8
    add("all", lambda r: True)
    add("weak", pair)
    add("weak70to80", lambda r: pair(r) and .7 <= r["p"] < .8)
    add("weak8", high)
    add("weakOne8", lambda r: pair(r) and any(
        r[t]["overs"] >= 8 and 2*r[t]["opponentOnly"] >= r[t]["overs"] for t in "ab"))
    for k in ("opponentOnly", "opponentEnough"):
        add("weak8_"+k, lambda r: high(r) and all(2*r[t][k] >= r[t]["overs"] for t in "ab"))
    for year in (23,24,25):
        add(str(year), lambda r: pair(r) and r["year"] == year)
    return dict(train=len(train), trainWeak=sum(map(pair, train)), mean=mean.tolist(),
                scale=scale.tolist(), weights=w.tolist(), groups=groups)


if __name__ == "__main__":
    with open(sys.argv[1]) as source:
        print(json.dumps(run(json.load(source)), indent=2, allow_nan=False))
