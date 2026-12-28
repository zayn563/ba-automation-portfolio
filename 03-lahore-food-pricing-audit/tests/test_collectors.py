"""Price-row rules. No website is opened."""
import csv, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collectors"))
from collect_menus import normalize_cards, write_rows, RESTRICTED

class Rows(unittest.TestCase):
    def test_starting_price_is_labelled(self):
        row = normalize_cards("Cheezious", [{"name": "Test Pizza", "price_text": "Rs. 1,290", "starting_price": True}], "T", "2026-01-01")[0]
        self.assertEqual((row["displayed_price_pkr"], row["price_label"]), (1290, "Starting"))

    def test_zero_price_is_rejected(self):
        with self.assertRaises(ValueError):
            normalize_cards("KFC", [["Test item", 0, False]], "T", "2026-01-01")

    def test_unknown_facts_stay_unknown(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "menu.csv"
            write_rows(path, normalize_cards("KFC", [["Test Burger", 320, False]], "T", "2026-01-01"))
            with path.open(encoding="utf-8-sig", newline="") as f:
                row = next(csv.DictReader(f))
        self.assertEqual((row["outlet"], row["payment_mode"], row["tax_basis"]), ("", "", "Unknown"))

    def test_access_block_is_recognised(self):
        self.assertTrue(RESTRICTED.search("Access denied"))
        self.assertTrue(RESTRICTED.search("Please verify you are human"))

if __name__ == "__main__":
    unittest.main()
