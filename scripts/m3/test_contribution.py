import unittest

import numpy as np
from train_contribution import features, fit, weak


class ContributionTest(unittest.TestCase):
    def setUp(self):
        self.a = dict(scored=12, against=15, overs=8, opponentOnly=3,
                      opponentEnough=5, both=4, blank=4)
        self.b = dict(scored=0, against=0, overs=0, opponentOnly=0,
                      opponentEnough=0, both=0, blank=10)

    def test_share_and_zero_denominator(self):
        x = features(self.a, self.b)
        self.assertEqual(x, features(self.b, self.a))
        self.assertEqual(x[5:8], [3/16, 5/16, 0])
        self.assertEqual(features(self.a, self.a)[8], 3/8 * .9)

    def test_joint_profile(self):
        self.assertTrue(weak(self.a))
        self.assertFalse(weak(dict(self.a, scored=13)))
        self.assertFalse(weak(dict(self.a, against=14)))
        self.assertEqual(features(self.a, self.b)[-1], 0)
        self.assertEqual(features(self.a, self.a)[-1], 1)

    def test_constant_features_leave_pro_unchanged(self):
        _, _, weights = fit(np.ones((4, 2)), np.full(4, .75), np.ones(4))
        np.testing.assert_array_equal(weights, [0, 0])


if __name__ == "__main__":
    unittest.main()
