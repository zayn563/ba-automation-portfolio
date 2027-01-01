"""Why are the five worst routes late, and what would a delivery limit on one route do?

Run load_data.py first. Distances are straight lines between the middle of each postcode area.
"""
import argparse, csv, getpass, io, math, os, zipfile
from collections import defaultdict
from datetime import timedelta
from pathlib import Path
from statistics import median
import psycopg

def read(archive, name):
    path = next(n for n in archive.namelist() if Path(n).name == name)
    with archive.open(path) as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding="utf-8-sig"))

def centres(archive):
    points = defaultdict(lambda: ([], []))
    for r in read(archive, "olist_geolocation_dataset.csv"):
        lat, lng = float(r["geolocation_lat"]), float(r["geolocation_lng"])
        if -34 < lat < 6 and -74 < lng < -34:   # a few points fall outside Brazil
            points[int(r["geolocation_zip_code_prefix"])][0].append(lat)
            points[int(r["geolocation_zip_code_prefix"])][1].append(lng)
    return {z: (median(a), median(b)) for z, (a, b) in points.items()}

def km(a, b):
    la, lo, lb, lp = map(math.radians, (*a, *b))
    h = math.sin((lb - la) / 2) ** 2 + math.cos(la) * math.cos(lb) * math.sin((lp - lo) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("zip", type=Path, help="the Olist zip from Kaggle")
    ap.add_argument("--database", default="olist_delivery")
    a = ap.parse_args()
    login = dict(host=os.environ.get("PGHOST", "localhost"), port=os.environ.get("PGPORT", "5432"), user=os.environ.get("PGUSER", "postgres"),
                 password=os.environ.get("PGPASSWORD") or getpass.getpass("PostgreSQL password (hidden): "))
    archive = zipfile.ZipFile(a.zip)
    place = centres(archive)
    with psycopg.connect(dbname=a.database, **login) as c:
        top = c.execute("""SELECT route, COUNT(*), COUNT(*) FILTER (WHERE cause = 'Courier stage'), COUNT(*) FILTER (WHERE cause = 'Promise too tight'),
            PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY trip_days),
            PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM promised_date + 1 - handed_over_at) / 86400)
            FROM delivery.fact_orders WHERE NOT small_route GROUP BY route ORDER BY 3 DESC LIMIT 5""").fetchall()
        pairs = defaultdict(list)
        for route, s, z in c.execute("""SELECT f.route, s.seller_zip_code_prefix, c.customer_zip_code_prefix FROM delivery.fact_orders f
            JOIN delivery.raw_sellers s USING (seller_id) JOIN delivery.raw_orders o USING (order_id) JOIN delivery.raw_customers c USING (customer_id)
            WHERE f.route = ANY(%s)""", ([t[0] for t in top],)):
            if int(s) in place and int(z) in place:
                pairs[route].append(km(place[int(s)], place[int(z)]))
        print(f"{'Route':<10}{'Orders':>8}{'Courier stage':>15}{'Rate':>7}{'Tight promise':>15}{'Typical km':>12}{'Usual days':>12}{'Days allowed':>14}")
        for route, n, late, tight, usual, allowed in top:
            print(f"{route:<10}{n:>8,}{late:>15,}{late / n:>7.1%}{tight:>15}{median(pairs[route]):>12,.0f}{usual:>12.1f}{allowed:>14.1f}")
        orders, late_all = c.execute("SELECT COUNT(*), COUNT(*) FILTER (WHERE is_late) FROM delivery.fact_orders").fetchone()
        route = top[0][0]
        rows = c.execute("SELECT handed_over_at, promised_date, trip_days::float8, is_late, late_if_courier_p90 FROM delivery.fact_orders WHERE route = %s", (route,)).fetchall()
        print(f"\nA delivery limit on {route} only\n  90% limit from its own history: {sum(r[3] and not r[4] for r in rows):,} late orders prevented")
        for limit in (20, 18, 15):
            saved = sum(r[3] and (r[0] + timedelta(days=min(r[2], limit))).date() <= r[1] for r in rows)
            print(f"  {limit} days: {saved:,} prevented, overall on-time rate {1 - (late_all - saved) / orders:.1%}, {sum(r[2] > limit for r in rows) / len(rows):.0%} of trips now take longer")

if __name__ == "__main__":
    main()
