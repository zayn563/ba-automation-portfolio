"""Create the database objects and load the hand-checked reference files in data/.

Connection details come from the standard PG* environment variables. Safe to run again.
"""
import csv, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FILES = ("offer_evidence", "tax_rules", "basket_map", "deal_map")

def load(conn):
    for script in sorted((ROOT / "sql").glob("0*.sql")):
        conn.execute(script.read_text(encoding="utf-8"))
    for name in FILES:
        with (ROOT / "data" / f"{name}.csv").open(encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            cols = reader.fieldnames
            keep = ", ".join(f"{c}=EXCLUDED.{c}" for c in cols[1:])
            sql = (f"INSERT INTO food_pricing.{name} ({', '.join(cols)}) VALUES ({', '.join(['%s'] * len(cols))}) "
                   f"ON CONFLICT ({cols[0]}) DO UPDATE SET {keep}")
            for row in reader:
                conn.execute(sql, [row[c] or None for c in cols])
        print(name, conn.execute(f"SELECT COUNT(*) FROM food_pricing.{name}").fetchone()[0], "rows")

if __name__ == "__main__":
    import psycopg
    with psycopg.connect(dbname=os.environ.get("PGDATABASE", "lahore_food_pricing")) as conn:
        load(conn)
