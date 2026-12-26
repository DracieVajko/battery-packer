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
    def run_main(self, content, *options):
        with tempfile.NamedTemporaryFile("wb", suffix=".csv", delete=False) as f:
            f.write(content)
            path = f.name
        buf = io.StringIO()
        code = 0
        try:
            with contextlib.redirect_stdout(buf):
                try:
                    packer.main(["-f", path, *options])
                except SystemExit as stop:
                    code = stop.code
        finally:
            os.unlink(path)
        return code, buf.getvalue()

    def test_every_unused_cell_is_reported(self):
        # 4000 has no partner within 10 mAh, 2000 comes after the last used pack.
        cells = b"4000\n3000\n3000\n3000\n3000\n2000\n"
        _, out = self.run_main(cells, "-s", "2", "-c", "10", "-p", "10", "-t", "6000", "-v")
        used, total = out.split("Total Cells: ")[1].split("\n")[0].split(" / ")
        discarded = int(out.split("Discarded Cells: ")[1].split(" ")[0])
        self.assertEqual(int(used) + discarded, int(total), out)

    def test_excel_csv_with_byte_order_mark(self):
        code, out = self.run_main(b"\xef\xbb\xbf3000\r\n3000\r\n", "-s", "2", "-c", "10", "-p", "10")
        self.assertEqual(code, 0)
        self.assertIn("2S 3.0 Ah", out)

    def test_bad_input_gives_a_message_not_a_traceback(self):
        code, out = self.run_main(b"3000\nabc\n", "-s", "2", "-c", "10", "-p", "10")
        self.assertEqual(code, 2)
        self.assertIn("expected an integer capacity", out)
        self.assertEqual(self.run_main(b"3000\n", "-s", "x", "-c", "10", "-p", "10")[0], 2)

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
