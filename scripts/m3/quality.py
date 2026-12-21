"""Reconstruct prior form and fit offline Over 1.5 variants."""

import csv
import hashlib
import json
import sys
from collections import defaultdict
from datetime import datetime
from itertools import groupby
from pathlib import Path

import numpy as np
from scipy.special import expit, logit
from train_contribution import compare, fit, weak

SOURCES = {
    "D1": (
        "bundesliga",
        "f7ac09c37baf40d5725126a28e59e53febdde44be3b950caa2fc2874a5a9f186",
    ),
    "E0": ("epl", "56bd750d2cb645e10d7403af52f6c8cd26b431088a70d8a8c66676442b2df5bd"),
    "SP1": (
        "laliga",
        "55ac7c74a8d69dd2f4c1858021faef01b45fe429cc9c031fc71c17be0ea1fa41",
    ),
}
ALIASES = {
    "Greuther Fuerth": "Greuther Furth",
    "FC Heidenheim": "Heidenheim",
    "FC Cologne": "FC Koln",
    "Arminia Bielefeld": "Bielefeld",
    "VfB Stuttgart": "Stuttgart",
    "St. Pauli": "St Pauli",
    "Hertha Berlin": "Hertha",
    "Mainz 05": "Mainz",
    "RasenBallsport Leipzig": "RB Leipzig",
    "Eintracht Frankfurt": "Ein Frankfurt",
    "Bayer Leverkusen": "Leverkusen",
    "Borussia M.Gladbach": "M'gladbach",
    "Borussia Dortmund": "Dortmund",
    "Hamburger SV": "Hamburg",
    "Manchester United": "Man United",
    "Manchester City": "Man City",
    "Wolverhampton Wanderers": "Wolves",
    "West Bromwich Albion": "West Brom",
    "Newcastle United": "Newcastle",
    "Nottingham Forest": "Nott'm Forest",
    "Real Sociedad": "Sociedad",
    "Real Oviedo": "Oviedo",
    "Athletic Club": "Ath Bilbao",
    "Real Betis": "Betis",
    "Real Valladolid": "Valladolid",
    "Celta Vigo": "Celta",
    "Espanyol": "Espanol",
    "Rayo Vallecano": "Vallecano",
    "SD Huesca": "Huesca",
    "Atletico Madrid": "Ath Madrid",
}


def read(path, digest):
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(path)
    with path.open(encoding="utf-8-sig") as file:
        return list(csv.DictReader(file))


def load_xg(folder, league):
    result = {}
    if league in SOURCES:
        name, digest = SOURCES[league]
        for r in read(folder / (name + "_raw.csv"), digest):
            teams = [r[s + "_team"] for s in ("home", "away")]
            key = (r["date"][:10], *(ALIASES.get(t, t) for t in teams))
            if key in result:
                raise ValueError(key)
            result[key] = r
    return result


def strength(history):
    if len(history) < 10:
        return None, None
    return (
        sum(m["gf"] for m in history[-10:]) <= 12,
        sum(m["ga"] for m in history[-10:]) >= 15,
    )


def form(history):
    recent = history[-10:]

    def average(k):
        vals = [m[k] for m in recent]
        return sum(vals) / 10 if len(vals) == 10 and None not in vals else None

    def conditional(k, flag):
        # Five pseudo-games at the team's own twenty-game rate.
        games = history[-20:]
        selected = [m[k] for m in games if m[flag]]
        return (sum(selected) + 5 * sum(m[k] for m in games) / len(games)) / (
            5 + len(selected)
        )

    return {
        "shots": [average("sf"), average("sa")],
        "attack": [conditional("gf", "poor_defence")],
        "defence": [conditional("ga", "poor_attack")],
        "xg": [average("xf"), average("xa")],
    }


