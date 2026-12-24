"""Traint slotprijsmodel 2 en exporteert het naar server/friday/model2.json en state2.json.

Gebruik: python3 train2.py <map met <competitie>-<seizoen>.csv> <map met D.pkl en F.npy> <uitvoermap>
Zelfde kenmerken als versie 1, plus wat de slotodds van eerdere duels over beide ploegen zeggen.
Kansen zonder marge volgen uit de machtmethode. De beginstand loopt tot 1 juli 2026.
"""
import glob, json, sys, warnings
from collections import defaultdict
from math import factorial
import lightgbm as lgb
import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")
RAW, FEAT, OUT = sys.argv[1:4]
CUT = np.datetime64("2026-07-01")
d = pd.read_pickle(FEAT + "/D.pkl").reset_index(drop=True)
F = np.load(FEAT + "/F.npy")
KEEP = list(range(78)) + list(range(130, 143))
LG = sorted(d.lg.unique())
SIDES = (("H", "HDA"), ("D", "HDA"), ("A", "HDA"), (">2.5", "OU"), ("<2.5", "OU"))
GROUPS = {"HDA": ["H", "D", "A"], "OU": [">2.5", "<2.5"]}
ALL = GROUPS["HDA"] + GROUPS["OU"]
BOOKS = ("B365", "BW", "Max", "BFE")
lg = lambda p: np.log(p / (1 - p))
sig = lambda x, n=7: None if not np.isfinite(x) else float(f"{x:.{n}g}")

# ---------- prijzen ----------
want = [b + o for b in BOOKS + ("Avg", "AvgC") for o in ALL] + ["PSCH", "PSCD", "PSCA"] + ["BbAv" + o for o in ALL]
rows = []
for f in sorted(glob.glob(RAW + "/*-????.csv")):
    for enc in ("utf-8-sig", "latin1"):
        try:
            x = pd.read_csv(f, encoding=enc, on_bad_lines="skip")
            break
        except UnicodeDecodeError:
            pass
    x.columns = [c.replace("ï»¿", "") for c in x.columns]
    x["lg"] = f.split("/")[-1].split("-")[0]
    x["day"] = pd.to_datetime(x.Date, dayfirst=True, format="mixed", errors="coerce")
    rows.append(x.reindex(columns=["lg", "day", "HomeTeam", "AwayTeam"] + want))
key = ["lg", "day", "HomeTeam", "AwayTeam"]
e = d[key].merge(pd.concat(rows).drop_duplicates(key), on=key, how="left")
assert len(e) == len(d)
for c in want:
    e[c] = pd.to_numeric(e[c], errors="coerce").where(lambda v: v > 1)
for o in ALL:
    e["Avg" + o] = e["Avg" + o].fillna(e["BbAv" + o])
A = lambda c: e[c].values.astype(float)


def even(cols):
    q = [1 / A(c) for c in cols]
    return [v / sum(q) for v in q]


def power(cols):
    q = np.column_stack([1 / A(c) for c in cols])
    lo, hi = np.full(len(q), 0.5), np.full(len(q), 2.0)
    for _ in range(45):
        m = (lo + hi) / 2
        big = (q ** m[:, None]).sum(1) > 1
        lo, hi = np.where(big, m, lo), np.where(big, hi, m)
    return np.where(np.isfinite(q).all(1)[:, None], q ** ((lo + hi) / 2)[:, None], np.nan)


# ---------- verwachte goals uit 1X2 en Over/Under 2,5 ----------
K = np.arange(13)
FAC = np.array([factorial(i) for i in K], float)
clip = lambda x: np.clip(x, 0.05, 8)


def poisson(h, a):
    ph, pa = np.exp(-h[:, None]) * h[:, None] ** K / FAC, np.exp(-a[:, None]) * a[:, None] ** K / FAC
    t = h + a
    win = (ph[:, 1:] * np.cumsum(pa, 1)[:, :-1]).sum(1) - (pa[:, 1:] * np.cumsum(ph, 1)[:, :-1]).sum(1)
    return win, 1 - np.exp(-t) * (1 + t + t * t / 2)


