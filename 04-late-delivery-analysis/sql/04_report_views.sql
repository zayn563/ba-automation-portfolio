-- Small, tidy views for Power BI. The rules stay in 02_order_causes.sql.
CREATE OR REPLACE VIEW delivery.vw_months AS
SELECT (EXTRACT(YEAR FROM m) * 100 + EXTRACT(MONTH FROM m))::int AS month_index, TO_CHAR(m, 'Mon YYYY') AS month_label,
       TO_CHAR(m, 'YYYY') AS year_label, TO_CHAR(m, 'YYYY-MM') IN ('2017-11', '2018-02', '2018-03') AS is_peak
FROM GENERATE_SERIES((SELECT MIN(purchase_month) FROM delivery.fact_orders), (SELECT MAX(purchase_month) FROM delivery.fact_orders), INTERVAL '1 month') m;

-- map_row and map_column place each state on the tile map. They are drawing positions, not coordinates.
CREATE OR REPLACE VIEW delivery.vw_states AS
SELECT * FROM (VALUES ('AC','Acre',3,1),('AL','Alagoas',4,7),('AM','Amazonas',2,2),('AP','Amapá',1,5),('BA','Bahia',4,5),('CE','Ceará',2,6),('DF','Distrito Federal',5,4),
  ('ES','Espírito Santo',5,6),('GO','Goiás',4,4),('MA','Maranhão',2,5),('MG','Minas Gerais',5,5),('MS','Mato Grosso do Sul',5,3),('MT','Mato Grosso',4,3),('PA','Pará',2,4),
  ('PB','Paraíba',3,7),('PE','Pernambuco',3,6),('PI','Piauí',3,5),('PR','Paraná',6,3),('RJ','Rio de Janeiro',6,5),('RN','Rio Grande do Norte',2,7),('RO','Rondônia',3,2),
  ('RR','Roraima',1,3),('RS','Rio Grande do Sul',7,4),('SC','Santa Catarina',7,3),('SE','Sergipe',4,6),('SP','São Paulo',6,4),('TO','Tocantins',3,4)) s(state, state_name, map_row, map_column);

CREATE OR REPLACE VIEW delivery.vw_causes AS
SELECT * FROM (VALUES
  (1, 'Seller', 'Seller late. On time without that delay'),
  (2, 'Courier stage', 'Seller on time. Courier slower than usual for the route'),
  (3, 'Promise too tight', 'Seller on time. The date allowed less than the usual trip'),
  (4, 'Seller plus another cause', 'Seller late, but the order would have been late anyway')) c(cause_order, cause, cause_rule);

CREATE OR REPLACE VIEW delivery.vw_fixes AS
SELECT * FROM (VALUES
  (1, 'Sellers dispatch on time', 'Every seller meets the deadline, and the courier takes the same time as before'),
  (2, 'Shorten slowest trips', 'The slowest 10% of trips on each route take no longer than that route''s 90th percentile'),
  (3, 'Extend tight promises', 'Promised dates allow at least the usual trip time. Nothing arrives faster'),
  (4, 'Seller and courier fixes', 'The first two fixes together. Do not add their separate results')) f(fix_id, fix_name, assumption);

CREATE OR REPLACE VIEW delivery.vw_targets AS
SELECT * FROM (VALUES
  (1, 'Gentler', 'Shorten the slowest 5% of trips'),
  (2, 'Used in this report', 'Shorten the slowest 10% of trips'),
  (3, 'Tougher', 'Shorten the slowest 20% of trips')) t(target_id, target_name, target_meaning);

CREATE OR REPLACE VIEW delivery.vw_levels AS
SELECT n AS level_id, n * 25 / 100.0 AS level_value, n * 25 || '%' AS level_label FROM GENERATE_SERIES(0, 4) n;

CREATE OR REPLACE VIEW delivery.vw_report_orders AS
SELECT (EXTRACT(YEAR FROM purchase_month) * 100 + EXTRACT(MONTH FROM purchase_month))::int AS month_index, customer_state, cause,
       is_late, CASE WHEN is_late THEN 'Late' ELSE 'On time' END AS delivery_result, days_late, review_score, slow_approval,
       LEFT(seller_id, 8) AS seller_code, f.seller_state, several_sellers,
       CASE WHEN a.state = b.state THEN 'Within ' || a.state_name ELSE a.state_name || ' to ' || b.state_name END AS route_name, small_route, usual_trip_days,
       is_late AND NOT late_if_seller_fixed AS saved_seller, is_late AND NOT late_if_courier_p90 AS saved_courier,
       is_late AND NOT late_if_courier_p95 AS saved_courier_gentle, is_late AND NOT late_if_courier_p80 AS saved_courier_tough,
       is_late AND NOT late_if_promise_fixed AS saved_promise, is_late AND NOT late_if_both_fixed AS saved_both,
       -- Orders this seller handed over late in the same week. The report asks for a manager call at 10 or more.
       CASE WHEN several_sellers THEN 0 ELSE COUNT(*) FILTER (WHERE seller_late AND NOT several_sellers)
         OVER (PARTITION BY seller_id, DATE_TRUNC('week', dispatch_deadline)) END::int AS week_late_handovers
FROM delivery.fact_orders f JOIN delivery.vw_states a ON a.state = f.seller_state JOIN delivery.vw_states b ON b.state = f.customer_state;

CREATE OR REPLACE VIEW delivery.vw_report_not_recorded AS
SELECT (EXTRACT(YEAR FROM n.purchase_date) * 100 + EXTRACT(MONTH FROM n.purchase_date))::int AS month_index, c.customer_state
FROM delivery.vw_not_recorded n JOIN delivery.raw_orders o USING (order_id) JOIN delivery.raw_customers c USING (customer_id);

CREATE OR REPLACE VIEW delivery.vw_report_excluded AS
SELECT reason, COUNT(*)::int AS orders FROM delivery.vw_excluded GROUP BY reason;

-- Choices for the report's buttons, and the steps of the waterfall chart.
CREATE OR REPLACE VIEW delivery.vw_display AS
SELECT * FROM (VALUES (1, 'Count'), (2, 'Late %')) d(display_id, display_name);

CREATE OR REPLACE VIEW delivery.vw_top AS
SELECT * FROM (VALUES (1, 'Top 5', 5), (2, 'Top 10', 10), (3, 'Top 20', 20), (4, 'All', 100000)) t(top_id, top_name, top_limit);

CREATE OR REPLACE VIEW delivery.vw_steps AS
SELECT * FROM (VALUES (1, 'Late today'), (2, 'Shorten slowest trips'), (3, 'Then sellers on time')) s(step_id, step_name);
