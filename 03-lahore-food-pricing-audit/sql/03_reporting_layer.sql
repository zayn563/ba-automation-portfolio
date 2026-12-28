-- Offers, tax rules, basket and combo matching, and the views Power BI reads.
CREATE TABLE IF NOT EXISTS food_pricing.offer_evidence (
  evidence_id text PRIMARY KEY, brand text NOT NULL, provider text NOT NULL, card_name text NOT NULL,
  offer_text text NOT NULL, discount_rate numeric(8,5) CHECK (discount_rate > 0 AND discount_rate <= 1),
  discount_cap_pkr numeric(12,2) CHECK (discount_cap_pkr >= 0), offer_days text, order_channel text,
  valid_from date, valid_to date, source_type text NOT NULL CHECK (source_type IN ('Bank page','News','Offer directory')),
  source_url text NOT NULL, reviewed_date date NOT NULL, note text);
CREATE TABLE IF NOT EXISTS food_pricing.tax_rules (
  rule_id text PRIMARY KEY, payment_type text NOT NULL, tax_rate numeric(6,4) NOT NULL CHECK (tax_rate >= 0 AND tax_rate < 1),
  applies_to text NOT NULL, valid_from date NOT NULL, valid_to date, source_url text NOT NULL, reviewed_date date NOT NULL);
CREATE TABLE IF NOT EXISTS food_pricing.checkout_quotes (
  quote_id text PRIMARY KEY, captured_on date NOT NULL, brand text NOT NULL, outlet text,
  channel text NOT NULL CHECK (channel IN ('Brand direct','Foodpanda','Takeaway','Dine-in')),
  basket text NOT NULL CHECK (basket IN ('Solo','Group')), payment_mode text NOT NULL CHECK (payment_mode IN ('Cash','Card')),
  basket_items text NOT NULL, item_subtotal_pkr numeric(12,2) CHECK (item_subtotal_pkr > 0),
  packaging_pkr numeric(12,2) CHECK (packaging_pkr >= 0), delivery_pkr numeric(12,2) CHECK (delivery_pkr >= 0),
  service_pkr numeric(12,2) CHECK (service_pkr >= 0), tax_pkr numeric(12,2) CHECK (tax_pkr >= 0),
  discount_pkr numeric(12,2) CHECK (discount_pkr >= 0), total_payable_pkr numeric(12,2) NOT NULL CHECK (total_payable_pkr > 0),
  evidence_note text);
CREATE TABLE IF NOT EXISTS food_pricing.channel_prices (
  run_id text, brand text, order_mode text CHECK (order_mode IN ('Delivery','Pickup','Dine-in')), location text, category text, item_name text,
  price_pkr numeric(12,2) NOT NULL CHECK (price_pkr > 0), regular_price_pkr numeric(12,2), price_label text NOT NULL CHECK (price_label IN ('Listed','Starting')),
  captured_at timestamptz NOT NULL, source_id text NOT NULL, source_url text NOT NULL,
  PRIMARY KEY (run_id, brand, order_mode, location, category, item_name, price_pkr));
CREATE TABLE IF NOT EXISTS food_pricing.channel_quotes (
  run_id text, brand text, order_mode text CHECK (order_mode IN ('Delivery','Pickup','Dine-in')), location text, branch text, distance_km numeric(6,1),
  item_name text NOT NULL, options text, regular_price_pkr numeric(12,2), item_total_pkr numeric(12,2) NOT NULL CHECK (item_total_pkr > 0),
  delivery_fee_pkr numeric(12,2), service_fee_pkr numeric(12,2), packaging_fee_pkr numeric(12,2), tax_pkr numeric(12,2), discount_pkr numeric(12,2), other_charges_pkr numeric(12,2),
  grand_total_pkr numeric(12,2) NOT NULL CHECK (grand_total_pkr > 0), captured_at timestamptz NOT NULL, source_id text NOT NULL, source_url text NOT NULL,
  PRIMARY KEY (run_id, brand, order_mode, location));
CREATE OR REPLACE VIEW food_pricing.vw_bi_channel_menu AS
  WITH runs AS (SELECT brand, run_id, order_mode, COUNT(*) AS n, MAX(captured_at) AS at FROM food_pricing.channel_prices GROUP BY 1,2,3),
  pick AS (SELECT DISTINCT ON (brand) brand, run_id, order_mode FROM runs WHERE n >= 10 AND order_mode IN ('Pickup','Delivery')
           ORDER BY brand, at::date DESC, (order_mode = 'Pickup') DESC, at DESC)
  SELECT p.*, UPPER(REPLACE(p.brand, ' ', '_')) || '_' || LPAD(ROW_NUMBER() OVER (PARTITION BY p.run_id, p.brand, p.order_mode ORDER BY p.category, p.item_name, p.price_pkr)::text, 4, '0') AS observation_id,
    EXISTS (SELECT 1 FROM pick WHERE pick.brand = p.brand AND pick.run_id = p.run_id AND pick.order_mode = p.order_mode) AS in_report
  FROM food_pricing.channel_prices p;
