"""Traint de twee vaste modellen van de vrijdagtest en exporteert ze naar server/friday/model.json.

Gebruik: python3 train.py <map met <competitie>-<seizoen>.csv> <map met D.pkl en F.npy> <uitvoermap>
D.pkl, F.npy en state.pkl komen uit features.py in deze map.
De beginstand bevat alles van vóór 1 juli 2026; de server speelt het lopende seizoen zelf na.
"""
import glob, json, sys, warnings
from collections import defaultdict, deque
import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler

warnings.filterwarnings("ignore")
RAW, FEAT, OUT = sys.argv[1:4]
CUT = pd.Timestamp("2026-07-01")
d = pd.read_pickle(FEAT + "/D.pkl")
F = np.load(FEAT + "/F.npy")
LG = sorted(d.lg.unique())
KEEP = list(range(78)) + list(range(130, 143))  # zonder de aparte thuis- en uitreeksen
lg = lambda p: np.log(p / (1 - p))
r = lambda x, n=6: None if not np.isfinite(x) else float(f"{x:.{n}g}")


# ---------- slotprijsmodel ----------
def extra():
    cols = [b + o for b in ("B365", "BW", "Max", "BFE") for o in ("H", "D", "A", ">2.5", "<2.5")]
    rows = []
    for f in sorted(glob.glob(RAW + "/*-????.csv")):
        if f[-8:-4] < "1920":
            continue
        for enc in ("utf-8-sig", "latin1"):
            try:
                x = pd.read_csv(f, encoding=enc, on_bad_lines="skip")
                break
            except UnicodeDecodeError:
                pass
        x["lg"] = f.split("/")[-1].split("-")[0]
        x["day"] = pd.to_datetime(x.Date, dayfirst=True, format="mixed", errors="coerce")
        rows.append(x.reindex(columns=["lg", "day", "HomeTeam", "AwayTeam"] + cols))
    return pd.concat(rows).drop_duplicates(["lg", "day", "HomeTeam", "AwayTeam"])


SIDES = (("H", ("H", "D", "A")), ("D", ("H", "D", "A")), ("A", ("H", "D", "A")),
         (">2.5", (">2.5", "<2.5")), ("<2.5", (">2.5", "<2.5")))
BOOKS = ("B365", "BW", "Max", "BFE")


def design(z, feats, side, group):
    total = sum(1 / z["Avg" + o] for o in group)
    q = 1 / z["Avg" + side] / total
    one = sum(1 / z["Avg" + o] for o in "HDA")
    two = 1 / z["Avg>2.5"] + 1 / z["Avg<2.5"]
    rel = [np.log(z[b + o] / z["Avg" + o]) if b + o in z else np.full(len(z), np.nan) for b in BOOKS for o in group]
    X = np.column_stack([lg(q), total] + rel + [1 / z.AvgH / one, 1 / z.AvgD / one, 1 / z["Avg>2.5"] / two, z.day.dt.dayofweek]
                        + [(z.lg == l) * 1.0 for l in LG] + [feats[:, KEEP]])
    return X.astype(float), q.values.astype(float)


def closing():
    z = d.copy()
    z["i"] = np.arange(len(z))
    z = z.merge(extra(), on=["lg", "day", "HomeTeam", "AwayTeam"], how="inner")
    for c in z.columns:
        if c[-1] in "HDA5" and c not in ("day",) and z[c].dtype == object and c not in ("HomeTeam", "AwayTeam"):
            z[c] = pd.to_numeric(z[c], errors="coerce")
    return z, F[z.i.values]


PARAMS = dict(objective="huber", alpha=0.1, learning_rate=0.06, num_leaves=15, min_data_in_leaf=200,
              feature_fraction=0.5, bagging_fraction=0.7, bagging_freq=1, lambda_l2=20, verbose=-1, num_threads=2, seed=1)


