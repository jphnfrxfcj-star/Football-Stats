import unittest

from quality import form, strength


class QualityTest(unittest.TestCase):
    def setUp(self):
        self.games = [
            {
                "gf": 1,
                "ga": 2,
                "sf": 4,
                "sa": 6,
                "xf": 0.9,
                "xa": 1.6,
                "poor_attack": False,
                "poor_defence": False,
            }
            for _ in range(20)
        ]

    def test_strength_uses_ten_prior_games(self):
        self.assertEqual(strength(self.games[:9]), (None, None))
        self.games[0]["gf"] = 10
        self.assertEqual(strength(self.games), (True, True))
        self.games[-1]["gf"] = 4
        self.assertEqual(strength(self.games), (False, True))

    def test_missing_is_not_zero(self):
        self.games[-1].update(xf=None, sa=0)
        self.assertIsNone(form(self.games)["xg"][0])
        self.assertAlmostEqual(form(self.games)["xg"][1], 1.6)
        self.assertEqual(form(self.games)["shots"], [4, 5.4])

    def test_shrinkage_and_direction(self):
        self.games[-1].update(gf=3, ga=0, poor_defence=True)
        result = form(self.games)
        self.assertAlmostEqual(result["attack"][0], (3 + 5 * 1.1) / 6)
        self.assertAlmostEqual(result["defence"][0], 1.9)


if __name__ == "__main__":
    unittest.main()
