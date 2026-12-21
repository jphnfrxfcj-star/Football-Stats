"""Compare frozen Combi 2 policies on archived Over 1.5 snapshots."""

import argparse
import json
from collections import Counter, defaultdict
from datetime import date
from math import exp, floor, log as natural_log, prod
from pathlib import Path

import numpy as np

BUILDERS = ("V1", "V2", "V3", "V4", "V5", "V6")
BANDS = ((2, 2.5), (2.5, 3), (3, 3.5), (3.5, 4), (3, 4))
QUALITY_MODEL = Path(__file__).resolve().parents[2] / "server/m3/quality-v1.json"


def week(day):
    return (date.fromisoformat(day).toordinal() - 1) // 7


def price_band(odd, band):
    lower, upper = BANDS[band]
    return lower <= odd and (odd < upper or upper == 4 and odd == upper)


def net(ticket):
    return ticket["odd"] * ticket["won"] - 1 if ticket else 0


def reliability_bins(prior):
    cells = defaultdict(list)
    for day in prior:
        for game in day["fixtures"]:
            if game["candidateSource"] != "quality" or game["proSource"] != "pro":
                continue
            cell = floor(game["candidate"] * 20)
            error = game["candidate"] - game["y"]
            for division in (game["division"], "all"):
                cells[division, cell].append((week(day["date"]), error))
    penalties = {}
    for key, rows in cells.items():
        if len(rows) < 200:
            continue
        _, idx = np.unique([w for w, _ in rows], return_inverse=True)
        counts = np.bincount(idx)
        totals = np.bincount(idx, weights=[e for _, e in rows])
        draws = np.random.default_rng(42).integers(
            len(counts), size=(2000, len(counts))
        )
        penalties[key] = max(
            0, float(np.quantile(totals[draws].sum(1) / counts[draws].sum(1), 0.95))
        )
    return penalties


def conservative(game, penalties):
    if game["candidateSource"] != "quality":
        return game["candidate"], game["candidateSource"]
    cell = floor(game["candidate"] * 20)
    division = game["division"]
    for key in ((division, cell), ("all", cell)):
        if key in penalties:
            return max(0, game["candidate"] - penalties[key]), key[0]
    return game["candidate"], "unestimated"


def make_ticket(legs, odd):
    ids = tuple(sorted(g["id"] for g in legs))

    def chance(source):
        values = [g[source] for g in legs]
        return prod(values) if None not in values else None

    phases = {g["phase"] for g in legs if g["division"] == "B1"}
    belgium = "none" if not phases else "+".join(sorted(phases))
    return dict(
        ids=ids,
        odd=odd,
        won=all(g["y"] for g in legs),
        pro=chance("pro"),
        candidate=chance("candidate"),
        belgium=belgium,
        payoutStress=prod(g["cents"] * 99 for g in legs) / 10000 ** len(legs),
        sources=dict(Counter(g["candidateSource"] for g in legs)),
    )


def tickets(fixtures, *, lowered=False, paired=False):
    games = sorted(
        (
            g
            for g in fixtures
            if 110 <= g["cents"] <= 400
            and g["eligible"]
            and (
                not paired
                or g["proSource"] == "pro"
                and g["candidateSource"] == "quality"
            )
        ),
        key=lambda g: g["id"],
    )
    numerators = [(g["cents"] * 99 if lowered else g["cents"], g) for g in games]
    base = 10000 if lowered else 100

    def visit(start, legs, clubs, numerator, denominator):
        if len(legs) >= 2 and numerator >= 2 * denominator:
            yield legs, numerator / denominator
        if len(legs) == 6:
            return
        for index in range(start, len(numerators)):
            price, game = numerators[index]
            used = set(game["clubs"])
            next_num, next_den = numerator * price, denominator * base
            if price * 10 < base * 11 or next_num > 4 * next_den or clubs & used:
                continue
            yield from visit(index + 1, (*legs, game), clubs | used, next_num, next_den)

    yield from visit(0, (), set(), 1, 1)


