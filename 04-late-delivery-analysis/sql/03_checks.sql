-- Every figure quoted in the requirements document, compared with the database.
CREATE OR REPLACE VIEW delivery.vw_checks AS
WITH f AS (SELECT * FROM delivery.fact_orders), c(check_name, expected, actual) AS (
  SELECT 'Raw orders loaded', 99441::numeric, (SELECT COUNT(*) FROM delivery.raw_orders)::numeric
  UNION ALL SELECT 'Raw items loaded', 112650, (SELECT COUNT(*) FROM delivery.raw_items)
  UNION ALL SELECT 'Raw reviews loaded', 99224, (SELECT COUNT(*) FROM delivery.raw_reviews)
  UNION ALL SELECT 'REQ-01 usable orders', 96446, (SELECT COUNT(*) FROM f)
  UNION ALL SELECT 'REQ-01 late orders', 6533, (SELECT COUNT(*) FROM f WHERE is_late)
  UNION ALL SELECT 'REQ-03 seller', 812, (SELECT COUNT(*) FROM f WHERE cause = 'Seller')
  UNION ALL SELECT 'REQ-03 courier stage', 4591, (SELECT COUNT(*) FROM f WHERE cause = 'Courier stage')
  UNION ALL SELECT 'REQ-03 promise too tight', 128, (SELECT COUNT(*) FROM f WHERE cause = 'Promise too tight')
  UNION ALL SELECT 'REQ-03 seller plus another cause', 1002, (SELECT COUNT(*) FROM f WHERE cause = 'Seller plus another cause')
  UNION ALL SELECT 'REQ-03 late orders without a cause', 0, (SELECT COUNT(*) FROM f WHERE is_late <> (cause IS NOT NULL))
  UNION ALL SELECT 'REQ-04 prevented by seller fix', 812, (SELECT COUNT(*) FROM f WHERE is_late AND NOT late_if_seller_fixed)
  UNION ALL SELECT 'REQ-04 prevented by courier fix', 2544, (SELECT COUNT(*) FROM f WHERE is_late AND NOT late_if_courier_p90)
  UNION ALL SELECT 'REQ-04 courier fix, gentler target', 1167, (SELECT COUNT(*) FROM f WHERE is_late AND NOT late_if_courier_p95)
  UNION ALL SELECT 'REQ-04 courier fix, tougher target', 4469, (SELECT COUNT(*) FROM f WHERE is_late AND NOT late_if_courier_p80)
  UNION ALL SELECT 'REQ-04 prevented by promise fix', 56, (SELECT COUNT(*) FROM f WHERE is_late AND NOT late_if_promise_fixed)
  UNION ALL SELECT 'REQ-04 seller and courier together', 3396, (SELECT COUNT(*) FROM f WHERE is_late AND NOT late_if_both_fixed)
  UNION ALL SELECT 'REQ-09 not recorded as delivered', 1107, (SELECT COUNT(*) FROM delivery.vw_not_recorded)
  UNION ALL SELECT 'REQ-10 average review, late', 2.27, (SELECT ROUND(AVG(review_score), 2) FROM f WHERE is_late)
  UNION ALL SELECT 'REQ-10 average review, on time', 4.29, (SELECT ROUND(AVG(review_score), 2) FROM f WHERE NOT is_late)
  UNION ALL SELECT 'Rows the report reads', 96446, (SELECT COUNT(*) FROM delivery.vw_report_orders)
  UNION ALL SELECT 'REQ-02 late orders over all months', 6533, (SELECT COUNT(*) FROM delivery.vw_report_orders JOIN delivery.vw_months USING (month_index) WHERE is_late)
  UNION ALL SELECT 'REQ-12 excluded orders', 32, (SELECT COUNT(*) FROM delivery.vw_excluded)
) SELECT check_name, expected, actual, CASE WHEN expected = actual THEN 'PASS' ELSE 'FAIL' END AS result FROM c;
