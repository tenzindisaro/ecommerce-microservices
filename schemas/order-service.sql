-- Schema de referência: Order Service
-- Banco: order_db
-- Este arquivo é apenas documentação. As tabelas são criadas automaticamente pelo serviço na inicialização.

CREATE TABLE IF NOT EXISTS orders (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER        NOT NULL,
  status     VARCHAR(20)    NOT NULL DEFAULT 'CRIADO',
  -- Status possíveis: CRIADO | PAGO | CANCELADO
  total      DECIMAL(10, 2) NOT NULL CHECK (total >= 0),
  created_at TIMESTAMPTZ    DEFAULT NOW(),
  updated_at TIMESTAMPTZ    DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id         SERIAL PRIMARY KEY,
  order_id   INTEGER        NOT NULL REFERENCES orders (id),
  product_id INTEGER        NOT NULL,
  quantity   INTEGER        NOT NULL CHECK (quantity > 0),
  unit_price DECIMAL(10, 2) NOT NULL CHECK (unit_price >= 0)
);
