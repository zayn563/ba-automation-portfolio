-- Raw Olist files, loaded unchanged.
DROP SCHEMA IF EXISTS delivery CASCADE;
CREATE SCHEMA delivery;
CREATE TABLE delivery.raw_orders (
  order_id text PRIMARY KEY, customer_id text NOT NULL, order_status text NOT NULL,
  order_purchase_timestamp timestamp NOT NULL, order_approved_at timestamp,
  order_delivered_carrier_date timestamp, order_delivered_customer_date timestamp,
  order_estimated_delivery_date timestamp NOT NULL);
CREATE TABLE delivery.raw_items (
  order_id text NOT NULL, order_item_id integer NOT NULL, product_id text NOT NULL, seller_id text NOT NULL,
  shipping_limit_date timestamp NOT NULL, price numeric(12,2) NOT NULL, freight_value numeric(12,2) NOT NULL,
  PRIMARY KEY (order_id, order_item_id));
CREATE TABLE delivery.raw_reviews (
  review_id text NOT NULL, order_id text NOT NULL, review_score integer NOT NULL CHECK (review_score BETWEEN 1 AND 5),
  review_comment_title text, review_comment_message text, review_creation_date timestamp, review_answer_timestamp timestamp);
CREATE TABLE delivery.raw_customers (
  customer_id text PRIMARY KEY, customer_unique_id text NOT NULL, customer_zip_code_prefix text, customer_city text, customer_state text NOT NULL);
CREATE TABLE delivery.raw_sellers (
  seller_id text PRIMARY KEY, seller_zip_code_prefix text, seller_city text, seller_state text NOT NULL);
