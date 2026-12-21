import unittest
from pairs import pairs


class WeekendPairTests(unittest.TestCase):
    def test_leagues_markets_and_boundaries(self):
        games = [
            dict(
                teams=(str(i), str(i + 10)),
                league=league,
                prices=[150, 160, 0],
                opposite=[3, 2, 0],
                goals=(2, 1),
                p=[0.65, 0.78, 0.5],
            )
            for i, league in enumerate(["E0", "I1", "E0", "I1"])
        ]
        rows = pairs(games)
        self.assertEqual(len(rows["W18"]), 2)
        for t in rows["W18"]:
            self.assertEqual(t["odd"], 2.25)
        for t in rows["W17"]:
            self.assertTrue(all(i == 0 for _, i in t["ids"]))
        for ts in rows.values():
            for t in ts:
                self.assertEqual(len({games[j]["league"] for j, _ in t["ids"]}), 2)
            self.assertEqual(len({j for t in ts for j, _ in t["ids"]}), 2 * len(ts))
        for g in games:
            g["p"] = [0.4, 0.4, 0.4]
        self.assertFalse(pairs(games)["W19"])
        for g in games:
            g["league"] = "E0"
        self.assertFalse(any(pairs(games).values()))