def selection(day, penalties, *, lowered=False, paired=False):
    top = [dict() for _ in BANDS]
    sizes = [defaultdict(list) for _ in BANDS]
    counts = [0 for _ in BANDS]
    scored = [Counter() for _ in BANDS]
    production_ids = day["lower"] if lowered else day["original"]
    by_id = {g["id"]: g for g in day["fixtures"]}
    conservative_by_id = {
        g["id"]: conservative(g, penalties)
        for g in day["fixtures"]
        if g["candidate"] is not None
    }
    for legs, odd in tickets(day["fixtures"], lowered=lowered, paired=paired):
        ticket = make_ticket(legs, odd)
        p, q = ticket["pro"], ticket["candidate"]
        complete = p is not None and q is not None
        if complete:
            reliability = [conservative_by_id[g["id"]] for g in legs]
            cautious = prod(item[0] for item in reliability)
            ticket["reliability"] = dict(Counter(item[1] for item in reliability))
        for band, (lo, hi) in enumerate(BANDS):
            if not price_band(odd, band):
                continue
            counts[band] += 1
            if not complete:
                continue
            scored[band]["complete"] += 1
            distance = abs(odd - (lo + hi) / 2)
            for builder, score in (
                ("V1shared", p * odd - 1 + (1 / len(legs) - distance * 0.1) / 100),
                ("V2", p),
                ("V3", q),
                ("V4", cautious),
                ("V5", min(p, q)),
            ):
                # Reproduce the production first-pick tie: edge, distance, then size.
                tie = (
                    (-p * odd, distance, len(legs))
                    if builder == "V1shared"
                    else (distance,)
                )
                rank = (-score, *tie, ticket["ids"])
                previous = top[band].get(builder)
                if previous is None or rank < previous[0]:
                    top[band][builder] = rank, ticket
            if len(legs) in (2, 3):
                sizes[band][len(legs)].append(ticket)
    out = [{k: t for k, (_, t) in row.items()} for row in top]
    size_pairs = (
        [closest_pair(s[2], s[3]) for s in sizes] if not (lowered or paired) else []
    )
    if not paired:
        for band, ids in enumerate(production_ids):
            if ids:
                legs = [by_id[i] for i in ids]
                odd = (
                    prod(g["cents"] * 99 for g in legs) / 10000 ** len(legs)
                    if lowered
                    else prod(g["cents"] for g in legs) / 100 ** len(legs)
                )
                if not price_band(odd, band):
                    raise ValueError(
                        f"Production replay has wrong band {day['date']}, {ids}, {odd}"
                    )
                out[band]["V1"] = make_ticket(legs, odd)
    return out, counts, scored, size_pairs


def relaxed_v3(fixtures):
    """Highest quality chance with full observed history, regardless of frequency."""
    games = sorted(
        (
            g
            for g in fixtures
            if g["cents"] >= 110 and g["enough"] and g["candidate"] is not None
        ),
        key=lambda g: (-g["candidate"], g["id"]),
    )
    top = [None for _ in BANDS]

    def visit(start, legs, clubs, numerator, denominator, p):
        if len(legs) >= 2 and numerator >= 2 * denominator:
            odd = numerator / denominator
            for b, (lo, hi) in enumerate(BANDS):
                if price_band(odd, b):
                    rank = (
                        -p,
                        abs(odd - (lo + hi) / 2),
                        tuple(sorted(g["id"] for g in legs)),
                    )
                    if top[b] is None or rank < top[b][0]:
                        top[b] = rank, make_ticket(legs, odd)
        if len(legs) == 6:
            return
        for i in range(start, len(games)):
            game = games[i]
            q = p * game["candidate"]
            # Further legs can only lower this probability. Leave exact ties searchable.
            if all(result and q < -result[0][0] - 1e-14 for result in top):
                break
            used = set(game["clubs"])
            new_num, new_den = numerator * game["cents"], denominator * 100
            if new_num <= 4 * new_den and not clubs & used:
                visit(i + 1, (*legs, game), clubs | used, new_num, new_den, q)

    visit(0, (), set(), 1, 1, 1)
    return [{"V3": value[1]} if value else {} for value in top]


def closest_pair(twos, threes):
    best = None
    for two in twos:
        for three in threes:
            if abs(two["odd"] - three["odd"]) > 0.05 + 1e-12:
                continue
            rank = (-(two["pro"] + three["pro"]), two["ids"], three["ids"])
            if best is None or rank < best[0]:
                best = rank, two, three
    return (best[1], best[2]) if best else (None, None)


