"""Runs the real SQL in PostgreSQL with made-up prices, then rolls everything back."""
import os, sys, unittest
from pathlib import Path
import psycopg
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from load_reference_data import load

ADD = """INSERT INTO food_pricing.menu_observations VALUES
 (%s,%s,%s,'Direct website',%s,%s,%s,%s,NULL,NULL,'Test',NULL,'Unknown','2026-01-01',%s,'S','http://example.test','Partial','T')"""

class Pipeline(unittest.TestCase):
    def setUp(self):
        self.conn = psycopg.connect(dbname=os.environ.get("PGDATABASE", "postgres"))
        self.addCleanup(self.conn.close)
        self.addCleanup(self.conn.rollback)
        if self.one("SELECT 1 FROM information_schema.schemata WHERE schema_name = 'food_pricing'"):
            self.skipTest("This database already holds the project. Use an empty one.")
        load(self.conn)

    def one(self, sql, *args):
        row = self.conn.execute(sql, args).fetchone()
        return row and row[0]

    def capture(self, run, items, brand="KFC", when="2026-01-01 10:00+00", label="Listed"):
        for n, (name, price) in enumerate(items):
            self.conn.execute(ADD, (f"{brand}_{n}", run, brand, name, name.lower(), price, label, when))

    def approve(self, run, rows, brand="KFC", ok=True):
        self.conn.execute("INSERT INTO food_pricing.menu_snapshot_reviews VALUES (%s,%s,%s,%s,'test',now())", (run, brand, rows, ok))

    BASKET = [("Zinger Burger", 100), ("Fries", 50), ("Pepsi Regular", 30), ("Mineral Water 500ml", 20)]

    def test_running_twice_is_safe(self):
        before = self.one("SELECT COUNT(*) FROM food_pricing.deal_map")
        load(self.conn)
        self.assertEqual(self.one("SELECT COUNT(*) FROM food_pricing.deal_map"), before)

    def test_unreviewed_capture_is_not_reported(self):
        self.capture("A", self.BASKET)
        self.assertEqual(self.one("SELECT COUNT(*) FROM food_pricing.vw_bi_menu_report"), 0)
        self.assertEqual(self.one("SELECT COUNT(*) FROM food_pricing.vw_bi_menu_history"), 4)

    def test_wrong_row_count_blocks_a_capture(self):
        self.capture("A", self.BASKET)
        self.approve("A", 99)
        self.assertEqual(self.one("SELECT COUNT(*) FROM food_pricing.vw_bi_menu_report"), 0)

    def test_latest_approved_capture_replaces_the_old_one(self):
        self.capture("A", self.BASKET)
        self.capture("B", [("Zinger Burger", 110)], when="2026-01-02 10:00+00")
        self.capture("C", [("Zinger Burger", 999)], when="2026-01-03 10:00+00")
        self.approve("A", 4); self.approve("B", 1); self.approve("C", 1, ok=False)
        self.assertEqual(self.conn.execute("SELECT run_id, displayed_price_pkr FROM food_pricing.vw_bi_menu_report").fetchall(), [("B", 110)])

    def test_basket_leaves_out_water(self):
        self.capture("A", self.BASKET); self.approve("A", 4)
        self.assertEqual(self.one("SELECT brand_card FROM food_pricing.vw_bi_brands WHERE brand='KFC'"), "KFC  Rs 180")

    def test_starting_prices_make_the_basket_a_minimum(self):
        self.capture("A", self.BASKET, label="Starting"); self.approve("A", 4)
        self.assertEqual(self.one("SELECT brand_card FROM food_pricing.vw_bi_brands WHERE brand='KFC'"), "KFC  Rs 180+")

    def test_missing_item_gives_no_basket_total(self):
        self.capture("A", self.BASKET[:2]); self.approve("A", 2)
        self.assertEqual(self.one("SELECT brand_card FROM food_pricing.vw_bi_brands WHERE brand='KFC'"), "KFC")

    def test_combo_saving(self):
        self.capture("A", self.BASKET + [("Zinger Combo", 144)]); self.approve("A", 5)
        row = self.conn.execute("SELECT separate_price, saving_pkr, saving_pct, basis FROM food_pricing.vw_bi_deals").fetchone()
        self.assertEqual((float(row[0]), float(row[1]), float(row[2]), row[3]), (180, 36, 0.2, "Stated in listing"))

    def test_conflicting_prices_are_not_matched(self):
        self.capture("A", self.BASKET + [("Fries", 70)]); self.approve("A", 5)
        self.assertIsNone(self.one("SELECT price_pkr FROM food_pricing.vw_bi_basket WHERE slot='Plain fries'"))

if __name__ == "__main__":
    unittest.main()
