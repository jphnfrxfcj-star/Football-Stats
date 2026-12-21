"""Over 1.5, predeclared daily ticket band [2,2.5), optional abstention."""

import json, sys
from itertools import groupby, combinations
from collections import defaultdict
from pathlib import Path
from math import prod
import numpy as np
from scipy.optimize import minimize
from scipy.special import expit
from combo_study import features, load, LEAGUES
from combo_summary import stats


def augment(games, calendar):
    history = defaultdict(list)
    for day, batch in groupby(games, key=lambda g: g["day"]):
        batch = list(batch)
        for g in batch:
            league = g["league"]
            if "x" not in g:
                continue
            g["calendar"] = calendar.get((league, day, *g["teams"]))
            g["blocks"] = {
                "league": g["x"][: len(LEAGUES)],
                "profile": g["extra"],
                "rest": [],
                "venue": [],
                "five": [],
                "ten": [],
                "twenty": [],
            }
            for i, t in enumerate(g["teams"]):
                past = history[league, t]
                start = len(LEAGUES) + 10 * i
                g["blocks"]["rest"].extend(g["x"][start : start + 2])
                for n, key in [(5, "five"), (10, "ten"), (20, "twenty")]:
                    g["blocks"][key].extend(
                        sum(r[k] for r in past[-n:]) / n for k in (0, 1)
                    )
                same = [r for r in past if r[2] == i][-10:]
                for k in (0, 1):
                    g["blocks"]["venue"].append(
                        (sum(r[k] for r in same) + 5 * g["blocks"]["twenty"][2 * i + k])
                        / (len(same) + 5)
                    )
        for g in batch:
            for i, t in enumerate(g["teams"]):
                history[g["league"], t].append((g["goals"][i], g["goals"][1 - i], i))


def predict(x, y, train, test):
    fit = x[train]
    mean = fit.mean(0)
    scale = fit.std(0)
    z = np.column_stack([np.ones(len(x)), (x - mean) / np.where(scale > 0, scale, 1)])
    fit = z[train]
    target = y[train]

    def objective(w):
        logits = fit @ w
        return (
            np.logaddexp(0, logits).sum() - target @ logits + 500 * (w[1:] @ w[1:]),
            fit.T @ (expit(logits) - target) + 1000 * np.r_[0, w[1:]],
        )

    r = minimize(objective, np.zeros(z.shape[1]), jac=True, method="L-BFGS-B")
    if not r.success:
        raise RuntimeError(r.message)
    return expit(z[test] @ r.x)


def models(rows):
    for g in rows:
        g["p"] = {}
    specs = {
        "base": [],
        "form5": ["five"],
        "form10": ["ten"],
        "form20": ["twenty"],
        "venue": ["twenty", "venue"],
        "rest": ["twenty", "rest"],
        "defence": ["twenty", "profile"],
        "all": ["five", "ten", "twenty", "venue", "profile", "rest"],
    }
    for name, blocks in specs.items():
        x = np.array(
            [sum((g["blocks"][k] for k in ["league"] + blocks), []) for g in rows]
        )
        y = np.array([sum(g["goals"]) >= 2 for g in rows], float)
        years = np.array([g["year"] for g in rows])
        for yr in [23, 24, 25]:
            test = years == yr
            for i, v in zip(np.flatnonzero(test), predict(x, y, years < yr, test)):
                rows[i]["p"][name] = float(v)
            if name == "all":
                for i, v in zip(np.flatnonzero(test), predict(x, y, years < 23, test)):
                    rows[i]["p"]["frozen"] = float(v)
    # Prior builder A on its original fixed training period and on annual refits.
    x = np.array([g["x"] for g in rows], float)
    for yr in [23, 24, 25]:
        test = years == yr
        for key, cut in [("prior", 21), ("priorAnnual", yr)]:
            for i, v in zip(np.flatnonzero(test), predict(x, y, years < cut, test)):
                rows[i]["p"][key] = float(v)
    # Corrections to the prior-season forecast, calibrated only on earlier out-of-season predictions.
    cal = [g for g in rows if g["calendar"] and g["year"] >= 23]
    for g in cal:
        g["p"]["calBase"] = g["p"]["all"]
    for yr in [24, 25]:
        train = [g for g in cal if g["year"] < yr]
        test = [g for g in cal if g["year"] == yr]
        for name, n in [("gap", 2), ("europe", 4)]:
            x = np.array([g["calendar"][:n] for g in train + test], float)
            z = (x - x[: len(train)].mean(0)) / np.maximum(0.1, x[: len(train)].std(0))
            fit = z[: len(train)]
            p = np.array([g["p"]["all"] for g in train + test])
            offset = np.log(p / (1 - p))
            y = np.array([sum(g["goals"]) >= 2 for g in train], float)

            def objective(w):
                logits = offset[: len(train)] + fit @ w
                return np.logaddexp(0, logits).sum() - y @ logits + 50 * (
                    w @ w
                ), fit.T @ (expit(logits) - y) + 100 * w

            r = minimize(objective, np.zeros(n), jac=True, method="L-BFGS-B")
            if not r.success:
                raise RuntimeError(r.message)
            for g, v in zip(test, expit(offset + z @ r.x)[len(train) :]):
                g["p"][name] = float(v)