CREATE OR REPLACE VIEW food_pricing.vw_bi_menu_history AS
  SELECT m.* FROM food_pricing.menu_observations m
  UNION ALL
  SELECT observation_id, run_id, brand, 'Direct website ' || LOWER(order_mode), item_name, LOWER(item_name), price_pkr, price_label, NULL,
    CASE WHEN order_mode <> 'Delivery' THEN location END, CASE WHEN order_mode = 'Delivery' THEN 'Delivery area: ' || location ELSE 'Lahore branch selected' END,
    NULL, 'Unknown', (captured_at AT TIME ZONE 'Asia/Karachi')::date, captured_at, source_id, source_url, 'Partial', run_id
  FROM food_pricing.vw_bi_channel_menu WHERE order_mode = 'Pickup' OR in_report;
CREATE OR REPLACE VIEW food_pricing.vw_bi_channel_items AS
  WITH latest AS (SELECT DISTINCT ON (brand) brand, run_id FROM food_pricing.channel_prices ORDER BY brand, captured_at DESC)
  SELECT p.brand, p.category, p.item_name, MIN(price_pkr) FILTER (WHERE order_mode = 'Delivery') AS delivery_price, MIN(price_pkr) FILTER (WHERE order_mode = 'Pickup') AS pickup_price,
    CASE WHEN MIN(price_pkr) FILTER (WHERE order_mode = 'Delivery') = MIN(price_pkr) FILTER (WHERE order_mode = 'Pickup') THEN 'Same' ELSE 'Different' END AS price_match
  FROM food_pricing.channel_prices p JOIN latest USING (brand, run_id) GROUP BY 1,2,3
  HAVING COUNT(*) FILTER (WHERE order_mode = 'Delivery') = 1 AND COUNT(*) FILTER (WHERE order_mode = 'Pickup') = 1;
CREATE OR REPLACE VIEW food_pricing.vw_bi_channel_costs AS
  WITH latest AS (SELECT DISTINCT ON (brand) brand, run_id FROM food_pricing.channel_quotes ORDER BY brand, captured_at DESC)
  SELECT q.brand, q.order_mode, q.location, COALESCE(q.branch, 'Not shown') AS branch, q.distance_km, q.item_name, COALESCE(q.options, 'None') AS options,
    q.regular_price_pkr, q.item_total_pkr, q.delivery_fee_pkr,
    CASE WHEN COALESCE(q.service_fee_pkr, q.packaging_fee_pkr, q.other_charges_pkr) IS NOT NULL
         THEN COALESCE(q.service_fee_pkr,0) + COALESCE(q.packaging_fee_pkr,0) + COALESCE(q.other_charges_pkr,0) END AS other_fees_pkr,
    q.tax_pkr, q.grand_total_pkr, COALESCE('PKR ' || TO_CHAR(q.tax_pkr, 'FM999,990'), 'Not shown') AS tax_text,
    q.brand || ' | ' || q.order_mode AS route, CASE WHEN q.order_mode <> 'Delivery' OR q.location = 'Study area' THEN 'Yes' ELSE 'No' END AS base_area,
    TO_CHAR(q.captured_at AT TIME ZONE 'Asia/Karachi', 'DD Mon YYYY HH24:MI') AS captured_text, q.source_url, q.run_id
  FROM food_pricing.channel_quotes q JOIN latest USING (brand, run_id);
CREATE OR REPLACE VIEW food_pricing.vw_bi_menu_report AS
  SELECT c.*, COALESCE(NULLIF(BTRIM(CASE WHEN c.variant_detail IS JSON OBJECT THEN c.variant_detail::jsonb ->> 'category' END), ''), 'Not recorded') AS category
  FROM food_pricing.vw_bi_menu_current c
  UNION ALL
  SELECT h.*, m.category FROM food_pricing.vw_bi_menu_history h JOIN food_pricing.vw_bi_channel_menu m
    ON m.run_id = h.run_id AND m.brand = h.brand AND m.observation_id = h.observation_id AND h.channel = 'Direct website ' || LOWER(m.order_mode)
  WHERE m.in_report;
CREATE TABLE IF NOT EXISTS food_pricing.basket_map (
  map_id text PRIMARY KEY, brand text NOT NULL, slot text NOT NULL CHECK (slot IN ('Chicken burger','Plain fries','Soft drink','Water')),
  item_name text NOT NULL, match_note text NOT NULL, UNIQUE (brand, slot));
CREATE TABLE IF NOT EXISTS food_pricing.deal_map (
  deal_id text PRIMARY KEY, brand text NOT NULL, deal_item text NOT NULL, part_1 text NOT NULL, part_2 text NOT NULL, part_3 text,
  basis text NOT NULL CHECK (basis IN ('Stated in name','Stated in listing','Assumed')), basis_url text);
CREATE OR REPLACE VIEW food_pricing.vw_bi_item_prices AS
  SELECT brand, item_name_normalized AS item_key, MIN(item_name_raw) AS item_name, MIN(displayed_price_pkr) AS price_pkr, MAX(price_label) AS price_label
  FROM food_pricing.vw_bi_menu_current GROUP BY 1, 2 HAVING MIN(displayed_price_pkr) = MAX(displayed_price_pkr);
