import unittest
from combo_matrix import choose, augment
from combo_study import features
from test_combo_study import match


class MatrixTest(unittest.TestCase):
    def test_strict_agreement(self):
        games = [match(1), match(2)]
        for g in games:
            g["p"] = dict(form20=0.8, venue=0.8, defence=0.8, all=0.8)
        names = ["all", "venue", "defence"]
        self.assertIn("agree", choose(games, names))
        games[1]["p"]["defence"] = 0.5
        self.assertNotIn("agree", choose(games, names))
        self.assertIn("all", choose(games, names))

    def test_venue_and_cutoff(self):
        games = [match(1) for i in range(22)]
        for i, g in enumerate(games):
            g["day"] = f"2024-01-{min(i + 1, 21):02d}"
            g["goals"] = (2, 1) if i % 2 else (0, 1)
            if i % 2 and i < 20:
                g["teams"] = g["teams"][::-1]
        rows = list(features(games))
        augment(games, {})
        self.assertEqual(rows[0]["blocks"], rows[1]["blocks"])
        self.assertAlmostEqual(rows[0]["blocks"]["venue"][0], 1 / 6)
        self.assertIsNone(rows[0]["calendar"])
