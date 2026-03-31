-- Schema de referência: Product Service
-- Banco: product_db
-- Este arquivo é apenas documentação. A tabela é criada automaticamente pelo serviço na inicialização.

CREATE TABLE IF NOT EXISTS products (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255)   NOT NULL,
  description TEXT,
  price       DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  created_at  TIMESTAMPTZ    DEFAULT NOW()
);
