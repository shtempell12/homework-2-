CREATE TABLE IF NOT EXISTS carts (
  id         SERIAL PRIMARY KEY,
  session_id VARCHAR(255) NOT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cart_items (
  id            SERIAL PRIMARY KEY,
  cart_id       INTEGER REFERENCES carts(id) ON DELETE CASCADE,
  product_id    INTEGER NOT NULL,
  product_name  VARCHAR(255) NOT NULL,
  product_price NUMERIC(10,2) NOT NULL,
  quantity      INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS orders (
  id               SERIAL PRIMARY KEY,
  order_number     VARCHAR(20) NOT NULL UNIQUE,
  customer_name    VARCHAR(255) NOT NULL,
  customer_email   VARCHAR(255) NOT NULL,
  customer_phone   VARCHAR(20) NOT NULL,
  delivery_address TEXT NOT NULL,
  comment          TEXT,
  status           VARCHAR(20) NOT NULL DEFAULT 'new'
                   CHECK (status IN ('new','confirmed','processing','shipped','delivered','cancelled')),
  total_amount     NUMERIC(10,2) NOT NULL,
  created_at       TIMESTAMP DEFAULT NOW(),
  updated_at       TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id            SERIAL PRIMARY KEY,
  order_id      INTEGER REFERENCES orders(id) ON DELETE CASCADE,
  product_id    INTEGER NOT NULL,
  product_name  VARCHAR(255) NOT NULL,
  product_price NUMERIC(10,2) NOT NULL,
  quantity      INTEGER NOT NULL,
  subtotal      NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS order_status_history (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER REFERENCES orders(id),
  old_status VARCHAR(20),
  new_status VARCHAR(20) NOT NULL,
  changed_by VARCHAR(100) DEFAULT 'system',
  changed_at TIMESTAMP DEFAULT NOW()
);
