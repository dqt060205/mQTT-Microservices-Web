#!/bin/sh
# Runs once, on first start of an empty Postgres volume.
# One database + one dedicated role per service; only that role can connect to it.
set -e

create_db() {
  name="$1"; pass="$2"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres <<SQL
CREATE ROLE ${name}_svc LOGIN PASSWORD '${pass}';
CREATE DATABASE ${name}_db OWNER ${name}_svc;
REVOKE CONNECT ON DATABASE ${name}_db FROM PUBLIC;
GRANT  CONNECT ON DATABASE ${name}_db TO ${name}_svc;
SQL
}

create_db user     "$USER_DB_PASSWORD"
create_db product  "$PRODUCT_DB_PASSWORD"
create_db cart     "$CART_DB_PASSWORD"
create_db order    "$ORDER_DB_PASSWORD"
create_db payment  "$PAYMENT_DB_PASSWORD"
create_db tutorial "$TUTORIAL_DB_PASSWORD"