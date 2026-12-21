"""Chronological research replay, no application writes."""

import csv
import hashlib
import json
import sys
from collections import defaultdict, Counter
from datetime import date
from itertools import groupby, combinations
from math import prod
from pathlib import Path

import numpy as np
from scipy.special import expit
from scipy.optimize import minimize

LEAGUES = dict(
    E0="ENGLAND 1",
    E1="ENGLAND 2",
    E2="ENGLAND 3",
    E3="ENGLAND 4",
    D1="GERMANY 1",
    D2="GERMANY 2",
    SP1="SPAIN 1",
    SP2="SPAIN 2",
    I1="ITALY 1",
    I2="ITALY 2",
    B1="BELGIUM 1",
    SC0="SCOTLAND 1",
    G1="GREECE 1",
    F1="FRANCE 1",
    F2="FRANCE 2",
    N1="NETHERLANDS 1",
    P1="PORTUGAL 1",
    T1="TURKEY 1",
)
MARKETS = ["O15", "BTTS", "O25"]


def read(path):
    with path.open(encoding="utf-8-sig", errors="replace") as f:
        return list(csv.DictReader(f))


def price(v):
    x = float(v or 0)
    return (
        int(round(x * 100))
        if 1.1 <= x <= 4 and abs(x * 100 - round(x * 100)) < 1e-6
        else 0
    )


