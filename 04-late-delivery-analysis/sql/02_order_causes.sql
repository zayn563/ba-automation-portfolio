-- One row per usable order, with one cause for every late order. BR numbers refer to the requirements document.
DROP TABLE IF EXISTS delivery.fact_orders CASCADE;
CREATE TABLE delivery.fact_orders AS
WITH items AS (            -- BR-02: latest deadline when items differ
  SELECT order_id, MAX(shipping_limit_date) AS dispatch_deadline, COUNT(DISTINCT seller_id) AS seller_count,
         COUNT(*) AS item_count, SUM(price) AS order_value,
         (ARRAY_AGG(seller_id ORDER BY order_item_id))[1] AS seller_id
  FROM delivery.raw_items GROUP BY order_id
), reviews AS (            -- BR-09: latest answer
  SELECT DISTINCT ON (order_id) order_id, review_score
  FROM delivery.raw_reviews ORDER BY order_id, review_answer_timestamp DESC, review_id
), base AS (               -- BR-06: usable orders only
  SELECT o.order_id, c.customer_state, s.seller_state, s.seller_state || ' to ' || c.customer_state AS route,   -- BR-03
         i.seller_id, i.seller_count, i.item_count, i.order_value, r.review_score,
         o.order_purchase_timestamp AS purchased_at, o.order_approved_at AS approved_at, i.dispatch_deadline,
         o.order_delivered_carrier_date AS handed_over_at, o.order_delivered_customer_date AS delivered_at,
         o.order_estimated_delivery_date::date AS promised_date,
         EXTRACT(EPOCH FROM o.order_delivered_customer_date - o.order_delivered_carrier_date)::float8 AS trip_s,
         GREATEST(EXTRACT(EPOCH FROM o.order_delivered_carrier_date - i.dispatch_deadline), 0)::float8 AS seller_delay_s,
         EXTRACT(EPOCH FROM (o.order_estimated_delivery_date::date + 1) - o.order_delivered_carrier_date)::float8 AS allowed_s
  FROM delivery.raw_orders o
  JOIN items i USING (order_id)
  JOIN delivery.raw_customers c USING (customer_id)
  JOIN delivery.raw_sellers s ON s.seller_id = i.seller_id
  LEFT JOIN reviews r USING (order_id)
  WHERE o.order_status = 'delivered' AND o.order_delivered_customer_date >= o.order_delivered_carrier_date
), routes AS (             -- BR-04: usual trip time, plus the limits used for the courier fix
  SELECT route, COUNT(*) AS route_orders,
         PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY trip_s) AS usual_s,
         PERCENTILE_CONT(0.80) WITHIN GROUP (ORDER BY trip_s) AS p80_s,
         PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY trip_s) AS p90_s,
         PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY trip_s) AS p95_s
  FROM base GROUP BY route
), tested AS (
  SELECT b.*, r.route_orders, r.usual_s,
         delivered_at::date > promised_date AS is_late,                                                          -- BR-01
         seller_delay_s > 0 AS seller_late,                                                                      -- BR-02
         (delivered_at - MAKE_INTERVAL(secs => seller_delay_s))::date > promised_date AS late_if_seller_fixed,
         (handed_over_at + MAKE_INTERVAL(secs => LEAST(trip_s, p80_s)))::date > promised_date AS late_if_courier_p80,
         (handed_over_at + MAKE_INTERVAL(secs => LEAST(trip_s, p90_s)))::date > promised_date AS late_if_courier_p90,
         (handed_over_at + MAKE_INTERVAL(secs => LEAST(trip_s, p95_s)))::date > promised_date AS late_if_courier_p95,
         (handed_over_at + MAKE_INTERVAL(secs => LEAST(trip_s, p90_s) - seller_delay_s))::date > promised_date AS late_if_both_fixed
  FROM base b JOIN routes r USING (route)
)
SELECT order_id, purchased_at, DATE_TRUNC('month', purchased_at)::date AS purchase_month, approved_at, dispatch_deadline,
       handed_over_at, delivered_at, promised_date, customer_state, seller_state, route, route_orders,
       route_orders < 30 AS small_route,                                                                         -- BR-11
       seller_id, seller_count > 1 AS several_sellers,                                                           -- BR-10
       item_count, order_value, review_score,
       is_late, GREATEST(delivered_at::date - promised_date, 0) AS days_late, seller_late,
       CASE WHEN NOT is_late THEN NULL                                                                           -- BR-05
            WHEN seller_late AND NOT late_if_seller_fixed THEN 'Seller'
            WHEN seller_late THEN 'Seller plus another cause'
            WHEN allowed_s < usual_s THEN 'Promise too tight'
            ELSE 'Courier stage' END AS cause,
       COALESCE(approved_at - purchased_at > INTERVAL '2 days', false) AS slow_approval,                         -- BR-07
       ROUND((trip_s / 86400)::numeric, 2) AS trip_days, ROUND((usual_s / 86400)::numeric, 2) AS usual_trip_days,
       ROUND((seller_delay_s / 86400)::numeric, 2) AS seller_delay_days,
       late_if_seller_fixed, late_if_courier_p80, late_if_courier_p90, late_if_courier_p95,
       is_late AND trip_s > GREATEST(allowed_s, CASE WHEN seller_late THEN allowed_s ELSE usual_s END) AS late_if_promise_fixed,
       late_if_both_fixed
FROM tested;
ALTER TABLE delivery.fact_orders ADD PRIMARY KEY (order_id);

-- BR-08: sent to a courier, promised date passed, no delivery date
CREATE OR REPLACE VIEW delivery.vw_not_recorded AS
SELECT order_id, order_purchase_timestamp::date AS purchase_date, order_delivered_carrier_date::date AS handed_over_date,
       order_estimated_delivery_date::date AS promised_date
FROM delivery.raw_orders
WHERE order_status = 'shipped' AND order_delivered_carrier_date IS NOT NULL AND order_delivered_customer_date IS NULL
  AND order_estimated_delivery_date::date < (SELECT MAX(order_purchase_timestamp)::date FROM delivery.raw_orders);

-- BR-06: delivered orders left out, with the reason
CREATE OR REPLACE VIEW delivery.vw_excluded AS
SELECT o.order_id, CASE WHEN order_delivered_customer_date IS NULL THEN 'No delivery date'
                        WHEN order_delivered_carrier_date IS NULL THEN 'No courier handover date'
                        ELSE 'Delivered before handover' END AS reason
FROM delivery.raw_orders o LEFT JOIN delivery.fact_orders f USING (order_id)
WHERE o.order_status = 'delivered' AND f.order_id IS NULL;
