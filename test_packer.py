import contextlib
import io
import os
import tempfile
import unittest

import packer


def run_pack(series, capacities, cell_diff=100, pack_diff=1000, target=None):
    if target is None:
        target = packer.find_pack_with_capacity(capacities, 0, len(capacities), cell_diff, packer.MAX_INT)[0]
    buf = io.StringIO()
    with contextlib.redirect_stdout(buf):
        packer.pack_cells(series, list(capacities), cell_diff, pack_diff, target, False)
    return buf.getvalue()


class PackCellsTest(unittest.TestCase):
    def test_series_counts(self):
        capacities = sorted([2900 + (i % 7) for i in range(140)], reverse=True)
        for series in (7, 10, 13, 14):
            out = run_pack(series, capacities)
            self.assertIn(f"{series}S", out, f"series {series} was not honoured: {out!r}")

    def test_non_divisible_input_does_not_crash(self):
        capacities = [3000] * 20
        out = run_pack(7, capacities)
        self.assertIn("7S", out)

    def test_single_oversized_cell_is_not_dropped(self):
        out = run_pack(1, [5000], target=1000)
        self.assertIn("1S", out)
        self.assertIn("5.0 Ah", out)

    def test_no_solution_terminates(self):
        out = run_pack(10, [3000] * 3)
        self.assertIn("No valid pack configuration", out)


class LoadCsvTest(unittest.TestCase):
    def test_skips_blank_and_comments(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            f.write("3000\n\n# a comment\n2900\n")
            path = f.name
        try:
            caps = packer.load_csv(path, False)
        finally:
            os.unlink(path)
        self.assertEqual(caps, [3000, 2900])

    def test_rejects_non_integer(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            f.write("3000\nabc\n")
            path = f.name
        try:
            with self.assertRaises(ValueError):
                packer.load_csv(path, False)
        finally:
            os.unlink(path)

    def test_rejects_non_positive(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            f.write("3000\n0\n")
            path = f.name
        try:
            with self.assertRaises(ValueError):
                packer.load_csv(path, False)
        finally:
            os.unlink(path)


class CommandLineTest(unittest.TestCase):
    def test_v_is_a_flag(self):
        with tempfile.NamedTemporaryFile("w", suffix=".csv", delete=False) as f:
            f.write("\n".join(["3000", "2990", "2980", "2970"]))
            path = f.name
        try:
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                packer.main(["-f", path, "-s", "2", "-c", "100", "-p", "1000", "-v"])
            self.assertIn("Loaded 4 capacities", buf.getvalue())
        finally:
            os.unlink(path)


if __name__ == "__main__":
    unittest.main()
