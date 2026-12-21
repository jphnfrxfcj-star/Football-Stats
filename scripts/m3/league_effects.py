"""Over 1.5: distinguish league scoring level from league-specific feature effects."""

from datetime import date
import json
from pathlib import Path
import sys
import numpy as np
from scipy import sparse
from scipy.optimize import minimize
from scipy.special import expit
from combo_study import LEAGUES, load, features


def design(x, train, mode):
    n = len(LEAGUES)
    mean = x[train].mean(axis=0)
    sd = x[train].std(axis=0)
    z = (x - mean) / np.where(sd > 0, sd, 1)
    parts = [np.ones((len(x), 1)), z[:, n:]]
    if mode != "shared":
        parts.append(z[:, :n])
    if mode == "local":
        # One block per league. Use common feature scales to shrink toward shared slopes.
        parts.extend(x[:, i : i + 1] * z[:, n:] for i in range(n))
    return sparse.hstack([sparse.csr_matrix(a) for a in parts], format="csr")


def forecast(x, y, train, test, mode):
    z = design(x, train, mode)
    a = z[train]
    target = y[train]

    def objective(w):
        logits = a @ w
        return (
            np.logaddexp(0, logits).sum() - target @ logits + 500 * (w[1:] @ w[1:]),
            a.T @ (expit(logits) - target) + 1000 * np.r_[0, w[1:]],
        )

    fit = minimize(
        objective,
        np.zeros(z.shape[1]),
        jac=True,
        method="L-BFGS-B",
        options={"ftol": 1e-11},
    )
    if not fit.success:
        raise RuntimeError(fit.message)
    return expit(z[test] @ fit.x)


def report(rows):
    x = np.array([r["x"] for r in rows], float)
    year = np.array([r["year"] for r in rows])
    league = np.array([r["league"] for r in rows])
    week = np.array([(date.fromisoformat(r["day"]).toordinal() - 1) // 7 for r in rows])
    profile = np.array([bool(r["extra"][-2]) for r in rows])
    goals = np.array([r["goals"] for r in rows])
    y = (goals.sum(1) >= 2).astype(float)
    models = {k: np.full(len(rows), np.nan) for k in ["shared", "level", "local"]}
    for season in [23, 24, 25]:
        test = year == season
        for mode, p in models.items():
            p[test] = forecast(x, y, year < season, test, mode)

    def summarize(mask):
        obs = y[mask]
        if not len(obs):
            return None
        g = goals[mask]
        out = dict(
            n=len(obs),
            hits=int(obs.sum()),
            rate=obs.mean(),
            goals=g.sum(1).mean(),
            both=(g.min(1) > 0).mean(),
            solo=((g.max(1) >= 2) & (g.min(1) == 0)).mean(),
        )
        losses = {}
        for name, p in models.items():
            losses[name] = (p[mask] - obs) ** 2
            out[name] = dict(mean=p[mask].mean(), brier=losses[name].mean())
        _, idx = np.unique(week[mask], return_inverse=True)
        counts = np.bincount(idx)
        draws = np.random.default_rng(42).integers(
            len(counts), size=(2000, len(counts))
        )
        for a, b in [("level", "shared"), ("local", "level")]:
            diff = losses[a] - losses[b]
            totals = np.bincount(idx, weights=diff)
            sims = totals[draws].sum(1) / counts[draws].sum(1)
            out[a]["delta"] = diff.mean()
            out[a]["interval"] = np.quantile(sims, [0.025, 0.975]).tolist()
        return out

    output = {}
    for k in ["all", *LEAGUES]:
        mask = year >= 23
        if k != "all":
            mask &= league == k
        output[k] = {
            "total": summarize(mask),
            "weak": summarize(mask & profile),
            "around80": summarize(
                mask & (models["level"] >= 0.775) & (models["level"] < 0.825)
            ),
            **{str(s): summarize(mask & (year == s)) for s in [23, 24, 25]},
        }
    days = np.array([r["day"] for r in rows])
    regular = np.zeros(len(rows), dtype=bool)
    for yr, last in [(23, "2024-03-17"), (24, "2025-03-16"), (25, "2026-03-22")]:
        mask = (league == "B1") & (year == yr)
        regular |= mask & (days <= last)
        output["B1"]["weak" + str(yr)] = summarize(mask & profile)
    output["B1"]["regular"] = summarize(regular)
    output["B1"]["regularWeak"] = summarize(regular & profile)
    output["B1"]["playoffWeak"] = summarize(
        (league == "B1") & (year >= 23) & ~regular & profile
    )
    return output


if __name__ == "__main__":
    games, _, manifest = load(Path(sys.argv[1]), Path(sys.argv[2]))
    if manifest != json.loads(Path("docs/m3/combo-study.json").read_text())["manifest"]:
        raise ValueError("Inputs changed")
    print(json.dumps(report(list(features(games))), indent=2, allow_nan=False))
