"""Offline screening. No app, database, network or live model writes."""

import datetime
import json
import sys
import numpy as np
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler


def poisson(s, market):
    total = s["homeLambda"] + s["awayLambda"]
    return [
        s["probability"],
        1 - np.exp(-total) * (1 + total + total**2 / 2),
        s["both"],
    ][market]


def features(r, market):
    s = r["strength"]
    base = [r["league"][market], r["basis"][market], poisson(s, market)]
    groups = {"core": base}
    for group, keys in {
        "attack": ["scored", "against"],
        "form": ["scoredForm", "againstForm"],
        "venue": ["scoredVenue", "againstVenue"],
        "shots": ["shots", "allowed"],
        "rest": ["rest", "short"],
        "profile": ["blank", "dependent"],
    }.items():
        groups[group] = base + [r[side][key] for side in ("a", "b") for key in keys]
    groups["all"] = base + [x for g in groups.values() for x in g[3:]]
    return groups


def scores(y, p):
    if not len(y):
        raise ValueError("Empty evaluation set")
    if not np.all((0 < p) & (p < 1)):
        raise ValueError("Invalid probabilities")
    return dict(
        n=len(y),
        observed=y.mean(),
        forecast=p.mean(),
        brier=((y - p) ** 2).mean(),
        logLoss=-np.mean(y * np.log(p) + (1 - y) * np.log1p(-p)),
    )


def interval(weeks, y, p, ref):
    # Keep both forecasts for a match together, resample entire calendar weeks.
    _, idx = np.unique(weeks, return_inverse=True)
    d = np.bincount(idx, weights=(p - y) ** 2 - (ref - y) ** 2)
    n = np.bincount(idx)
    draws = np.random.default_rng(42).integers(len(n), size=(2000, len(n)))
    delta = d[draws].sum(axis=1) / n[draws].sum(axis=1)
    return dict(
        weeks=len(n),
        deltaBrier=d.sum() / len(y),
        ci95=np.quantile(delta, [0.025, 0.975]).tolist(),
    )


def run(rows, market):
    year = np.array([r["year"] for r in rows])
    league = np.array([r["division"] for r in rows])
    week = np.array([datetime.date.fromisoformat(r["date"]).toordinal() for r in rows])
    week = (week - 1) // 7
    y = np.array([r["y"][market] for r in rows])
    data = [features(r, market) for r in rows]
    candidates = list(data[0]) + ["boost", "poisson"]
    train = year < 22
    tune = (year >= 22) & (year < 24)
    ref = np.array([r["ref"][market] if r["ref"] else None for r in rows], float)
    basic = np.array([r["basis"][market] for r in rows])

    artifact = {}

    def fit(name, mask, save=False):
        if name == "poisson":
            return np.array([r["core"][2] for r in data])
        key = "all" if name == "boost" else name
        x = np.array([r[key] for r in data], float)
        model = (
            HistGradientBoostingClassifier(
                max_iter=70,
                learning_rate=0.05,
                max_leaf_nodes=7,
                min_samples_leaf=100,
                l2_regularization=10,
                early_stopping=False,
                random_state=42,
            )
            if name == "boost"
            else make_pipeline(
                SimpleImputer(strategy="median"),
                StandardScaler(),
                LogisticRegression(C=0.05, max_iter=500),
            )
        )
        model.fit(x[mask], y[mask])
        if save and name != "boost":
            imputer, scaler, regression = model.steps
            z = scaler[1].transform(imputer[1].transform(x))
            coefficients = regression[1].coef_[0]
            intercept = regression[1].intercept_[0]
            artifact.update(
                median=imputer[1].statistics_.tolist(),
                mean=scaler[1].mean_.tolist(),
                scale=scaler[1].scale_.tolist(),
                coefficients=coefficients.tolist(),
                intercept=float(intercept),
            )
            np.testing.assert_allclose(
                1 / (1 + np.exp(-(z @ coefficients + intercept))),
                model.predict_proba(x)[:, 1],
                atol=1e-12,
                rtol=0,
            )
        return model.predict_proba(x)[:, 1]

    tuning = {k: scores(y[tune], fit(k, train)[tune]) for k in candidates}
    selected = min(candidates, key=lambda k: tuning[k]["brier"])
    prediction = fit(selected, year < 24, save=True)

    def evaluate(mask):
        common = mask & np.isfinite(ref)
        yy, p, b, r = y[common], prediction[common], basic[common], ref[common]
        return dict(
            eligible=int(mask.sum()),
            basis=scores(yy, b),
            pro=scores(yy, r),
            candidate=scores(yy, p),
            vsPro=interval(week[common], yy, p, r),
            vsBasis=interval(week[common], yy, p, b),
        )

    test = (year >= 24) & (year < 26)
    bins = {}
    for i in range(10):
        mask = test & np.isfinite(ref) & (np.floor(prediction * 10) == i)
        if mask.any():
            bins[str(i * 10)] = scores(y[mask], prediction[mask])
    return dict(
        train=int(train.sum()),
        tuning=tuning,
        selected=selected,
        logistic=artifact,
        historical=evaluate(test),
        calibrationByLowerPercent=bins,
        seasons={str(k): evaluate(year == k) for k in [24, 25, 26]},
        divisions={
            k: evaluate(test & (league == k)) for k in sorted(set(league.tolist()))
        },
    )


if __name__ == "__main__":
    with open(sys.argv[1]) as f:
        source = json.load(f)
    # No use of the prospective register or outcomes from its first day onwards.
    rows = [r for r in source["rows"] if r["date"] < "2026-12-13"]
    print(
        json.dumps(
            dict(
                audit=source["audit"],
                markets={
                    name: run(rows, j)
                    for j, name in enumerate(["over15", "over25", "btts"])
                },
            ),
            indent=2,
            allow_nan=False,
        )
    )
