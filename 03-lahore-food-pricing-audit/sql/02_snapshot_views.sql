-- A capture is used only after a person approves it and the row count matches.
CREATE TABLE IF NOT EXISTS food_pricing.menu_snapshot_reviews (
  run_id text NOT NULL, brand text NOT NULL, expected_rows integer NOT NULL CHECK (expected_rows > 0),
  approved boolean NOT NULL, review_note text NOT NULL, reviewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (run_id, brand));

-- Why each capture can or cannot be used
CREATE OR REPLACE VIEW food_pricing.vw_bi_snapshot_inventory AS
WITH captures AS (
         SELECT menu_observations.run_id,
            menu_observations.brand,
            count(*) AS observed_rows,
            count(menu_observations.captured_at_utc) AS timestamped_rows,
            min(menu_observations.captured_at_utc) AS first_captured_at,
            max(menu_observations.captured_at_utc) AS last_captured_at
           FROM food_pricing.menu_observations
          GROUP BY menu_observations.run_id, menu_observations.brand
        )
 SELECT c.run_id,
    c.brand,
    c.observed_rows,
    c.timestamped_rows,
    c.first_captured_at,
    c.last_captured_at,
    r.expected_rows,
    COALESCE(r.approved, false) AS approved,
    r.review_note,
    r.reviewed_at,
        CASE
            WHEN (r.run_id IS NULL) THEN 'NOT_REVIEWED'::text
            WHEN (NOT r.approved) THEN 'ON_HOLD'::text
            WHEN (c.observed_rows <> r.expected_rows) THEN 'ROW_COUNT_MISMATCH'::text
            WHEN (c.timestamped_rows <> c.observed_rows) THEN 'TIMESTAMP_MISSING'::text
            ELSE 'SELECTABLE'::text
        END AS selection_status
   FROM (captures c
     LEFT JOIN food_pricing.menu_snapshot_reviews r ON (((r.run_id = c.run_id) AND (r.brand = c.brand))));

-- Latest approved capture for each brand, channel, outlet and location
CREATE OR REPLACE VIEW food_pricing.vw_bi_latest_snapshots AS
WITH contexts AS (
         SELECT m.run_id,
            m.brand,
            m.channel,
            m.source_id,
            m.outlet,
            m.location_scope,
            m.payment_mode,
            m.tax_basis,
            count(*) AS observed_rows,
            min(m.captured_at_utc) AS first_captured_at,
            max(m.captured_at_utc) AS last_captured_at
           FROM (food_pricing.menu_observations m
             JOIN food_pricing.vw_bi_snapshot_inventory i ON (((i.run_id = m.run_id) AND (i.brand = m.brand))))
          WHERE (i.selection_status = 'SELECTABLE'::text)
          GROUP BY m.run_id, m.brand, m.channel, m.source_id, m.outlet, m.location_scope, m.payment_mode, m.tax_basis
        ), ranked AS (
         SELECT c.run_id,
            c.brand,
            c.channel,
            c.source_id,
            c.outlet,
            c.location_scope,
            c.payment_mode,
            c.tax_basis,
            c.observed_rows,
            c.first_captured_at,
            c.last_captured_at,
            row_number() OVER (PARTITION BY c.brand, c.channel, c.source_id, c.outlet, c.location_scope, c.payment_mode, c.tax_basis ORDER BY c.last_captured_at DESC, c.first_captured_at DESC, c.run_id DESC) AS context_rank
           FROM contexts c
        )
 SELECT run_id,
    brand,
    channel,
    source_id,
    outlet,
    location_scope,
    payment_mode,
    tax_basis,
    observed_rows,
    first_captured_at,
    last_captured_at
   FROM ranked
  WHERE (context_rank = 1);

-- Rows the report uses
CREATE OR REPLACE VIEW food_pricing.vw_bi_menu_current AS
SELECT m.observation_id,
    m.run_id,
    m.brand,
    m.channel,
    m.item_name_raw,
    m.item_name_normalized,
    m.displayed_price_pkr,
    m.price_label,
    m.variant_detail,
    m.outlet,
    m.location_scope,
    m.payment_mode,
    m.tax_basis,
    m.captured_date,
    m.captured_at_utc,
    m.source_id,
    m.source_url,
    m.match_confidence,
    m.session_id
   FROM (food_pricing.menu_observations m
     JOIN food_pricing.vw_bi_latest_snapshots s ON (((s.run_id = m.run_id) AND (s.brand = m.brand) AND (s.channel = m.channel) AND (s.source_id = m.source_id) AND (NOT (s.outlet IS DISTINCT FROM m.outlet)) AND (s.location_scope = m.location_scope) AND (NOT (s.payment_mode IS DISTINCT FROM m.payment_mode)) AND (s.tax_basis = m.tax_basis))));
