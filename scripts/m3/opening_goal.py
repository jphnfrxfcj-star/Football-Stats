"""Descriptive event sequences and a separate pre-match test."""

import ast
from collections import defaultdict, deque, Counter
from itertools import groupby
from datetime import date
import json, re, sys
from pathlib import Path
import numpy as np
from combo_study import load, features
from combo_matrix import predict
from dynamic_leagues import context

LAST = {23: "2024-03-17", 24: "2025-03-16", 25: "2026-03-22"}


def phase(g):
    if g["league"] != "B1":
        return "other"
    if g["year"] in LAST and g["day"] > LAST[g["year"]]:
        return "playoffs"
    return "regular"


def sequence(g):
    if "minutes" not in g:
        return "missing"
    events = []
    for i, raw in enumerate(g["minutes"]):
        try:
            times = ast.literal_eval(raw)
        except (SyntaxError, ValueError):
            return "invalid"
        if not isinstance(times, list) or len(times) != g["goals"][i]:
            return "invalid"
        for t in times:
            if not re.fullmatch(r"(?:[1-9]|[1-8][0-9]|90)(?:\+[1-9][0-9]?)?", str(t)):
                return "invalid"
            parts = list(map(int, str(t).split("+")))
            if len(parts) > 1 and parts[0] not in (45, 90):
                return "invalid"
            events.append(((parts[0], parts[1] if len(parts) > 1 else 0), i))
    events.sort()
    if any(x[0] == y[0] and x[1] != y[1] for x, y in zip(events, events[1:])):
        return "ambiguous"
    if not events:
        return "nil"
    (minute, _), first = events[0]
    scores = [0, 0]
    equal = False
    for _, i in events:
        scores[i] += 1
        equal |= scores[0] == scores[1]
    return dict(
        first=first,
        minute=minute,
        second="none"
        if len(events) == 1
        else "extend"
        if events[1][1] == first
        else "equal",
        equal=equal,
    )


def prior_rates(past):
    # Fixed pseudocounts for small samples. Only earlier matches enter.
    out = []
    for leading in [True, False]:
        selected = [(lead, s) for lead, s in past if lead == leading]
        n = len(selected)
        out.extend(
            [
                n / 20,
                (sum(s == "extend" for _, s in selected) + 2) / (n + 5),
                (sum(s == "equal" for _, s in selected) + 2) / (n + 5),
            ]
        )
    return out


def attach(games):
    hist = defaultdict(lambda: deque(maxlen=20))
    for day, batch in groupby(games, key=lambda g: g["day"]):
        batch = list(batch)
        for g in batch:
            g["eventX"] = sum(
                (prior_rates(hist[g["league"], t]) for t in g["teams"]), []
            )
        for g in batch:
            s = sequence(g)
            g["event"] = s
            for i, t in enumerate(g["teams"]):
                hist[g["league"], t].append(
                    (s["first"] == i, s["second"])
                    if isinstance(s, dict)
                    else (None, None)
                )


def describe(rows):
    groups = defaultdict(list)
    audit = Counter()
    for g in rows:
        s = g["event"]
        audit["opener" if isinstance(s, dict) else s] += 1
        if not isinstance(s, dict):
            continue
        minute = s["minute"]
        groups["all"].append(s)
        groups["home" if s["first"] == 0 else "away"].append(s)
        groups[
            "time" + str(next(x for x in (15, 30, 45, 60, 75, 90) if minute <= x))
        ].append(s)
        if "strength" in g:
            diff = g["strength"][s["first"]] - g["strength"][1 - s["first"]]
            groups[
                "strong"
                if diff >= 0.5 - 1e-10
                else "weak"
                if diff <= -0.5 + 1e-10
                else "close"
            ].append(s)
            if g["joint"][0]:
                groups["profile"].append(s)
        groups[str(g["year"])].append(s)
    profile = [g for g in rows if "joint" in g and g["joint"][0]]
    return dict(
        audit=audit,
        profileN=len(profile),
        profileOvers=sum(sum(g["goals"]) >= 2 for g in profile),
        groups={
            k: dict(
                n=len(v),
                extend=sum(s["second"] == "extend" for s in v),
                equal=sum(s["second"] == "equal" for s in v),
                none=sum(s["second"] == "none" for s in v),
                ever=sum(s["equal"] for s in v),
            )
            for k, v in groups.items()
        },
    )


def prematch(rows):
    year = np.array([g["year"] for g in rows])
    y = np.array([sum(g["goals"]) >= 2 for g in rows], float)
    week = np.array([(date.fromisoformat(g["day"]).toordinal() - 1) // 7 for g in rows])
    pred = []
    for extra in [False, True]:
        x = np.array(
            [
                g["x"]
                + g["rates"]
                + g["strength"]
                + g["joint"]
                + (g["eventX"] if extra else [])
                for g in rows
            ]
        )
        p = np.zeros(len(rows))
        for yr in [24, 25]:
            train = (year >= 23) & (year < yr)
            p[year == yr] = predict(x, y, train, year == yr)
        pred.append(p)

    def score(m):
        a, b = [(p[m] - y[m]) ** 2 for p in pred]
        _, idx = np.unique(week[m], return_inverse=True)
        counts = np.bincount(idx)
        draw = np.random.default_rng(42).integers(len(counts), size=(2000, len(counts)))
        diff = np.bincount(idx, weights=b - a)[draw].sum(1) / counts[draw].sum(1)
        return dict(
            n=int(m.sum()),
            direct=a.mean(),
            extended=b.mean(),
            interval=np.quantile(diff, [0.025, 0.975]).tolist(),
        )

    return dict(
        total=score(year >= 24),
        first=score(year == 24),
        last=score(year == 25),
        profile=score((year >= 24) & np.array([bool(g["joint"][0]) for g in rows])),
    )


def study(games):
    # Playoffs have a separate descriptive series and never enter regular-season form.
    keep = [g for g in games if phase(g) != "playoffs"]
    rows = list(features(keep))
    context(keep)
    recent = [g for g in games if g["year"] >= 23 and g["day"] <= "2026-03-07"]
    attach([g for g in recent if phase(g) != "playoffs"])
    attach([g for g in recent if phase(g) == "playoffs"])
    out = {}
    for k in ["other", "regular", "playoffs"]:
        selected = [g for g in recent if phase(g) == k and g["league"] != "T1"]
        out[k] = describe(selected)
    out["leagues"] = {
        l: describe([g for g in recent if g["league"] == l])
        for l in sorted({g["league"] for g in recent} - {"B1", "T1"})
    }
    out["belgianTest"] = prematch(
        [g for g in rows if "eventX" in g and g["league"] == "B1"]
    )
    out["test"] = prematch(
        [g for g in rows if "eventX" in g and g["league"] not in ("B1", "T1")]
    )
    return out


if __name__ == "__main__":
    games, _, manifest = load(
        Path(sys.argv[1]), Path(sys.argv[2]), include_minutes=True
    )
    if manifest != json.loads(Path("docs/m3/combo-study.json").read_text())["manifest"]:
        raise ValueError("Inputs changed")
    print(json.dumps(study(games), indent=2, allow_nan=False))
