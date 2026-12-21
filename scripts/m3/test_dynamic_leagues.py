import unittest
from dynamic_leagues import context, tier
from combo_study import features
from test_combo_study import match


class LeagueProfiles(unittest.TestCase):
    def test_tiers(self):
        self.assertEqual(list(map(tier, [1.05, 1.10, 1.75, 1.8])), [0, 1, 1, 2])

    def test_same_day_is_excluded(self):
        games = [match(1) for i in range(22)]
        for i, g in enumerate(games):
            g["day"] = f"2024-01-{min(i + 1, 21):02d}"
            g["goals"] = (2, 0) if i < 20 else (0, 5)
        rows = list(features(games))
        context(games)
        self.assertEqual(rows[1]["tier"], "02")
        self.assertEqual(rows[0]["strength"][:2], [3, 0])
        self.assertEqual(rows[0]["rates"], rows[1]["rates"])
        self.assertEqual(rows[1]["rates"], [2, 0, 1, 0, 0, 0, 0])

    def test_league_window_and_isolation(self):
        games = [match(1) for _ in range(302)]
        for i, g in enumerate(games):
            g["day"] = str(i).zfill(3)
            g["goals"] = (5, 4) if i < 2 else (0, 1)
        games[1]["league"] = "E0"
        target = match(1)
        target.update(day="303", x=[1], extra=[0, 0])
        context(games + [target])
        self.assertEqual(target["rates"], [0, 1, 0, 0, 0, 1, 0])
