-- Schema de referência: Inventory Service
-- Banco: inventory_db
-- Este arquivo é apenas documentação. A tabela é criada automaticamente pelo serviço na inicialização.

CREATE TABLE IF NOT EXISTS inventory (
  id         SERIAL PRIMARY KEY,
  product_id INTEGER     NOT NULL UNIQUE,
  quantity   INTEGER     NOT NULL DEFAULT 0 CHECK (quantity >= 0),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