def goals(sup, over):
    ok = np.isfinite(sup) & np.isfinite(over)
    x0, y0 = np.where(ok, sup, 0), np.where(ok, over, 0.5)
    t, s, h = np.full(len(sup), 2.6), np.zeros(len(sup)), 1e-4
    for _ in range(25):
        f, g = poisson(clip((t + s) / 2), clip((t - s) / 2))
        f1, g1 = poisson(clip((t + h + s) / 2), clip((t + h - s) / 2))
        f2, g2 = poisson(clip((t + s + h) / 2), clip((t - s - h) / 2))
        a, b, c, q = (f1 - f) / h, (f2 - f) / h, (g1 - g) / h, (g2 - g) / h
        D = a * q - b * c
        D = np.where(abs(D) < 1e-6, 1e-6, D)
        x, y = x0 - f, y0 - g
        t = np.clip(t + np.clip((q * x - b * y) / D, -0.5, 0.5), 0.8, 7)
        s = np.clip(s + np.clip((a * y - c * x) / D, -0.5, 0.5), -5, 5)
    out = np.log(np.column_stack([clip((t + s) / 2), clip((t - s) / 2)]))
    out[~ok] = np.nan
    return out


early, close, pinnacle = even(["AvgH", "AvgD", "AvgA"]), even(["AvgCH", "AvgCD", "AvgCA"]), even(["PSCH", "PSCD", "PSCA"])
first = lambda *v: pd.concat([pd.Series(x) for x in v], axis=1).bfill(axis=1).iloc[:, 0].values
lE = goals(early[0] - early[2], even(["Avg>2.5", "Avg<2.5"])[0])
lC = goals(first(close[0] - close[2], pinnacle[0] - pinnacle[2], early[0] - early[2]), first(even(["AvgC>2.5", "AvgC<2.5"])[0], even(["Avg>2.5", "Avg<2.5"])[0]))
real = np.isfinite(lC - lE).all(1) & (np.isfinite(A("AvgCH")) | np.isfinite(A("PSCH")))

# ---------- toestand per ploeg en competitie ----------
DEC = np.array([0.5 ** (1 / h) for h in (2, 5, 15)])


def team():
    return dict(att=0.0, dfn=0.0, n=0, drift=[0.0] * 3, luck=[0.0] * 3, last=[np.nan] * 2, s=np.zeros((3, 2)), w=np.zeros(3), home=np.zeros(2), hw=0.0, away=np.zeros(2), aw=0.0)


T = defaultdict(team)
B = defaultdict(lambda: dict(base=[np.log(1.45), np.log(1.15)], trend=np.zeros(3), w=0.0))
part = lambda v, w: v / w if w else np.full(len(v), np.nan)
arr, day, n = d[["lg", "HomeTeam", "AwayTeam", "FTHG", "FTAG"]].values, d.day.values, len(d)
M = np.full((n, 45), np.nan)


def vector(b, h, a, p):
    rh, ra = b["base"][0] + h["att"] - a["dfn"], b["base"][1] + a["att"] - h["dfn"]
    s = lambda t: np.where(t["w"][:, None] > 0, t["s"] / np.maximum(t["w"][:, None], 1e-9), np.nan).ravel()
    return np.r_[rh, ra, np.exp(rh) + np.exp(ra), np.exp(rh) - np.exp(ra), p[0] - rh, p[1] - ra, p, min(h["n"], 40), min(a["n"], 40),
                 h["drift"], a["drift"], h["last"], a["last"], h["luck"], a["luck"],
                 s(h), s(a), part(h["home"], h["hw"]), part(a["away"], a["aw"]), part(b["trend"], b["w"])]


