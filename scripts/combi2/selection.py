"""Audit top-ranked tickets and screen the existing W4 list without replacement."""

import json
import sys
from pathlib import Path
from collections import defaultdict
import numpy as np
from combo_study import MARKETS, labels
from weekend import candidates, greedy, stats, weekend_games


def extract(folder, prices):
    for year, day, games in weekend_games(folder, prices, (23, 24, 25)):
        options = candidates(games)

        def annotate(t):
            legs = []
            for j, i in t["ids"]:
                g = games[j]
                legs.append(
                    dict(
                        league=g["league"],
                        teams=g["teams"],
                        market=MARKETS[i],
                        p=g["p"][i],
                        odd=g["prices"][i] / 100,
                        y=labels(g)[i],
                        weak=bool(g["extra"][-2]),
                    )
                )
            return dict(
                p=t["p"],
                odd=t["odd"],
                won=all(l["y"] for l in legs),
                ids=t["ids"],
                legs=legs,
            )

        yield dict(
            year=year,
            day=day.isoformat(),
            W3=list(map(annotate, greedy(options))),
            W4=list(map(annotate, greedy(options, True))),
        )


def interval(values):
    v = np.asarray(values)
    draws = np.random.default_rng(42).integers(len(v), size=(5000, len(v)))
    return np.quantile(v[draws].mean(1), [0.025, 0.975]).tolist()


def audit(tickets):
    if not tickets:
        return None
    gap = [t["p"] - t["won"] for t in tickets]
    groups = defaultdict(list)
    for t in tickets:
        for leg in t["legs"]:
            for key in [
                "all",
                leg["market"],
                leg["league"],
                "weak" if leg["weak"] else "other",
                "gap10+" if leg["p"] - 1 / leg["odd"] >= 0.1 else "gapUnder10",
            ]:
                groups[key].append(leg)
    legs = {
        key: dict(
            n=len(rows),
            predicted=np.mean([r["p"] for r in rows]),
            observed=np.mean([r["y"] for r in rows]),
            failed=sum(1 - r["y"] for r in rows),
        )
        for key, rows in groups.items()
    }
    return dict(
        n=len(tickets),
        predicted=np.mean([t["p"] for t in tickets]),
        wins=sum(t["won"] for t in tickets),
        gapInterval=interval(gap),
        legs=legs,
        sizes={size: sum(len(t["legs"]) == size for t in tickets) for size in (2, 3)},
    )


def fit_screen(prior):
    # Penalized logistic calibration with the frozen ticket logit as offset.
    from scipy.special import expit, logit
    from scipy.optimize import minimize

    tickets = [t for r in prior for t in r["W4"]]
    x = np.array([signals(t) for t in tickets])
    offset = logit([t["p"] for t in tickets])
    y = np.array([t["won"] for t in tickets], float)

    def loss(w):
        z = offset + x @ w
        return (
            np.logaddexp(0, z).sum() - y @ z + 10 * (w @ w),
            x.T @ (expit(z) - y) + 20 * w,
        )

    fit = minimize(loss, np.zeros(x.shape[1]), jac=True, method="BFGS")
    if not fit.success:
        raise ValueError(fit.message)
    return fit.x


def signals(t):
    return [1, (t["p"] - 0.55) * 10, max(l["p"] - 1 / l["odd"] for l in t["legs"]) * 10]


def evaluate(rows):
    from scipy.special import expit, logit

    series = defaultdict(list)
    models = {}
    test = [r for r in rows if r["year"] >= 24]
    for year in (24, 25):
        prior = [r for r in rows if r["year"] < year]
        weights = fit_screen(prior)
        current = [r for r in test if r["year"] == year]
        models[year] = dict(
            weights=weights.tolist(), trainingWeeks=len(prior), weeks=len(current)
        )
        for r in current:
            series["W2"].append(r["W3"][:2])
            series["W4"].append(r["W4"])
            for cutoff in (0, 0.05, 0.1):
                keep = []
                for t in r["W4"]:
                    p = float(expit(logit(t["p"]) + signals(t) @ weights))
                    if p * t["odd"] > 1 + cutoff:
                        keep.append(dict(t, p=p))
                series[f"trained{int(cutoff*100)}"].append(keep)
            series["raw5"].append([t for t in r["W4"] if t["p"] * t["odd"] > 1.05])

    def profits(s):
        return np.array(
            [sum(t["odd"] * t["won"] - 1 for t in tickets) for tickets in s]
        )

    def report(s):
        return dict(
            all=stats(s),
            years={
                y: stats([ts for ts, r in zip(s, test) if r["year"] == y])
                for y in models
            },
            vsW4=interval(profits(s) - profits(series["W4"])),
        )

    policies = {key: report(s) for key, s in series.items()}
    ref = json.loads(
        (Path(__file__).resolve().parents[2] / "docs/combi2/weekend.json").read_text()
    )
    for key in ("W2", "W4"):
        for metric in ("net", "weeks", "played", "negative", "allLost", "profitable"):
            if policies[key]["all"][metric] != ref["all"][key][metric]:
                raise ValueError("weekend replay differs")
    ranks = {
        key: [audit([r["W3"][i] for r in group if len(r["W3"]) > i]) for i in range(3)]
        for key, group in [("all", test)]
        + [(y, [r for r in test if r["year"] == y]) for y in models]
    }
    return dict(
        models=models,
        ranks=ranks,
        policies=policies,
        firstMinusSecond=interval(
            [
                int(r["W3"][0]["won"]) - int(r["W3"][1]["won"])
                for r in test
                if len(r["W3"]) >= 2
            ]
        ),
    )


if __name__ == "__main__":
    print(
        json.dumps(
            evaluate(list(extract(Path(sys.argv[1]), Path(sys.argv[2])))),
            indent=2,
            allow_nan=False,
        )
    )
