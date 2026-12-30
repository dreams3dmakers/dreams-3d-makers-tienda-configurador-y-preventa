-- Removes only the d3_ tables. Back up first: this deletes the orders stored in them.
DROP TABLE IF EXISTS d3_rate, d3_admins, d3_events, d3_emails, d3_stripe_events, d3_order_log, d3_order_items, d3_orders, d3_coupons, d3_product_materials, d3_products, d3_materials, d3_colors, d3_settings, d3_migrations;