def summarize(rows, available):
    ordered = [t for t in rows if t]
    n = len(ordered)
    running = peak = drawdown = streak = worst = 0
    sources = Counter()
    reliability = Counter()
    groups = Counter()
    for t in ordered:
        running += net(t)
        peak = max(peak, running)
        drawdown = max(drawdown, peak - running)
        streak = 0 if t["won"] else streak + 1
        worst = max(worst, streak)
        sources.update(t["sources"])
        reliability.update(t.get("reliability", {}))
        groups[t["belgium"]] += 1
    return dict(
        available=available,
        played=n,
        skipped=available - n,
        wins=sum(t["won"] for t in ordered),
        unique=len({t["ids"] for t in ordered}),
        net=running,
        netPerDay=running / available if available else None,
        hitRate=sum(t["won"] for t in ordered) / n if n else None,
        roi=running / n if n else None,
        drawdown=drawdown,
        longestLoss=worst,
        averageOdd=sum(t["odd"] for t in ordered) / n if n else None,
        meanBreakEven=sum(1 / t["odd"] for t in ordered) / n if n else None,
        stressRoi=(
            sum(t["payoutStress"] * t["won"] - 1 for t in ordered) / n if n else None
        ),
        sources=dict(sources),
        reliability=dict(reliability),
        belgium=dict(groups),
    )


def comparison(rows):
    if not rows:
        return None
    groups = defaultdict(list)
    shared = same = common = 0
    both_diff = []
    for day, old, new in rows:
        delta = net(new) - net(old)
        groups[week(day)].append(delta)
        if old and new:
            common += 1
            same += old["ids"] == new["ids"]
            shared += len(set(old["ids"]) & set(new["ids"]))
            both_diff.append(delta)
    totals = np.array([sum(v) for v in groups.values()])
    counts = np.array([len(v) for v in groups.values()])
    draws = np.random.default_rng(42).integers(len(counts), size=(2000, len(counts)))
    return dict(
        days=len(rows),
        both=common,
        identical=same,
        sharedLegs=shared,
        delta=float(totals.sum() / counts.sum()),
        bothDelta=sum(both_diff) / common if common else None,
        interval=np.quantile(
            totals[draws].sum(1) / counts[draws].sum(1), [0.025, 0.975]
        ).tolist(),
    )


def calibration(rows, a, b):
    paired = [r for r in rows if r[a] is not None and r[b] is not None]
    out = {}
    for key in (a, b):
        cells = defaultdict(list)
        for r in paired:
            cells[floor(r[key] * 20)].append(r)
        out[key] = dict(
            n=len(paired),
            brier=(
                sum((r[key] - r["y"]) ** 2 for r in paired) / len(paired)
                if paired
                else None
            ),
            bands=[
                dict(
                    lower=cell / 20,
                    n=len(data),
                    predicted=sum(r[key] for r in data) / len(data),
                    observed=sum(r["y"] for r in data) / len(data),
                )
                for cell, data in sorted(cells.items())
            ],
        )
    return out


def filters(name, ticket):
    if not ticket:
        return {}
    p = ticket["pro"] if name in ("V1", "V2") else ticket["candidate"]
    if p is None:
        return {}
    edge = p * ticket["odd"] - 1
    return {"positive": edge > 0, "five": edge >= 0.05, "ten": edge >= 0.10}