def target(z, side, group, q):
    qc = 1 / z["AvgC" + side] / sum(1 / z["AvgC" + o] for o in group)
    return (lg(qc) - lg(q)).values.astype(float), qc.values.astype(float)


def flat(booster):
    trees = []
    for t in booster.dump_model()["tree_info"]:
        nodes = []

        def walk(n):
            i = len(nodes)
            if "leaf_value" in n:
                nodes.append([r(n["leaf_value"])])
                return i
            nodes.append(None)
            assert n["decision_type"] == "<="
            left, right = walk(n["left_child"]), walk(n["right_child"])
            nodes[i] = [n["split_feature"], float(repr(n["threshold"])), left, right,
                        {"None": 0, "Zero": 1, "NaN": 2}[n["missing_type"]], int(n["default_left"])]
            return i

        walk(t["tree_structure"])
        trees.append(nodes)
    return trees


def evaluate(z, feats):
    rows = []
    for side, group in SIDES:
        X, q = design(z, feats, side, group)
        y, qc = target(z, side, group, q)
        ok = np.isfinite(y) & np.isfinite(lg(q))
        hit = {"H": z.FTHG > z.FTAG, "D": z.FTHG == z.FTAG, "A": z.FTHG < z.FTAG,
               ">2.5": z.FTHG + z.FTAG > 2.5, "<2.5": z.FTHG + z.FTAG < 2.5}[side].values * 1.0
        for s in ("2122", "2223", "2324", "2425", "2526", "2627"):
            tr, te = ok & (z.ssn < s).values, ok & (z.ssn == s).values
            g = lgb.train(PARAMS, lgb.Dataset(X[tr], y[tr]), 150).predict(X[te])
            p = 1 / (1 + np.exp(-(lg(q[te]) + g)))
            rows.append(pd.DataFrame(dict(ssn=s, day=z.day.values[te], m=z.i.values[te], p=p, pc=qc[te], hit=hit[te], o=z["B365" + side].values[te])))
    x = pd.concat(rows)
    x = x[x.day.dt.dayofweek.isin([4, 5, 6, 0]) & x.o.between(2, 3)]
    x["ev"] = x.p * x.o - 1
    x["wk"] = x.day - pd.to_timedelta((x.day.dt.dayofweek - 4) % 7, "D")
    x = x[x.ev > 0].sort_values("ev", ascending=False).drop_duplicates("m").groupby("wk").head(3)
    c, u = x.pc * x.o - 1, x.hit * x.o - 1
    a = c.groupby(x.wk).agg(["sum", "size"]).values
    b = a[np.random.default_rng(1).integers(0, len(a), (4000, len(a)))].sum(1)
    print("slotprijs toets n", len(x), "slotwaarde %.4f" % c.mean(), np.percentile(b[:, 0] / b[:, 1], [2.5, 97.5]).round(4), "rendement %.3f" % u.mean(), c.groupby(x.ssn).mean().round(3).to_dict())


z, feats = closing()
evaluate(z, feats)
closing_model, boosters = {}, {}
for side, group in SIDES:
    X, q = design(z, feats, side, group)
    y, _ = target(z, side, group, q)
    ok = np.isfinite(y) & np.isfinite(lg(q))
    b = lgb.train(PARAMS, lgb.Dataset(X[ok], y[ok]), 150)
    closing_model[side], boosters[side] = flat(b), b

