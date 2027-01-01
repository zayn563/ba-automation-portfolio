"""Load the Olist files into PostgreSQL, build the late-delivery table and check it.

Uses its own database (olist_delivery). Safe to run again. The password is never saved or shown.
"""
import argparse, getpass, os, sys, zipfile
from pathlib import Path
import psycopg
from psycopg import sql

HERE = Path(__file__).resolve().parent
FILES = {"raw_orders": "olist_orders_dataset.csv", "raw_items": "olist_order_items_dataset.csv",
         "raw_reviews": "olist_order_reviews_dataset.csv", "raw_customers": "olist_customers_dataset.csv",
         "raw_sellers": "olist_sellers_dataset.csv"}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("zip", type=Path, help="the Olist zip from Kaggle")
    ap.add_argument("--database", default="olist_delivery")
    a = ap.parse_args()
    if not a.zip.is_file():
        sys.exit(f"[STOP] Zip not found: {a.zip}")
    archive = zipfile.ZipFile(a.zip)
    names = {Path(n).name: n for n in archive.namelist()}
    missing = [f for f in FILES.values() if f not in names]
    if missing:
        sys.exit("[STOP] This zip is missing: " + ", ".join(missing))
    login = dict(host=os.environ.get("PGHOST", "localhost"), port=os.environ.get("PGPORT", "5432"),
                 user=os.environ.get("PGUSER", "postgres"),
                 password=os.environ.get("PGPASSWORD") or getpass.getpass("PostgreSQL password (hidden): "))
    try:
        with psycopg.connect(dbname="postgres", autocommit=True, **login) as c:
            if not c.execute("SELECT 1 FROM pg_database WHERE datname=%s", (a.database,)).fetchone():
                c.execute(sql.SQL("CREATE DATABASE {} ENCODING 'UTF8' TEMPLATE template0").format(sql.Identifier(a.database)))
                print(f"[OK] Created database {a.database}")
    except psycopg.OperationalError as e:
        sys.exit(f"[STOP] Could not connect to PostgreSQL. Check the password and that it is running.\n{e}")
    with psycopg.connect(dbname=a.database, client_encoding="UTF8", **login) as c:
        run = lambda f: c.execute((HERE / "sql" / f).read_text(encoding="utf-8"))
        run("01_tables.sql")
        for table, name in FILES.items():
            with archive.open(names[name]) as src, c.cursor().copy(f"COPY delivery.{table} FROM STDIN WITH (FORMAT csv, HEADER true)") as copy:
                while block := src.read(1 << 20):
                    copy.write(block)
            print(f"[OK] {table}: {c.execute(f'SELECT COUNT(*) FROM delivery.{table}').fetchone()[0]:,} rows")
        for table in FILES:
            c.execute(f"ANALYZE delivery.{table}")   # without this PostgreSQL picks a very slow plan
        run("02_order_causes.sql")
        run("04_report_views.sql")
        run("03_checks.sql")
        results = c.execute("SELECT check_name, expected, actual, result FROM delivery.vw_checks").fetchall()
        print("\nChecks against the requirements document")
        for n, e, got, r in results:
            print(f"  {r}  {n}: {got:,}" + ("" if r == "PASS" else f" (expected {e:,})"))
    bad = sum(r[3] == "FAIL" for r in results)
    print(f"\n{'[OK] All' if not bad else f'[STOP] {bad} of'} {len(results)} checks {'passed' if not bad else 'failed'}")
    sys.exit(bool(bad))

if __name__ == "__main__":
    main()
