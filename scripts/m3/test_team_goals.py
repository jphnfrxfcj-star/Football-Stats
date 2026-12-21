import unittest
import numpy as np
from team_goals import routes, predict


class TeamGoalsTests(unittest.TestCase):
    def test_partition(self):
        r = routes(np.array([[0.4, 0.5]]), np.array([[0.3, 0.2]]))
        self.assertAlmostEqual(r["over"][0], 0.53)
        self.assertAlmostEqual(
            sum(r[k][0] for k in ["nil", "oneHome", "oneAway", "over"]), 1
        )
        self.assertAlmostEqual(r["oneHome"][0], 0.15)

    def test_poisson_identity(self):
        mu = np.array([[0.7, 1.3], [2.0, 1.0]])
        zeros = np.exp(-mu)
        r = routes(zeros, 1 - zeros * (1 + mu))
        total = mu.sum(1)
        np.testing.assert_allclose(r["over"], 1 - (1 + total) * np.exp(-total))

    def test_test_scores_never_used(self):
        x = np.arange(18).reshape(9, 2)
        y = np.array(
            [[0, 1], [1, 2], [2, 0], [1, 1], [0, 2], [3, 3], [1, 0], [1, 2], [0, 0]]
        )
        train = np.arange(len(y)) < 8
        before = predict(x, y, train, ~train)
        y[-1] = [7, 4]
        after = predict(x, y, train, ~train)
        for a, b in zip(before, after):
            np.testing.assert_allclose(a, b)
        self.assertTrue(np.all(before[2] + before[3] <= 1))
