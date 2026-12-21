"""Chronological league profiles for Over 1.5, independent of odds."""

from collections import defaultdict, deque
from datetime import date
from itertools import groupby
from pathlib import Path
import json
import sys
import numpy as np
from combo_study import LEAGUES, features, load
from league_effects import forecast


def tier(ppg):
    return 2 if ppg >= 1.8 else 0 if ppg < 1.1 else 1


def context(games):
    history = defaultdict(lambda: deque(maxlen=20))
    league = defaultdict(lambda: deque(maxlen=300))
    for day, batch in groupby(games, key=lambda g: g["day"]):
        batch = list(batch)
        before = {}
        for g in batch:
            division = g["league"]
            if "x" not in g:
                continue
            h, a = [sum(history[division, t]) / 20 for t in g["teams"]]
            weak = int(g["extra"][-2])
            g["tier"] = "".join(str(t) for t in sorted([tier(h), tier(a)]))
            g["strength"] = [
                h,
                a,
                abs(h - a),
                int(tier(h) == tier(a)),
                int(g["tier"] == "02"),
                int(g["tier"] == "00"),
            ]
            if division not in before:
                before[division] = np.mean(league[division], axis=0).tolist()
            rates = before[division]
            g["rates"] = rates
            g["joint"] = [
                weak,
                weak * rates[2],
                weak * abs(h - a),
                abs(h - a) * rates[2],
                rates[2] * int(g["tier"] == "00"),
                rates[2] * int(g["tier"] == "02"),
            ]
        for g in batch:
            division = g["league"]
            x, y = g["goals"]
            league[division].append(
                [
                    x,
                    y,
                    int(x + y >= 2),
                    int(x == y == 0),
                    int((x, y) == (1, 0)),
                    int((x, y) == (0, 1)),
                    int(x * y > 0),
                ]
            )
            for t, d in zip(g["teams"], (x - y, y - x)):
                history[division, t].append(3 if d > 0 else 1 if d == 0 else 0)


def study(games):
    rows = list(features(games))
    context(games)
    year = np.array([r["year"] for r in rows])
    league = np.array([r["league"] for r in rows])
    week = np.array([(date.fromisoformat(r["day"]).toordinal() - 1) // 7 for r in rows])
    weak = np.array([r["joint"][0] for r in rows], bool)
    pair = np.array([r["tier"] for r in rows])
    goals = np.array([r["goals"] for r in rows])
    y = (goals.sum(1) >= 2).astype(float)
    gap = np.array([r["strength"][0] - r["strength"][1] for r in rows])
    fav = np.abs(gap) >= 0.5 - 1e-10
    fg = np.where(gap > 0, goals[:, 0], goals[:, 1])
    variants = {
        "level": [],
        "rolling": ["rates"],
        "strength": ["strength"],
        "combined": ["rates", "strength", "joint"],
    }
    probs = {}
    for name, blocks in variants.items():
        x = np.array([r["x"] + sum((r[k] for k in blocks), []) for r in rows], float)
        p = np.full(len(rows), np.nan)
        for yr in (23, 24, 25):
            p[year == yr] = forecast(x, y, year < yr, year == yr, "level")
        probs[name] = p

    def summary(m, interval=False):
        if not m.any():
            return None
        a, b = goals[m].T
        f = m & fav
        out = dict(
            n=int(m.sum()),
            hits=int(y[m].sum()),
            over=y[m].mean(),
            home=a.mean(),
            away=b.mean(),
            nil=((a == 0) & (b == 0)).mean(),
            oneHome=((a == 1) & (b == 0)).mean(),
            oneAway=((a == 0) & (b == 1)).mean(),
            favN=int(f.sum()),
            favTwo=int((fg[f] >= 2).sum()),
            favSolo=int(((fg[f] >= 2) & (goals[f].min(1) == 0)).sum()),
        )
        ref = (probs["level"][m] - y[m]) ** 2
        if interval:
            _, idx = np.unique(week[m], return_inverse=True)
            count = np.bincount(idx)
            draws = np.random.default_rng(42).integers(
                len(count), size=(2000, len(count))
            )
        for k, p in probs.items():
            loss = (p[m] - y[m]) ** 2
            out[k] = dict(
                mean=p[m].mean(), brier=loss.mean(), delta=(loss - ref).mean()
            )
            if interval and k != "level":
                sims = np.bincount(idx, weights=loss - ref)[draws].sum(1) / count[
                    draws
                ].sum(1)
                out[k]["interval"] = np.quantile(sims, [0.025, 0.975]).tolist()
        return out

    output = {}
    for k in ["all", *LEAGUES]:
        m = year >= 23
        if k != "all":
            m &= league == k
        output[k] = dict(
            total=summary(m, True),
            weak=summary(m & weak, True),
            seasons={s: summary(m & (year == s)) for s in (23, 24, 25)},
            tiers={
                t: summary(m & (pair == t))
                for t in ("00", "01", "02", "11", "12", "22")
            },
        )
    return output


if __name__ == "__main__":
    games, _, manifest = load(Path(sys.argv[1]), Path(sys.argv[2]))
    if manifest != json.loads(Path("docs/m3/combo-study.json").read_text())["manifest"]:
        raise ValueError("Inputs changed")
    print(json.dumps(study(games), indent=2, allow_nan=False))