def choose(day, names, shortlist="form20"):
    options = sorted(
        (g for g in day if g["prices"][0]), key=lambda g: -g["p"][shortlist]
    )[:12]
    best = {}
    for n in range(2, 7):
        for legs in combinations(options, n):
            cents = prod(g["prices"][0] for g in legs)
            if not 200 * 100 ** (n - 1) <= cents < 250 * 100 ** (n - 1):
                continue
            if len({c for g in legs for c in g["teams"]}) != 2 * n:
                continue
            price = cents / 100**n
            values = {k: prod(g["p"][k] for g in legs) for k in names}
            if "venue" in names and "defence" in names and "all" in names:
                votes = [values[k] for k in ("venue", "defence", "all")]
                if min(votes) * price > 1:
                    values["agree"] = sum(votes) / 3
            for k, v in values.items():
                if k not in best or v > best[k][0]:
                    best[k] = (v, price, legs)
    return best


def evaluate(rows, names, shortlist="form20"):
    groups = defaultdict(list)
    for day, batch in groupby(rows, key=lambda g: g["day"]):
        for k, (p, price, legs) in choose(batch, names, shortlist).items():
            groups[k].append(
                dict(
                    day=day,
                    season=legs[0]["year"],
                    band=0,
                    p=p,
                    price=price,
                    leagues=[g["league"] for g in legs],
                    won=all(sum(g["goals"]) >= 2 for g in legs),
                )
            )
    if "agree" in groups:
        days = {t["day"] for t in groups["agree"]}
        groups["allSameDays"] = [t for t in groups["all"] if t["day"] in days]

    def describe(ts):
        return dict(
            **stats(ts),
            seasons={
                yr: stats([t for t in ts if t["season"] == yr])["roi"]
                for yr in sorted({t["season"] for t in ts})
            },
        )

    report = {k: describe(ts) for k, ts in groups.items()}
    for k in names:
        report[k]["brier"] = float(
            np.mean([(g["p"][k] - int(sum(g["goals"]) >= 2)) ** 2 for g in rows])
        )
    pairs = defaultdict(list)
    for t in groups.get("all", []):
        for pair in combinations(sorted(t["leagues"]), 2):
            if pair[0] != pair[1] and t not in pairs[pair]:
                pairs[pair].append(t)
    return (
        report,
        {"/".join(k): describe(v) for k, v in pairs.items() if len(v) >= 20},
        groups,
    )


if __name__ == "__main__":
    games, _, manifest = load(Path(sys.argv[1]), Path(sys.argv[2]))
    if manifest != json.loads(Path("docs/m3/combo-study.json").read_text())["manifest"]:
        raise ValueError("Inputs changed")
    calendar = {tuple(r[:4]): r[4:] for r in json.loads(Path(sys.argv[3]).read_text())}
    rows = list(features(games))
    augment(games, calendar)
    models(rows)
    test = [g for g in rows if g["year"] >= 23]
    cal = [g for g in test if g["calendar"] and g["year"] >= 24]
    main, pairs, tickets = evaluate(
        test,
        [
            "base",
            "form5",
            "form10",
            "form20",
            "venue",
            "rest",
            "defence",
            "all",
            "frozen",
        ],
    )
    euro, _, ct = evaluate(cal, ["calBase", "gap", "europe"])
    reference, _, _ = evaluate(test, ["prior", "priorAnnual", "all"], "prior")
    affected = [g for g in cal if any(g["calendar"][2:])]
    subset = {
        k: float(
            np.mean([(g["p"][k] - int(sum(g["goals"]) >= 2)) ** 2 for g in affected])
        )
        for k in euro
    }
    print(
        json.dumps(
            dict(
                main=main,
                reference=reference,
                pairs=pairs,
                calendar=euro,
                n=len(cal),
                away=len(affected),
                affected=subset,
            ),
            indent=2,
        )
    )
    if len(sys.argv) > 4:
        Path(sys.argv[4]).write_text(json.dumps({**tickets, **ct}))