# ---------- laatste 20 ----------
H = defaultdict(lambda: deque(maxlen=20))
L = defaultdict(lambda: deque(maxlen=400))
arr = d[["lg", "HomeTeam", "AwayTeam", "FTHG", "FTAG", "HS", "AS", "HST", "AST"]].values
day = d.day.values
W, base = np.full((len(d), 14), np.nan), np.full(len(d), np.nan)
state20 = None
i = 0
while i < len(d):
    j = i
    while j < len(d) and day[j] == day[i]:
        j += 1
    if state20 is None and day[i] >= np.datetime64(CUT):
        state20 = ({k: list(v) for k, v in H.items()}, {k: list(v) for k, v in L.items()})
    for k in range(i, j):
        l, h, a = arr[k, :3]
        x, y = H[l, h], H[l, a]
        if len(L[l]) >= 60:
            base[k] = np.mean(L[l])
        if min(len(x), len(y)) == 20:
            W[k] = np.r_[np.nanmean(np.array(x, float), 0), np.nanmean(np.array(y, float), 0)]
    for k in range(i, j):
        l, h, a, g1, g2, s1, s2, t1, t2 = arr[k]
        o = float(g1 + g2 >= 2)
        H[l, h].append((g1, g2, s1, s2, t1, t2, o))
        H[l, a].append((g2, g1, s2, s1, t2, t1, o))
        L[l].append(o)
    i = j
X = np.c_[W, lg(base)]
y = ((d.FTHG + d.FTAG) >= 2).values * 1.0
ok = np.isfinite(X).all(1)
sc = StandardScaler().fit(X[ok])
lr = LogisticRegression(C=0.01, max_iter=500).fit(sc.transform(X[ok]), y[ok])
last20 = dict(mean=[r(v, 9) for v in sc.mean_], scale=[r(v, 9) for v in sc.scale_], weights=[r(v, 9) for v in np.r_[lr.intercept_, lr.coef_[0]]])

# ---------- beginstand ----------
st = pd.read_pickle(FEAT + "/state.pkl")
S, LGs, att, dfn = st["S"], st["LG"], st["att"], st["dfn"]
teams = {}
for (l, t), s in S.items():
    teams.setdefault(l, {})[t] = dict(v=[[r(v, 7) for v in row] for row in s["v"]], w=[r(v, 8) for v in s["w"][:, 0]],
        last=s["last"].strftime("%Y-%m-%d"), k=s["k"], att=r(att[l, t], 8), dfn=r(dfn[l, t], 8),
        rows=[[None if not np.isfinite(float(v)) else int(v) for v in q] for q in state20[0][l, t]])
state = dict(until="2026-06-30", leagues={l: dict(sums=[r(v, 10) for v in LGs[l]], over15=[int(v) for v in state20[1][l]], teams=teams[l]) for l in LG})
json.dump(dict(version="vrijdag-v1", leagues=LG, last20=last20, closing=closing_model), open(OUT + "/model.json", "w"), separators=(",", ":"))
json.dump(state, open(OUT + "/state.json", "w"), separators=(",", ":"), ensure_ascii=False)

# ---------- controlewaarden voor de TypeScript-versie ----------
m = d.reset_index(drop=True)
pick = m[(m.ssn == "2627") & np.isfinite(X).all(1) & m.day.between("2026-11-20", "2026-12-16")].groupby("lg").head(2)
zi = {v: k for k, v in enumerate(z.i.values)}
check = []
for i in pick.index:
    row = dict(lg=m.lg[i], date=m.day[i].strftime("%Y-%m-%d"), home=m.HomeTeam[i], away=m.AwayTeam[i], over15=float(lr.predict_proba(sc.transform(X[[i]]))[0, 1]), features=[r(v, 9) for v in F[i, KEEP]])
    if i in zi:
        k = zi[i]
        one = z.iloc[[k]]
        row["prices"] = {c: r(float(one[c].iloc[0]), 6) for c in [b + o for b in ("Avg",) + BOOKS for o in ("H", "D", "A", ">2.5", "<2.5")] if c in one}
        row["closing"] = {}
        for side, group in SIDES:
            A, q = design(one, feats[[k]], side, group)
            row["closing"][side] = [float(q[0]), float(boosters[side].predict(A)[0])]
    check.append(row)
json.dump(check, open(OUT + "/check.json", "w"), ensure_ascii=False)
print("ploegen", sum(len(v) for v in teams.values()), "controles", len(check))