def update(b, h, a, x, y, p, c, seen):
    if not np.isfinite(c).all():
        return
    kh, ka = (0.12 if t["n"] > 10 else 0.3 for t in (h, a))
    e1 = c[0] - (b["base"][0] + h["att"] - a["dfn"])
    e2 = c[1] - (b["base"][1] + a["att"] - h["dfn"])
    h["att"] += kh / 2 * e1; a["dfn"] -= ka / 2 * e1; a["att"] += ka / 2 * e2; h["dfn"] -= kh / 2 * e2
    b["base"] = [b["base"][0] + 0.01 * e1, b["base"][1] + 0.01 * e2]
    h["n"] += 1; a["n"] += 1
    mix = lambda o, u, v: [o[0] * 0.8 + 0.2 * u, o[1] * 0.8 + 0.2 * v, o[2] * 0.95 + 0.05 * (u - v)]
    ex, ey = np.exp(c)
    h["luck"], a["luck"] = mix(h["luck"], x - ex, y - ey), mix(a["luck"], y - ey, x - ex)
    if not np.isfinite(p).all():
        return
    m = c - p
    for t, u in ((h, m), (a, m[::-1])):
        t["drift"], t["last"] = mix(t["drift"], *u), list(u)
        if seen:
            t["s"], t["w"] = t["s"] * DEC[:, None] + u, t["w"] * DEC + 1
    if seen:
        h["home"], h["hw"] = h["home"] * 0.85 + m, h["hw"] * 0.85 + 1
        a["away"], a["aw"] = a["away"] * 0.85 + m[::-1], a["aw"] * 0.85 + 1
        move = np.array([m[0] - m[1], np.exp(c).sum() - np.exp(p).sum(), abs(m[0] - m[1])])
        b["trend"], b["w"] = b["trend"] * 0.98 + move, b["w"] * 0.98 + 1


def dump():
    pack = lambda t: [sig(v) for v in np.r_[t["att"], t["dfn"], t["n"], t["drift"], t["luck"], t["last"], t["s"].ravel(), t["w"], t["home"], t["hw"], t["away"], t["aw"]]]
    out = {l: dict(base=[sig(v) for v in B[l]["base"]], trend=[sig(v) for v in np.r_[B[l]["trend"], B[l]["w"]]], teams={}) for l in LG}
    for (l, t), s in T.items():
        out[l]["teams"][t] = pack(s)
    return dict(until="2026-06-30", leagues=out)


state, i = None, 0
while i < n:
    j = i
    while j < n and day[j] == day[i]:
        j += 1
    if state is None and day[i] >= CUT:
        state = dump()
    for q in range(i, j):
        l, h, a = arr[q, :3]
        M[q] = vector(B[l], T[l, h], T[l, a], lE[q])
    for q in range(i, j):
        l, h, a, x, y = arr[q]
        update(B[l], T[l, h], T[l, a], x, y, lE[q], lC[q], real[q])
    i = j

# ---------- model ----------
E = dict(zip(ALL, np.hstack([power(["Avg" + o for o in g]) for g in GROUPS.values()]).T))
C = dict(zip(ALL, np.hstack([power(["AvgC" + o for o in g]) for g in GROUPS.values()]).T))
total = {k: sum(1 / A("Avg" + o) for o in g) for k, g in GROUPS.items()}
dow = d.day.dt.dayofweek.values
onehot = np.column_stack([(d.lg == l) * 1.0 for l in LG])
PARAMS = dict(objective="huber", alpha=0.1, learning_rate=0.06, num_leaves=31, min_data_in_leaf=300, feature_fraction=0.5,
              bagging_fraction=0.7, bagging_freq=1, lambda_l2=20, verbose=-1, num_threads=2, seed=1)


def design(side, group):
    rel = [np.log(A(b + o) / A("Avg" + o)) for b in BOOKS for o in GROUPS[group]]
    return np.column_stack([lg(E[side]), total[group]] + rel + [E["H"], E["D"], E[">2.5"], dow, onehot, F[:, KEEP], M])


