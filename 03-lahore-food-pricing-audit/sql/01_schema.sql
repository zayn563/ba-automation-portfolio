-- Run in a dedicated project database. No DROP, TRUNCATE or credential storage.
CREATE SCHEMA IF NOT EXISTS food_pricing;

CREATE TABLE IF NOT EXISTS food_pricing.menu_observations (
 observation_id text NOT NULL,
 run_id text NOT NULL,
 brand text NOT NULL CHECK (brand IN ('KFC','Cheezious','Tehzeeb','Daily Deli','OPTP','Dominos')),
 channel text NOT NULL,
 item_name_raw text NOT NULL,
 item_name_normalized text NOT NULL,
 displayed_price_pkr numeric(12,2) NOT NULL CHECK (displayed_price_pkr > 0),
 price_label text NOT NULL CHECK (price_label IN ('Listed','Starting')),
 variant_detail text,
 outlet text,
 location_scope text NOT NULL,
 payment_mode text,
 tax_basis text NOT NULL CHECK (tax_basis IN ('Unknown','Exclusive','Inclusive')),
 captured_date date NOT NULL,
 captured_at_utc timestamptz,
 source_id text NOT NULL,
 source_url text NOT NULL,
 match_confidence text NOT NULL CHECK (match_confidence IN ('Exact','Partial','Excluded')),
 session_id text NOT NULL,
 PRIMARY KEY(run_id,observation_id)
);

CREATE TABLE IF NOT EXISTS food_pricing.card_offers (
 offer_id text PRIMARY KEY,
 brand text NOT NULL,
 provider text NOT NULL,
 card_variant text NOT NULL,
 issuer_scope text,
 discount_rate numeric(8,5) CHECK(discount_rate > 0 AND discount_rate <= 1),
 discount_cap_pkr numeric(12,2) CHECK(discount_cap_pkr >= 0),
 minimum_spend_pkr numeric(12,2) CHECK(minimum_spend_pkr >= 0),
 day_restriction text,
 transaction_channel text,
 valid_from date,
 valid_to date,
 outlet_coverage text,
 eligibility_confirmed boolean NOT NULL DEFAULT false,
 source_id text NOT NULL,
 source_url text NOT NULL,
 reviewed_date date NOT NULL,
 publication_status text NOT NULL,
 CHECK(valid_to IS NULL OR valid_from IS NULL OR valid_to >= valid_from)
);

CREATE OR REPLACE VIEW food_pricing.vw_menu_quality AS
SELECT m.*,
 count(*) OVER(PARTITION BY run_id,brand,item_name_raw,displayed_price_pkr) AS same_label_price_count,
 right(item_name_raw,3)='...' AS label_truncated,
 price_label='Starting' AS is_starting_price,
 outlet IS NULL AS outlet_missing,
 tax_basis='Unknown' AS tax_basis_unknown
FROM food_pricing.menu_observations m;

CREATE OR REPLACE VIEW food_pricing.vw_published_card_offers AS
SELECT o.*,
 discount_cap_pkr / NULLIF(discount_rate,0) AS cap_reached_at_pkr,
 CASE WHEN valid_from IS NULL OR valid_to IS NULL THEN 'Validity missing'
      WHEN (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date NOT BETWEEN valid_from AND valid_to THEN 'Outside validity'
      WHEN day_restriction='Sunday' AND extract(isodow FROM CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')<>7 THEN 'Outside offer day'
      WHEN minimum_spend_pkr IS NULL THEN 'Minimum spend unknown'
      WHEN NOT eligibility_confirmed THEN 'Eligibility pending'
      ELSE 'Confirmed for stated scope' END AS current_use_status
FROM food_pricing.card_offers o;

-- Safe initial BI views. These do not calculate an unsupported channel winner.
CREATE OR REPLACE VIEW food_pricing.vw_menu_capture_summary AS
SELECT run_id,brand,captured_date,count(*) AS observed_price_cards,
 count(*) FILTER(WHERE price_label='Starting') AS starting_price_cards,
 count(*) FILTER(WHERE right(item_name_raw,3)='...') AS truncated_labels
FROM food_pricing.menu_observations GROUP BY run_id,brand,captured_date;
