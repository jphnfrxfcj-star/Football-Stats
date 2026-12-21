import unittest
import numpy as np
from league_effects import design, forecast, LEAGUES


class LeagueEffectsTests(unittest.TestCase):
    def setUp(self):
        league = np.eye(len(LEAGUES))[[0, 1, 0, 1, 0, 1]]
        self.x = np.column_stack([league, [1, 1, 3, 3, 1, 1]])
        self.train = np.arange(6) < 4

    def test_only_active_league_gets_local_features(self):
        a = design(self.x, self.train, "local").toarray()
        self.assertEqual(a[0, -len(LEAGUES)], -1)
        self.assertEqual(a[1, -len(LEAGUES)], 0)
        self.assertEqual(a[1, 1 - len(LEAGUES)], -1)
        b = design(self.x, self.train, "shared").toarray()
        np.testing.assert_array_equal(b[0], b[1])

    def test_future_outcomes_and_other_test_rows_cannot_affect_first_prediction(self):
        y = np.array([0.0, 1.0, 0.0, 1.0, 1.0, 1.0])
        for mode in ("shared", "level", "local"):

            def first():
                return forecast(self.x, y, self.train, ~self.train, mode)[0]

            before = first()
            y[~self.train] = 1 - y[~self.train]
            self.x[-1, -1] += 100
            self.assertAlmostEqual(first(), before)