def load(folder, extra, *, include_minutes=False, footystats_over25=False):
    manifest = {}

    def table(path):
        manifest[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
        return read(path)

    sources = defaultdict(list)
    for r in table(extra):
        sources[r["League"]].append(r)
    games = []
    coverage = {}
    for league, name in LEAGUES.items():
        local = {}
        for y in range(15, 26):
            for r in table(folder / f"{league}-{y}{y + 1}.csv"):
                if not r["Date"] or not r["FTHG"].isdigit() or not r["FTAG"].isdigit():
                    continue
                d, m, yr = map(int, r["Date"].split("/"))
                day = date(2000 + yr % 100, m, d).isoformat()
                teams = (r["HomeTeam"], r["AwayTeam"])
                key = (day, *teams)
                if key in local or r["Div"] != league or not all(teams):
                    raise ValueError(key)
                local[key] = dict(
                    day=day,
                    teams=teams,
                    league=league,
                    year=y,
                    goals=(int(r["FTHG"]), int(r["FTAG"])),
                    shots=[
                        int(r[k]) if (r.get(k) or "").isdigit() else None
                        for k in ("HST", "AST")
                    ],
                    prices=[0, 0, 0 if footystats_over25 else price(r.get("B365>2.5"))],
                )

        # Match aliases by dated home/away schedules only, without using scores.
        def calendars(keys):
            result = defaultdict(set)
            for day, h, a in keys:
                result[h].add((day, 0))
                result[a].add((day, 1))
            return result

        ref = calendars(k for k in local if k[0] >= "2023-07-01")
        remote = sources[name]
        alt = calendars((r["Date"][:10], r["Home"], r["Away"]) for r in remote)
        aliases = {}
        for team, events in alt.items():
            ranks = sorted([(len(events & v), t) for t, v in ref.items()], reverse=True)
            if ranks[0][0] >= 6 and ranks[0][0] >= ranks[1][0] + 3:
                aliases[team] = ranks[0][1]
        dup = Counter(aliases.values())
        matched = 0
        used = set()
        for r in remote:
            h, a = aliases.get(r["Home"]), aliases.get(r["Away"])
            k = (r["Date"][:10], h, a)
            if k not in local or dup[h] != 1 or dup[a] != 1:
                continue
            if k in used:
                raise ValueError(k)
            used.add(k)
            g = local[k]
            if g["goals"] != (int(r["Goals_H_FT"]), int(r["Goals_A_FT"])):
                continue
            matched += 1
            if include_minutes:
                g["minutes"] = (r["Goals_H_Minutes"], r["Goals_A_Minutes"])
            g["prices"][:2] = [price(r["Odd_Over15_FT"]), price(r["Odd_BTTS_Yes"])]
            if footystats_over25:
                g["prices"][2] = price(r["Odd_Over25_FT"])
                g["opposite"] = [float(r[k] or 0) for k in ("Odd_Under15_FT", "Odd_BTTS_No", "Odd_Under25_FT")]
        coverage[league] = [len(local), len(remote), matched]
        games.extend(local.values())
    return (
        sorted(games, key=lambda g: (g["day"], g["league"], g["teams"])),
        coverage,
        manifest,
    )


def features(games, *, batch_key=lambda g: g["day"]):
    hist = defaultdict(list)
    for _, batch in groupby(games, key=batch_key):
        pending = []
        for g in batch:
            now = date.fromisoformat(g["day"]).toordinal()
            league = g["league"]
            h = [hist[league, t] for t in g["teams"]]
            x = []
            extra = []
            for past in h:
                if len(past) < 20:
                    continue
                last = past[-10:]
                x.extend([min(14, now - past[-1][0]), int(now - past[-1][0] <= 4)])
                for side in [1, 2]:
                    for n in [5, 20]:
                        x.append(sum(m[side] for m in past[-n:]) / n)
                    shots = [m[side + 2] for m in last if m[side + 2] is not None]
                    x.extend(
                        [sum(shots) / len(shots) if shots else 4, int(len(shots) < 10)]
                    )
                    vs = [m[side] for m in past[-20:] if m[side + 4]]
                    extra.append(
                        (sum(vs) + 5 * sum(m[side] for m in past[-20:]) / 20)
                        / (5 + len(vs))
                    )
                overs = sum(m[1] + m[2] >= 2 for m in last)
                extra.extend(
                    [
                        sum(m[1] == 0 for m in last) / 10,
                        sum(m[1] == 0 and m[2] >= 2 for m in last) / max(1, overs),
                        sum(m[2] >= 2 for m in last) / max(1, overs),
                    ]
                )
            if len(x) == 20:
                profile = all(
                    sum(m[1] for m in p[-10:]) <= 12
                    and sum(m[2] for m in p[-10:]) >= 15
                    for p in h
                )
                g["x"] = [int(league == l) for l in LEAGUES] + x
                g["extra"] = extra + [int(profile), min(extra[3], extra[8])]
                yield g
            for i, t in enumerate(g["teams"]):
                opp = h[1 - i][-10:]
                pending.append(
                    (
                        (league, t),
                        (
                            now,
                            g["goals"][i],
                            g["goals"][1 - i],
                            g["shots"][i],
                            g["shots"][1 - i],
                            len(opp) == 10 and sum(m[2] for m in opp) >= 15,
                            len(opp) == 10 and sum(m[1] for m in opp) <= 12,
                        ),
                    )
                )
        for key, row in pending:
            hist[key].append(row)


def labels(g):
    a, b = g["goals"]
    return [int(a + b >= 2), int(a * b > 0), int(a + b >= 3)]


def train(games, rich):
    x = np.array([g["x"] + (g["extra"] if rich else []) for g in games], float)
    y = np.array([labels(g) for g in games])
    years = np.array([g["year"] for g in games])
    train = years < 21
    tune = (years >= 21) & (years < 23)
    test = years >= 23
    mean = x[train].mean(0)
    scale = x[train].std(0)
    z = np.column_stack([np.ones(len(x)), (x - mean) / np.where(scale > 0, scale, 1)])
    fit = z[train]
    scores = {}
    for i, market in enumerate(MARKETS):

        def objective(w):
            logits = fit @ w
            loss = (
                np.logaddexp(0, logits).sum()
                - target @ logits
                + penalty * (w[1:] @ w[1:]) / 2
            )
            return loss, fit.T @ (expit(logits) - target) + penalty * np.r_[0, w[1:]]

        target = y[train, i]
        options = []
        for penalty in [10, 100, 1000]:
            result = minimize(
                objective, np.zeros(z.shape[1]), jac=True, method="L-BFGS-B"
            )
            if not result.success:
                raise RuntimeError(result.message)
            p = expit(z @ result.x)
            options.append((float(np.mean((p[tune] - y[tune, i]) ** 2)), penalty, p))
        loss, chosen, p = min(options, key=lambda o: o[0])
        scores[market] = dict(
            penalty=chosen, tune=loss, test=float(np.mean((p[test] - y[test, i]) ** 2))
        )
        for g, v in zip(games, p):
            if g["year"] >= 23:
                g.setdefault("rich" if rich else "base", []).append(float(v))
    return scores


def select(day, idx):
    # A common shortlist limits large Saturdays and is independent of outcomes.
    eligible = [g for g in day if g["prices"][idx]]
    candidates = sorted(eligible, key=lambda g: -g["base"][idx])[:12]
    best = {}

    def explore(start, legs, cents, p, q, clubs, leagues):
        size = len(legs)
        if size >= 2 and cents >= 2 * 100**size:
            odd = cents / 100**size
            band = 0 if odd < 2.5 else 1 if odd < 3 else 2
            criteria = [
                p,
                p * odd,
                q,
                (p * q) ** 0.5 * odd**0.5 * 0.95 ** (size - len(leagues)),
            ]
            for builder, value in zip("ABCD", criteria):
                key = builder, band
                if key not in best or value > best[key][0]:
                    best[key] = (
                        value,
                        legs,
                        odd,
                        q
                        if builder == "C"
                        else (p * q) ** 0.5
                        if builder == "D"
                        else p,
                    )
        if size >= 6:
            return
        for j in range(start, len(candidates)):
            g = candidates[j]
            total = cents * g["prices"][idx]
            if total > 4 * 100 ** (size + 1) or clubs.intersection(g["teams"]):
                continue
            explore(
                j + 1,
                legs + [g],
                total,
                p * g["base"][idx],
                q * g["rich"][idx],
                clubs.union(g["teams"]),
                leagues | {g["league"]},
            )

    explore(0, [], 1, 1, 1, set(), set())
    return best


def replay(games):
    for day, batch in groupby(games, key=lambda g: g["day"]):
        rows = list(batch)
        for i, market in enumerate(MARKETS):
            winners = select(rows, i)
            for (builder, band), (_, legs, odd, p) in winners.items():
                yield dict(
                    day=day,
                    season=legs[0]["year"],
                    market=market,
                    builder=builder,
                    band=band,
                    price=odd,
                    p=p,
                    won=all(labels(g)[i] for g in legs),
                    legs=[
                        [g["league"], *g["teams"], *g["goals"], g["prices"][i] / 100]
                        for g in legs
                    ],
                )


if __name__ == "__main__":
    games, coverage, manifest = load(Path(sys.argv[1]), Path(sys.argv[2]))
    samples = list(features(games))
    print(len(samples), file=sys.stderr)
    info = dict(
        coverage=coverage,
        manifest=manifest,
        years=dict(Counter(g["year"] for g in samples)),
        base=train(samples, False),
        rich=train(samples, True),
    )
    test = [g for g in samples if g["year"] >= 23]
    info["eligible"] = [sum(bool(g["prices"][i]) for g in test) for i in range(3)]
    print(info["eligible"], file=sys.stderr)
    from combo_summary import size_test

    json.dump(
        dict(info=info, tickets=list(replay(test)) + list(size_test(test))),
        sys.stdout,
        allow_nan=False,
    )
