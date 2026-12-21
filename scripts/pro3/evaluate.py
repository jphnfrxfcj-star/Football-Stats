"""Chronological Over 1.5 comparison against the archived Pro reference."""

import argparse
import json
from collections import Counter
from datetime import date
from pathlib import Path

from quality import enrich

import numpy as np
from scipy.optimize import minimize
from scipy.special import expit, logit


def calibrate(rows, season, probability):
    """Fit on earlier seasons after the original model and candidate training."""
    train = [r for r in rows if 23 <= r["year"] < season]
    if not train:
        raise ValueError("Calibration requires an earlier evaluation season")
    x = logit([r[probability] for r in train])
    y = np.array([r["y"] for r in train])
    design = np.column_stack((np.ones(len(x)), x))

    def objective(w):
        logits = x + design @ w
        return (
            np.logaddexp(0, logits).sum() - y @ logits + 50 * (w @ w),
            design.T @ (expit(logits) - y) + 100 * w,
        )

    result = minimize(objective, np.zeros(2), jac=True, method="BFGS")
    if not result.success:
        raise ValueError(result.message)
    return result.x


def score(rows, name):
    if not rows:
        return None
    y = np.array([r["y"] for r in rows])
    p = np.array([r[name] for r in rows])
    ref = np.array([r["m3_blend"] for r in rows])
    errors = (p - y) ** 2
    delta = errors - (ref - y) ** 2
    weeks = [(date.fromisoformat(r["date"]).toordinal() - 1) // 7 for r in rows]
    _, idx = np.unique(weeks, return_inverse=True)
    counts, totals = np.bincount(idx), np.bincount(idx, weights=delta)
    draws = np.random.default_rng(42).integers(len(counts), size=(2000, len(counts)))
    interval = np.quantile(totals[draws].sum(1) / counts[draws].sum(1), [0.025, 0.975])
    return dict(
        n=len(rows),
        observed=y.mean(),
        mean=p.mean(),
        brier=errors.mean(),
        logLoss=-np.mean(y * np.log(p) + (1 - y) * np.log1p(-p)),
        delta=delta.mean(),
        interval=interval.tolist(),
    )


def evaluate(replay, archive, csv_folder):
    enrich(archive, csv_folder, None)
    old = {(r["division"], r["date"], r["home"], r["away"]): r for r in archive}
    if len(old) != len(archive):
        raise ValueError("Duplicate archived fixture")
    labels = {r["id"]: r["y"] for r in replay["outcomes"]}
    predictions = replay["predictions"]
    ids = {r["id"] for r in predictions}
    if (
        len(ids) != len(predictions)
        or len(labels) != len(replay["outcomes"])
        or ids != labels.keys()
    ):
        raise ValueError("Fixture keys differ or repeat")
    coverage = Counter()
    paired = []
    pro_diffs = []
    quality_diffs = []
    model = json.loads(
        (Path(__file__).parents[2] / "server/m3/quality-v1.json").read_text()
    )
    for r in predictions:
        y = labels[r["id"]]
        group = (str(r["year"]), r["division"])
        coverage[(*group, r["m3_reason"] or r["q_reason"] or "paired")] += 1
        key = (r["division"], r["date"], r["home"], r["away"])
        reference = old.pop(key, None)
        pro = r["m3_blend"]
        if pro is not None:
            if reference is None or y != reference["y"]:
                raise ValueError(
                    f"Missing archived prediction or different result: {key}"
                )
            pro_diffs.append(abs(pro - reference["p"]))
        elif reference is not None:
            raise ValueError(f"Archived prediction is now missing: {key}")
        if reference is not None:
            v = sum(
                (reference["inputs"][k] for k in ("shots", "attack", "defence")), []
            )
            complete = None not in v
            if complete != (r["q_probability"] is not None):
                raise ValueError(f"Candidate coverage differs: {key}")
            if complete:
                shift = sum(
                    (x - m) / s * w
                    for x, m, s, w in zip(
                        v, model["mean"], model["scale"], model["weights"], strict=True
                    )
                )
                difference = abs(
                    r["q_probability"] - expit(logit(reference["p"]) + shift)
                )
                quality_diffs.append((difference, key))
        if r["q_probability"] is not None:
            paired.append({**r, "y": y})
    if old or not pro_diffs or max(pro_diffs) > 1e-8:
        raise ValueError("Archived Pro parity failed")
    if not quality_diffs:
        raise ValueError("No comparable candidate predictions")
    for row in paired:
        inputs = json.loads(row["q_inputs"])
        shifts = [
            (v - m) / scale * weight
            for v, m, scale, weight in zip(
                inputs, model["mean"], model["scale"], model["weights"], strict=True
            )
        ]
        offset = logit(row["m3_blend"])
        row["shotsOnly"] = float(expit(offset + sum(shifts[:4])))
        row["opponentsOnly"] = float(expit(offset + sum(shifts[4:])))
    parameters = {}
    for year in (24, 25):
        parameters[str(year)] = {}
        for source, target in [
            ("m3_blend", "calPro"),
            ("q_probability", "calCandidate"),
        ]:
            intercept, adjust = calibrate(paired, year, source)
            parameters[str(year)][target] = dict(intercept=intercept, slope=1 + adjust)
            for row in paired:
                if row["year"] == year:
                    row[target] = float(
                        expit(intercept + (1 + adjust) * logit(row[source]))
                    )
    evaluation = [r for r in paired if r["year"] >= 24]
    groups = {
        "all": evaluation,
        "23Uncalibrated": [r for r in paired if r["year"] == 23],
    }
    groups.update(
        {str(year): [r for r in evaluation if r["year"] == year] for year in [24, 25]}
    )
    for division in sorted({r["division"] for r in evaluation}):
        groups[division] = [r for r in evaluation if r["division"] == division]
    groups["weak"] = [r for r in evaluation if r["q_group"] & 1]
    groups["weak8"] = [r for r in evaluation if r["q_group"] & 2]
    groups["dependent"] = [r for r in evaluation if r["q_group"] & 4]
    groups["around80"] = [r for r in evaluation if 0.775 <= r["m3_blend"] < 0.825]
    names = (
        "m3_blend",
        "q_probability",
        "shotsOnly",
        "opponentsOnly",
        "calPro",
        "calCandidate",
    )
    bands = {}
    for name in names:
        indexed = {}
        for row in evaluation:
            indexed.setdefault(int(row[name] * 20), []).append(row)
        bands[name] = [
            dict(
                lower=band / 20,
                n=len(rows),
                mean=float(np.mean([r[name] for r in rows])),
                observed=float(np.mean([r["y"] for r in rows])),
            )
            for band, rows in sorted(indexed.items())
        ]
    return dict(
        coverage=[
            dict(year=y, division=d, reason=r, n=n)
            for (y, d, r), n in sorted(coverage.items())
        ],
        proParity=dict(n=len(pro_diffs), maxDifference=max(pro_diffs)),
        candidateParity=dict(
            n=len(quality_diffs),
            maxDifference=max(quality_diffs)[0],
            outsideTolerance=sum(int(d > 1e-8) for d, _ in quality_diffs),
        ),
        calibration=parameters,
        bands=bands,
        scores={
            key: {name: score(rows, name) for name in names if rows and name in rows[0]}
            for key, rows in groups.items()
        },
    )


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("replay", type=Path)
    cli.add_argument("archived_pro", type=Path)
    cli.add_argument("csv_folder", type=Path)
    args = cli.parse_args()
    print(
        json.dumps(
            evaluate(
                json.loads(args.replay.read_text()),
                json.loads(args.archived_pro.read_text()),
                args.csv_folder,
            ),
            indent=2,
            allow_nan=False,
        )
    )
