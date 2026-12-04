"""Unit tests that need no camera and no face photos.  Run from the repo root:  python -m unittest discover -s tests -v"""
import pickle
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "ai_engine"))
import face_utils as fu  # noqa: E402


def sample_image(seed=0):
    rng = np.random.default_rng(seed)
    return (rng.random((120, 100, 3)) * 200 + 30).astype(np.uint8)


class TestAugmentation(unittest.TestCase):
    def test_returns_requested_number_of_same_sized_images(self):
        img = sample_image()
        out = fu.augment_variants(img, 10, seed=1)
        self.assertEqual(len(out), 10)
        for v in out:
            self.assertEqual(v.shape, img.shape)
            self.assertEqual(v.dtype, np.uint8)

    def test_is_reproducible_with_same_seed_and_changes_the_image(self):
        img = sample_image()
        a, b = fu.augment_variants(img, 5, seed=3), fu.augment_variants(img, 5, seed=3)
        for x, y in zip(a, b):
            np.testing.assert_array_equal(x, y)
        self.assertTrue(any(not np.array_equal(v, img) for v in a))

    def test_zero_gives_nothing(self):
        self.assertEqual(fu.augment_variants(sample_image(), 0), [])


class TestLowLight(unittest.TestCase):
    def test_darken_then_enhance_brightens_again(self):
        dark = fu.darken(sample_image(), 0.15)
        self.assertLess(fu.mean_brightness(dark), 40)
        self.assertGreater(fu.mean_brightness(fu.enhance(dark)), 2 * fu.mean_brightness(dark))

    def test_modes(self):
        bright, dark = sample_image(), fu.darken(sample_image(), 0.1)
        self.assertFalse(fu.auto_enhance(bright, "auto")[1])
        self.assertTrue(fu.auto_enhance(dark, "auto")[1])
        self.assertTrue(fu.auto_enhance(bright, "on")[1])
        self.assertFalse(fu.auto_enhance(dark, "off")[1])


class TestFrameStacker(unittest.TestCase):
    def test_averaging_noisy_frames_reduces_grain(self):
        base = np.full((60, 80, 3), 25, np.uint8)
        frames = [fu.darken(base, 0.9, noise_sigma=10, rng=np.random.default_rng(i)) for i in range(6)]
        st = fu.FrameStacker(4)
        out = [st.add(f) for f in frames][-1]
        self.assertLess(out.astype(float).std(), frames[-1].astype(float).std() * 0.7)
        self.assertEqual(out.shape, base.shape)

    def test_first_frame_passes_through_and_a_size_change_resets(self):
        st = fu.FrameStacker(3)
        a = np.full((10, 10, 3), 50, np.uint8)
        self.assertIs(st.add(a), a)
        b = np.full((20, 20, 3), 90, np.uint8)
        self.assertIs(st.add(b), b)       # different size: window restarted, no crash
        self.assertEqual(len(st.frames), 1)


class TestMatching(unittest.TestCase):
    def test_best_match_and_empty_database(self):
        rng = np.random.default_rng(0)
        known = rng.normal(size=(4, 128))
        names = ["a", "a", "b", "c"]
        name, dist = fu.best_match(known, names, known[2] + 0.001)
        self.assertEqual(name, "b")
        self.assertLess(dist, 0.1)
        self.assertEqual(fu.best_match(np.zeros((0, 128)), [], known[0])[0], "unknown")

    def test_largest_face(self):
        self.assertIsNone(fu.largest_face([], []))
        self.assertEqual(fu.largest_face([(0, 10, 10, 0), (0, 50, 50, 0)], [None, None]), 1)


class TestDatabase(unittest.TestCase):
    def test_npz_round_trip(self):
        enc = np.random.default_rng(0).normal(size=(3, 128))
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "db.npz"
            fu.save_database(path, enc, ["x", "y", "y"])
            enc2, names2 = fu.load_database(path)
        np.testing.assert_allclose(enc, enc2)
        self.assertEqual(names2, ["x", "y", "y"])

    def test_reads_the_old_pickle_format(self):
        enc = np.random.default_rng(1).normal(size=(2, 128))
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "encodings.pickle"
            with open(path, "wb") as f:
                pickle.dump({"encodings": list(enc), "labels": {0: "p", 1: "q"}}, f)
            enc2, names2 = fu.load_database(path)
        self.assertEqual(names2, ["p", "q"])
        np.testing.assert_allclose(enc, enc2)


if __name__ == "__main__":
    unittest.main()