def analyze(data):
    days = data["days"]
    log = []
    chosen = {}
    prior = []
    for year in sorted({d["year"] for d in days}):
        penalties = reliability_bins(prior)
        # 2025/26 ends before the scheduled finish in this price archive.
        full_years = {d["year"] for d in prior if d["year"] in (23, 24)}
        choices = []
        for band in range(len(BANDS)):
            if len(full_years) < 2:
                choices.append("V2")
                continue
            earlier = [
                r for r in log if r["year"] in full_years and r["available"][band]
            ]
            choices.append(
                max(
                    ("V2", "V3", "V4", "V5"),
                    key=lambda name: sum(
                        net(r["top"][band].get(name)) for r in earlier
                    ),
                )
            )
        chosen[year] = choices
        for day in (d for d in days if d["year"] == year):
            top, counts, scored, sizes = selection(day, penalties)
            lower, _, _, _ = selection(day, penalties, lowered=True)
            loose = relaxed_v3(day["fixtures"])
            paired, paired_counts, _, _ = selection(day, penalties, paired=True)
            eligible = [g for g in day["fixtures"] if g["eligible"] and g["cents"]]
            reason = (
                "available"
                if eligible
                else (
                    "unknown-kickoff"
                    if not day["fixtures"]
                    else (
                        "missing-price"
                        if not any(g["cents"] for g in day["fixtures"])
                        else (
                            "insufficient-history"
                            if not any(
                                g["cents"] and g["enough"] for g in day["fixtures"]
                            )
                            else "frequency-or-no-eligible-price"
                        )
                    )
                )
            )
            updated = [
                (
                    None
                    if not ids
                    else make_ticket(
                        legs := [g for g in day["fixtures"] if g["id"] in ids],
                        prod(g["cents"] for g in legs) / 100 ** len(legs),
                    )
                )
                for ids in day["updated"]
            ]
            for band, name in enumerate(choices):
                for group in (top, lower, paired):
                    if name in group[band]:
                        group[band]["V6"] = group[band][name]
            log.append(
                dict(
                    date=day["date"],
                    year=year,
                    top=top,
                    lower=lower,
                    loose=loose,
                    paired=paired,
                    pairedCounts=paired_counts,
                    updated=updated,
                    sizes=sizes,
                    count=counts,
                    scored=[dict(c) for c in scored],
                    adaptive=choices,
                    reason=reason,
                    available=[
                        bool(c or t.get("V1") or u)
                        for c, t, u in zip(counts, top, updated)
                    ],
                )
            )
        prior.extend(d for d in days if d["year"] == year)
    bands = []
    for b, bounds in enumerate(BANDS):
        usable = [r for r in log if r["available"][b]]
        n = len(usable)
        base = [r["top"][b].get("V1") for r in usable]
        updated = [r["updated"][b] for r in usable]
        per_builder = {}
        for name in (*BUILDERS, "V1shared"):
            selected = [r["top"][b].get(name) for r in usable]
            paired_rows = [r for r in usable if r["pairedCounts"][b]]
            per_builder[name] = dict(
                all=summarize(selected, n),
                years={
                    year: summarize(
                        [t for r, t in zip(usable, selected) if r["year"] == year],
                        sum(r["year"] == year for r in usable),
                    )
                    for year in chosen
                },
                pairedOnly=(
                    summarize(
                        [r["paired"][b].get(name) for r in paired_rows],
                        len(paired_rows),
                    )
                    if name != "V1"
                    else None
                ),
                versusV1=comparison(
                    [(r["date"], a, t) for r, a, t in zip(usable, base, selected)]
                ),
                lowerReselected=summarize([r["lower"][b].get(name) for r in usable], n),
                lowerNewDays=sum(
                    bool(r["lower"][b].get(name)) for r in log if not r["available"][b]
                ),
                priceSelectionChanged=sum(
                    (() if t is None else t["ids"])
                    != (() if (l := r["lower"][b].get(name)) is None else l["ids"])
                    for r, t in zip(usable, selected)
                ),
                byBelgianPhase={
                    g: summarize([t for t in selected if t and t["belgium"] == g], n)
                    for g in sorted({t["belgium"] for t in selected if t})
                },
                skip={
                    rule: summarize(
                        [
                            t
                            for r, t in zip(usable, selected)
                            if filters(
                                (
                                    r["adaptive"][b]
                                    if name == "V6"
                                    else ("V1" if name == "V1shared" else name)
                                ),
                                t,
                            ).get(rule)
                        ],
                        n,
                    )
                    for rule in ("positive", "five", "ten")
                },
            )
        both_sizes = [r for r in usable if r["sizes"][b][0]]
        persistent = {t["ids"]: t for t in (*base, *updated) if t}
        for r in usable:
            for name in BUILDERS:
                t = r["top"][b].get(name)
                if t:
                    persistent[t["ids"]] = t
        fixed = {t["ids"]: t for t in base if t}
        bands.append(
            dict(
                bounds=bounds,
                available=n,
                commonSpace=sum(r["count"][b] for r in usable),
                uniqueTickets=len(persistent),
                commonCoverage=sum(r["scored"][b].get("complete", 0) for r in usable),
                reasons=dict(
                    Counter(
                        (
                            "no-valid-combination"
                            if r["reason"] == "available"
                            else r["reason"]
                        )
                        for r in log
                        if not r["available"][b]
                    )
                ),
                v3VersusV2=comparison(
                    [
                        (r["date"], r["top"][b].get("V2"), r["top"][b].get("V3"))
                        for r in usable
                    ]
                ),
                strictTickets=sum(bool(d["strict"][b]) for d in days),
                strictRejects=dict(
                    Counter(
                        g["assessment"]
                        for d in days
                        for g in d["fixtures"]
                        if g["assessment"] is not None
                    )
                ),
                v1OutsideCommonSpace=sum(
                    len(t["ids"]) > 6 or t["pro"] is None for t in base if t
                ),
                v1SharedDifference=sum(
                    (a or {}).get("ids")
                    != (r["top"][b].get("V1shared") or {}).get("ids")
                    for a, r in zip(base, usable)
                ),
                builders=per_builder,
                updatedOnly=summarize(updated, n),
                updatedVersusV1=comparison(
                    [(r["date"], a, t) for r, a, t in zip(usable, base, updated)]
                ),
                fixedTicketCalibration=calibration(
                    [
                        dict(t, y=t["won"])
                        for t in fixed.values()
                        if t["sources"].get("quality") == len(t["ids"])
                    ],
                    "pro",
                    "candidate",
                ),
                sizeTest=dict(
                    two=summarize(
                        [r["sizes"][b][0] for r in both_sizes], len(both_sizes)
                    ),
                    three=summarize(
                        [r["sizes"][b][1] for r in both_sizes], len(both_sizes)
                    ),
                    comparison=comparison(
                        [(r["date"], *r["sizes"][b]) for r in both_sizes]
                    ),
                ),
                relaxed=dict(
                    all=summarize(
                        [r["loose"][b]["V3"] for r in log if "V3" in r["loose"][b]],
                        sum("V3" in r["loose"][b] for r in log),
                    ),
                    newDays=sum(
                        bool(r["loose"][b].get("V3"))
                        for r in log
                        if not r["available"][b]
                    ),
                    sameDays=summarize([r["loose"][b].get("V3") for r in usable], n),
                    versusFiltered=comparison(
                        [
                            (r["date"], r["top"][b].get("V3"), r["loose"][b].get("V3"))
                            for r in usable
                        ]
                    ),
                ),
            )
        )
    games = [g for d in days for g in d["fixtures"]]
    real = [
        g
        for g in games
        if g["candidateSource"] == "quality" and g["proSource"] == "pro"
    ]
    model = json.loads(QUALITY_MODEL.read_text())
    for game in real:
        if not game["qInputs"]:
            continue
        terms = [
            (value - mean) / scale * weight
            for value, mean, scale, weight in zip(
                json.loads(game["qInputs"]),
                model["mean"],
                model["scale"],
                model["weights"],
                strict=True,
            )
        ]
        log_odds = natural_log(game["pro"] / (1 - game["pro"]))
        for key, shift in (
            ("shotsOnly", sum(terms[:4])),
            ("opponentsOnly", sum(terms[4:])),
        ):
            game[key] = 1 / (1 + exp(-log_odds - shift))
        if abs(1 / (1 + exp(-log_odds - sum(terms))) - game["candidate"]) > 1e-12:
            raise ValueError(f"Candidate cannot be reproduced: {game['id']}")
    examples = [
        dict(
            date=d["date"],
            league=g["division"],
            names=g["names"],
            pro=g["pro"],
            candidate=g["candidate"],
            y=g["y"],
            weak=g["weak"],
            shotsOnly=g.get("shotsOnly"),
            opponentsOnly=g.get("opponentsOnly"),
            inputs=g["qInputs"],
            quote=bool(g["cents"]),
            eligible=g["eligible"],
        )
        for d in days
        for g in d["fixtures"]
        if set(g["names"]) in ({"Genoa", "Udinese"}, {"Getafe", "Levante"})
    ]
    return (
        dict(
            lastPricedDay=data["lastPricedDay"],
            legacy=data["legacy"],
            normalization=data["normalization"],
            days=len(days),
            fixtures=len(games),
            priceCoverage={
                d: dict(
                    fixtures=sum(g["division"] == d for g in games),
                    archived=sum(
                        g["division"] == d and bool(g["rawPrice"]) for g in games
                    ),
                    usable=sum(g["division"] == d and bool(g["cents"]) for g in games),
                    eligible=sum(
                        g["division"] == d and g["eligible"] and bool(g["cents"])
                        for g in games
                    ),
                )
                for d in sorted({g["division"] for g in games})
            },
            excludedFixtures=sum(d["unavailableFixtures"] for d in days),
            probabilities=dict(Counter(g["candidateSource"] for g in games)),
            bands=bands,
            adaptive=chosen,
            matchCalibration=calibration(real, "pro", "candidate"),
            weakCalibration=calibration(
                [g for g in real if g["weak"]], "pro", "candidate"
            ),
            weakAblation=calibration(
                [g for g in real if g["weak"] and "shotsOnly" in g],
                "shotsOnly",
                "opponentsOnly",
            ),
            byDivision={
                d: calibration(
                    [g for g in real if g["division"] == d], "pro", "candidate"
                )
                for d in sorted({g["division"] for g in real})
            },
            belgianPhases=dict(
                Counter(g["phase"] for g in games if g["division"] == "B1")
            ),
            examples=examples,
        ),
        log,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("replay", type=Path)
    parser.add_argument("--tickets", type=Path)
    args = parser.parse_args()
    report, tickets_log = analyze(json.loads(args.replay.read_text()))
    if args.tickets:
        args.tickets.write_text(json.dumps(tickets_log, allow_nan=False) + "\n")
    print(json.dumps(report, indent=2, allow_nan=False))
