"""Chronological forecasts of goals, blanks and routes to Over 1.5."""

from datetime import date
import json
from pathlib import Path
import sys
import numpy as np
from scipy.special import expit
from scipy.optimize import minimize
from combo_study import features, load, LEAGUES
from dynamic_leagues import context


def fit(x, y, test, poisson=False):
    def objective(w):
        logits = x @ w
        if poisson:
            mu = np.exp(logits)
            norm = mu
        else:
            mu = expit(logits)
            norm = np.logaddexp(0, logits)
        return norm.sum() - y @ logits + 500 * (w[1:] @ w[1:]), x.T @ (
            mu - y
        ) + 1000 * np.r_[0, w[1:]]

    result = minimize(
        objective,
        np.zeros(x.shape[1]),
        method="L-BFGS-B",
        jac=True,
        options={"ftol": 1e-11},
    )
    if not result.success:
        raise RuntimeError(result.message)
    z = test @ result.x
    return np.exp(z) if poisson else expit(z)


def routes(blank, two):
    h, a = blank.T
    hh, aa = two.T
    both = (1 - h) * (1 - a)
    home = hh * a
    away = aa * h
    return dict(
        both=both,
        homeOnly=home,
        awayOnly=away,
        over=both + home + away,
        nil=h * a,
        oneHome=(1 - h - hh) * a,
        oneAway=(1 - a - aa) * h,
    )


def predict(x, y, train, test):
    sd = x[train].std(0)
    z = np.column_stack(
        [np.ones(len(x)), (x - x[train].mean(0)) / np.where(sd > 0, sd, 1)]
    )
    a, b = z[train], z[test]
    goals = y[train]
    direct = fit(a, (goals.sum(1) >= 2).astype(float), b)
    means = []
    zeros = []
    twos = []
    for g in goals.T:
        means.append(fit(a, g, b, True))
        zero = fit(a, (g == 0).astype(float), b)
        zeros.append(zero)
        twos.append((1 - zero) * fit(a[g > 0], (g[g > 0] >= 2).astype(float), b))
    mu = np.column_stack(means)
    return direct, mu, np.column_stack(zeros), np.column_stack(twos)


def evaluate(games):
    rows = list(features(games))
    context(games)
    years = np.array([r["year"] for r in rows])
    goals = np.array([r["goals"] for r in rows])
    x = np.array([r["x"] + r["rates"] + r["strength"] + r["joint"] for r in rows])
    predictions = []
    for yr in [23, 24, 25]:
        predictions.append(predict(x, goals, years < yr, years == yr))
    direct, mu, blank, two = [np.concatenate(group) for group in zip(*predictions)]
    ids = np.concatenate([np.flatnonzero(years == y) for y in [23, 24, 25]])
    g = goals[ids]
    h, a = g.T
    weak = np.array([rows[i]["joint"][0] for i in ids], bool)
    league = np.array([rows[i]["league"] for i in ids])
    week = np.array(
        [(date.fromisoformat(rows[i]["day"]).toordinal() - 1) // 7 for i in ids]
    )
    truth = dict(
        over=h + a >= 2,
        both=h * a > 0,
        homeOnly=(h >= 2) & (a == 0),
        awayOnly=(a >= 2) & (h == 0),
        nil=h + a == 0,
        oneHome=(h == 1) & (a == 0),
        oneAway=(a == 1) & (h == 0),
    )
    zero = np.exp(-mu)
    pois = routes(zero, 1 - zero * (1 + mu))
    separate = routes(blank, two)

    def summary(mask, interval=False):
        if not mask.any():
            return None

        def score(y, p):
            return dict(
                actual=y[mask].mean(),
                mean=p[mask].mean(),
                mse=((y[mask] - p[mask]) ** 2).mean(),
            )

        out = dict(n=int(mask.sum()), direct=score(truth["over"], direct))
        for side, i in [("home", 0), ("away", 1)]:
            out[side] = dict(
                goals=score(g[:, i], mu[:, i]),
                poissonBlank=score(g[:, i] == 0, zero[:, i]),
                blank=score(g[:, i] == 0, blank[:, i]),
                two=score(g[:, i] >= 2, two[:, i]),
            )
        for name, model in [("poisson", pois), ("separate", separate)]:
            out[name] = {key: score(y, model[key]) for key, y in truth.items()}
            if interval:
                _, idx = np.unique(week[mask], return_inverse=True)
                count = np.bincount(idx)
                draws = np.random.default_rng(42).integers(
                    len(count), size=(2000, len(count))
                )
                delta = (
                    (truth["over"] - model["over"]) ** 2 - (truth["over"] - direct) ** 2
                )[mask]
                sims = np.bincount(idx, weights=delta)[draws].sum(1) / count[draws].sum(
                    1
                )
                out[name]["interval"] = np.quantile(sims, [0.025, 0.975]).tolist()
        return out

    output = {}
    for l in ["all", *LEAGUES]:
        mask = np.ones(len(g), bool) if l == "all" else league == l
        output[l] = dict(
            total=summary(mask, True),
            weak=summary(mask & weak, True),
            seasons={s: summary(mask & (years[ids] == s)) for s in [23, 24, 25]},
        )
    return output


if __name__ == "__main__":
    games, _, manifest = load(Path(sys.argv[1]), Path(sys.argv[2]))
    if manifest != json.loads(Path("docs/m3/combo-study.json").read_text())["manifest"]:
        raise ValueError("Inputs changed")
    print(json.dumps(evaluate(games), indent=2, allow_nan=False))
