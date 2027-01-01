"""Runs the SQL on a few made-up orders with known answers. Needs PostgreSQL. No Olist data is used."""
import os, unittest
from datetime import datetime, timedelta
from pathlib import Path
import psycopg

ROOT = Path(__file__).resolve().parents[1]
D = lambda s: datetime.strptime("2018-" + s, "%Y-%m-%d %H:%M")

def order(c, oid, deadline, handed, delivered, promised, seller="A", status="delivered", approved=None):
    bought = deadline - timedelta(days=5)
    c.execute("INSERT INTO delivery.raw_customers VALUES (%s,%s,'20000','x','RJ')", ("c" + oid, "u" + oid))
    c.execute("INSERT INTO delivery.raw_orders VALUES (%s,%s,%s,%s,%s,%s,%s,%s)",
              (oid, "c" + oid, status, bought, approved or bought + timedelta(hours=1), handed, delivered, promised))
    for i, s in enumerate(seller, 1):
        c.execute("INSERT INTO delivery.raw_items VALUES (%s,%s,'p',%s,%s,10,5)", (oid, i, s, deadline))

class Pipeline(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        kw = dict(host=os.environ.get("PGHOST", "localhost"), port=os.environ.get("PGPORT", "5432"), user=os.environ.get("PGUSER", "postgres"))
        with psycopg.connect(dbname="postgres", autocommit=True, **kw) as a:
            a.execute("DROP DATABASE IF EXISTS late_delivery_test")
            a.execute("CREATE DATABASE late_delivery_test")
        cls.c = c = psycopg.connect(dbname="late_delivery_test", autocommit=True, **kw)
        run = lambda f: c.execute((ROOT / "sql" / f).read_text(encoding="utf-8"))
        run("01_tables.sql")
        for s in "ABCE":
            c.execute("INSERT INTO delivery.raw_sellers VALUES (%s,'01000','x','SP')", (s,))
        for i in range(12):                                                    # usual trip: 5 days
            order(c, f"ok{i}", D("01-10 12:00"), D("01-09 10:00"), D("01-14 10:00"), D("01-20 00:00"))
        order(c, "seller", D("01-10 12:00"), D("01-13 12:00"), D("01-18 12:00"), D("01-16 00:00"))
        order(c, "both", D("01-10 12:00"), D("01-13 12:00"), D("01-30 12:00"), D("01-16 00:00"))
        order(c, "tight", D("01-10 12:00"), D("01-09 10:00"), D("01-14 10:00"), D("01-11 00:00"))
        order(c, "courier", D("01-10 12:00"), D("01-09 10:00"), D("01-25 10:00"), D("01-20 00:00"))
        order(c, "sameday", D("01-10 12:00"), D("01-15 10:00"), D("01-20 23:00"), D("01-20 00:00"), "AC")
        order(c, "bad", D("01-10 12:00"), D("01-15 10:00"), D("01-12 10:00"), D("01-20 00:00"))
        order(c, "lost", D("01-10 12:00"), D("01-09 10:00"), None, D("01-20 00:00"), status="shipped")
        for i in range(10):                                                    # one week, 10 late handovers
            order(c, f"B{i}", D("02-07 12:00"), D("02-08 12:00"), D("02-12 12:00"), D("03-01 00:00"), "B")
        for i in range(9):                                                     # only 9
            order(c, f"C{i}", D("02-07 12:00"), D("02-08 12:00"), D("02-12 12:00"), D("03-01 00:00"), "C")
        order(c, "due", D("02-13 18:00"), D("02-13 10:00"), D("02-18 10:00"), D("03-01 00:00"), "E")
        order(c, "gone", D("02-13 18:00"), D("02-12 08:00"), D("02-18 10:00"), D("03-01 00:00"), "E")
        order(c, "unpaid", D("02-13 18:00"), D("02-13 10:00"), D("02-18 10:00"), D("03-01 00:00"), "E", approved=D("02-12 11:00"))
        order(c, "later", D("02-20 18:00"), D("02-20 10:00"), D("02-25 10:00"), D("03-05 00:00"), "E")
        for f in ("02_order_causes.sql", "04_report_views.sql", "03_checks.sql", "05_reminders.sql"):
            run(f)

    @classmethod
    def tearDownClass(cls):
        cls.c.close()

    def q(self, s, *p):
        return self.c.execute(s, p).fetchall()

    def test_each_late_order_gets_the_right_cause(self):
        self.assertEqual(dict(self.q("SELECT order_id, cause FROM delivery.fact_orders WHERE is_late")),
                         {"seller": "Seller", "both": "Seller plus another cause", "tight": "Promise too tight", "courier": "Courier stage"})

    def test_arriving_on_the_promised_day_is_not_late(self):
        self.assertEqual(self.q("SELECT is_late, several_sellers FROM delivery.fact_orders WHERE order_id = 'sameday'"), [(False, True)])

    def test_unusable_orders_are_listed_not_hidden(self):
        self.assertEqual(self.q("SELECT order_id, reason FROM delivery.vw_excluded"), [("bad", "Delivered before handover")])
        self.assertEqual(self.q("SELECT order_id FROM delivery.vw_not_recorded"), [("lost",)])

    def test_seller_fix_saves_only_the_seller_case(self):
        self.assertEqual(self.q("SELECT order_id FROM delivery.fact_orders WHERE is_late AND NOT late_if_seller_fixed"), [("seller",)])

    def test_manager_list_needs_ten(self):
        self.assertEqual(self.q("SELECT * FROM delivery.manager_list('2018-02-12')"), [("B", 10)])

    def test_reminder_uses_only_what_was_known_at_nine(self):
        self.assertEqual(self.q("SELECT order_id FROM delivery.orders_due('2018-02-12')"), [("due",)])

    def test_messages_are_sent_once_and_failures_are_retried(self):
        self.c.execute("TRUNCATE delivery.message_log RESTART IDENTITY")
        first = self.q("SELECT message_id, send_to FROM delivery.next_messages('2018-02-12', 2)")
        self.assertEqual(sorted(x[1] for x in first), ["Manager", "Seller"])
        self.q("SELECT * FROM delivery.save_result(%s, 'wamid.1', '')", first[0][0])
        self.q("SELECT * FROM delivery.save_result(%s, '', 'no session')", first[1][0])
        again = self.q("SELECT message_id FROM delivery.next_messages('2018-02-12', 2)")
        self.assertEqual(again, [(first[1][0],)])
        self.q("SELECT * FROM delivery.save_result(%s, 'wamid.2', '')", first[1][0])
        following = self.q("SELECT replay_day::text, send_to FROM delivery.next_messages('2018-02-12', 2)")
        self.assertEqual(following, [("2018-02-19", "Seller")])

    def test_map_has_one_place_for_each_state(self):
        self.assertEqual(self.q("SELECT COUNT(*), COUNT(DISTINCT (map_row, map_column)) FROM delivery.vw_states"), [(27, 27)])

if __name__ == "__main__":
    unittest.main()