def text(booster):
    """Eén boom per '|'; knopen per ';': kenmerk,grens,links,rechts,ontbreekt,standaard of alleen het blad."""
    trees = []
    for t in booster.dump_model()["tree_info"]:
        nodes = []

        def walk(q):
            k = len(nodes)
            nodes.append("")
            if "leaf_value" in q:
                nodes[k] = f"{q['leaf_value']:.6g}"
                return k
            assert q["decision_type"] == "<="
            a, b = walk(q["left_child"]), walk(q["right_child"])
            nodes[k] = f"{q['split_feature']},{q['threshold']!r},{a},{b},{ {'None': 0, 'Zero': 1, 'NaN': 2}[q['missing_type']]},{int(q['default_left'])}"
            return k

        walk(t["tree_structure"])
        trees.append(";".join(nodes))
    return "|".join(trees)


ss, closing, final, back = d.ssn.values, {}, {}, []
hits = {"H": d.FTHG > d.FTAG, "D": d.FTHG == d.FTAG, "A": d.FTHG < d.FTAG, ">2.5": d.FTHG + d.FTAG > 2.5, "<2.5": d.FTHG + d.FTAG < 2.5}
for side, group in SIDES:
    X, y = design(side, group), lg(C[side]) - lg(E[side])
    ok = np.isfinite(y)
    for s in ("2122", "2223", "2324", "2425", "2526", "2627"):
        tr, te = ok & (ss < s), ok & (ss == s)
        g = lgb.train(PARAMS, lgb.Dataset(X[tr], y[tr]), 200).predict(X[te])
        back.append(pd.DataFrame(dict(i=np.where(te)[0], ssn=s, g=g, y=y[te], p=1 / (1 + np.exp(-lg(E[side][te]) - g)), c=C[side][te], hit=hits[side].values[te] * 1.0, o=A("B365" + side)[te])))
    final[side] = lgb.train(PARAMS, lgb.Dataset(X[ok], y[ok]), 200)
    closing[side] = text(final[side])
z = pd.concat(back)
for name, q in (("t/m 2024/25", z[z.ssn < "2526"]), ("vanaf 2025/26", z[z.ssn >= "2526"])):
    print("verband met echte beweging", name, round(np.corrcoef(q.g, q.y)[0, 1], 4))
z["wk"] = (d.day - pd.to_timedelta((dow - 4) % 7, "D")).values[z.i]
z = z[np.isin(dow[z.i], [4, 5, 6, 0]) & z.o.between(2, 3) & (z.p * z.o > 1)]
z = z.assign(v=z.p * z.o).sort_values("v", ascending=False).drop_duplicates("i").groupby("wk").head(3)
print("keuzes bet365", len(z), "slotwaarde %.4f rendement %.4f" % ((z.c * z.o - 1).mean(), (z.hit * z.o - 1).mean()))
json.dump(dict(version="vrijdag-v2", closing=closing), open(OUT + "/model2.json", "w"), separators=(",", ":"))
json.dump(state, open(OUT + "/state2.json", "w"), separators=(",", ":"), ensure_ascii=False)

# ---------- controlewaarden voor de TypeScript-versie ----------
check = []
for i in d[(d.ssn == "2627") & d.day.between("2026-11-20", "2026-12-16") & d.lg.isin(["SP2", "E2", "B1", "D1"]) & np.isfinite(lE).all(1)].groupby("lg").head(2).index:
    row = dict(lg=d.lg[i], date=str(d.day[i])[:10], home=d.HomeTeam[i], away=d.AwayTeam[i], market=[sig(v, 9) for v in M[i]], closing={},
               prices={b + o: sig(A(b + o)[i], 8) for b in ("Avg",) + BOOKS for o in ALL if np.isfinite(A(b + o)[i])})
    for side, group in SIDES:
        row["closing"][side] = [float(E[side][i]), float(final[side].predict(design(side, group)[[i]])[0])]
    check.append(row)
json.dump(check, open(OUT + "/check2.json", "w"), separators=(",", ":"), ensure_ascii=False)
print("ploegen", len(T), "controles", len(check))
