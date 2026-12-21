import unittest

import numpy as np

from pro3.evaluate import calibrate


class CalibrationTests(unittest.TestCase):
    def test_only_earlier_out_of_training_seasons_are_used(self):
        rows = [
            {"year": 23, "p": 0.7, "y": 1},
            {"year": 23, "p": 0.8, "y": 0},
            {"year": 23, "p": 0.6, "y": 1},
        ]
        expected = calibrate(rows, 24, "p")
        rows.extend({"year": year, "p": 0.99, "y": 0} for year in [22, 24, 25])
        np.testing.assert_array_equal(expected, calibrate(rows, 24, "p"))
        with self.assertRaises(ValueError):
            calibrate(rows, 23, "p")
