-- WhatsApp reminders, used by n8n/late_delivery_reminders.json.
-- Run this once, after load_data.py. If load_data.py is run again, run this file again too.
-- The orders are from 2016 to 2018, so each run replays the next past day, starting from the date set in n8n.
-- Each message uses only what was known at 9:00 on the replayed morning.
-- Limits: the data has no phone numbers or drivers, and holds only orders that were delivered in the end.

CREATE TABLE IF NOT EXISTS delivery.message_log (
  message_id    int GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  replay_day    date NOT NULL,
  send_to       text NOT NULL CHECK (send_to IN ('Seller', 'Manager')),
  seller_id     text NOT NULL DEFAULT '',            -- empty for the manager's list
  order_count   int  NOT NULL,
  message_text  text NOT NULL,
  status        text NOT NULL DEFAULT 'Waiting' CHECK (status IN ('Waiting', 'Sent', 'Failed')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  sent_at       timestamptz,
  whatsapp_id   text,
  error_text    text,
  UNIQUE (replay_day, send_to, seller_id)             -- the same reminder is never written twice
);

-- Orders that must reach the courier tomorrow and have not been handed over by 9:00 today.
CREATE OR REPLACE FUNCTION delivery.orders_due(p_day date)
RETURNS TABLE (seller_id text, order_id text, dispatch_deadline timestamp) LANGUAGE sql STABLE AS $$
  SELECT f.seller_id, f.order_id, f.dispatch_deadline
  FROM delivery.fact_orders f
  WHERE f.dispatch_deadline >= p_day + 1 AND f.dispatch_deadline < p_day + 2
    AND f.approved_at < p_day + TIME '09:00'
    AND f.handed_over_at > p_day + TIME '09:00'
    AND NOT f.several_sellers
$$;

-- Sellers who handed over 10 or more orders late in the Monday-to-Sunday week before p_monday.
CREATE OR REPLACE FUNCTION delivery.manager_list(p_monday date, p_limit int DEFAULT 10)
RETURNS TABLE (seller_id text, late_handovers int) LANGUAGE sql STABLE AS $$
  SELECT f.seller_id, COUNT(*)::int
  FROM delivery.fact_orders f
  WHERE f.dispatch_deadline >= p_monday - 7 AND f.dispatch_deadline < p_monday
    AND f.seller_late AND NOT f.several_sellers
  GROUP BY f.seller_id HAVING COUNT(*) >= p_limit
$$;

-- Write one day's messages. The demo keeps only the sellers with the most orders due.
CREATE OR REPLACE FUNCTION delivery.write_messages(p_day date, p_max_sellers int)
RETURNS void LANGUAGE sql AS $$
  INSERT INTO delivery.message_log (replay_day, send_to, seller_id, order_count, message_text)
  SELECT p_day, 'Seller', x.seller_id, x.n,
         '*Dispatch reminder* (seller ' || LEFT(x.seller_id, 8) || E')\n\n' ||
         CASE WHEN x.n = 1 THEN '1 order must' ELSE x.n || ' orders must' END ||
         ' reach the courier by tomorrow, ' || TO_CHAR(p_day + 1, 'FMDD FMMonth YYYY') || E':\n' || x.codes ||
         CASE WHEN x.n > 5 THEN E'\nand ' || x.n - 5 || ' more' ELSE '' END ||
         E'\n\nIf there is a problem, please call your account manager today.'
  FROM (SELECT d.seller_id, COUNT(*)::int AS n,
               STRING_AGG('- ' || LEFT(d.order_id, 8), E'\n' ORDER BY d.rn) FILTER (WHERE d.rn <= 5) AS codes
        FROM (SELECT o.*, ROW_NUMBER() OVER (PARTITION BY o.seller_id ORDER BY o.dispatch_deadline, o.order_id) AS rn
              FROM delivery.orders_due(p_day) o) d
        GROUP BY d.seller_id ORDER BY n DESC, d.seller_id LIMIT p_max_sellers) x
  ON CONFLICT DO NOTHING;

  INSERT INTO delivery.message_log (replay_day, send_to, order_count, message_text)
  SELECT p_day, 'Manager', SUM(m.late_handovers)::int,
         '*Manager list* (' || TO_CHAR(p_day - 7, 'FMDD FMMon') || ' to ' || TO_CHAR(p_day - 1, 'FMDD FMMon YYYY') || E')\n\n' ||
         CASE WHEN COUNT(*) = 1 THEN '1 seller' ELSE COUNT(*) || ' sellers' END ||
         E' handed over 10 or more orders late last week. Please call:\n' ||
         STRING_AGG('- ' || LEFT(m.seller_id, 8) || ': ' || m.late_handovers || ' late', E'\n' ORDER BY m.late_handovers DESC, m.seller_id)
  FROM delivery.manager_list(p_day) m
  WHERE EXTRACT(ISODOW FROM p_day) = 1
  HAVING COUNT(*) > 0
  ON CONFLICT DO NOTHING;
$$;

-- What n8n calls. Unsent messages come back first, so a failed send is tried again. Otherwise it moves to the next day.
CREATE OR REPLACE FUNCTION delivery.next_messages(p_start date, p_max_sellers int DEFAULT 2)
RETURNS TABLE (message_id int, replay_day date, send_to text, message_text text) LANGUAGE plpgsql AS $$
DECLARE d date; last_day date := (SELECT MAX(f.dispatch_deadline)::date FROM delivery.fact_orders f);
BEGIN
  IF p_max_sellers NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'max_sellers must be between 1 and 5'; END IF;
  IF NOT EXISTS (SELECT 1 FROM delivery.message_log l WHERE l.status <> 'Sent') THEN
    d := COALESCE((SELECT MAX(l.replay_day) + 1 FROM delivery.message_log l), p_start);
    WHILE d < last_day LOOP
      PERFORM delivery.write_messages(d, p_max_sellers);
      EXIT WHEN EXISTS (SELECT 1 FROM delivery.message_log l WHERE l.replay_day = d);
      d := d + 1;
    END LOOP;
  END IF;
  RETURN QUERY SELECT l.message_id, l.replay_day, l.send_to, l.message_text
               FROM delivery.message_log l WHERE l.status <> 'Sent' ORDER BY l.send_to, l.message_id;
END $$;

-- Record what happened to each message.
CREATE OR REPLACE FUNCTION delivery.save_result(p_message_id int, p_whatsapp_id text, p_error text)
RETURNS TABLE (message_id int, send_to text, status text) LANGUAGE sql AS $$
  UPDATE delivery.message_log l
  SET status = CASE WHEN COALESCE(p_whatsapp_id, '') <> '' THEN 'Sent' ELSE 'Failed' END,
      sent_at = CASE WHEN COALESCE(p_whatsapp_id, '') <> '' THEN now() END,
      whatsapp_id = NULLIF(p_whatsapp_id, ''),
      error_text = CASE WHEN COALESCE(p_whatsapp_id, '') = '' THEN COALESCE(NULLIF(p_error, ''), 'No reply from WhatsApp') END
  WHERE l.message_id = p_message_id
  RETURNING l.message_id, l.send_to, l.status
$$;

SELECT 'Reminders are ready' AS result, (SELECT COUNT(*) FROM delivery.manager_list('2018-02-19')) AS sellers_on_first_manager_list;