def enrich(rows, folder, xfolder):
    audit = json.loads(
        (Path(__file__).parents[2] / "docs/m3/contribution-archive.json").read_text()
    )
    index = {(r["division"], r["date"], r["home"], r["away"]): r for r in rows}
    coverage = {}
    for league in sorted({r["division"] for r in rows}):
        xg = load_xg(xfolder, league) if xfolder is not None else {}
        matched = 0
        history = defaultdict(list)
        for year in range(15, 26):
            name = f"{league}-{year}{year + 1}.csv"
            games = [g for g in read(folder / name, audit[name]) if g["Date"]]
            for g in games:
                fmt = "%d/%m/%Y" if len(g["Date"].split("/")[-1]) == 4 else "%d/%m/%y"
                g["day"] = datetime.strptime(g["Date"], fmt).date().isoformat()
            for day, batch in groupby(
                sorted(games, key=lambda g: g["day"]), lambda g: g["day"]
            ):
                pending = []
                for g in batch:
                    teams = (g["HomeTeam"], g["AwayTeam"])
                    key = (day, *teams)
                    goals = [int(g[k]) for k in ("FTHG", "FTAG")]
                    shots = [int(g[k]) if g[k] else None for k in ("HST", "AST")]
                    expected = [None, None]
                    x = xg.get(key)
                    if x and goals == [int(x["home_goals"]), int(x["away_goals"])]:
                        expected = [float(x["home_xg"]), float(x["away_xg"])]
                        if not all(np.isfinite(v) and v >= 0 for v in expected):
                            raise ValueError(key)
                        matched += 1
                    h = [
                        [m for m in history[t] if m["year"] >= year - 4] for t in teams
                    ]
                    row = index.pop((league, *key), None)
                    if row:
                        for team, past in zip("ab", h):
                            if len(past) < 20 or any(
                                sum(m[k] for m in past[-10:]) != row[team][field]
                                for k, field in (("gf", "scored"), ("ga", "against"))
                            ):
                                raise ValueError(key)
                        if row["y"] != int(sum(goals) >= 2):
                            raise ValueError(key)
                        a, b = map(form, h)
                        row["inputs"] = {k: a[k] + b[k] for k in a}
                    for i, t in enumerate(teams):
                        attack, defence = strength(h[1 - i])
                        pending.append(
                            (
                                t,
                                {
                                    "year": year,
                                    "gf": goals[i],
                                    "ga": goals[1 - i],
                                    "sf": shots[i],
                                    "sa": shots[1 - i],
                                    "xf": expected[i],
                                    "xa": expected[1 - i],
                                    "poor_attack": attack,
                                    "poor_defence": defence,
                                },
                            )
                        )
                for t, m in pending:
                    history[t].append(m)
        coverage[league] = {"source": len(xg), "matched": matched}
    if index:
        raise ValueError("Unmatched predictions")
    return coverage


def evaluate(rows, keys):
    def vector(r):
        return [v for k in keys for v in r["inputs"][k]]

    eligible = [r for r in rows if None not in vector(r)]
    train = [r for r in eligible if r["year"] <= 22]
    test = [r for r in eligible if r["year"] >= 23]
    mean, scale, w = fit(
        np.array(list(map(vector, train))),
        np.array([r["p"] for r in train]),
        np.array([r["y"] for r in train]),
    )
    z = (np.array(list(map(vector, test))) - mean) / np.where(scale > 0, scale, 1)
    q = expit(logit([r["p"] for r in test]) + z @ w)
    groups = {}

    def add(name, predicate):
        mask = np.array([predicate(r) for r in test])
        if mask.any():
            groups[name] = compare([r for r, keep in zip(test, mask) if keep], q[mask])

    def pair(r):
        return weak(r["a"]) and weak(r["b"])

    add("all", lambda r: True)
    add("weak", pair)
    add("weak8", lambda r: pair(r) and min(r["a"]["overs"], r["b"]["overs"]) >= 8)
    add(
        "dependent",
        lambda r: (
            pair(r)
            and any(
                r[t]["overs"] >= 8 and 2 * r[t]["opponentOnly"] >= r[t]["overs"]
                for t in "ab"
            )
        ),
    )
    for year in range(23, 26):
        add(str(year), lambda r, year=year: r["year"] == year)
        add("weak" + str(year), lambda r, year=year: pair(r) and r["year"] == year)
    return {
        "train": len(train),
        "trainWeak": sum(map(pair, train)),
        "keys": keys,
        "mean": mean.tolist(),
        "scale": scale.tolist(),
        "weights": w.tolist(),
        "groups": groups,
    }


if __name__ == "__main__":
    rows = json.loads(Path(sys.argv[1]).read_text())
    coverage = enrich(rows, Path(sys.argv[2]), Path(sys.argv[3]))
    variants = [
        "shots",
        "attack",
        "defence",
        "attack defence",
        "shots attack defence",
        "xg",
        "xg shots attack defence",
    ]
    print(
        json.dumps(
            {
                "coverage": coverage,
                "withoutXgMatched": evaluate(
                    [r for r in rows if None not in r["inputs"]["xg"]],
                    ["shots", "attack", "defence"],
                ),
                "models": {v: evaluate(rows, v.split()) for v in variants},
            },
            indent=2,
            allow_nan=False,
        )
    )