CREATE OR REPLACE VIEW food_pricing.vw_bi_basket AS
  SELECT m.map_id, m.brand, m.slot, p.item_name, p.price_pkr, p.price_label, m.match_note
  FROM food_pricing.basket_map m JOIN food_pricing.vw_bi_item_prices p ON p.brand = m.brand AND p.item_key = LOWER(BTRIM(m.item_name));
CREATE OR REPLACE VIEW food_pricing.vw_bi_deals AS
  SELECT d.deal_id, d.brand, c.item_name AS deal_name, CONCAT_WS(' + ', a.item_name, b.item_name, e.item_name) AS includes, c.price_pkr AS deal_price,
    a.price_pkr + b.price_pkr + COALESCE(e.price_pkr, 0) AS separate_price, a.price_pkr + b.price_pkr + COALESCE(e.price_pkr, 0) - c.price_pkr AS saving_pkr,
    ROUND((a.price_pkr + b.price_pkr + COALESCE(e.price_pkr, 0) - c.price_pkr) / (a.price_pkr + b.price_pkr + COALESCE(e.price_pkr, 0)), 4) AS saving_pct,
    d.basis, CASE WHEN 'Starting' IN (c.price_label, a.price_label, b.price_label, COALESCE(e.price_label, '')) THEN 'Uses a starting price' ELSE 'Fixed prices' END AS price_basis
  FROM food_pricing.deal_map d
  JOIN food_pricing.vw_bi_item_prices c ON c.brand = d.brand AND c.item_key = LOWER(BTRIM(d.deal_item))
  JOIN food_pricing.vw_bi_item_prices a ON a.brand = d.brand AND a.item_key = LOWER(BTRIM(d.part_1))
  JOIN food_pricing.vw_bi_item_prices b ON b.brand = d.brand AND b.item_key = LOWER(BTRIM(d.part_2))
  LEFT JOIN food_pricing.vw_bi_item_prices e ON e.brand = d.brand AND e.item_key = LOWER(BTRIM(d.part_3))
  WHERE d.part_3 IS NULL OR e.item_key IS NOT NULL;
CREATE OR REPLACE VIEW food_pricing.vw_bi_offers AS
  WITH t AS (SELECT o.*, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date AS today FROM food_pricing.offer_evidence o)
  SELECT evidence_id, brand, provider, card_name, offer_text, discount_rate, discount_cap_pkr,
    COALESCE(offer_days, 'Not stated') AS offer_days, COALESCE(order_channel, 'Not stated') AS order_channel,
    COALESCE(to_char(valid_to, 'DD Mon YYYY'), 'Not stated') AS valid_to_text,
    CASE WHEN valid_to IS NULL THEN 'End date missing' WHEN valid_to < today THEN 'Ended'
         WHEN valid_from > today THEN 'Not started'
         WHEN source_type = 'Bank page' THEN 'On bank page' ELSE 'Reported, confirm' END AS offer_status,
    source_type, source_url, to_char(reviewed_date, 'DD Mon YYYY') AS reviewed_text, note
  FROM t;
CREATE OR REPLACE VIEW food_pricing.vw_bi_tax_rules AS
  SELECT rule_id, payment_type, tax_rate, applies_to, to_char(valid_from, 'DD Mon YYYY') AS valid_from_text, source_url
  FROM food_pricing.tax_rules WHERE valid_to IS NULL OR valid_to >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Karachi')::date;
CREATE OR REPLACE VIEW food_pricing.vw_bi_brands AS
  SELECT b.brand, b.brand || COALESCE((SELECT '  Rs ' || TO_CHAR(SUM(k.price_pkr), 'FM999,990') || CASE WHEN BOOL_OR(k.price_label = 'Starting') THEN '+' ELSE '' END
      FROM food_pricing.vw_bi_basket k WHERE k.brand = b.brand AND k.slot <> 'Water' HAVING COUNT(*) = 3), '') AS brand_card
  FROM (SELECT brand FROM food_pricing.menu_observations UNION SELECT brand FROM food_pricing.offer_evidence
    UNION SELECT brand FROM food_pricing.checkout_quotes UNION SELECT brand FROM food_pricing.vw_bi_menu_history) b;
CREATE OR REPLACE VIEW food_pricing.vw_bi_checkout_quotes AS
  SELECT q.*, CASE WHEN item_subtotal_pkr IS NULL OR packaging_pkr IS NULL OR delivery_pkr IS NULL OR service_pkr IS NULL
                     OR tax_pkr IS NULL OR discount_pkr IS NULL THEN 'Missing fee detail'
                   WHEN ABS(item_subtotal_pkr + packaging_pkr + delivery_pkr + service_pkr + tax_pkr - discount_pkr - total_payable_pkr) <= 1 THEN 'Adds up'
                   ELSE 'Does not add up' END AS quote_check
  FROM food_pricing.checkout_quotes q;
