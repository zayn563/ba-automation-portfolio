"""Load the supplied CSVs or a new collection into your local PostgreSQL database.

Uses standard PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD environment variables.
No destructive SQL and no stored password.
"""
import argparse,csv,pathlib

MENU_FIELDS=['observation_id','run_id','brand','channel','item_name_raw','item_name_normalized',
 'displayed_price_pkr','price_label','variant_detail','outlet','location_scope','payment_mode',
 'tax_basis','captured_date','captured_at_utc','source_id','source_url','match_confidence','session_id']
OFFER_FIELDS=['offer_id','brand','provider','card_variant','issuer_scope','discount_rate',
 'discount_cap_pkr','minimum_spend_pkr','day_restriction','transaction_channel','valid_from',
 'valid_to','outlet_coverage','eligibility_confirmed','source_id','source_url','reviewed_date','publication_status']

def read_csv(path,fields):
 if not path.exists():return []
 with path.open(encoding='utf-8-sig',newline='') as handle:
  reader=csv.DictReader(handle)
  if not set(fields).issubset(reader.fieldnames or []):raise ValueError(f'Missing CSV columns in {path.name}')
  return [tuple(None if row[f]=='' else row[f] for f in fields) for row in reader]

def main():
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument('--data-dir',type=pathlib.Path,default=pathlib.Path(__file__).parent/'data')
 args=parser.parse_args()
 import psycopg
 menu=read_csv(args.data_dir/'menu_observations.csv',MENU_FIELDS)
 offers=read_csv(args.data_dir/'card_offers.csv',OFFER_FIELDS)
 with psycopg.connect() as connection:
  with connection.cursor() as cursor:
   cursor.execute((pathlib.Path(__file__).parent.parent/'sql'/'01_schema.sql').read_text(encoding='utf-8'))
   if menu:
    cursor.executemany('INSERT INTO food_pricing.menu_observations ('+','.join(MENU_FIELDS)+') VALUES ('+','.join(['%s']*len(MENU_FIELDS))+') ON CONFLICT (run_id,observation_id) DO NOTHING',menu)
   if offers:
    cursor.executemany('INSERT INTO food_pricing.card_offers ('+','.join(OFFER_FIELDS)+') VALUES ('+','.join(['%s']*len(OFFER_FIELDS))+') ON CONFLICT (offer_id) DO NOTHING',offers)
   cursor.execute('SELECT brand,count(*) FROM food_pricing.menu_observations GROUP BY brand ORDER BY brand')
   print('Stored menu rows by brand:',cursor.fetchall())
   cursor.execute('SELECT count(*) FROM food_pricing.card_offers')
   print('Stored published offer rows:',cursor.fetchone()[0])
 print('Committed. Existing rows were preserved; repeated imports do not duplicate their keys.')

if __name__=='__main__':main()
